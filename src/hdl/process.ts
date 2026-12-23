import { asciiLaunch } from '../utils/ascii-path';
import { spawn } from 'child_process';
import { environmentFor } from '../utils/toolchain-environment';

export class Cancellation {
    public cancelled = false;
    private listeners = new Set<() => void>();
    public cancel(): void { this.cancelled = true; this.listeners.forEach(listener => listener()); }
    public subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        if (this.cancelled) { listener(); }
        return () => this.listeners.delete(listener);
    }
}

export interface Execution {
    stdout: string;
    stderr: string;
}

/** openFPGALoader rewrites progress lines with carriage returns and may split them across chunks. */
export function programmingProgress(report: (percent: number) => void): (chunk: string) => void {
    let remainder = '';
    let previous = -1;
    return chunk => {
        const frames = (remainder + chunk).split(/[\r\n]/);
        remainder = (frames.pop() || '').slice(-512);
        for (const frame of [...frames, remainder]) {
            const line = frame.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
            if (!/\b(?:load(?:ing)?|write|writing|program(?:ming)?)\b/i.test(line)) { continue; }
            const percent = Number(line.match(/(\d{1,3}(?:\.\d+)?)\s*%/)?.[1]);
            if (Number.isFinite(percent) && percent <= 100 && Math.floor(percent) > previous) {
                previous = Math.floor(percent);
                report(previous);
            }
        }
    };
}

export async function execute(
    executable: string, args: string[], cwd: string, env: NodeJS.ProcessEnv,
    log: (line: string) => void = () => {}, cancel?: Cancellation, quietStdout = false,
    timeoutMs = 90000
): Promise<Execution> {
    if (cancel?.cancelled) { throw new Error('Operacion cancelada.'); }
    log([executable, ...args].map(value => JSON.stringify(value)).join(' '));
    return new Promise((resolve, reject) => {
        let stdout = '';
        let stderr = '';
        let failure = '';
        let finished = false;
        let forceKill: NodeJS.Timeout | undefined;
        const run = asciiLaunch(executable, args, cwd, environmentFor(executable, env));
        const child = spawn(run.executable, run.args, { cwd: run.cwd, env: run.env, shell: false, windowsHide: true });
        const stop = (reason: string) => {
            if (finished || failure) { return; }
            failure = reason;
            child.kill();
            forceKill = setTimeout(() => child.kill('SIGKILL'), 1000);
        };
        const timeout = setTimeout(() => stop(`La herramienta excedio ${timeoutMs / 1000} segundos.`), timeoutMs);
        const unsubscribe = cancel?.subscribe(() => stop('Operacion cancelada.'));
        const cleanup = () => { finished = true; clearTimeout(timeout); if (forceKill) { clearTimeout(forceKill); } unsubscribe?.(); };
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => { stdout += chunk; if (!quietStdout) { log(chunk); } if (stdout.length + stderr.length > 16 * 1024 * 1024) { stop('Salida excesiva de la herramienta.'); } });
        child.stderr.on('data', (chunk: string) => { stderr += chunk; log(chunk); if (stdout.length + stderr.length > 16 * 1024 * 1024) { stop('Salida excesiva de la herramienta.'); } });
        child.once('error', error => { cleanup(); reject(new Error(`No se pudo ejecutar ${executable}: ${error.message}`)); });
        child.once('close', (code, signal) => {
            if (finished) { return; }
            cleanup();
            if (failure || code !== 0) { reject(new Error(failure || `${executable} termino con ${signal || code}.\n${(stdout + '\n' + stderr).slice(-6000)}`)); }
            else { resolve({ stdout, stderr }); }
        });
    });
}

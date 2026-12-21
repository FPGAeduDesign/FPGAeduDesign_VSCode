import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';

/** Optional modules that make Apicula (gowin_pack) faster; it works without them. */
export const APICULA_ACCELERATORS = ['numpy', 'msgspec', 'fastcrc'];

/**
 * The Python interpreter that runs a Python console tool such as gowin_pack:
 * the shebang of a script (Linux, macOS), the path embedded in a pip .exe launcher (Windows),
 * or the interpreter shipped next to it (OSS CAD Suite).
 */
export function pythonForTool(tool: string, platform: NodeJS.Platform = process.platform): string | undefined {
    let data: Buffer;
    try { data = fs.readFileSync(tool); } catch { return undefined; }
    const text = data.toString('latin1');
    const directory = path.dirname(tool);
    const candidates: string[] = [];
    if (text.startsWith('#!')) {
        const line = text.slice(2, text.indexOf('\n') >>> 0 || undefined).trim();
        const parts = line.split(/\s+/);
        const interpreter = /(^|\/)env$/.test(parts[0]) ? parts.slice(1).find(part => !part.startsWith('-')) : parts[0];
        if (interpreter && /python/i.test(interpreter)) { candidates.push(interpreter); }
    }
    for (const match of text.matchAll(/#!\s*"?([A-Za-z]:[\\/][^\r\n"]*?python[^\r\n"\\/]*\.exe)"?\s*[\r\n]/gi)) { candidates.push(match[1]); }
    const exe = platform === 'win32' ? '.exe' : '';
    candidates.push(
        path.join(directory, 'python3' + exe), path.join(directory, 'python' + exe),
        path.join(directory, '..', 'lib', 'python3' + exe), path.join(directory, '..', 'lib', 'python' + exe),
        path.join(directory, 'tabbypy3' + exe)
    );
    return candidates.find(candidate => !path.isAbsolute(candidate) || fs.existsSync(candidate));
}

/** Accelerators the interpreter cannot import; undefined when the interpreter does not run. */
export function missingAccelerators(python: string, env: NodeJS.ProcessEnv = process.env): Promise<string[] | undefined> {
    const script = `import importlib.util as u;print(",".join(m for m in ${JSON.stringify(APICULA_ACCELERATORS)} if not u.find_spec(m)))`;
    return new Promise(resolve => {
        execFile(python, ['-c', script], { env, timeout: 15000, windowsHide: true }, (error, stdout) => {
            if (error) { resolve(undefined); return; }
            resolve(stdout.trim() ? stdout.trim().split(',') : []);
        });
    });
}

/** pip arguments that install the accelerators from binary wheels only (no compiler needed). */
export function acceleratorInstallArgs(): string[] {
    return ['-m', 'pip', 'install', '--disable-pip-version-check', '--only-binary=:all:', ...APICULA_ACCELERATORS];
}

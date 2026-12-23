import { asciiLaunch } from '../utils/ascii-path';
import { Logger, ProjectFile } from "../projecfile";
import { spawn, ChildProcess } from 'child_process';
import { environmentFor, toolchainEnvironment } from '../utils/toolchain-environment';

export abstract class ToolchainStage {
    protected static ossCadSuiteBinPath: string;
    protected static logger: Logger;
    protected static overrides: Record<string, string> = {};

    public static initialize(
        ossCadSuitPath: string,
        logger: Logger,
        overrides: Record<string, string>
    ) {
        this.ossCadSuiteBinPath = ossCadSuitPath;
        this.logger = logger;
        this.overrides = overrides;
    }

    protected filesCreated: string[] = [];
    private activeProcess?: ChildProcess;
    private cancelled = false;

    public cancel(): void {
        this.cancelled = true;
        const child = this.activeProcess;
        if (!child) { return; }
        child.kill();
        const timer = setTimeout(() => child.kill('SIGKILL'), 1000);
        child.once('close', () => clearTimeout(timer));
    }

    constructor(
        protected projectFile: ProjectFile
    ) {

    }

    public getFilesCreated(): string[] {
        return this.filesCreated;
    }

    public abstract runProg(previousStage: ToolchainStage | undefined): Promise<number | null>;
    protected abstract onCommandStart(): void;
    protected abstract onCommandPrintLine(line: string): void;
    protected abstract onCommandPrintErrorLine(line: string): void;
    protected abstract onCommandEnd(): void;

    /** Raw tool output before it reaches Output; a stage may drop known noise. */
    protected filterRaw(text: string): string { return text; }

    protected runCommand(commandArr: string[]): Promise<number | null> {
        return new Promise<number | null>(async (resolve, reject) => {
            const run = asciiLaunch(commandArr[0], commandArr.slice(1), this.projectFile.basePath,
                environmentFor(commandArr[0], toolchainEnvironment(ToolchainStage.ossCadSuiteBinPath)));
            const prog = spawn(run.executable, run.args, { env: run.env, cwd: run.cwd });
            this.activeProcess = prog;
            if (this.cancelled) { this.cancel(); }
            let spareData = '';
            let spareErrData = '';
            this.onCommandStart()
            prog.stdout.on('data', (data) => {
                const raw = this.filterRaw(data.toString()); if (raw) { ToolchainStage.logger.logToRaw(raw); }
                const lines = (spareData + data).toString().split('\n');
                spareData = '';
                const lastLine = lines.pop();
                if (lastLine && lastLine !== '') {
                    spareData = lastLine;
                }
                for (const line of lines) {
                    this.onCommandPrintLine(line.replace(/\r/g, ''));
                }
            });
            prog.stderr.on('error', (err) => {
                ToolchainStage.logger.logToBoth('Receieved STDERR Error');
                ToolchainStage.logger.logToBoth(err.name + ' ' + err.message + '\n' + err.stack);
            })
            prog.stderr.on('data', (data) => {
                const raw = this.filterRaw(data.toString()); if (raw) { ToolchainStage.logger.logToRaw(raw); }
                const lines = (spareErrData + data).toString().split('\n');
                spareErrData = '';
                const lastLine = lines.pop();
                if (lastLine && lastLine !== '') {
                    spareErrData = lastLine;
                }
                for (const line of lines) {
                    this.onCommandPrintErrorLine(line.replace(/\r/g, ''));
                }
            });
            prog.on('error', (err) => {
                ToolchainStage.logger.logToBoth('Receieved Error');
                ToolchainStage.logger.logToBoth(err.name + ' ' + err.message + '\n' + err.stack);
            });
            prog.on('close', (code, signal) => {
                this.activeProcess = undefined;
                this.onCommandEnd();
                resolve(this.cancelled ? 1 : code);
            });
        });
    }
}

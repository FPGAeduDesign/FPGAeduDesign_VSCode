import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import type { ProjectFile } from '../projecfile';
import { createYosysCommand, PreparedYosysCommand, usesVhdl } from '../utils/yosys-command';
import { execute, Cancellation } from './process';

export interface FrontendOptions {
    ghdl: string; env: NodeJS.ProcessEnv; log?: (line: string) => void; cancel?: Cancellation;
    onConverted?: (file: string, text: string) => void;
}

/** One frontend for schematic, constraints checking and board synthesis. */
export async function prepareYosysCommand(
    project: ProjectFile, yosys: string, commands: (top: string) => string[], options: FrontendOptions
): Promise<PreparedYosysCommand> {
    if (!usesVhdl(project)) { return createYosysCommand(project, yosys, commands); }
    const mode = project.vhdlFrontend || 'plugin';
    if (!['auto', 'plugin', 'builtin', 'synth'].includes(mode)) { throw new Error('vhdlFrontend no admitido.'); }
    if (mode === 'plugin' || mode === 'builtin') {
        return createYosysCommand({ ...project, ghdlPlugin: mode === 'builtin' ? '' : project.ghdlPlugin }, yosys, commands);
    }
    if (mode === 'auto') {
        for (const plugin of ['', project.ghdlPlugin ?? 'ghdl']) {
            if (options.cancel?.cancelled) { throw new Error('Operacion cancelada.'); }
            try {
                const result = await execute(yosys, [...(plugin ? ['-m', /[/\\]/.test(plugin) ? path.resolve(project.basePath, plugin) : plugin] : []), '-Q', '-T', '-p', 'help ghdl'], project.basePath, options.env, () => {}, options.cancel, true);
                if (!/No such command|not found/i.test(result.stdout + result.stderr)) {
                    options.log?.(`Frontend VHDL: ${plugin ? 'plugin ' + plugin : 'integrado en Yosys'}\n`);
                    return createYosysCommand({ ...project, ghdlPlugin: plugin }, yosys, commands);
                }
            } catch (error) { if (options.cancel?.cancelled) { throw error; } }
        }
    }
    options.log?.('Frontend VHDL: GHDL --synth --out=verilog; Yosys lee el resultado.\n');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-ghdl-'));
    try {
        const result = await execute(options.ghdl, ['--synth', ...(project.ghdlOptions || ['--std=08']), '--out=verilog', ...project.includedFilePaths, '-e', project.top || 'top'], directory, options.env, options.log, options.cancel, true);
        const converted = path.join(directory, 'converted.v');
        fs.writeFileSync(converted, result.stdout);
        options.onConverted?.(converted, result.stdout);
        const modules = [...result.stdout.matchAll(/^module\s+(\w+)/gm)].map(match => match[1]);
        const top = modules.find(name => name.toLowerCase() === (project.top || 'top').toLowerCase());
        if (!top) { throw new Error('GHDL no produjo el modulo superior esperado.'); }
        const invocation = createYosysCommand({ ...project, language: 'verilog', top, includedFilePaths: [converted] }, yosys, commands);
        return { command: invocation.command, dispose() { invocation.dispose(); fs.rmSync(directory, { recursive: true, force: true }); } };
    } catch (error) { fs.rmSync(directory, { recursive: true, force: true }); throw error; }
}

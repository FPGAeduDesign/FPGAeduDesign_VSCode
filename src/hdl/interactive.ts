import { applyWaveformStates } from './waveform-states';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { primitiveLibraries, HdlProject, validateIdentifier } from './model';
import type { Tools } from './engine';
import { simulate } from './engine';
import { prepareYosysCommand } from './frontend';
import { quoteYosysArgument as quote } from '../utils/yosys-command';
import { Cancellation, execute } from './process';
import { declaredPortRange, declaredUnits, findProjectTop } from './source-index';

export interface DebugPort { name: string; direction: 'input' | 'output'; width: number; kind: string; range?: { left: number; right: number }; }
export interface Stimuli { steps: number; stepNs: number; inputs: Record<string, string[]>; revision: number; }
export interface InteractiveSession { target: string; directory: string; ports: DebugPort[]; bench: string; }

function stripComments(text: string, vhdl: boolean): string { return vhdl ? text.replace(/--[^\r\n]*/g, '') : text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\r\n]*/g, ''); }
export function designTargets(project: HdlProject): string[] {
    const names = project.includedFilePaths.flatMap(file => [...stripComments(fs.readFileSync(file, 'utf8'), project.language === 'vhdl').matchAll(project.language === 'vhdl' ? /\bentity\s+([a-zA-Z][\w]*)\s+is\b/gi : /\bmodule\s+(?:automatic\s+)?([a-zA-Z_][\w$]*)\b/g)].map(match => match[1]));
    return [...new Set(names)];
}
export function testbenchTops(file: string, vhdl: boolean): string[] {
    return [...stripComments(fs.readFileSync(file, 'utf8'), vhdl).matchAll(vhdl ? /\bentity\s+([a-zA-Z][\w]*)\s+is\b/gi : /\bmodule\s+(?:automatic\s+)?([a-zA-Z_][\w$]*)\b/g)].map(match => match[1]);
}
function vhdlKinds(project: HdlProject, target: string): Map<string, string> {
    const kinds = new Map<string, string>();
    for (const file of project.includedFilePaths) {
        const text = stripComments(fs.readFileSync(file, 'utf8'), true);
        const entity = new RegExp('\\bentity\\s+' + target + '\\s+is\\b', 'i').exec(text);
        if (!entity) { continue; }
        const tail = text.slice(entity.index + entity[0].length);
        const port = /\bport\s*\(/i.exec(tail);
        if (!port) { continue; }
        let depth = 1, end = port.index + port[0].length;
        const begin = end;
        while (end < tail.length && depth) { const ch = tail[end++]; if (ch === '(') { depth++; } else if (ch === ')') { depth--; } }
        const fields = tail.slice(begin, end - 1).split(/;(?![^()]*\))/);
        for (const field of fields) {
            const declaration = field.match(/^\s*([\w\s,]+)\s*:\s*(?:in|out|inout|buffer)\s+([\s\S]+)/i);
            if (!declaration) { continue; }
            const kind = declaration[2].match(/\b(std_logic_vector|std_ulogic_vector|unsigned|signed|bit_vector|std_logic|std_ulogic|bit)\b/i)?.[1].toLowerCase();
            for (const name of declaration[1].split(',')) { kinds.set(name.trim().toLowerCase(), kind || 'unsupported'); }
        }
        break;
    }
    return kinds;
}

export async function prepareInteractive(project: HdlProject, target: string, tools: Tools, log: (text: string) => void, cancel?: Cancellation): Promise<InteractiveSession> {
    validateIdentifier(target);
    if (!designTargets(project).includes(target)) { throw new Error('Selecciona una entidad o módulo declarado en las fuentes del proyecto.'); }
    const parent = path.join(project.basePath, '.fpgaedu_hdl'); fs.mkdirSync(parent, { recursive: true });
    const directory = fs.mkdtempSync(path.join(parent, 'interactive-'));
    const file = path.join(directory, 'ports.json');
    const command = await prepareYosysCommand({ ...project, top: target }, tools.yosys, top => [...primitiveLibraries(project.board, tools.yosys, tools.env), `hierarchy -check -top ${top}`, 'proc', `write_json ${quote(file)}`], { ghdl: tools.ghdl, env: tools.env, log, cancel });
    try { await execute(command.command[0], command.command.slice(1), project.basePath, tools.env, log, cancel); }
    finally { command.dispose(); }
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const module = data.modules[target] || Object.entries<any>(data.modules).find(([, value]) => /1$/.test(String(value.attributes?.top)))?.[1];
    if (!module) { throw new Error('No se pudo elaborar la interfaz del módulo.'); }
    const kinds = project.language === 'vhdl' ? vhdlKinds(project, target) : new Map<string, string>();
    const unit = project.language === 'vhdl' ? findProjectTop(declaredUnits(project), target) : undefined;
    const ports: DebugPort[] = Object.entries<any>(module.ports || {}).map(([name, port]) => {
        const width = port.bits.length, low = port.offset || 0, high = low + width - 1;
        const declaration = unit?.ports.find(item => item.name.toLowerCase() === name.toLowerCase());
        const statedRange = declaration && declaredPortRange(declaration.type, project.language);
        const range = statedRange && Math.abs(statedRange.left - statedRange.right) + 1 === width
            ? statedRange : port.upto ? { left: low, right: high } : { left: high, right: low };
        return {
            name, direction: port.direction, width, kind: project.language === 'vhdl' ? kinds.get(name.toLowerCase()) || 'unsupported' : 'wire',
            ...(width > 1 ? { range } : {})
        };
    });
    for (const port of ports) {
        validateIdentifier(port.name);
        if (!['input', 'output'].includes(port.direction) || port.width < 1 || port.width > 128 || port.kind === 'unsupported') { throw new Error(`Puerto ${port.name}: el modo interactivo admite entradas/salidas digitales de hasta 128 bits. Usa un archivo testbench para tipos compuestos, enteros, puertos inout o interfaces especiales.`); }
    }
    if (!ports.length || ports.length > 64 || ports.reduce((sum, port) => sum + port.width, 0) > 2048) { throw new Error('La interfaz supera el tamaño admitido para edición interactiva. Usa el modo testbench.'); }
    return { target, directory, ports, bench: 'fpgaedu_live_' + randomBytes(6).toString('hex') };
}

export function defaultStimuli(session: InteractiveSession, steps = 32, stepNs = 5): Stimuli {
    if (!Number.isInteger(steps) || steps < 2 || steps > 512 || !Number.isInteger(stepNs) || stepNs < 1 || stepNs > 1000000) { throw new Error('Duración interactiva no válida.'); }
    return { steps, stepNs, revision: 0, inputs: Object.fromEntries(session.ports.filter(port => port.direction === 'input').map(port => [port.name, Array.from({ length: steps }, (_, index) => {
        const bit = /^(clk|clock)$/i.test(port.name) ? index % 2 : /^(reset|rst)$/i.test(port.name) ? Number(index < 2) : /^(reset_n|rst_n|resetn|rstn)$/i.test(port.name) ? Number(index >= 2) : 0;
        return String(bit).repeat(port.width);
    })])) };
}

export function validateStimuli(session: InteractiveSession, value: any): Stimuli {
    if (!value || !Number.isInteger(value.steps) || value.steps < 2 || value.steps > 512 || !Number.isInteger(value.stepNs) || value.stepNs < 1 || value.stepNs > 1000000 || !Number.isSafeInteger(value.revision) || value.revision < 0 || !value.inputs || typeof value.inputs !== 'object') { throw new Error('Duración o estímulos interactivos no válidos.'); }
    const inputs: Record<string, string[]> = Object.create(null);
    for (const port of session.ports.filter(item => item.direction === 'input')) {
        const bits = value.inputs[port.name];
        if (!Array.isArray(bits) || bits.length !== value.steps || bits.some(text => typeof text !== 'string' || text.length !== port.width || !/^[01]+$/.test(text))) { throw new Error(`Estímulos no válidos para ${port.name}. Solo se admiten valores binarios de ${port.width} bits.`); }
        inputs[port.name] = [...bits];
    }
    if (Object.keys(value.inputs).some(name => !session.ports.some(port => port.direction === 'input' && port.name === name))) { throw new Error('Solo se pueden editar puertos de entrada del módulo preparado.'); }
    return { steps: value.steps, stepNs: value.stepNs, revision: value.revision, inputs };
}

export function generatedBench(project: HdlProject, session: InteractiveSession, stimuli: Stimuli): string {
    const value = validateStimuli(session, stimuli), ports = session.ports;
    const locals = new Map(ports.map((port, index) => [port.name, `fpgaedu_p${index}`]));
    if (project.language === 'vhdl') {
        const type = (port: DebugPort) => /vector|unsigned|signed/.test(port.kind) ? `${port.kind}(${port.width - 1} downto 0)` : port.kind;
        const declarations = ports.map(port => `    signal ${locals.get(port.name)} : ${type(port)};`).join('\n');
        const assignments = Array.from({ length: value.steps }, (_, index) => ports.filter(port => port.direction === 'input' && (!index || value.inputs[port.name][index] !== value.inputs[port.name][index - 1])).map(port => `        ${locals.get(port.name)} <= ${/vector|unsigned|signed/.test(port.kind) ? '"' + value.inputs[port.name][index] + '"' : "'" + value.inputs[port.name][index] + "'"};`).join('\n') + `\n        wait for ${value.stepNs} ns;`).join('\n');
        return `library ieee;\nuse ieee.std_logic_1164.all;\nuse ieee.numeric_std.all;\nentity ${session.bench} is end entity;\narchitecture stimuli of ${session.bench} is\n${declarations}\nbegin\n    fpgaedu_dut : entity work.${session.target}\n        port map (${ports.map(port => `${port.name} => ${locals.get(port.name)}`).join(', ')});\n    process\n    begin\n${assignments}\n        std.env.stop;\n        wait;\n    end process;\nend architecture;\n`;
    }
    const declarations = ports.map(port => `    ${port.direction === 'input' ? 'reg' : 'wire'} ${port.width > 1 ? `[${port.width - 1}:0] ` : ''}${locals.get(port.name)};`).join('\n');
    const assignments = Array.from({ length: value.steps }, (_, index) => ports.filter(port => port.direction === 'input' && (!index || value.inputs[port.name][index] !== value.inputs[port.name][index - 1])).map(port => `        ${locals.get(port.name)} = ${port.width}'b${value.inputs[port.name][index]};`).join('\n') + `\n        #${value.stepNs};`).join('\n');
    return `\`timescale 1ns/1ps\nmodule ${session.bench};\n${declarations}\n    ${session.target} fpgaedu_dut (${ports.map(port => `.${port.name}(${locals.get(port.name)})`).join(', ')});\n    initial begin\n        $dumpfile("wave.vcd");\n        $dumpvars(0, ${session.bench});\n${assignments}\n        $finish;\n    end\nendmodule\n`;
}

export async function runInteractive(project: HdlProject, session: InteractiveSession, request: any, tools: Tools, log: (text: string) => void, cancel?: Cancellation) {
    const value = validateStimuli(session, request);
    const file = path.join(session.directory, session.bench + (project.language === 'vhdl' ? '.vhd' : project.language === 'systemverilog' ? '.sv' : '.v'));
    fs.writeFileSync(file, generatedBench(project, session, value));
    const result = await simulate({ ...project, testBenches: [file], simulation: { top: session.bench, stopTime: `${value.steps * value.stepNs}ns` } }, tools, log, cancel, session.directory);
    result.trace.signals = result.trace.signals.map(signal => {
        const reference = signal.reference || signal.name.split('.').slice(-1)[0];
        const wrapper = signal.scope === session.bench;
        const match = wrapper ? reference.match(/^fpgaedu_p(\d+)(?:\s*\[.*\])?$/) : undefined;
        const port = match && session.ports[Number(match[1])];
        const name = port ? `${session.target}.${port.name}` : signal.name.replace(session.bench, session.target);
        return { ...signal, name, scope: port ? session.target : signal.scope?.replace(session.bench, session.target), reference: port ? port.name : reference, ...(port ? { port: port.name, direction: port.direction, range: port.range ?? signal.range } : {}) };
    });
    applyWaveformStates(project,result.trace);
    fs.writeFileSync(path.join(project.basePath, '.fpgaedu_hdl', 'interactive-inputs.json'), JSON.stringify({ target: session.target, ...value }, null, 2));
    return { ...result, mode: 'interactive', revision: value.revision, target: session.target, session: session.bench };
}

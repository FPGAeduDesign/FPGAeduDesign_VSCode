import { asciiText } from '../utils/ascii-path';
import { applyWaveformStates } from './waveform-states';
import * as fs from 'fs';
import * as path from 'path';
import { primitiveLibraries, HdlProject } from './model';
import { Cancellation, execute } from './process';
import { prepareYosysCommand } from './frontend';
import { quoteYosysArgument as q, quoteTclArgument as tq } from '../utils/yosys-command';
import { parseVcd, Trace, vcdPreviewBytes } from './vcd';
import { simulationTime } from './simulation-time';
import { addBusMarks } from './rtl-buses';
import type { SourceLocation } from './presentation';
import { remapGhdlSources, enrichFsm } from './fsm-presentation';
import { initializedFsmCandidates } from './fsm-candidates';
import { layoutFsm, FsmLayout } from './fsm-layout';
import { declaredUnits, findDeclaredUnit, findProjectTop } from './source-index';
import { schematicModule, RtlView, hasGateView } from './schematic-view';
import { renderSvg } from './render';
import { compactSkin } from './rtl-compact';
import { annotateRtlNets } from './rtl-nets';

export interface Tools { yosys: string; ghdl: string; iverilog: string; vvp: string; env: NodeJS.ProcessEnv; }
export interface Fsm { module: string; cell: string; states: string[]; reset?: string; source?: SourceLocation; stateInfo?: Record<string, { label: string; source?: SourceLocation }>; inputNames?: string[]; layout?: FsmLayout; transitions: { from: string; to: string; input: string; output: string; condition?: string; sources?: SourceLocation[] }[]; }
export interface Analysis { directory: string; top: string; modules: { name: string; ports: { name: string; direction: string; width: number }[]; cells: number; label?: string; gateView?: boolean }[]; fsms: Fsm[]; netlist: any; diagramNetlist?: any; }
let schematicRendering: Promise<unknown> = Promise.resolve();

function job(project: HdlProject, prefix: string): string {
    const directory = path.join(project.basePath, '.fpgaedu_hdl');
    fs.mkdirSync(directory, { recursive: true });
    return fs.mkdtempSync(path.join(directory, prefix + '-'));
}

export function parseKiss(text: string, module: string, cell: string): Fsm {
    const states = new Set<string>();
    const transitions: Fsm['transitions'] = [];
    let reset: string | undefined;
    for (const line of text.split(/\r?\n/)) {
        const row = line.trim();
        if (row.startsWith('.r ')) { reset = row.slice(3).trim(); }
        if (!row || row.startsWith('.') || row.startsWith('#')) { continue; }
        const fields = row.split(/\s+/);
        if (fields.length !== 4) { continue; }
        const [input, from, to, output] = fields;
        states.add(from); states.add(to); transitions.push({ input, from, to, output });
    }
    return { module, cell, states: [...states], reset, transitions };
}

/** Initial value of a register, from the init attribute of any of the names of its net. */
function initialValue(module: any, signal: string): string {
    const nets = module?.netnames || {}, bits = JSON.stringify(nets[signal]?.bits);
    return String((Object.values(nets) as any[]).find(net => net.attributes?.init && JSON.stringify(net.bits) === bits)?.attributes.init || '');
}

/**
 * A state register that only has an initial value looks to Yosys like a machine without reset: the start state
 * is dropped when nothing returns to it. Declare that value as a reset that never fires, only for this view.
 */
function startAtInitialState(rtlil: string, candidates: string[], before: any, original: any): string {
    const initials = new Map<string, string>();
    for (const candidate of candidates) {
        const [module, signal] = candidate.split('/');
        const nets = before.modules[module]?.netnames || {}, bits = JSON.stringify(nets[signal]?.bits), initial = initialValue(original.modules[module], signal);
        if (!/^[01]+$/.test(initial)) { continue; }
        for (const [name, net] of Object.entries(nets) as [string, any][]) { if (JSON.stringify(net.bits) === bits) { initials.set(module + '/' + name, initial); } }
    }
    let module = '';
    let count = 0;
    // Newer Yosys writes names as "$pub@12  # \name"; older releases write "\name".
    return rtlil.replace(/^module (\S+(?: {2}# \S+)?)$|^  cell \$dff (.+)\n[\s\S]*?^  end$/gm, (block: string, name?: string, cell?: string) => {
        if (name) { module = rtlilCellName(name).replace(/^\\/, ''); return block; }
        const q = /connect \\Q (\S+)(?: {2}# \\Q (\S+))?\s*$/m.exec(block);
        const initial = initials.get(module + '/' + (q?.[2] || q?.[1] || '').replace(/^\\/, ''));
        // A loose wire, not a constant: with a constant reset Yosys still drops the state.
        const wire = 'fpgaedu_noreset_' + count++;
        return !initial ? block : `  wire \\${wire}\n` + block.replace('cell $dff ' + cell + '\n', () => `cell $adff ${cell}\n    parameter \\ARST_POLARITY 1'1\n    parameter \\ARST_VALUE ${initial.length}'${initial}\n    connect \\ARST \\${wire}\n`);
    });
}

/** The name of a cell from its RTLIL header, which newer Yosys writes as "$priv@12  # name". */
export function rtlilCellName(header: string): string {
    return / {2}# (\S+)\s*$/.exec(header)?.[1] || header.trim();
}

/** Undo the wire added by startAtInitialState once the machines are extracted. */
function removeDummyReset(data: any): any {
    for (const module of Object.values(data.modules) as any[]) {
        const dummy = new Set<unknown>();
        for (const name of Object.keys(module.netnames || {})) { if (name.startsWith('fpgaedu_noreset_')) { module.netnames[name].bits.forEach((bit: unknown) => dummy.add(bit)); delete module.netnames[name]; } }
        for (const cell of Object.values(module.cells || {}) as any[]) { if (cell.type === '$fsm' && cell.connections.ARST?.some((bit: unknown) => dummy.has(bit))) { cell.connections.ARST = ['0']; } }
    }
    return data;
}

export async function analyze(project: HdlProject, tools: Tools, log: (s: string) => void, cancel?: Cancellation, workDirectory?: string): Promise<Analysis> {
    if(!project.includedFilePaths.length || !findProjectTop(declaredUnits(project),project.top)) { throw new Error('Selecciona una entidad/módulo Top de Sources antes de analizar RTL.'); }
    const directory = workDirectory || job(project, 'analysis');
    const intermediate = path.join(directory, 'fsm.json');
    const originalPath = path.join(directory, 'before-fsm.json');
    const netlistPath = path.join(directory, 'netlist.json');
    const diagramPath = path.join(directory, 'diagram.json');
    let rtlil = path.join(directory, 'fsm.il');
    const undetected = path.join(directory, 'before-fsm.il');
    let converted: { file: string; text: string } | undefined;
    // Views need original-source markers. The automatic board frontend may use a plugin that omits them.
    const viewProject = project.language === 'vhdl' && project.vhdlFrontend === 'auto' ? { ...project, vhdlFrontend: 'synth' as const } : project;
    const command = await prepareYosysCommand(viewProject, tools.yosys, top => [
        ...primitiveLibraries(project.board, tools.yosys, tools.env), `hierarchy -check -top ${top}`, 'proc', 'opt -nodffe -nosdff', `write_json ${q(originalPath)}`, `write_rtlil ${q(undetected)}`, 'fsm_detect', 'fsm_extract', 'fsm_opt',
        `write_rtlil ${q(rtlil)}`, `write_json ${q(intermediate)}`, 'opt_clean', `write_json ${q(diagramPath)}`, 'fsm_map', 'opt_clean', `write_json ${q(netlistPath)}`
    ], { ghdl: tools.ghdl, env: tools.env, log, cancel, onConverted: (file, text) => { converted = { file, text }; } });
    try { await execute(command.command[0], command.command.slice(1), project.basePath, tools.env, log, cancel); }
    finally { command.dispose(); }
    let before = JSON.parse(fs.readFileSync(intermediate, 'utf8'));
    const original = JSON.parse(fs.readFileSync(originalPath, 'utf8'));
    const netlist = JSON.parse(fs.readFileSync(netlistPath, 'utf8'));
    let diagram = JSON.parse(fs.readFileSync(diagramPath, 'utf8'));
    if (converted) {
        // Checked before detection: a machine Yosys does detect also loses a start state that nothing returns to.
        const candidates = initializedFsmCandidates(project, original);
        if (candidates.length) {
            const selection = path.join(directory, 'initialized-fsm.selection');
            const recovered = path.join(directory, 'initialized-fsm.json');
            const recoveredRtlil = path.join(directory, 'initialized-fsm.il');
            const script = path.join(directory, 'initialized-fsm.tcl');
            const resettable = path.join(directory, 'initialized-input.il');
            fs.writeFileSync(selection, candidates.join('\n') + '\n');
            fs.writeFileSync(script, asciiText([
                `yosys read_rtlil ${tq(resettable)}`, 'yosys select -clear',
                `yosys select -read ${tq(selection)}`, 'yosys setattr -set fsm_encoding {"auto"}',
                'yosys select -clear', 'yosys fsm_detect', 'yosys fsm_extract', 'yosys fsm_opt', 'yosys opt_clean',
                `yosys write_rtlil ${tq(recoveredRtlil)}`, `yosys write_json ${tq(recovered)}`
            ].join('\n') + '\n', [project.basePath]));
            try {
                log('FSM view: checking enumerated registers with an initial value.\n');
                fs.writeFileSync(resettable, startAtInitialState(fs.readFileSync(undetected, 'utf8'), candidates, original, original));
                await execute(tools.yosys, ['-c', script], directory, tools.env, log, cancel);
                fs.writeFileSync(recoveredRtlil, fs.readFileSync(recoveredRtlil, 'utf8').replace(/connect \\ARST (?:\S+ {2}# \\ARST )?\\fpgaedu_noreset_\d+/g, () => "connect \\ARST 1'0"));
                before = removeDummyReset(JSON.parse(fs.readFileSync(recovered, 'utf8')));
                diagram = removeDummyReset(JSON.parse(fs.readFileSync(recovered, 'utf8')));
                rtlil = recoveredRtlil;
            } catch (error) {
                if (cancel?.cancelled) { throw error; }
                log(`FSM view: detection could not be extended. ${String(error)}\n`);
            }
        }
    }
    if (converted) { remapGhdlSources(project, before, converted); remapGhdlSources(project, original, converted); remapGhdlSources(project, netlist, converted); remapGhdlSources(project, diagram, converted); }
    const fsms: Fsm[] = [];
    const exportCommands: string[] = [`yosys read_rtlil ${tq(rtlil)}`];
    const exported: { file: string; module: string; cell: string }[] = [];
    for (const [name, module] of Object.entries(before.modules) as [string, any][]) {
        for (const [cell, data] of Object.entries(module.cells) as [string, any][]) {
            if (data.type !== '$fsm') { continue; }
            if (exported.length >= 32) { throw new Error('Mas de 32 FSM. Reduce el proyecto para esta vista.'); }
            // Selection files contain exact object names, avoiding glob patterns and OS-invalid filenames.
            const index = exported.length;
            const selection = path.join(directory, `fsm_${index}.selection`);
            const file = path.join(directory, `fsm_${index}.kiss2`);
            fs.writeFileSync(selection, name + '/' + cell + '\n');
            exportCommands.push('yosys select -clear', `yosys select -read ${tq(selection)}`, 'yosys select -assert-count 1 %', `yosys fsm_export -origenc -o ${tq(file)}`);
            exported.push({ file, module: name, cell });
        }
    }
    if (exported.length) {
        // fsm_export aborts on a machine without reset (STATE_RST = -1): export from a copy that points at state 0.
        const withoutReset = new Set<string>();
        const patched = fs.readFileSync(rtlil, 'utf8').replace(/(\n *cell \$fsm (.+)\n(?: *parameter .*\n)*? *parameter \\STATE_RST )32'1{32}/g, (_, head: string, cell: string) => { withoutReset.add(rtlilCellName(cell)); return head + "32'" + '0'.repeat(32); });
        if (withoutReset.size) {
            const copy = path.join(directory, 'export.il');
            fs.writeFileSync(copy, patched);
            exportCommands[0] = `yosys read_rtlil ${tq(copy)}`;
        }
        const script = path.join(directory, 'export.tcl');
        fs.writeFileSync(script, asciiText(exportCommands.join('\n'), [project.basePath]));
        // Some Yosys versions abort while exporting an FSM: keep the RTL views and skip the state diagrams.
        try { await execute(tools.yosys, ['-c', script], directory, tools.env, log, cancel); }
        catch (error) {
            if (cancel?.cancelled) { throw error; }
            log(`FSM view: could not export. ${String(error).slice(0, 300)}\n`);
            exported.length = 0;
        }
        for (const item of exported) {
            const machine = parseKiss(fs.readFileSync(item.file, 'utf8'), item.module, item.cell);
            if (withoutReset.has(item.cell)) {
                // Without reset the machine starts at the initial value of its register, when the source declares one.
                const signal = String(before.modules[item.module].cells[item.cell].parameters?.NAME || '').replace(/^\\/, '');
                const initial = initialValue(original.modules[item.module], signal);
                machine.reset = machine.states.includes(initial) ? initial : undefined;
            }
            fsms.push(enrichFsm(project, machine, before.modules[item.module], converted, original.modules[item.module]));
        }
        for (const fsm of fsms) { log(`FSM ${fsm.module}: ${Object.values(fsm.stateInfo || {}).filter(state => state.source).length}/${fsm.states.length} states and ${fsm.transitions.filter(transition => transition.sources?.length).length}/${fsm.transitions.length} transitions with a source reference.\n`); }
        for (const fsm of fsms) { fsm.layout = await layoutFsm(fsm); }
    }
    const units = declaredUnits(project);
    const modules = (Object.entries(netlist.modules) as [string, any][]).filter(([, m]) => !m.attributes?.blackbox && !m.attributes?.whitebox).map(([name, module]) => ({
        name, label: findDeclaredUnit(units, name, module.attributes)?.name || name, ports: (Object.entries(module.ports || {}) as [string, any][]).map(([port, data]) => ({ name: port, direction: data.direction, width: data.bits.length })), cells: Object.keys(module.cells || {}).length, gateView: false
    }));
    const top = (Object.entries(netlist.modules) as [string, any][]).find(([, m]) => /1$/.test(String(m.attributes?.top)))?.[0] || project.top || modules[0].name;
    const result = { directory, top, modules, fsms, netlist, diagramNetlist: diagram };
    for (const module of modules) { module.gateView = hasGateView(result, module.name); }
    fs.writeFileSync(path.join(directory, 'analysis.json'), JSON.stringify({ ...result, netlist: undefined, diagramNetlist: undefined }, null, 2));
    fs.writeFileSync(path.join(directory, 'informe.md'), report(project, result));
    return result;
}

/**
 * Yosys leaves an unconnected pin with no bits, and netlistsvg takes every pin without bits for the same net:
 * it would wire unused outputs together. Each one gets a net of its own, so it is drawn loose.
 */
function separateLoosePins(module: any): void {
    // Above the real nets and the ones withoutDontCares hands out.
    let free = 2_000_000;
    for (const cell of Object.values(module.cells || {}) as any[]) {
        for (const [pin, bits] of Object.entries(cell.connections || {}) as [string, unknown[]][]) { if (!bits.length) { cell.connections[pin] = [free++]; } }
    }
}

export async function schematic(analysis: Analysis, module: string, view: RtlView = 'logic'): Promise<string> {
    if (!analysis.modules.some(item => item.name === module)) { throw new Error('Modulo desconocido.'); }
    const projection = schematicModule(analysis, module, view);
    const selected = JSON.parse(JSON.stringify(projection));
    // ELK treats instances as black boxes; each module is separately navigable.
    const netlist = { modules: { [module]: selected } };
    // netlistsvg only wires inputs and outputs: draw bidirectional ports and pins on the output side, then mark them.
    const bidirectional = Object.keys(selected.ports || {}).filter(name => selected.ports[name].direction === 'inout');
    for (const name of bidirectional) { selected.ports[name].direction = 'output'; }
    for (const cell of Object.values(selected.cells || {}) as any[]) {
        for (const [pin, direction] of Object.entries(cell.port_directions || {})) { if (direction === 'inout') { cell.port_directions[pin] = 'output'; } }
    }
    separateLoosePins(selected);
    if (Object.keys(selected.cells || {}).length > 1500) { throw new Error('Esquematico con mas de 1500 celdas: selecciona un modulo menor.'); }
    for (const [name, value] of Object.entries(selected.cells || {}) as [string, any][]) {
        const index = analysis.fsms?.findIndex(item => item.module === module && item.cell === name);
        if (value.fpgaeduView?.kind === 'block') {
            value.type = value.fpgaeduView.label;
            value.attributes = { ...value.attributes, instanceLabel: (value.fpgaeduView.block === 'register' ? 'registro' : 'lógica') + ' · abrir' };
        } else if (view === 'blocks' && value.type === '$fsm' && index !== undefined && index >= 0) {
            value.type = 'FSM ' + (/\\([^$\\]+)\$/.exec(name)?.[1] || ''); value.attributes = { ...value.attributes, instanceLabel: analysis.fsms[index].states.length + ' estados · abrir' };
        } else if (view === 'blocks' && /^\$memrd/.test(value.type)) {
            value.type = 'memoria';
        } else if (value.type === '$fsm' && index !== undefined && index >= 0) { value.type = 'FSM'; value.attributes = { ...value.attributes, instanceLabel: analysis.fsms[index].states.length + ' estados · abrir' }; }
        else if (analysis.modules.some(item => item.name === value.type)) { const child = analysis.modules.find(item => item.name === value.type)!; value.attributes = { ...value.attributes, instanceLabel: name }; value.type = child.label || child.name; }
    }
    const baseSkin = fs.readFileSync(path.join(__dirname, '../../resources/hdl/classic.svg'), 'utf8');
    const skin = view === 'compact' ? compactSkin(baseSkin, selected) : baseSkin;
    const rendering = schematicRendering.then(() => renderSvg(skin, netlist));
    schematicRendering = rendering.catch(() => undefined);
    const rendered: string = await rendering;
    const svg = rendered.replace('<svg ', '<svg class="rtl-classic" ').replace(/<g s:type="([^"]+)"/g, (tag, type: string) => {
        const kind = type === 'split' || type === 'join' ? 'bus' : type === 'generic' ? 'module' : /dff|latch/.test(type) ? 'register' : /inputExt|outputExt/.test(type) ? 'port' : type === 'constant' ? 'constant' : /and|or|not|mux|add|sub|eq|lt|le|ge|gt/.test(type) ? 'logic' : 'module';
        return `${tag} data-kind="${kind}"`;
    });
    const onml = require('onml'), tree = onml.parse(svg);
    onml.traverse(tree, { enter(node: any) {
        if (node.name !== 'g' || typeof node.attr.id !== 'string' || !node.attr.id.startsWith('cell_')) { return; }
        const name = node.attr.id.slice(5), source = projection.cells?.[name];
        if (!source && bidirectional.includes(name)) {
            node.attr['data-direction'] = 'inout';
            onml.traverse(node.full, { enter(child: any) { if (child.name === 'path') { child.attr.d = 'M0,10 L10,0 L20,0 L30,10 L20,20 L10,20 Z'; } } });
        }
        if (!source) { return; }
        if (source.type === '$fsm') { node.attr['data-kind'] = 'fsm'; }
        else if (source.fpgaeduView?.kind === 'block') { node.attr['data-kind'] = source.fpgaeduView.block === 'register' ? 'register' : 'module'; }
        else if (source.fpgaeduView) { node.attr['data-kind'] = 'logic'; }
        else if (analysis.modules.some(item => item.name === source.type)) { node.attr['data-kind'] = 'instance'; }
    } });
    addBusMarks(tree, projection.ports || {}, onml.traverse);
    annotateRtlNets(tree, projection, onml.traverse);
    // onml writes attribute values as they are: a "<" (signal flow to a comparator) would make the exported SVG invalid.
    onml.traverse(tree, { enter(node: any) {
        for (const [key, value] of Object.entries(node.attr || {})) { if (typeof value === 'string' && value.includes('<')) { node.attr[key] = value.replace(/</g, '&lt;'); } }
    } });
    const result: string = onml.stringify(tree);
    fs.writeFileSync(path.join(analysis.directory, 'schematic.svg'), result);
    return result;
}

export async function simulate(project: HdlProject, tools: Tools, log: (s: string) => void, cancel?: Cancellation, workDirectory?: string): Promise<{ trace: Trace; directory: string; output: string; waveFile: string; viewFile: string; format: string }> {
    const directory = workDirectory || job(project, 'simulation');
    if (!Array.isArray(project.testBenches) || !project.testBenches.length) { throw new Error('Configura testBenches y simulation.top.'); }
    if(!project.simulation.top) { throw new Error('Selecciona el Top del testbench antes de simular.'); }
    const duration = simulationTime(project.simulation.stopTime);
    if (!duration) { throw new Error('La duración del testbench debe ser positiva e incluir su unidad.'); }
    const file = path.join(directory, 'wave.vcd');
    const sources = [...project.includedFilePaths, ...project.testBenches];
    let output = '';
    if (project.language === 'vhdl') {
        const options = project.ghdlOptions || ['--std=08'];
        await execute(tools.ghdl, ['-a', ...options, ...sources], directory, tools.env, log, cancel);
        await execute(tools.ghdl, ['-e', ...options, project.simulation.top], directory, tools.env, log, cancel);
        const result = await execute(tools.ghdl, ['-r', ...options, project.simulation.top, '--assert-level=error', `--stop-time=${duration.argument}`, `--vcd=${file}`, `--wave=${path.join(directory, 'wave.ghw')}`], directory, tools.env, log, cancel);
        output = result.stdout + result.stderr;
    } else {
        // A top-level timeout module bounds Icarus simulations even when a TB forgets $finish.
        const timeout = path.join(directory, 'simulation_timeout.v');
        fs.writeFileSync(timeout, `\`timescale 1fs/1fs\nmodule fpgaedu_simulation_timeout; initial begin #(64'd${duration.femtoseconds}); $display("FPGAeduDesign: stop-time alcanzado"); $finish; end endmodule\n`);
        const binary = path.join(directory, 'simulation.vvp');
        await execute(tools.iverilog, [project.language === 'systemverilog' ? '-g2012' : '-g2005', '-s', project.simulation.top, '-s', 'fpgaedu_simulation_timeout', '-o', binary, ...[...new Set([project.basePath, ...sources.map(file => path.dirname(file))])].flatMap(directory => ['-I', directory]), ...sources, timeout], directory, tools.env, log, cancel);
        const result = await execute(tools.vvp, [binary], directory, tools.env, log, cancel);
        output = result.stdout + result.stderr;
    }
    if (!fs.existsSync(file)) { throw new Error('No se genero wave.vcd. En Verilog/SystemVerilog usa $dumpfile("wave.vcd") y $dumpvars.'); }
    const prefixOnly = fs.statSync(file).size > vcdPreviewBytes;
    let contents: string;
    if (prefixOnly) {
        const handle = await fs.promises.open(file, 'r');
        try {
            const { buffer, bytesRead } = await handle.read(Buffer.allocUnsafe(vcdPreviewBytes), 0, vcdPreviewBytes, 0);
            contents = buffer.toString('utf8', 0, bytesRead);
        } finally { await handle.close(); }
    } else { contents = await fs.promises.readFile(file, 'utf8'); }
    const trace = applyWaveformStates(project, parseVcd(contents, project.language === 'vhdl', prefixOnly));
    fs.writeFileSync(path.join(directory, 'simulation.log'), output);
    return { trace, directory, output, waveFile: path.join(directory, project.language === 'vhdl' ? 'wave.ghw' : 'wave.vcd'), viewFile: file, format: project.language === 'vhdl' ? 'GHW' : 'VCD' };
}

export function report(project: HdlProject, result: Analysis): string {
    return `# ${project.name}\n\nLenguaje: ${project.language}. Placa: ${project.board}. Top: ${result.top}.\n\nEste informe se genera de la netlist elaborada por Yosys.\n\n` + result.modules.map(module => `## ${module.name}\n\n${module.cells} celdas.\n\n| Puerto | Direccion | Bits |\n|---|---|---|\n` + module.ports.map(port => `| ${port.name} | ${port.direction} | ${port.width} |`).join('\n')).join('\n\n') + `\n\nFSM extraidas: ${result.fsms.length}. Las codificaciones provienen de Yosys. La vista muestra nombres y posiciones originales únicamente cuando se pueden verificar en la netlist o en los marcadores de origen de GHDL.\n`;
}

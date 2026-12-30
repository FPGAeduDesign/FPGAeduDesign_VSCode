import * as fs from 'fs';
import * as path from 'path';
import type { HdlProject } from './model';
import type { Analysis } from './engine';
import { CELL_TYPE_LABELS } from './cell-labels';
export { CELL_TYPE_LABELS };
import { declaredUnits, findDeclaredUnit, locationAt, sourceMask, DeclaredUnit } from './source-index';
import { interfaceCell, schematicModule, RtlView } from './schematic-view';

export interface SourceLocation { file: string; line: number; column: number; endLine: number; endColumn: number; }

/** Resolve source markers only within declared project files, caching each file per lookup. */
export function createSourceLookup(project: HdlProject, platform: NodeJS.Platform = process.platform): (attribute: unknown) => SourceLocation[] {
    // Canonical key → the path the project declares: a tool may report the same file through an alias.
    const allowed = new Map<string, string>();
    const documents = new Map<string, string[] | undefined>();
    // Windows tools may write c:\…, C:/… or /c/… for the same file VS Code calls c:\…: compare canonical keys.
    const canonical = (file: string) => { let real = file; try { real = (fs.realpathSync.native || fs.realpathSync)(file); } catch { /* keep the path */ } return platform === 'win32' ? path.resolve(real).toLowerCase() : real; };
    for (const file of project.includedFilePaths) {
        if (fs.existsSync(file)) { allowed.set(canonical(file), path.resolve(file)); }
    }
    return attribute => {
        if (typeof attribute !== 'string') { return []; }
        const positions = new Map<string, SourceLocation>();
        for (const part of attribute.split('|')) {
            const match = part.match(/^(.+):(\d+)[.:](\d+)(?:-(\d+)[.:](\d+))?$/) || part.match(/^(.+):(\d+)$/);
            if (!match) { continue; }
            const written = platform === 'win32' ? match[1].replace(/^\/([a-zA-Z])\//, '$1:/') : match[1];
            const seen = path.resolve(project.basePath, written);
            const file = fs.existsSync(seen) ? allowed.get(canonical(seen)) || seen : seen;
            if (!documents.has(file)) {
                documents.set(file, fs.existsSync(file) && allowed.has(canonical(file)) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : undefined);
            }
            const lines = documents.get(file);
            if (!lines) { continue; }
            const [line, column, endLine, endColumn] = [match[2], match[3] || '1', match[4] || match[2], match[5] || '1'].map(value => Number(value) - 1);
            if ([line, column, endLine, endColumn].some(value => !Number.isSafeInteger(value) || value < 0) || line > endLine || endLine >= lines.length) { continue; }
            const key = JSON.stringify([file, line, endLine]), previous = positions.get(key);
            const selectionEnd = match[5] ? endColumn : lines[endLine].length;
            positions.set(key, {
                file, line, column: Math.min(column, previous?.column ?? column), endLine,
                endColumn: Math.max(selectionEnd, previous?.endColumn ?? selectionEnd)
            });
        }
        return [...positions.values()];
    };
}

export function sourceLocation(project: HdlProject, attribute: unknown): SourceLocation | undefined {
    return typeof attribute === 'string' && attribute ? createSourceLookup(project)(attribute)[0] : undefined;
}

export function moduleSource(project: HdlProject, module: string, analysis?: Analysis): SourceLocation | undefined {
    const direct = sourceLocation(project, analysis?.netlist.modules[module]?.attributes?.src);
    if (direct) { return direct; }
    return findDeclaredUnit(declaredUnits(project), module, analysis?.netlist.modules[module]?.attributes)?.source;
}

export interface CellReference { location?: SourceLocation; kind: 'exact' | 'declaration' | 'related' | 'module' | 'none'; alternatives?: SourceLocation[]; }
/** Resolve verified compiler positions first. A declaration is deliberately distinguished from an expression. */
export function cellReference(project: HdlProject, analysis: Analysis, module: string, name: string, view: RtlView = 'logic', units = declaredUnits(project)): CellReference {
    return referenceFor(project, analysis, module, name, view, units, schematicModule(analysis, module, view), createSourceLookup(project));
}

/** Resolve a wire to its input declaration or verified drivers, preserving per-bit origins. */
export function netReference(project: HdlProject, analysis: Analysis, module: string, bits: number[], view: RtlView = 'logic', hints: string[] = []): CellReference {
    const selected = schematicModule(analysis, module, view);
    if (!selected) { return { kind:'none' }; }
    const units = declaredUnits(project), lookup = createSourceLookup(project), wanted = new Set(bits);
    const overlaps = (values: unknown[]) => values?.some(bit => typeof bit === 'number' && wanted.has(bit));
    const reference = (name: string) => referenceFor(project, analysis, module, name, view, units, selected, lookup);
    const collect = (references: CellReference[]): CellReference => {
        const locations = new Map<string, SourceLocation>();
        const usable = references.filter(ref => ref.kind !== 'module' && ref.kind !== 'none' && ref.location);
        for (const ref of usable) {
            for (const location of ref.alternatives || [ref.location!]) {
                const key = JSON.stringify([location.file, location.line, location.endLine]), old = locations.get(key);
                locations.set(key, { ...location, column:Math.min(location.column, old?.column ?? location.column), endColumn:Math.max(location.endColumn, old?.endColumn ?? location.endColumn) });
            }
        }
        const alternatives = [...locations.values()];
        return { kind:usable[0]?.kind || 'none', location:alternatives[0], alternatives:alternatives.length > 1 ? alternatives : undefined };
    };
    const ports = Object.entries<any>(selected.ports || {});
    let found = collect(ports.filter(([,port]) => port.direction === 'input' && overlaps(port.bits)).map(([name]) => reference(name)));
    if (found.location) { return found; }
    const drivers = Object.entries<any>(selected.cells || {}).filter(([,cell]) => Object.entries<unknown[]>(cell.connections || {})
        .some(([pin, values]) => ['output','inout'].includes(cell.port_directions?.[pin]) && overlaps(values)));
    found = collect(drivers.map(([name, cell]) => {
        const ref = reference(name);
        // A wire from an instance opens at that instance's port association (lit => lit, .lit(lit)), not at its first line.
        const pin = analysis.modules.some(item => item.name === cell.type) ? Object.entries<unknown[]>(cell.connections || {}).find(([key, values]) => ['output', 'inout'].includes(cell.port_directions?.[key]) && overlaps(values))?.[0] : undefined;
        const association = pin && ref.location ? associationIn(ref.location, pin, project.language === 'vhdl') : undefined;
        return association ? { ...ref, location: association, alternatives: [association, ref.location!] } : ref;
    }).filter(ref => ref.kind === 'exact' || ref.kind === 'declaration'));
    if (found.location) { return found; }
    found = collect(Object.values<any>(selected.netnames || {}).filter(net => overlaps(net.bits)).flatMap(net => lookup(net.attributes?.src).map(location => ({ kind:'declaration' as const, location }))));
    if (found.location) { return found; }
    found = collect(ports.filter(([,port]) => overlaps(port.bits)).map(([name]) => reference(name)));
    if (found.location) { return found; }
    // The SVG engine gives literal constants synthetic numeric IDs. Their endpoint identifies the value.
    return collect(hints.filter(name => /^[01xz]+$/i.test(name)).map(reference));
}

function referenceFor(project: HdlProject, analysis: Analysis, module: string, name: string, view: RtlView, units: DeclaredUnit[], selected: any, lookup: ReturnType<typeof createSourceLookup>): CellReference {
    const mapped = analysis.netlist.modules[module], cell = selected?.cells?.[name] || mapped?.cells?.[name];
    const unit = findDeclaredUnit(units, module, mapped?.attributes);
    const port = unit?.ports.find(item => project.language === 'vhdl' ? item.name.toLowerCase() === name.toLowerCase() : item.name === name);
    if (port && (selected?.ports?.[name] || view === 'interface')) { return { location: port.source, kind: 'declaration' }; }
    if (name === interfaceCell && view === 'interface') { return { location: unit?.source || moduleSource(project, module, analysis), kind: 'declaration' }; }
    if (cell?.type === '$fsm') { const machine = analysis.fsms?.find(fsm => fsm.module === module && fsm.cell === name); if (machine?.source) { return { location: machine.source, kind: 'declaration' }; } }
    const direct = lookup(cell?.attributes?.src);
    if (direct.length && REGISTER_TYPES.test(cell?.type || '')) {
        // A register's src is its clocked process ("if rising_edge(clk)"): show where its signal is assigned instead.
        // Newer Yosys also lists the initialised declaration: the process is the longest of the origins.
        const block = direct.reduce((longest, item) => item.endLine - item.line > longest.endLine - longest.line ? item : longest);
        const signal = drivenSignal(selected || mapped, cell), assignment = signal ? assignmentIn(block, signal, project.language === 'vhdl') : undefined;
        if (assignment) { return { location: assignment, kind: 'exact', alternatives: [assignment, block] }; }
    }
    if (direct.length) { return { location: direct[0], kind: 'exact', alternatives: direct.length > 1 ? direct : undefined }; }
    if (cell && analysis.modules.some(item => item.name === cell.type) && unit) {
        const text = fs.readFileSync(unit.source.file, 'utf8'), mask = sourceMask(text, project.language === 'vhdl'), escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = project.language === 'vhdl' ? new RegExp('(?:^|\\n)\\s*(' + escaped + ')\\s*:\\s*(?:entity\\s+)?', 'gi') : new RegExp('\\b' + escaped + '\\s*(?:#\\s*\\([^;]*?\\)\\s*)?\\(', 'g');
        const matches = [...mask.matchAll(pattern)];
        if (matches.length === 1) { return { location: locationAt(unit.source.file, text, matches[0].index! + matches[0][0].indexOf(matches[0][1] || name)), kind: 'exact' }; }
    }
    if (!cell && /^[01xz]+$/i.test(name)) {
        const locations = new Map<string, SourceLocation>();
        for (const consumer of Object.values(selected?.cells || {}) as any[]) {
            const matches = Object.entries(consumer.connections || {}).some(([portName, bits]: [string, any]) => consumer.port_directions?.[portName] !== 'output' && Array.isArray(bits) && bits.every(bit => typeof bit === 'string') && [...bits].reverse().join('').toLowerCase() === name.toLowerCase());
            for (const location of matches ? lookup(consumer.attributes?.src) : []) { locations.set(JSON.stringify(location), location); }
        }
        const alternatives = [...locations.values()];
        if (alternatives.length) { return { location: alternatives[0], alternatives: alternatives.length > 1 ? alternatives : undefined, kind: 'related' }; }
    }
    const outputBits = new Set(Object.entries(cell?.connections || {}).filter(([portName]) => cell.port_directions?.[portName] === 'output').flatMap(([, bits]) => bits as unknown[]));
    for (const [netName, net] of Object.entries(selected?.netnames || {}) as [string, any][]) {
        if (net.hide_name !== 1 && !net.attributes?.fpgaedu_generated && !netName.startsWith('$') && net.bits?.some((bit: unknown) => outputBits.has(bit))) {
            const location = lookup(net.attributes?.src)[0];
            if (location) { return { location, kind: 'related' }; }
        }
    }
    const declaration = lookup(selected?.netnames?.[name]?.attributes?.src)[0];
    if (declaration) { return { location: declaration, kind: 'declaration' }; }
    // Synthesis-made logic (e.g. Yosys fsm_map) has no source marker: borrow it from the nearest connected cell
    // or named wire that has one, rather than falling back to the module declaration.
    const signal = cell && REGISTER_TYPES.test(cell.type || '') ? drivenSignal(selected || mapped, cell) : undefined;
    const assigned = signal && unit ? assignmentIn({ ...unit.source, endLine: Number.MAX_SAFE_INTEGER }, signal, project.language === 'vhdl', true) : undefined;
    if (assigned) { return { location: assigned, kind: 'related' }; }
    const nearby = cell ? nearestSource(selected, cell, lookup) : undefined;
    if (nearby) { return { location: nearby, kind: 'related' }; }
    const fallback = unit?.source || moduleSource(project, module, analysis);
    return { location: fallback, kind: fallback ? 'module' : 'none' };
}

/** Synthesis-made names (GHDL n52_o, Yosys $auto$…) say nothing to a student. */
export function isInternalNet(name: string): boolean {
    return name.startsWith('$') || /^n\d+(?:_[oq])?$/.test(name) || /^\\?\$/.test(name);
}

/** The source-named signal a cell drives, if any: "MUX → next_state", "Registro → count". */
function drivenSignal(module: any, cell: any): string | undefined {
    const outputs = Object.entries<string>(cell.port_directions || {}).filter(([, direction]) => direction === 'output').flatMap(([port]) => (cell.connections?.[port] || []) as unknown[]);
    const bits = new Set(outputs.filter(bit => typeof bit === 'number'));
    if (!bits.size) { return undefined; }
    let best: { name: string; overlap: number; port: boolean } | undefined;
    for (const [name, net] of Object.entries<any>(module?.netnames || {})) {
        if (net.hide_name || isInternalNet(name)) { continue; }
        const overlap = (net.bits as unknown[]).filter(bit => bits.has(bit)).length;
        // On a tie the design's own signal (count) beats the port it also feeds (lit).
        const port = Boolean(module?.ports?.[name]);
        if (overlap && (!best || overlap > best.overlap || (overlap === best.overlap && (best.port && !port || best.port === port && name.length < best.name.length)))) { best = { name, overlap, port }; }
    }
    return best?.name;
}

/** The line of an instance where `pin` is connected: "pin => net" (VHDL) or ".pin(net)" (Verilog). */
function associationIn(instance: SourceLocation, pin: string, vhdl: boolean): SourceLocation | undefined {
    let text: string; try { text = fs.readFileSync(instance.file, 'utf8'); } catch { return undefined; }
    const lines = text.split(/\r?\n/), escaped = pin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = vhdl ? new RegExp('\\b(' + escaped + ')\\s*=>\\s*[^,)]*', 'i') : new RegExp('\\.(' + escaped + ')\\s*\\([^)]*\\)');
    for (let line = instance.line; line < Math.min(lines.length, instance.line + 40); line++) {
        const code = lines[line].replace(vhdl ? /--.*$/ : /\/\/.*$/, ''), match = pattern.exec(code);
        if (match) { const column = match.index + (vhdl ? 0 : 1); return { file: instance.file, line, column, endLine: line, endColumn: match.index + match[0].length }; }
        if (line > instance.line && /;/.test(code)) { break; }
    }
    return undefined;
}

/** Breadth-first over shared wires (at most three hops) to the closest cell or named net with a source marker. */
function nearestSource(module: any, start: any, lookup: ReturnType<typeof createSourceLookup>): SourceLocation | undefined {
    const cells = Object.values<any>(module?.cells || {}), nets = Object.entries<any>(module?.netnames || {});
    const bitsOf = (cell: any) => new Set(Object.values<unknown[]>(cell.connections || {}).flat().filter(bit => typeof bit === 'number'));
    let frontier = [start]; const seen = new Set([start]);
    for (let hop = 0; hop < 3 && frontier.length; hop++) {
        const wires = new Set<unknown>(); for (const cell of frontier) { for (const bit of bitsOf(cell)) { wires.add(bit); } }
        // Cells first; never the module's ports, since clock and reset touch almost everything.
        const next = cells.filter(cell => !seen.has(cell) && [...bitsOf(cell)].some(bit => wires.has(bit)));
        for (const cell of next) { const location = lookup(cell.attributes?.src)[0]; if (location) { return location; } seen.add(cell); }
        for (const [netName, net] of nets) {
            if (net.hide_name === 1 || netName.startsWith('$') || module?.ports?.[netName] || !net.bits?.some((bit: unknown) => wires.has(bit))) { continue; }
            const location = lookup(net.attributes?.src)[0]; if (location) { return location; }
        }
        frontier = next;
    }
    return undefined;
}

const REGISTER_TYPES = /^\$(?:a|s|al)?dff|^\$sdffc?e|^\$dffsre?$/;

/** The first assignment to `signal` inside the clocked block that starts at `start` (VHDL process, Verilog always). */
function assignmentIn(start: SourceLocation, signal: string, vhdl: boolean, wholeUnit = false): SourceLocation | undefined {
    let text: string; try { text = fs.readFileSync(start.file, 'utf8'); } catch { return undefined; }
    const lines = text.split(/\r?\n/), escaped = signal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const assign = new RegExp('(^|[^\\w.])(' + escaped + ')\\s*(?:\\([^)]*\\)|\\[[^\\]]*\\])?\\s*' + (vhdl ? '<=' : '<?=(?!=)'), vhdl ? 'i' : '');
    const last = Math.min(lines.length - 1, wholeUnit ? lines.length - 1 : Math.max(start.endLine, start.line + 60));
    for (let line = start.line; line <= last; line++) {
        const code = lines[line].replace(vhdl ? /--.*$/ : /\/\/.*$/, '');
        if (line > start.line && (wholeUnit ? (vhdl ? /^\s*end\s+architecture\b/i : /^\s*endmodule\b/) : (vhdl ? /^\s*end\s+process\b/i : /^\s*(?:endmodule\b|always\b|assign\b)/)).test(code)) { break; }
        const match = assign.exec(code);
        if (match) { const column = match.index + match[1].length; return { file: start.file, line, column, endLine: line, endColumn: code.trimEnd().length }; }
    }
    return undefined;
}

export function describeCells(project: HdlProject, analysis: Analysis, module: string, view: RtlView = 'logic'): any[] {
    const selected = schematicModule(analysis, module, view), units = declaredUnits(project), lookup = createSourceLookup(project);
    const cells = Object.entries(selected?.cells || {}).map(([name, value]) => {
        const cell = value as any, child = analysis.modules.find(item => item.name === cell.type), fsmIndex = cell.type === '$fsm' ? analysis.fsms?.findIndex(item => item.module === module && item.cell === name) : -1;
        const reference = referenceFor(project, analysis, module, name, view, units, selected, lookup), title = child ? findDeclaredUnit(units, cell.type, analysis.netlist.modules[cell.type]?.attributes)?.name || cell.type : undefined;
        const simpleTypes = CELL_TYPE_LABELS;
        const gateLabel = cell.fpgaeduView?.label || simpleTypes[cell.type] || /^\$_(AND|OR|XOR|NOT|NAND|NOR|XNOR)_$/.exec(cell.type)?.[1] || cell.type;
        const drives = name.startsWith('$') ? drivenSignal(selected, cell) : undefined;
        const block = cell.fpgaeduView?.kind === 'block' ? cell.fpgaeduView : undefined;
        const label = block ? (block.block === 'register' ? 'Registro · ' : 'Lógica · ') + block.label : child ? name + ' · ' + title : fsmIndex !== undefined && fsmIndex >= 0 ? 'FSM · ' + analysis.fsms[fsmIndex].states.length + ' estados' : name.startsWith('$') ? gateLabel + (drives ? ' → ' + drives : '') : name + ' · ' + gateLabel;
        return { name, label, ...(block ? { blockView: 'block:' + block.id, blockName: block.label } : {}), type: cell.type, ports: Object.entries(cell.connections || {}).map(([port, bits]) => `${port} [${(bits as unknown[]).length}]`), source: !!reference.location && reference.kind !== 'module', sourceKind: reference.kind, sourceFallback: reference.kind === 'module', childModule: child?.name, entity: title, kind: child ? 'instance' : fsmIndex !== undefined && fsmIndex >= 0 ? 'fsm' : 'cell', fsmIndex: fsmIndex !== undefined && fsmIndex >= 0 ? fsmIndex : undefined };
    });
    const ports = Object.entries(selected?.ports || {}).filter(([name]) => !cells.some(cell => cell.name === name)).map(([name, port]: [string, any]) => { const reference = referenceFor(project, analysis, module, name, view, units, selected, lookup); return { name, label: name + ' · ' + port.direction, type: 'Puerto ' + port.direction, kind: 'port', ports: [`${port.bits.length} bit`], source: !!reference.location && reference.kind !== 'module', sourceKind: reference.kind, sourceFallback: reference.kind === 'module' }; });
    return [...cells, ...ports];
}

/**
 * The part of a line worth boxing: the given columns when they end well before the line does (Yosys gives exact
 * ranges); otherwise (GHDL points at the operator and runs to the end of the line) the operator with its two
 * neighbouring operands, such as phase = "01". Undefined when the location already covers the whole statement.
 */
export function focusColumns(line: string, start: number, end: number): [number, number] | undefined {
    const first = line.search(/\S/), last = line.trimEnd().length;
    if (start <= first || start >= last) { return undefined; }
    if (end > start && end < last - 2) { return [start, end]; }
    const operand = /^(?:[A-Za-z_][\w.]*(?:\([^()]*\))?|\d[\w.']*|'[^']*'|"[^"]*")/;
    const operator = /^(?:[<>=\/:+\-*&|!~^?]+|(?:and|or|xor|nand|nor|xnor|not|mod|rem)\b)/i;
    const rest = line.slice(start), symbol = operator.exec(rest);
    if (!symbol) { const token = operand.exec(rest); return token ? [start, start + token[0].length] : undefined; }
    let from = start, to = start + symbol[0].length;
    const before = /([A-Za-z_][\w.]*(?:\([^()]*\))?|\d[\w.']*|'[^']*'|"[^"]*")\s*$/.exec(line.slice(0, start));
    if (before) { from = before.index; }
    const after = /^\s*/.exec(line.slice(to))![0].length, next = operand.exec(line.slice(to + after));
    if (next) { to += after + next[0].length; }
    return [from, to];
}

/**
 * What lets a student follow a wire across levels: the bits on every pin of each submodule instance and on each
 * port of this module. The webview matches them against the selected route.
 */
export function hierarchyLinks(analysis: Analysis, module: string, view: RtlView = 'logic'): { instances: Record<string, { child: string; pins: Record<string, number[]> }>; ports: Record<string, number[]> } {
    const selected = schematicModule(analysis, module, view), instances: Record<string, { child: string; pins: Record<string, number[]> }> = {};
    const numbers = (values: unknown[]) => (values || []).filter((bit): bit is number => typeof bit === 'number');
    for (const [name, cell] of Object.entries<any>(selected?.cells || {})) {
        if (!analysis.modules.some(item => item.name === cell.type)) { continue; }
        instances[name] = { child: cell.type, pins: Object.fromEntries(Object.entries<unknown[]>(cell.connections || {}).map(([pin, bits]) => [pin, numbers(bits)])) };
    }
    const ports = Object.fromEntries(Object.entries<any>(selected?.ports || {}).map(([name, port]) => [name, numbers(port.bits)]));
    return { instances, ports };
}

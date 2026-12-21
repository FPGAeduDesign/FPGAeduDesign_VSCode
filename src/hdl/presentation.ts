import * as fs from 'fs';
import * as path from 'path';
import type { HdlProject } from './model';
import type { Analysis } from './engine';
import { declaredUnits, findDeclaredUnit, locationAt, sourceMask, DeclaredUnit } from './source-index';
import { interfaceCell, schematicModule, RtlView } from './schematic-view';

export interface SourceLocation { file: string; line: number; column: number; endLine: number; endColumn: number; }

/** Resolve source markers only within declared project files, caching each file per lookup. */
export function createSourceLookup(project: HdlProject): (attribute: unknown) => SourceLocation[] {
    const allowed = new Set<string>();
    const documents = new Map<string, string[] | undefined>();
    for (const file of project.includedFilePaths) {
        if (fs.existsSync(file)) { allowed.add(fs.realpathSync(file)); }
    }
    return attribute => {
        if (typeof attribute !== 'string') { return []; }
        const positions = new Map<string, SourceLocation>();
        for (const part of attribute.split('|')) {
            const match = part.match(/^(.+):(\d+)[.:](\d+)(?:-(\d+)[.:](\d+))?$/) || part.match(/^(.+):(\d+)$/);
            if (!match) { continue; }
            const file = path.resolve(project.basePath, match[1]);
            if (!documents.has(file)) {
                documents.set(file, fs.existsSync(file) && allowed.has(fs.realpathSync(file)) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : undefined);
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
    found = collect(drivers.map(([name]) => reference(name)).filter(ref => ref.kind === 'exact' || ref.kind === 'declaration'));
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
    const fallback = unit?.source || moduleSource(project, module, analysis);
    return { location: fallback, kind: fallback ? 'module' : 'none' };
}
export function describeCells(project: HdlProject, analysis: Analysis, module: string, view: RtlView = 'logic'): any[] {
    const selected = schematicModule(analysis, module, view), units = declaredUnits(project), lookup = createSourceLookup(project);
    const cells = Object.entries(selected?.cells || {}).map(([name, value]) => {
        const cell = value as any, child = analysis.modules.find(item => item.name === cell.type), fsmIndex = cell.type === '$fsm' ? analysis.fsms?.findIndex(item => item.module === module && item.cell === name) : -1;
        const reference = referenceFor(project, analysis, module, name, view, units, selected, lookup), title = child ? findDeclaredUnit(units, cell.type, analysis.netlist.modules[cell.type]?.attributes)?.name || cell.type : undefined;
        const simpleTypes: Record<string, string> = { $and: 'AND', $or: 'OR', $xor: 'XOR', $not: 'NOT', $nand: 'NAND', $nor: 'NOR', $xnor: 'XNOR', $add: 'Sumador', $sub: 'Restador', $eq: 'Comparador =', $ne: 'Comparador ≠', $mux: 'MUX', $pmux: 'MUX', $dff: 'Registro', $adff: 'Registro', $sdff: 'Registro' };
        const gateLabel = cell.fpgaeduView?.label || simpleTypes[cell.type] || /^\$_(AND|OR|XOR|NOT|NAND|NOR|XNOR)_$/.exec(cell.type)?.[1] || cell.type;
        const label = child ? name + ' · ' + title : fsmIndex !== undefined && fsmIndex >= 0 ? 'FSM · ' + analysis.fsms[fsmIndex].states.length + ' estados' : name.startsWith('$') ? gateLabel : name + ' · ' + gateLabel;
        return { name, label, type: cell.type, ports: Object.entries(cell.connections || {}).map(([port, bits]) => `${port} [${(bits as unknown[]).length}]`), source: !!reference.location && reference.kind !== 'module', sourceKind: reference.kind, sourceFallback: reference.kind === 'module', childModule: child?.name, entity: title, kind: child ? 'instance' : fsmIndex !== undefined && fsmIndex >= 0 ? 'fsm' : 'cell', fsmIndex: fsmIndex !== undefined && fsmIndex >= 0 ? fsmIndex : undefined };
    });
    const ports = Object.entries(selected?.ports || {}).filter(([name]) => !cells.some(cell => cell.name === name)).map(([name, port]: [string, any]) => { const reference = referenceFor(project, analysis, module, name, view, units, selected, lookup); return { name, label: name + ' · ' + port.direction, type: 'Puerto ' + port.direction, kind: 'port', ports: [`${port.bits.length} bit`], source: !!reference.location && reference.kind !== 'module', sourceKind: reference.kind, sourceFallback: reference.kind === 'module' }; });
    return [...cells, ...ports];
}

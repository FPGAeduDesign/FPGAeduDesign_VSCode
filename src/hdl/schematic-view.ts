import type { Analysis } from './engine';
import type { HdlProject } from './model';
import { declaredPortRange, declaredUnits, findDeclaredUnit } from './source-index';
import { busMark } from './rtl-buses';
import { compactModule } from './rtl-compact';
import { blockContents, blockModule } from './rtl-blocks';

export type RtlView = 'interface' | 'logic' | 'gates' | 'compact' | 'blocks' | `block:${string}`;
/** A circuit view asked by a webview; anything unknown is the architecture. */
export const circuitView = (view: unknown): RtlView => typeof view === 'string' && /^(?:gates|compact|blocks|block:.{1,200})$/.test(view) ? view as RtlView : 'logic';
export const interfaceCell = '__fpgaedu_interface__';
export function diagramNetlist(analysis: Analysis, module: string, view: RtlView = 'logic'): any {
    return view === 'gates' ? analysis.netlist : analysis.diagramNetlist || analysis.netlist;
}

/** Offer the mapped view only when the visible circuit differs from the architecture. */
export function hasGateView(analysis: Analysis, module: string): boolean {
    if (!analysis.diagramNetlist?.modules[module] || !analysis.netlist?.modules[module]) { return false; }
    const ordered = (value: Record<string, any> = {}) => Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
    const signature = (view: RtlView) => {
        const drawing = schematicModule(analysis, module, view);
        return JSON.stringify({
            ports: ordered(drawing.ports).map(([name, port]) => [name, port.direction, port.bits]),
            cells: ordered(drawing.cells).map(([name, cell]) => [name, cell.type, ordered(cell.parameters),
                ordered(cell.connections).map(([pin, bits]) => [pin, cell.port_directions?.[pin], bits])])
        });
    };
    return signature('logic') !== signature('gates');
}

const invertedGates = new Map([
    ['$and', '$nand'], ['$or', '$nor'], ['$xor', '$xnor'],
    ['$_AND_', '$_NAND_'], ['$_OR_', '$_NOR_'], ['$_XOR_', '$_XNOR_']
]);

/** Fold a private, scalar gate-to-inverter connection in the drawing only. */
export function schematicModule(analysis: Analysis, module: string, view: RtlView): any {
    const selected = diagramNetlist(analysis, module, view).modules[module];
    if (!selected || view === 'interface') { return selected; }
    const cells = Object.entries(selected.cells || {}) as [string, any][];
    const producers = new Map<number, [string, any][]>();
    const reads = new Map<number, number>();
    const exposed = new Set<number>();
    for (const port of Object.values(selected.ports || {}) as any[]) {
        for (const bit of port.bits) { exposed.add(bit); }
    }
    for (const [name, net] of Object.entries(selected.netnames || {}) as [string, any][]) {
        if (net.hide_name === 1 || net.attributes?.fpgaedu_generated || (net.hide_name === undefined && name.startsWith('$'))) { continue; }
        for (const bit of net.bits) { exposed.add(bit); }
    }
    for (const [name, cell] of cells) {
        for (const [pin, bits] of Object.entries(cell.connections || {}) as [string, any[]][]) {
            const direction = cell.port_directions?.[pin];
            for (const bit of bits) {
                if (typeof bit !== 'number') { continue; }
                if (direction !== 'output') { reads.set(bit, (reads.get(bit) || 0) + 1); }
                if (direction !== 'input') {
                    const drivers = producers.get(bit) || [];
                    drivers.push([name, cell]);
                    producers.set(bit, drivers);
                }
            }
        }
    }
    let projected: any;
    for (const [name, inverter] of cells) {
        if (!['$not', '$_NOT_', '$logic_not'].includes(inverter.type)) { continue; }
        const { A, Y } = inverter.connections || {};
        if (A?.length !== 1 || Y?.length !== 1 || typeof A[0] !== 'number' || exposed.has(A[0]) || reads.get(A[0]) !== 1) { continue; }
        const drivers = producers.get(A[0]);
        if (drivers?.length !== 1) { continue; }
        const [gateName, gate] = drivers[0], type = invertedGates.get(gate.type);
        if (!type || gate.connections.A?.length !== 1 || gate.connections.B?.length !== 1 || gate.connections.Y?.length !== 1 || gate.connections.Y[0] !== A[0]) { continue; }
        if (!projected) { projected = { ...selected, cells: { ...selected.cells } }; }
        const connections = { ...gate.connections };
        connections.Y = Y;
        delete projected.cells[gateName];
        projected.cells[name] = {
            ...gate, type,
            attributes: { ...inverter.attributes, src: [inverter.attributes?.src, gate.attributes?.src].filter(Boolean).join('|') },
            connections
        };
    }
    const result = withoutDontCares(projected || selected);
    if (view === 'compact') { return compactModule(result); }
    if (view === 'blocks') { return blockModule(result); }
    return view.startsWith('block:') ? blockContents(result, view.slice(6)) || result : result;
}
/**
 * A case without a default leaves inputs that are all "x". The drawing tool would take equal runs of them for one signal
 * and draw a wire from nowhere to nowhere, so each such input is left unconnected instead.
 */
function withoutDontCares(module: any): any {
    const dontCare = (cell: any, pin: string, bits: any[]) => cell.port_directions?.[pin] !== 'output' && bits.length > 1 && bits.every(bit => bit === 'x');
    const cells = Object.entries(module.cells || {}) as [string, any][];
    if (!cells.some(([, cell]) => Object.entries(cell.connections || {}).some(([pin, bits]) => dontCare(cell, pin, bits as any[])))) { return module; }
    // Far above the real nets: the drawing tool numbers its constants right after those.
    let free = 1_000_000;
    return { ...module, cells: Object.fromEntries(cells.map(([name, cell]) => [name, { ...cell, connections: Object.fromEntries(
        (Object.entries(cell.connections || {}) as [string, any[]][]).map(([pin, bits]) => [pin, dontCare(cell, pin, bits) ? bits.map(() => free++) : bits])) }])) };
}

export function interfacePreview(project: HdlProject, analysis?: Analysis, module = analysis?.top || project.top || 'top'): any {
    const compiled = analysis?.netlist.modules[module], unit = findDeclaredUnit(declaredUnits(project), module, compiled?.attributes);
    if (!compiled && !unit) { return undefined; }
    const ports: { name: string; direction: string; width?: number; type?: string }[] = compiled
        ? Object.entries(compiled.ports || {}).map(([name, value]: [string, any]) => ({ name, direction: value.direction, width: value.bits.length }))
        : unit!.ports.map(port => {
            const range = declaredPortRange(port.type, project.language);
            return { ...port, width: range ? Math.abs(range.left - range.right) + 1 : undefined };
        });
    const inputs = ports.filter(port => port.direction === 'input'), outputs = ports.filter(port => !inputs.includes(port));
    const title = unit?.name || module, titleWidth = title.length * 8 + 40, names = Math.max(7, ...ports.map(port => port.name.length)), boxWidth = Math.max(220, titleWidth, names * 14 + 70), boxHeight = Math.max(130, Math.max(inputs.length, outputs.length) * 34 + 58), left = Math.max(88, ...ports.map(port => Math.min(240, (port.type?.length || 0) * 6 + 24))), top = 64, width = boxWidth + 2 * left, height = boxHeight + top + 34;
    const escape = (value: unknown) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const label = (port: typeof ports[number]) => port.width ? port.width + ' bits' : port.type && !/^std_(?:u)?logic$|^bit$/i.test(port.type) ? port.type : '';
    const parts = [`<svg class="rtl-classic entity-interface" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`, `<g id="cell_${interfaceCell}" data-kind="instance"><rect x="${left}" y="${top}" width="${boxWidth}" height="${boxHeight}" rx="5" fill="var(--rtl-instance)" stroke="var(--rtl-instance-border)" stroke-width="2"/><text x="${left + boxWidth / 2}" y="30" text-anchor="middle" class="entity-title">${escape(title)}</text><text x="${left + boxWidth / 2}" y="${top + boxHeight - 15}" text-anchor="middle" class="interface-caption">${compiled ? 'Interfaz · doble clic para abrir' : 'Declaración · ' + (unit?.implementation ? 'arquitectura disponible' : 'sin arquitectura')}</text></g>`];
    for (const [list, right] of [[inputs, false], [outputs, true]] as [typeof ports, boolean][]) {
        list.forEach((port, index) => {
            const y = top + 30 + index * 34, x = right ? left + boxWidth : left, tip = right ? x + 30 : x - 30;
            const shape = port.direction === 'inout'
                ? `${tip},${y} ${tip + 11},${y - 10} ${tip + 19},${y - 10} ${tip + 30},${y} ${tip + 19},${y + 10} ${tip + 11},${y + 10}`
                : right ? `${tip},${y} ${tip + 15},${y - 10} ${tip + 30},${y - 10} ${tip + 30},${y + 10} ${tip + 15},${y + 10}` : `${tip},${y} ${tip - 15},${y - 10} ${tip - 30},${y - 10} ${tip - 30},${y + 10} ${tip - 15},${y + 10}`;
            const annotation = port.width && port.width > 1 ? require('onml').stringify(busMark((x + tip) / 2 - 3, y, port.width))
                : port.width === undefined && label(port) ? `<text x="${tip}" y="${y + 23}" text-anchor="${right ? 'start' : 'end'}" class="port-width">${escape(label(port))}</text>` : '';
            parts.push(`<g id="cell_${escape(port.name)}" data-kind="port" data-direction="${escape(port.direction)}"><path class="port-wire" d="M${x} ${y} H${tip}" fill="none" stroke="var(--rtl-wire)"/><polygon class="port-glyph" points="${shape}" fill="var(--rtl-port)" stroke="var(--rtl-wire)"/><text x="${x + (right ? -10 : 10)}" y="${y - 4}" text-anchor="${right ? 'end' : 'start'}">${escape(port.name)}</text>${annotation}<title>${escape(port.name + ' · ' + port.direction + ' · ' + (port.type || port.width + ' bit'))}</title></g>`);
        });
    }
    parts.push('</svg>');
    return { module, view: 'interface', svg: parts.join(''), cells: [{ name: interfaceCell, type: title, ports: ports.map(port => `${port.name} · ${port.direction} ${label(port)}`), source: Boolean(unit), sourceKind: 'declaration', childModule: compiled ? module : undefined, kind: 'instance', definitionOnly: !compiled, canAnalyze: Boolean(!compiled && unit?.implementation) }, ...ports.map(port => ({ name: port.name, type: 'Puerto ' + port.direction, kind: 'port', ports: [port.type || `${port.width} bit`], sourceKind: 'declaration', source: Boolean(unit?.ports.some(p => p.name.toLowerCase() === port.name.toLowerCase())) }))], hint: compiled ? 'Interfaz de ' + title + '. Doble clic en la caja para explorar su arquitectura.' : 'Vista de la declaración, sin elaborar. ' + (unit?.implementation ? 'Analiza RTL para abrir la lógica interna.' : 'Define una arquitectura para implementar esta entidad.') };
}

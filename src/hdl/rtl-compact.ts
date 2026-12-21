/* eslint-disable @typescript-eslint/naming-convention -- Yosys and SVG/XML require these exact external attribute names. */
import { createSignalNamer } from './rtl-names';
import { muxSelection, muxSymbol } from './rtl-mux';
type Bit = number | string;
type Cell = any;
interface Gate { family: string; inverted: boolean; }
interface Choice { port: string; when: { select: string; value: number }[]; }

const gateTypes: Record<string, Gate> = {};
for (const family of ['and', 'or', 'xor']) {
    for (const type of ['$' + family, '$logic_' + family, '$_' + family.toUpperCase() + '_']) {
        gateTypes[type] = { family, inverted:false };
    }
}
for (const [type, family] of [['nand','and'],['nor','or'],['xnor','xor']]) {
    gateTypes['$' + type] = gateTypes['$_' + type.toUpperCase() + '_'] = { family, inverted:true };
}
const same = (a: Bit[], b: Bit[]) => a?.length === b?.length && a?.every((bit, index) => bit === b[index]);
const associativeGate = (cell: Cell): Gate | undefined => {
    const width = cell?.connections?.Y?.length;
    if (!width || cell.connections.A?.length !== width || cell.connections.B?.length !== width) { return; }
    if (cell.type.startsWith('$logic_') && width !== 1) { return; }
    return gateTypes[cell.type];
};
const binaryMux = (cell: Cell): boolean => ['$mux','$_MUX_'].includes(cell?.type) && cell.connections?.S?.length === 1
    && cell.connections.Y?.length > 0 && cell.connections.A?.length === cell.connections.Y.length
    && cell.connections.B?.length === cell.connections.Y.length;

/** Build a drawing projection using private intermediate nets and explicit mux conditions. */
export function compactModule(module: any): any {
    const entries = Object.entries<Cell>(module.cells || {});
    const readers = new Map<number, { name: string; pin: string }[]>(), drivers = new Map<number, string[]>();
    const exposed = new Set<number>();
    for (const port of Object.values<any>(module.ports || {})) {
        for (const bit of port.bits) { exposed.add(bit); }
    }
    for (const [name, net] of Object.entries<any>(module.netnames || {})) {
        if (net.hide_name === 1 || net.attributes?.fpgaedu_generated || name.startsWith('$')) { continue; }
        for (const bit of net.bits) { exposed.add(bit); }
    }
    for (const [name, cell] of entries) {
        for (const [pin, bits] of Object.entries<Bit[]>(cell.connections || {})) {
            for (const bit of bits) {
                if (typeof bit !== 'number') { continue; }
                if (cell.port_directions?.[pin] !== 'output') {
                    const list = readers.get(bit) || [];
                    list.push({ name, pin }); readers.set(bit, list);
                }
                if (cell.port_directions?.[pin] !== 'input') {
                    const list = drivers.get(bit) || [];
                    list.push(name); drivers.set(bit, list);
                }
            }
        }
    }
    const privateDriver = (bits: Bit[], consumer: string): string | undefined => {
        const name = typeof bits[0] === 'number' ? drivers.get(bits[0])?.[0] : undefined;
        if (!name || !same(module.cells[name]?.connections?.Y, bits)) { return; }
        const valid = bits.every(bit => typeof bit === 'number' && !exposed.has(bit) && drivers.get(bit)?.length === 1
            && readers.get(bit)?.length === 1 && readers.get(bit)![0].name === consumer
            && ['A','B'].includes(readers.get(bit)![0].pin));
        return valid ? name : undefined;
    };
    const result = { ...module, cells:{ ...module.cells } };
    const isChild = ([name, cell]: [string, Cell]): boolean => {
        const output = cell.connections?.Y;
        if (!output || typeof output[0] !== 'number') { return false; }
        const parent = readers.get(output[0])?.[0]?.name;
        if (!parent || privateDriver(output, parent) !== name) { return false; }
        const gate = associativeGate(cell), outer = associativeGate(module.cells[parent]);
        return Boolean(gate && !gate.inverted && outer?.family === gate.family || binaryMux(cell) && binaryMux(module.cells[parent]));
    };
    // Start at outputs of each group. Remaining cells cover bounded groups and disconnected logic.
    const roots = entries.filter(entry => !isChild(entry));
    for (const [name, cell] of [...roots, ...entries.filter(isChild)]) {
        if (result.cells[name] !== cell) { continue; }
        const gate = associativeGate(cell);
        const members = new Set<string>([name]);
        const connections: Record<string, Bit[]> = {}, choices: Choice[] = [];
        if (gate) {
            const inputs: Bit[][] = [];
            const gather = (bits: Bit[], parent: string, ancestors: Set<string>): void => {
                const source = privateDriver(bits, parent), child = source && module.cells[source];
                const nested = associativeGate(child);
                if (source && nested?.family === gate.family && !nested.inverted && child.connections.Y.length === bits.length && !ancestors.has(source) && members.size < 31) {
                    members.add(source);
                    const branch = new Set(ancestors).add(source);
                    gather(child.connections.A, source, branch); gather(child.connections.B, source, branch);
                } else { inputs.push(bits); }
            };
            gather(cell.connections.A, name, members); gather(cell.connections.B, name, members);
            if (members.size === 1) { continue; }
            inputs.forEach((bits, index) => { connections['A' + index] = bits; });
        } else if (binaryMux(cell)) {
            const selectors = new Map<Bit, string>();
            const gather = (current: string, conditions: Choice['when'], ancestors: Set<string>): void => {
                const mux = module.cells[current], bit = mux.connections.S[0];
                let select = selectors.get(bit);
                if (!select) { select = 'S' + selectors.size; selectors.set(bit, select); connections[select] = [bit]; }
                for (const [pin, value] of [['A',0],['B',1]] as [string, number][]) {
                    const bits = mux.connections[pin], source = privateDriver(bits, current);
                    const when = [...conditions, { select, value }];
                    if (source && binaryMux(module.cells[source]) && !ancestors.has(source) && members.size < 7) {
                        members.add(source); gather(source, when, new Set(ancestors).add(source));
                    } else {
                        const port = 'A' + choices.length; connections[port] = bits; choices.push({ port, when });
                    }
                }
            };
            gather(name, [], members);
            if (members.size === 1) { continue; }
        } else if (cell.type === '$pmux' && cell.connections?.S?.length > 1 && cell.connections.S.length < 8) {
            const width = cell.connections.Y?.length, select = cell.connections.S as Bit[];
            if (!width || cell.connections.A?.length !== width || cell.connections.B?.length !== select.length * width) { continue; }
            connections.A0 = cell.connections.A;
            choices.push({ port:'A0', when:select.map((_, index) => ({ select:'S' + index, value:0 })) });
            select.forEach((bit, index) => {
                connections['S' + index] = [bit];
                const port = 'A' + (index + 1);
                connections[port] = cell.connections.B.slice(index * width, (index + 1) * width);
                choices.push({ port, when:[{ select:'S' + index, value:1 }] });
            });
        } else { continue; }
        connections.Y = cell.connections.Y;
        const sources = [...members].flatMap(member => (module.cells[member].attributes?.src || '').split('|')).filter(Boolean);
        const kind = gate ? gate.inverted ? ({ and:'nand', or:'nor', xor:'xnor' } as Record<string,string>)[gate.family] : gate.family : 'mux';
        const ports = Object.keys(connections).filter(pin => pin.startsWith('A'));
        result.cells[name] = {
            ...cell, type:'$fpgaedu_compact_' + kind + '_' + ports.length,
            parameters:{}, attributes:{ ...cell.attributes, src:[...new Set(sources)].join('|') },
            port_directions:Object.fromEntries(Object.keys(connections).map(pin => [pin,pin === 'Y' ? 'output' : 'input'])),
            connections, fpgaeduView:{ kind, members:[...members], choices, oneHot:cell.type === '$pmux', selection:kind === 'mux' ? muxSelection(choices, Object.keys(connections).filter(pin => pin.startsWith('S')), cell.type === '$pmux') : undefined, label:kind.toUpperCase() + ' · ' + ports.length + ' entradas' + (cell.type === '$pmux' ? ' · one-hot' : '') }
        };
        for (const member of members) { if (member !== name) { delete result.cells[member]; } }
    }
    return result;
}

/** Supply real multi-input pin anchors to ELK before computing wire routes. */
export function compactSkin(skin: string, module: any): string {
    const onml = require('onml'), tree = onml.parse(skin), types = new Set<string>(), nameOf = createSignalNamer(module);
    for (const cell of Object.values<Cell>(module.cells || {})) {
        const info = cell.fpgaeduView;
        if (!info) { continue; }
        // Mux conditions can differ even for equal input counts, so each mux gets its own template.
        const kind = info.kind, inputs = Object.keys(cell.connections).filter(pin => pin.startsWith('A'));
        if (kind === 'mux') { cell.type += '_' + types.size; }
        if (types.has(cell.type)) { continue; }
        types.add(cell.type);
        if (kind === 'mux') { tree.push(muxSymbol(cell, nameOf)); continue; }
        const height = (inputs.length - 1) * 10 + 15, mid = height / 2;
        const inverted = ['nand','nor','xnor'].includes(kind), xor = ['xor','xnor'].includes(kind);
        const or = ['or','nor','xor','xnor'].includes(kind);
        const bodyWidth = height * 1.2, inputX = xor ? 5 : 0, width = bodyWidth + inputX;
        const bend = bodyWidth * .3, output = width + (inverted ? 6 : 0);
        const symbol: any[] = ['g', { 's:type':'compact_' + kind, 's:width':output, 's:height':height }, ['s:alias', { val:cell.type }]];
        if (or) {
            const first = inputX + bodyWidth * 13 / 30, second = inputX + bodyWidth * .8;
            symbol.push(['path', { d:`M${inputX} 0C${first} 0 ${second} ${height * .16} ${width} ${mid}C${second} ${height * .84} ${first} ${height} ${inputX} ${height}Q${inputX + bend} ${mid} ${inputX} 0Z`, class:'$cell_id' }]);
            if (xor) { symbol.push(['path', { d:`M0 0Q${bend} ${mid} 0 ${height}`, class:'$cell_id gate-outline' }]); }
        } else {
            const front = bodyWidth / 2, control = (4 * width - front) / 3;
            symbol.push(['path', { d:'M0 0H' + front + 'C' + control + ' 0 ' + control + ' ' + height + ' ' + front + ' ' + height + 'H0Z', class:'$cell_id' }]);
        }
        if (inverted) { symbol.push(['circle', { cx:width + 3,cy:mid,r:3,class:'$cell_id gate-inversion' }]); }
        inputs.forEach((pin, index) => {
            const y = 7.5 + index * 10;
            const anchor = !or ? 0 : inputX + 2 * bend * (y / height) * (1 - y / height);
            symbol.push(['g', { 's:x':anchor,'s:y':y,'s:pid':pin }]);
        });
        symbol.push(['g', { 's:x':output,'s:y':mid,'s:pid':'Y' }]);
        tree.push(symbol);
    }
    return onml.stringify(tree);
}

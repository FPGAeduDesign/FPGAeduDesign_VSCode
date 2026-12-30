/* eslint-disable @typescript-eslint/naming-convention -- Yosys requires these exact external attribute names. */
/**
 * The «Bloques» view: each register with the logic that decides it becomes one box, and so does the logic of each
 * output. Registers, state machines, memories and submodules are the limits. A box opens to its own circuit.
 */
import { createSignalNamer } from './rtl-names';
type Bit = number | string;
interface Block { id: string; kind: 'register' | 'logic'; target: string; output: Bit[]; members: string[]; inputs: [string, Bit[]][]; }

const isRegister = (type: string) => /^\$_?(a?dffs?r?e?|sdffc?e?|aldffe?|dlatch|adlatch|sr)(_|$)/i.test(type);
const machineName = (name: string) => /\\([^$\\]+)\$/.exec(name)?.[1] || 'estado';
const isBoundary = (type: string) => isRegister(type) || type === '$fsm' || /^\$mem/.test(type) || !type.startsWith('$') || type.startsWith('$paramod');

function blocksOf(module: any): Block[] {
    const cells = Object.entries<any>(module.cells || {}), nameOf = createSignalNamer(module);
    const pins = (cell: any, output: boolean) => (Object.entries<Bit[]>(cell.connections || {}))
        .filter(([pin]) => (cell.port_directions?.[pin] === 'output') === output);
    // The signals a box may come from, each with its whole bus so the box receives one clean wire.
    const sources = new Map<number, [string, Bit[]]>(), comb = new Map<number, string>();
    const names = new Set<string>();
    const addSource = (wanted: string, bits: Bit[]) => {
        let name = wanted;
        for (let index = 2; names.has(name); index++) { name = wanted + ' ' + index; }   // Two machines may share a state name.
        names.add(name);
        for (const bit of bits) { if (typeof bit === 'number') { sources.set(bit, [name, bits]); } } };
    for (const [name, port] of Object.entries<any>(module.ports || {})) { if (port.direction !== 'output') { addSource(name, port.bits); } }
    for (const [name, cell] of cells) {
        for (const [pin, bits] of pins(cell, true)) {
            if (!isBoundary(cell.type)) { for (const bit of bits) { if (typeof bit === 'number') { comb.set(bit, name); } } continue; }
            const signal = cell.type === '$fsm' ? machineName(name) : nameOf(bits) || (name.startsWith('$') ? pin : name + '.' + pin);
            addSource(signal, bits);
        }
    }
    // «driven» bits are what a box must produce: an inout is also a source, but not of its own driver.
    const cone = (start: Bit[], driven: Bit[] = []) => {
        const members = new Set<string>(), inputs = new Map<string, Bit[]>(), pending = [...start];
        for (const bit of driven) {
            const driver = typeof bit === 'number' ? comb.get(bit) : undefined;
            if (!driver || members.has(driver)) { continue; }
            members.add(driver);
            for (const [, bits] of pins(module.cells[driver], false)) { pending.push(...bits); }
        }
        while (pending.length) {
            const bit = pending.pop()!;
            if (typeof bit !== 'number') { continue; }
            const driver = comb.get(bit), source = sources.get(bit);
            if (source) { inputs.set(source[0], source[1]); continue; }
            if (!driver || members.has(driver)) { continue; }
            members.add(driver);
            for (const [, bits] of pins(module.cells[driver], false)) { pending.push(...bits); }
        }
        return { members, inputs };
    };
    const blocks: Block[] = [], taken = new Set<number>(), ids = new Set<string>();
    const add = (kind: Block['kind'], target: string, output: Bit[], members: Set<string>, inputs: Map<string, Bit[]>) => {
        let id = target;
        for (let index = 2; ids.has(id); index++) { id = target + ' ' + index; }
        ids.add(id);
        for (const bit of output) { if (typeof bit === 'number') { taken.add(bit); } }
        blocks.push({ id, kind, target, output, members: [...members], inputs: [...inputs] });
    };
    for (const [name, cell] of cells) {
        if (!isRegister(cell.type)) { continue; }
        const output = pins(cell, true)[0]?.[1] || [];
        const { members, inputs } = cone(pins(cell, false).flatMap(([, bits]) => bits));
        for (const [signal, bits] of inputs) { if (bits === output || String(bits) === String(output)) { inputs.delete(signal); } }   // Its own value fed back stays inside the box.
        add('register', nameOf(output) || 'registro', output, members.add(name), inputs);
    }
    const combinational = (target: string, bits: Bit[]) => {
        const wanted = bits.filter(bit => typeof bit === 'number' && comb.has(bit) && !taken.has(bit));
        if (!wanted.length) { return; }
        const { members, inputs } = cone([], wanted);
        add('logic', target, wanted, members, inputs);
    };
    for (const [name, port] of Object.entries<any>(module.ports || {})) { if (port.direction !== 'input') { combinational(name, port.bits); } }
    for (const [name, cell] of cells) {
        if (!isBoundary(cell.type) || isRegister(cell.type) || /^\$meminit/.test(cell.type)) { continue; }
        for (const [pin, bits] of pins(cell, false)) { combinational(cell.type === '$fsm' ? 'cambios de ' + machineName(name) : pin, bits); }
    }
    return blocks;
}

const source = (module: any, members: string[]) => [...new Set(members.flatMap(name => String(module.cells[name].attributes?.src || '').split('|')).filter(Boolean))].join('|');

/** The module seen as boxes. */
export function blockModule(module: any): any {
    const blocks = blocksOf(module), hidden = new Set(blocks.flatMap(block => block.members));
    const cells = Object.fromEntries(Object.entries<any>(module.cells || {}).filter(([name, cell]) => isBoundary(cell.type) && !/^\$meminit/.test(cell.type) && !hidden.has(name)));
    // Logic nobody reads is left out: it is only part of the drawing inside some box.
    for (const block of blocks) {
        const connections: Record<string, Bit[]> = {}, directions: Record<string, string> = {};
        for (const [name, bits] of block.inputs) { connections[name] = bits; directions[name] = 'input'; }
        const out = connections[block.target] ? block.target + ' ' : block.target;
        connections[out] = block.output; directions[out] = 'output';
        cells['$block$' + block.id] = { type: '$fpgaedu_block', parameters: {}, port_directions: directions, connections,
            attributes: { src: source(module, block.members) },
            fpgaeduView: { kind: 'block', block: block.kind, id: block.id, label: block.target, members: block.members } };
    }
    return withoutClockWires(module, readable(module, cells));
}

/** A state machine with a pin per signal it reads, and no pins that only carry a fixed value. */
function readable(module: any, cells: Record<string, any>): Record<string, any> {
    const nameOf = createSignalNamer(module);
    const fixed = (bits: Bit[]) => bits.every(bit => typeof bit !== 'number');
    return Object.fromEntries(Object.entries(cells).map(([name, cell]) => {
        if (cell.type !== '$fsm' && !/^\$mem/.test(cell.type)) { return [name, cell]; }
        const connections: Record<string, Bit[]> = {}, directions: Record<string, string> = {};
        const connect = (pin: string, bits: Bit[], direction: string) => { connections[pin] = bits; directions[pin] = direction; };
        for (const [pin, bits] of Object.entries<Bit[]>(cell.connections)) {
            const direction = cell.port_directions[pin];
            if (direction !== 'output' && fixed(bits)) { continue; }
            if (cell.type !== '$fsm') { connect(pin, bits, direction); continue; }
            if (pin === 'CTRL_OUT') { connect(machineName(name), bits, direction); }
            else if (pin === 'CLK') { connect('clk', bits, direction); }
            else if (pin === 'ARST') { connect('reset', bits, direction); }
            else {
                // The inputs come mixed in one bus: separate what the boxes compute from the plain signals.
                const own = 'cambios de ' + machineName(name);
                for (const bit of bits) {
                    if (typeof bit !== 'number') { continue; }
                    const box = Object.values(cells).find(item => item.fpgaeduView && item.connections[item.fpgaeduView.label]?.includes(bit)
                        && item.port_directions[item.fpgaeduView.label] === 'output');
                    if (box) {
                        const label = box.fpgaeduView.label;
                        connect(label === own ? 'cambios' : label, box.connections[label], direction); continue;
                    }
                    // A bit decoded by the other machine is named after that machine.
                    const other = Object.entries(cells).find(([, item]) => item.type === '$fsm' && item.connections.CTRL_OUT?.includes(bit));
                    const signal = other ? machineName(other[0]) : nameOf([bit]) || pin;
                    connect(signal, [...(connections[signal] || []), bit], direction);
                }
            }
        }
        return [name, { ...cell, connections, port_directions: directions }];
    }));
}

/** The clock reaches every register: its pins stay, the long wires that cross the drawing do not. */
function withoutClockWires(module: any, cells: Record<string, any>): any {
    const clocks = new Set<Bit>();
    for (const cell of Object.values<any>(module.cells || {})) {
        if (isRegister(cell.type) || cell.type === '$fsm') {
            for (const pin of ['CLK', 'C']) { for (const bit of cell.connections[pin] || []) { if (typeof bit === 'number') { clocks.add(bit); } } }
        }
    }
    let free = 2_000_000;
    const used = new Set<Bit>();
    const loose = Object.fromEntries(Object.entries(cells).map(([name, cell]) => [name, { ...cell, connections: Object.fromEntries(
        Object.entries<Bit[]>(cell.connections).map(([pin, bits]) => {
            if (cell.port_directions[pin] !== 'output') {
                if (bits.length === 1 && clocks.has(bits[0])) { return [pin, [free++]]; }
                for (const bit of bits) { used.add(bit); }
            }
            return [pin, bits];
        })) }]));
    // A clock that is only a clock needs no port in this view either.
    const ports = Object.fromEntries(Object.entries<any>(module.ports || {}).filter(([, port]) => !(port.direction === 'input' && port.bits.length === 1 && clocks.has(port.bits[0]) && !used.has(port.bits[0]))));
    return { ...module, ports, cells: loose };
}

/** The circuit inside one box, with the signals it uses as its ports. */
export function blockContents(module: any, id: string): any {
    const block = blocksOf(module).find(item => item.id === id);
    if (!block) { return undefined; }
    const ports: Record<string, any> = {};
    for (const [name, bits] of block.inputs) { ports[name] = { direction: 'input', bits }; }
    ports[ports[block.target] ? block.target + ' ' : block.target] = { direction: 'output', bits: block.output };
    return { ...module, ports, cells: Object.fromEntries(block.members.map(name => [name, module.cells[name]])) };
}

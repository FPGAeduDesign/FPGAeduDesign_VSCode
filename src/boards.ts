import * as fs from 'fs';
import * as path from 'path';

/** A development board described by data: resources/boards/<id>/board.json and its photo. */
export interface BoardSignal { name: string; pin: string; silk: string; io?: string; drive?: string; pull?: 'DOWN' | 'UP'; aliases?: string[] }
export interface BoardText { es: string; en: string }
/** `zones`: [x, y, width, height] on the photo of each view, or a list of them when the parts are apart. `vectors`: port base name and its usual synonyms. */
export interface BoardPeripheral { id: string; name: BoardText; note?: BoardText; zones?: Record<string, number[] | number[][]>; vectors?: Record<string, string[]>; signals: BoardSignal[] }
export interface BoardView { id: string; name: BoardText; image: string; size: number[] }
export interface BoardDefinition {
    id: string; label: string; version: string; family: 'gowin'; device: string; chipdb: string; frequency: number;
    /** How openFPGALoader reaches it: one of its board profiles, or only the cable when the board has its own programmer. */
    programmer?: string; cable?: string; views: BoardView[];
    /** Configuration pins that only work as user I/O when the tools are told so. */
    dualPurpose?: { option: string; nextpnr?: boolean; pins: number[] }[];
    /** Pull given to the board pins a design leaves unused (the tools would pull them up), and the pins left alone. */
    unusedPins?: { pull: 'DOWN' | 'UP'; except: number[];
        /** Held at 0 (open drain, so they never source current): something on the board holds their line up
         *  and would light the LED on it. Gowin's "open drain driving ground" for unused pins does the same. */
        low?: number[] };
    peripherals: BoardPeripheral[];
}

export const boardsFolder = path.join(__dirname, '..', 'resources', 'boards');

export const boardDefinitions: BoardDefinition[] = fs.readdirSync(boardsFolder, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => ({ id: entry.name, ...JSON.parse(fs.readFileSync(path.join(boardsFolder, entry.name, 'board.json'), 'utf8')) }))
    .sort((a, b) => a.label.localeCompare(b.label));

export const boardDefinition = (id: string): BoardDefinition | undefined => boardDefinitions.find(board => board.id === id);

/** The openFPGALoader arguments that choose the board or its cable. */
export const loaderTarget = (id: string): string[] => {
    const board = boardDefinition(id);
    return board?.cable ? ['-c', board.cable] : ['-b', board?.programmer || id];
};

export const signalsOf = (board: BoardDefinition, peripheral: string): BoardSignal[] => board.peripherals.find(item => item.id === peripheral)?.signals || [];

const pinList = (text: string) => text.split(',').map(Number);

function constrainedPins(constraints: string): Set<number> {
    const used = new Set<number>();
    for (const match of constraints.replace(/\/\/.*$/gm, '').matchAll(/IO_LOC\s+"[^"]+"\s+([\d,\s]+);/g)) {
        for (const pin of pinList(match[1])) { used.add(pin); }
    }
    return used;
}

/** The pins of the board that the .cst leaves unused and that get the board's pull. */
export function unusedPins(id: string, constraints: string): number[] {
    const board = boardDefinition(id);
    if (!board?.unusedPins) { return []; }
    const used = constrainedPins(constraints), skip = new Set([...used, ...board.unusedPins.except]), pins = new Set<number>();
    for (const signal of board.peripherals.flatMap(item => item.signals)) {
        const own = pinList(signal.pin);
        // A differential pair is one: if the design takes one side, the tools take the other.
        if (!own.some(pin => used.has(pin))) { own.forEach(pin => pins.add(pin)); }
    }
    return [...pins].filter(pin => !skip.has(pin)).sort((a, b) => a - b);
}

const IDLE = 'fpgaedu_idle_';

/** Gives every unused pin an input nothing reads (or an output at 0), in the synthesised netlist and in a copy of the .cst. */
export function withUnusedPins(netlist: any, constraints: string, id: string): { netlist: any; constraints: string } | undefined {
    const pins = unusedPins(id, constraints);
    if (!pins.length) { return undefined; }
    const { pull, low = [] } = boardDefinition(id)!.unusedPins!;
    const top: any = Object.values(netlist.modules).find((module: any) => Number.parseInt(module.attributes?.top || '0', 2) === 1);
    if (!top) { return undefined; }
    let bit = 2;
    const highest = (value: any) => { if (typeof value === 'number') { bit = Math.max(bit, value + 1); } };
    for (const port of Object.values<any>(top.ports)) { port.bits.forEach(highest); }
    for (const cell of Object.values<any>(top.cells)) { Object.values<any>(cell.connections).forEach(bits => bits.forEach(highest)); }
    for (const net of Object.values<any>(top.netnames)) { net.bits.forEach(highest); }
    const lines: string[] = [];
    for (const pin of pins) {
        const name = IDLE + pin, pad = bit++, inner = bit++;
        top.netnames[name] = { hide_name: 0, bits: [pad], attributes: {} };
        if (low.includes(pin)) {
            top.ports[name] = { direction: 'output', bits: [pad] };
            top.cells[name + '_obuf'] = { hide_name: 0, type: 'OBUF', parameters: {}, attributes: {}, port_directions: { I: 'input', O: 'output' }, connections: { I: ['0'], O: [pad] } };
            lines.push(`IO_LOC "${name}" ${pin};`, `IO_PORT "${name}" IO_TYPE=LVCMOS33 OPEN_DRAIN=ON DRIVE=4;`);
            continue;
        }
        top.ports[name] = { direction: 'input', bits: [pad] };
        top.cells[name + '_ibuf'] = { hide_name: 0, type: 'IBUF', parameters: {}, attributes: {}, port_directions: { I: 'input', O: 'output' }, connections: { I: [pad], O: [inner] } };
        lines.push(`IO_LOC "${name}" ${pin};`, `IO_PORT "${name}" PULL_MODE=${pull};`);
    }
    return { netlist, constraints: constraints.replace(/\n?$/, '\n') + lines.join('\n') + '\n' };
}

/** The dual-purpose options that the pins of a .cst file, and the unused ones, need. */
export function dualPurposeOptions(id: string, constraints: string): { option: string; nextpnr?: boolean }[] {
    const used = new Set([...constrainedPins(constraints), ...unusedPins(id, constraints)]);
    return (boardDefinition(id)?.dualPurpose || []).filter(group => group.pins.some(pin => used.has(pin)));
}

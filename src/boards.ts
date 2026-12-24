import * as fs from 'fs';
import * as path from 'path';

/** A development board described by data: resources/boards/<id>/board.json and its photo. */
export interface BoardSignal { name: string; pin: string; silk: string; io?: string; drive?: string; aliases?: string[] }
export interface BoardText { es: string; en: string }
/** `zones`: [x, y, width, height] on the photo of each view. `vectors`: port base name and its usual synonyms. */
export interface BoardPeripheral { id: string; name: BoardText; note?: BoardText; zones?: Record<string, number[]>; vectors?: Record<string, string[]>; signals: BoardSignal[] }
export interface BoardView { id: string; name: BoardText; image: string; size: number[] }
export interface BoardDefinition {
    id: string; label: string; version: string; family: 'gowin'; device: string; chipdb: string; frequency: number;
    /** openFPGALoader profile used to program it. */
    programmer: string; views: BoardView[];
    /** Configuration pins that only work as user I/O when the tools are told so. */
    dualPurpose?: { option: string; nextpnr?: boolean; pins: number[] }[];
    peripherals: BoardPeripheral[];
}

export const boardsFolder = path.join(__dirname, '..', 'resources', 'boards');

export const boardDefinitions: BoardDefinition[] = fs.readdirSync(boardsFolder, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => ({ id: entry.name, ...JSON.parse(fs.readFileSync(path.join(boardsFolder, entry.name, 'board.json'), 'utf8')) }))
    .sort((a, b) => a.label.localeCompare(b.label));

export const boardDefinition = (id: string): BoardDefinition | undefined => boardDefinitions.find(board => board.id === id);

export const signalsOf = (board: BoardDefinition, peripheral: string): BoardSignal[] => board.peripherals.find(item => item.id === peripheral)?.signals || [];

/** The dual-purpose options that the pins of a .cst file need. */
export function dualPurposeOptions(id: string, constraints: string): { option: string; nextpnr?: boolean }[] {
    const used = new Set<number>();
    for (const match of constraints.replace(/\/\/.*$/gm, '').matchAll(/IO_LOC\s+"[^"]+"\s+([\d,\s]+);/g)) {
        for (const pin of match[1].split(',')) { used.add(Number(pin)); }
    }
    return (boardDefinition(id)?.dualPurpose || []).filter(group => group.pins.some(pin => used.has(pin)));
}

import * as fs from 'fs';
import type { HdlProject } from './model';
import { declaredUnits, findDeclaredUnit, sourceMask } from './source-index';

/** Limit recovery to VHDL enumerations with a case statement and an initialized internal register. */
export function initializedFsmCandidates(project: HdlProject, data: any): string[] {
    const declarations = new Map<string, Set<string>>(), architecturesSeen = new Map<string, number>();
    for (const file of project.includedFilePaths) {
        const text = sourceMask(fs.readFileSync(file, 'utf8'), true).toLowerCase();
        const architectures = [...text.matchAll(/\barchitecture\s+\w+\s+of\s+(\w+)\s+is\b/g)];
        architectures.forEach((architecture, i) => {
            const entity = architecture[1];
            architecturesSeen.set(entity, (architecturesSeen.get(entity) || 0) + 1);
            const region = text.slice(architecture.index, architectures[i + 1]?.index ?? text.length);
            const enumerations = new Map([...region.matchAll(/\btype\s+(\w+)\s+is\s*\(\s*(\w+(?:\s*,\s*\w+)+)\s*\)\s*;/g)].map(match =>
                [match[1], new Set(match[2].split(',').map(state => state.trim()))]));
            for (const signal of region.matchAll(/\bsignal\s+(\w+(?:\s*,\s*\w+)*)\s*:\s*(\w+)\s*:=\s*(\w+)\s*;/g)) {
                const states = enumerations.get(signal[2]);
                if (!states?.has(signal[3])) { continue; }
                for (const name of signal[1].split(',').map(value => value.trim())) {
                    if (new RegExp('\\battribute\\s+fsm_encoding\\s+of\\s+' + name + '\\s*:', 'i').test(region)) { continue; }
                    const branches = new RegExp('\\bcase\\s+' + name + '\\s+is\\b([\\s\\S]*?)\\bend\\s+case\\b', 'g');
                    const direct = [...region.matchAll(branches)].some(branch =>
                        new Set([...branch[1].matchAll(/\bwhen\s+(\w+)\s*=>/g)].map(choice => choice[1]).filter(choice => states.has(choice))).size > 1);
                    if (direct) {
                        const names = declarations.get(architecture[1]) || new Set<string>();
                        names.add(name);
                        declarations.set(architecture[1], names);
                    }
                }
            }
        });
    }
    if (!declarations.size) { return []; }

    const candidates: string[] = [], units = declaredUnits(project);
    const same = (a: unknown[], b: unknown[]) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((bit, index) => bit === b[index]);
    for (const [module, netlist] of Object.entries(data.modules) as [string, any][]) {
        const unit = findDeclaredUnit(units, module, netlist.attributes);
        const entity = unit?.name.toLowerCase();
        const names = entity && architecturesSeen.get(entity) === 1 ? declarations.get(entity) : undefined;
        if (!names || !/^[a-z_]\w*$/i.test(module)) { continue; }
        const nets = Object.entries(netlist.netnames || {}) as [string, any][];
        const cells = Object.values(netlist.cells || {}) as any[];
        for (const [wire, net] of nets) {
            if (!names.has(wire.toLowerCase()) || !/^[a-z_]\w*$/i.test(wire) || net.bits?.length < 2 || net.bits?.length > 32) { continue; }
            const aliases = nets.filter(([, alias]) => same(alias.bits, net.bits)).map(([, alias]) => alias);
            if (aliases.some(alias => alias.attributes?.fsm_encoding) ||
                !aliases.some(alias => /^[01]+$/.test(alias.attributes?.init || '') && alias.attributes.init.length === net.bits.length)) { continue; }
            if (Object.values(netlist.ports || {}).some((port: any) => port.bits.some((bit: unknown) => net.bits.includes(bit)))) { continue; }
            const registers = cells.filter(cell => ['$dff', '$adff'].includes(cell.type) && same(cell.connections?.Q, net.bits));
            if (registers.length === 1) { candidates.push(module + '/' + wire); }
        }
    }
    return candidates;
}

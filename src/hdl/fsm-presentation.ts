import * as fs from 'fs';
import * as path from 'path';
import type { HdlProject } from './model';
import type { Fsm } from './engine';
import { createSourceLookup, moduleSource, sourceLocation, SourceLocation } from './presentation';
import { sourceMask } from './source-index';

const equal = (a: any[], b: any[]) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
const binary = (bits: any[]): string | undefined => bits?.length && bits.every(bit => bit === '0' || bit === '1') ? [...bits].reverse().join('') : undefined;
const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalize = (value: unknown) => String(value || '').replace(/^\$fsm\$oldstate/, '').replace(/^\\/, '');

/** Accept both original VHDL marker formats, without treating generated declarations as source. */
/** Same file once resolved; Windows paths ignore case and slash style. */
function sameFile(a: string, b: string): boolean {
    const normal = (file: string) => process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file);
    return normal(a) === normal(b);
}

export function remapGhdlSources(project: HdlProject, netlist: any, converted: { file: string; text: string }): void {
    const locations: (string | undefined)[] = [];
    const lookup = createSourceLookup(project);
    let current: string | undefined;
    for (const line of converted.text.split(/\r?\n/)) {
        if (/^\s*(?:module|endmodule)\b/.test(line)) { current = undefined; }
        const match = line.match(/\/\*\s*(.+):(\d+)[.:](\d+)\s*\*\//);
        if (match) {
            const location = `${path.resolve(project.basePath, match[1])}:${match[2]}.${match[3]}`;
            current = lookup(location).length ? location : undefined;
        }
        locations.push(current);
    }
    const visit = (value: any): void => {
        if (!value || typeof value !== 'object') { return; }
        if (value.attributes?.src) {
            value.attributes.src = [...new Set(String(value.attributes.src).split('|').flatMap(part => {
                const match = part.match(/^(.+):(\d+)\.(\d+)(?:-(\d+)\.(\d+))?$/);
                if (!match || !sameFile(path.resolve(project.basePath, match[1]), path.resolve(project.basePath, converted.file))) { return [part]; }
                const mapped = locations[Number(match[2]) - 1];
                return mapped ? [mapped] : [];
            }))].join('|');
        }
        for (const [key, child] of Object.entries(value)) { if (key !== 'attributes') { visit(child); } }
    };
    visit(netlist);
    // GHDL emits private intermediate wires as Verilog identifiers. Preserve HDL
    // names even if someone intentionally used the same naming convention.
    const identifiers = new Set<string>();
    for (const file of project.includedFilePaths) {
        for (const name of sourceMask(fs.readFileSync(file, 'utf8'), true).toLowerCase().matchAll(/\b(n\d+_o)\b/g)) {
            identifiers.add(name[1]);
        }
    }
    for (const module of Object.values(netlist.modules || {}) as any[]) {
        for (const [name, net] of Object.entries(module.netnames || {}) as [string, any][]) {
            if (/^n\d+_o$/.test(name) && !identifiers.has(name)) {
                net.attributes = { ...net.attributes, fpgaedu_generated: '1' };
            }
        }
    }
}

/** References come from compiler positions/comparisons, never from guessing enum declaration order. */
export function enrichFsm(project: HdlProject, fsm: Fsm, module: any, converted?: { file: string; text: string }, originalModule?: any): Fsm {
    const cell = module.cells[fsm.cell], nets = Object.entries(module.netnames || {}) as [string, any][], cells = Object.values(module.cells || {}) as any[];
    const source = (value: any) => sourceLocation(project, value?.attributes?.src);
    const documents = new Map<string, string[]>();
    const linesOf = (file: string) => { if (!documents.has(file)) { documents.set(file, fs.readFileSync(file, 'utf8').split(/\r?\n/)); } return documents.get(file)!; };
    const lineAt = (location: SourceLocation) => linesOf(location.file)[location.line] || '';
    const statePredicates = new Map<number, string>();
    const originalSource = source(module) || source(originalModule) || moduleSource(project, fsm.module) || source(cell);
    fsm.source = source(cell) || originalSource; fsm.stateInfo = {};
    const region = originalSource ? linesOf(originalSource.file).map((text, line) => ({ text: text.replace(/--.*$/, ''), line })).filter(row => row.line >= originalSource.line) : [];
    const boundary = region.findIndex((row, i) => i > 0 && (project.language === 'vhdl' ? /^\s*entity\s+/i : /^\s*endmodule\b/).test(row.text));
    if (boundary >= 0) { region.splice(boundary + (project.language === 'vhdl' ? 0 : 1)); }
    const branchAt = (location?: SourceLocation): { label: string; source: SourceLocation } | undefined => {
        if (!location) { return undefined; }
        const lines = linesOf(location.file);
        for (let i = Math.min(location.line, lines.length - 1); i >= Math.max(0, location.line - 12); i--) {
            const text = lines[i].replace(/--.*$/, '');
            if (/\bend\s+case\b/i.test(text)) { break; }
            const candidate = lines.slice(i, Math.min(lines.length, i + 4)).map(line => line.replace(/--.*$/, '')).join(' ');
            const match = candidate.match(/^\s*when\s+([a-zA-Z]\w*)\s*=>/i);
            if (match) { return { label: match[1], source: { ...location, line: i, column: 0, endLine: i, endColumn: lines[i].length } }; }
        }
        return undefined;
    };
    const directGuard = (name: string): SourceLocation | undefined => {
        if (!originalSource) { return undefined; }
        const n = escapePattern(name);
        const pattern = project.language === 'vhdl' ? new RegExp('^\\s*(?:if|elsif)\\s+' + n + "\\s*=\\s*'[01]'\\s+then", 'i') : new RegExp('\\bif\\s*\\(\\s*!?\\s*' + n + '\\s*(?:(?:==|===)\\s*(?:1\\x27b)?[01])?\\s*\\)');
        const matches = region.filter(row => pattern.test(row.text));
        return matches.length === 1 ? { file: originalSource.file, line: matches[0].line, column: 0, endLine: matches[0].line, endColumn: matches[0].text.length } : undefined;
    };
    const registerName = normalize(cell.parameters?.NAME);
    const olds = nets.filter(([name]) => name.startsWith('$fsm$oldstate'));
    const old = olds.find(([name]) => normalize(name) === registerName) || (olds.length === 1 && cells.filter(c => c.type === '$fsm').length === 1 ? olds[0] : undefined) || nets.find(([name]) => normalize(name) === registerName);
    const stateBits = old?.[1].bits;
    const aliases = nets.filter(([, net]) => equal(net.bits, stateBits)).map(([name]) => name);
    const originals = Object.entries(originalModule?.netnames || {}) as [string, any][];
    const originalState = originals.find(([name]) => normalize(name) === registerName) || originals.find(([name]) => aliases.includes(name));
    if (!source(cell) && originalSource && originalState) {
        const names = originals.filter(([, net]) => equal(net.bits, originalState[1].bits)).map(([name]) => name).filter(name => /^[a-zA-Z_]\w*$/.test(name));
        const matches = region.filter(row => names.some(name => new RegExp(project.language === 'vhdl' ? '^\\s*signal\\s+' + escapePattern(name) + '\\s*:' : '^\\s*(?:reg|logic)\\b[^;]*\\b' + escapePattern(name) + '\\s*(?:[;=,])', project.language === 'vhdl' ? 'i' : '').test(row.text)));
        if (matches.length === 1) { fsm.source = { file: originalSource.file, line: matches[0].line, column: 0, endLine: matches[0].line, endColumn: matches[0].text.length }; }
    }
    const remember = (encoding: string, branch: { label: string; source: SourceLocation } | undefined): void => {
        if (!branch || !fsm.states.includes(encoding)) { return; }
        const existing = fsm.stateInfo![encoding];
        if (!existing || existing.label === branch.label) { fsm.stateInfo![encoding] = branch; }
    };
    if (converted) {
        let inModule = false, location: SourceLocation | undefined;
        const lines = converted.text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i], moduleMatch = line.match(/^\s*module\s+(\w+)/);
            if (moduleMatch) { inModule = moduleMatch[1] === fsm.module; location = undefined; }
            if (!inModule) { continue; }
            const marker = line.match(/\/\*\s*(.+):(\d+)[.:](\d+)\s*\*\//);
            if (marker) { location = sourceLocation(project, `${path.resolve(project.basePath, marker[1])}:${marker[2]}.${marker[3]}`); }
            if (!/^\s*assign\b/.test(line)) { continue; }
            const statement = lines.slice(i, i + 8).join(' ').split(';')[0];
            const compare = statement.match(/^\s*assign\s+(\w+)\s*=\s*\(*\s*(\w+)\s*==\s*(\d+)'([bhd])([\da-fA-F_]+)\s*\)*\s*$/);
            if (!compare || !equal(module.netnames?.[compare[2]]?.bits, stateBits)) { continue; }
            let encoding: string;
            try { const number = BigInt((compare[4] === 'b' ? '0b' : compare[4] === 'h' ? '0x' : '') + compare[5].replace(/_/g, '')); encoding = number.toString(2).padStart(Number(compare[3]), '0'); } catch { continue; }
            const branch = branchAt(location); remember(encoding, branch);
            const bits = module.netnames?.[compare[1]]?.bits;
            if (branch && bits?.length === 1) { statePredicates.set(bits[0], encoding); }
        }
    }
    for (const [, net] of nets.filter(([, net]) => equal(net.bits, stateBits))) {
        for (const [key, name] of Object.entries(net.attributes || {})) {
            if (key.startsWith('enum_value_')) { const encoding = key.slice(11); fsm.stateInfo[encoding] = { ...fsm.stateInfo[encoding], label: normalize(name) }; }
        }
    }
    // Read comparisons before extraction as well: FSM extraction can remove those cells and their source.
    for (const [origin, bits] of [[module, stateBits], [originalModule, originalState?.[1].bits]] as [any, any[] | undefined][]) {
        if (!origin || !bits) { continue; }
        for (const compare of Object.values(origin.cells || {}) as any[]) {
            const a = compare.connections?.A, b = compare.connections?.B;
            const encoding = compare.type === '$eq' ? equal(a, bits) ? binary(b) : equal(b, bits) ? binary(a) : undefined : compare.type === '$logic_not' && equal(a, bits) ? '0'.repeat(bits.length) : undefined;
            if (!encoding) { continue; }
            const branch = branchAt(source(compare)); remember(encoding, branch);
            if (compare.connections.Y?.length === 1) {
                if (origin === module) { statePredicates.set(compare.connections.Y[0], encoding); }
                else { for (const [name, net] of Object.entries(origin.netnames || {}) as [string, any][]) { if (equal(net.bits, compare.connections.Y) && module.netnames?.[name]?.bits.length === 1) { statePredicates.set(module.netnames[name].bits[0], encoding); } } }
            }
        }
    }
    if (originalSource) {
        for (const info of Object.values(fsm.stateInfo)) {
            if (info.source) { continue; }
            const pattern = new RegExp('^\\s*(?:when\\s+)?' + escapePattern(info.label) + '\\s*(?::|=>)', project.language === 'vhdl' ? 'i' : '');
            const matches = region.filter(row => pattern.test(row.text));
            if (matches.length === 1) { info.source = { file: originalSource.file, line: matches[0].line, column: 0, endLine: matches[0].line, endColumn: matches[0].text.length }; }
        }
    }
    const scalarName = (bit: any): string => {
        const candidates = nets.filter(([name, net]) => !name.startsWith('$') && net.bits.includes(bit)).sort(([a], [b]) => (/^n\d+_[oq]$/.test(a) ? 1 : 0) - (/^n\d+_[oq]$/.test(b) ? 1 : 0) || a.length - b.length);
        const found = candidates[0]; return found ? found[0] + (found[1].bits.length > 1 ? `[${found[1].bits.indexOf(bit) + (found[1].offset || 0)}]` : '') : `net${bit}`;
    };
    const vectorName = (bits: any[]): string => {
        const value = binary(bits); if (value !== undefined) { return BigInt('0b' + value).toString(); }
        return nets.filter(([name, net]) => !name.startsWith('$') && equal(net.bits, bits)).sort(([a], [b]) => (/^n\d+_[oq]$/.test(a) ? 1 : 0) - (/^n\d+_[oq]$/.test(b) ? 1 : 0) || a.length - b.length)[0]?.[0] || (bits?.length === 1 ? scalarName(bits[0]) : 'bus');
    };
    const describe = (bit: any): { label: string; source?: SourceLocation } => {
        const driver = cells.find(c => c.type !== '$fsm' && c.port_directions?.Y === 'output' && c.connections?.Y?.length === 1 && c.connections.Y[0] === bit), location = source(driver);
        const operators: Record<string, string> = { $eq: '=', $ne: '≠', $lt: '<', $le: '≤', $gt: '>', $ge: '≥' };
        if (driver && (operators[driver.type] || driver.type === '$logic_not')) {
            const original = location ? lineAt(location).trim().match(/^(?:if|elsif)\s+(.+?)\s+then\s*$/i)?.[1] : undefined;
            const operation = driver.type === '$logic_not' ? vectorName(driver.connections.A) + ' = 0'
                : `${vectorName(driver.connections.A)} ${operators[driver.type]} ${vectorName(driver.connections.B)}`;
            return { label: original || operation, source: location };
        }
        const name = scalarName(bit);
        return { label: name, source: directGuard(name) };
    };
    const controls = (cell.connections?.CTRL_IN || []).map(describe);
    fsm.inputNames = controls.map((item: { label: string }) => item.label);
    for (const transition of fsm.transitions) {
        const terms: string[] = [], locations: SourceLocation[] = [];
        [...transition.input].reverse().forEach((value, i) => {
            if (value === '-' || !controls[i]) { return; }
            const bit = cell.connections.CTRL_IN[i], compare = cells.find(c => c.type === '$eq' && c.connections?.Y?.length === 1 && c.connections.Y[0] === bit);
            if (compare && compare.connections.A.every((part: any) => typeof part === 'string' || statePredicates.has(part))) {
                const bits = compare.connections.A.map((part: any) => typeof part === 'string' ? part : statePredicates.get(part) === transition.from ? '1' : '0');
                if (compare.connections.B.every((part: any) => typeof part === 'string') && (equal(bits, compare.connections.B) ? '1' : '0') === value) { return; }
            }
            const input = controls[i]; terms.push(value === '1' ? input.label : `¬(${input.label})`); if (input.source) { locations.push(input.source); }
        });
        transition.condition = terms.join(' ∧ ') || 'siempre';
        transition.sources = locations.filter((item, i) => locations.findIndex(other => other.file === item.file && other.line === item.line) === i);
    }
    return fsm;
}

import { splitTop } from './fsm-layout';
import { asciiText } from '../utils/ascii-path';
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

/** GHDL position comment: "/* file.vhd:7:3 *\/" or, in newer releases, "/*# file.vhd:7:3 *\/". */
const ghdlMarker = /\/\*#?\s*(.+):(\d+)[.:](\d+)\s*\*\//;

/** Same file once resolved; Windows paths ignore case and slash style. */
function sameFile(a: string, b: string): boolean {
    // Tools run on an ASCII alias of a folder with accents, and report that alias.
    const normal = (file: string) => { const full = asciiText(path.resolve(file), [path.dirname(file)]); return process.platform === 'win32' ? full.toLowerCase() : full; };
    return normal(a) === normal(b);
}

export function remapGhdlSources(project: HdlProject, netlist: any, converted: { file: string; text: string }): void {
    const locations: (string | undefined)[] = [];
    const lookup = createSourceLookup(project);
    let current: string | undefined;
    for (const line of converted.text.split(/\r?\n/)) {
        if (/^\s*(?:module|endmodule)\b/.test(line)) { current = undefined; }
        const match = line.match(ghdlMarker);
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
        for (const name of sourceMask(fs.readFileSync(file, 'utf8'), true).toLowerCase().matchAll(/\b(n\d+(?:_[oq])?)\b/g)) {
            identifiers.add(name[1]);
        }
    }
    for (const module of Object.values(netlist.modules || {}) as any[]) {
        for (const [name, net] of Object.entries(module.netnames || {}) as [string, any][]) {
            if (/^n\d+(?:_[oq])?$/.test(name) && !identifiers.has(name)) {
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
            const marker = line.match(ghdlMarker);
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
    nameFromDeclarations(fsm, region.map(row => row.text), project.language === 'vhdl', [registerName, ...aliases.map(normalize), ...(originalState ? [normalize(originalState[0])] : [])]);
    if (originalSource) {
        for (const info of Object.values(fsm.stateInfo)) {
            if (info.source) { continue; }
            const pattern = new RegExp('^\\s*(?:when\\s+)?' + escapePattern(info.label) + '\\s*(?::|=>)', project.language === 'vhdl' ? 'i' : '');
            const matches = region.filter(row => pattern.test(row.text));
            if (matches.length === 1) { info.source = { file: originalSource.file, line: matches[0].line, column: 0, endLine: matches[0].line, endColumn: matches[0].text.length }; }
        }
    }
    const scalarName = (bit: any): string => {
        const candidates = nets.filter(([name, net]) => !name.startsWith('$') && net.bits.includes(bit)).sort(([a], [b]) => (/^n\d+(?:_[oq])?$/.test(a) ? 1 : 0) - (/^n\d+(?:_[oq])?$/.test(b) ? 1 : 0) || a.length - b.length);
        const found = candidates[0]; return found ? found[0] + (found[1].bits.length > 1 ? `[${found[1].bits.indexOf(bit) + (found[1].offset || 0)}]` : '') : `net${bit}`;
    };
    const vectorName = (bits: any[]): string => {
        const value = binary(bits); if (value !== undefined) { return BigInt('0b' + value).toString(); }
        return nets.filter(([name, net]) => !name.startsWith('$') && equal(net.bits, bits)).sort(([a], [b]) => (/^n\d+(?:_[oq])?$/.test(a) ? 1 : 0) - (/^n\d+(?:_[oq])?$/.test(b) ? 1 : 0) || a.length - b.length)[0]?.[0] || (bits?.length === 1 ? scalarName(bits[0]) : 'bus');
    };
    const describe = (bit: any): { label: string; source?: SourceLocation } => {
        const driver = cells.find(c => c.type !== '$fsm' && c.port_directions?.Y === 'output' && c.connections?.Y?.length === 1 && c.connections.Y[0] === bit), location = source(driver);
        const operators: Record<string, string> = { $eq: '=', $ne: '≠', $lt: '<', $le: '≤', $gt: '>', $ge: '≥' };
        if (driver && (operators[driver.type] || driver.type === '$logic_not')) {
            const original = location ? lineAt(location).trim().match(/^(?:if|elsif)\s+(.+?)\s+then\s*$/i)?.[1] || writtenComparison(lineAt(location), location) : undefined;
            const operation = driver.type === '$logic_not' ? vectorName(driver.connections.A) + ' = 0'
                : `${vectorName(driver.connections.A)} ${operators[driver.type]} ${vectorName(driver.connections.B)}`;
            return { label: original || operation, source: location };
        }
        const name = scalarName(bit);
        return { label: name, source: directGuard(name) };
    };
    // Wires the compiler created mean nothing to the reader: follow their logic down to source signals and comparisons.
    const generated = (text: string) => [...text.matchAll(/\b(n\d+(?:_[oq])?)(?![\w'])|\bnet\d+\b/g)].some(match => !match[1] || module.netnames?.[match[1]]?.attributes?.fpgaedu_generated);
    type Term = boolean | string;
    const negate = (term: Term): Term => typeof term === 'boolean' ? !term : /^¬\([^]*\)$/.test(term) && balanced(term.slice(2, -1)) ? term.slice(2, -1) : `¬(${term})`;
    const join = (terms: Term[], operator: '∧' | '∨'): Term => {
        const neutral = operator === '∧', kept = [...new Set(terms.filter(term => term !== neutral))];
        if (kept.includes(!neutral)) { return !neutral; }
        if (!kept.length) { return neutral; }
        return kept.length === 1 ? kept[0] : (kept as string[]).map(term => operator === '∧' && splitTop(term, '∨').length > 1 ? `(${term})` : term).join(` ${operator} `);
    };
    // Before extraction the whole logic is still there, including the states of the other machines of the module.
    const views = [module, originalModule].filter(Boolean).map(view => {
        const names = Object.entries(view.netnames || {}).filter(([name]) => !name.startsWith('$')) as [string, any][];
        const drivers = new Map<any, any>(), named = new Map<any, [string, any]>();
        for (const item of Object.values(view.cells || {}) as any[]) { if (item.type !== '$fsm' && item.port_directions?.Y === 'output') { for (const bit of item.connections.Y) { drivers.set(bit, item); } } }
        const rank = ([name]: [string, any]) => (/^n\d+(?:_[oq])?$/.test(name) ? 1000 : 0) + name.length;
        for (const entry of names.sort((a, b) => rank(a) - rank(b))) { for (const bit of entry[1].bits) { if (!named.has(bit)) { named.set(bit, entry); } } }
        return { view, drivers, named, byName: new Map(names) };
    });
    const declarations = region.map(row => row.text).join('\n');
    const literal = (signal: string, value: string): string | undefined => {
        const type = declarations.match(new RegExp('\\bsignal\\s+[\\w\\s,]*\\b' + escapePattern(signal) + '\\b[\\w\\s,]*:\\s*(\\w+)', 'i'))?.[1];
        return type ? declarations.match(new RegExp('\\btype\\s+' + type + '\\s+is\\s*\\(([^)]*)\\)', 'i'))?.[1].split(',')[parseInt(value, 2)]?.trim() : undefined;
    };
    const memo = new Map<string, Term>();
    const expression = (bit: any, from: string, at = 0, depth = 0): Term => {
        if (typeof bit === 'string') { return bit === '1'; }
        const key = at + ':' + bit + ':' + from;
        let result = memo.get(key);
        if (result === undefined) { memo.set(key, result = evaluate(bit, from, at, depth)); }
        return result;
    };
    const evaluate = (bit: any, from: string, at: number, depth: number): Term => {
        if (!at && statePredicates.has(bit)) { return statePredicates.get(bit) === from; }
        const { named, drivers, byName } = views[at];
        const entry = named.get(bit), position = entry ? entry[1].bits.indexOf(bit) : 0;
        const name = entry ? entry[0] + (entry[1].bits.length > 1 ? `[${position + (entry[1].offset || 0)}]` : '') : `net${bit}`;
        if ((entry && !generated(name)) || depth > 24) { return name; }
        const other = !at && entry && views[1]?.byName.get(entry[0]);
        if (other) { return expression(other.bits[position], from, 1, depth + 1); }
        const driver = drivers.get(bit);
        if (!driver) { return name; }
        const { A = [], B = [], S = [], Y } = driver.connections, index = Y.indexOf(bit), type: string = driver.type;
        const next = (value: any) => expression(value, from, at, depth + 1);
        const any = (bits: any[]) => join(bits.map(next), '∨');
        const operand = (bits: any[]) => Y.length > 1 ? next(bits[index] ?? '0') : any(bits);
        const word = (bits: any[]) => {
            const value = binary(bits); if (value !== undefined) { return BigInt('0b' + value).toString(); }
            // A comparator widens its operands with constant zeros.
            let narrow = bits.length; while (narrow > 1 && bits[narrow - 1] === '0') { narrow--; }
            return [...byName].find(([item, net]) => (equal(net.bits, bits) || equal(net.bits, bits.slice(0, narrow))) && !generated(item))?.[0];
        };
        // A comparison of the machine's own register is decided by the state the arrow leaves from.
        const own = at ? originalState?.[1].bits : stateBits;
        const compared = (name: string, operator: string, value: string) => `${name} ${operator} ${literal(normalize(name), value) || BigInt('0b' + value).toString()}`;
        if (type === '$not' || type === '$logic_not') {
            const zero = '0'.repeat(A.length);
            if (type === '$logic_not' && own && equal(A, own)) { return from === zero; }
            const vector = type === '$logic_not' && A.length > 1 ? word(A) : undefined;
            return vector ? compared(vector, '=', zero) : negate(operand(A));
        }
        if (type === '$and' || type === '$logic_and') { return join([operand(A), operand(B)], '∧'); }
        if (type === '$or' || type === '$logic_or') { return join([operand(A), operand(B)], '∨'); }
        if (type === '$reduce_or' || type === '$reduce_bool') { const vector = A.length > 2 ? word(A) : undefined; return vector ? `${vector} ≠ 0` : any(A); }
        if (type === '$reduce_and') { return join(A.map(next), '∧'); }
        if (type === '$mux') { const select = next(S[0]); return join([join([select, next(B[index] ?? B[0])], '∧'), join([negate(select), next(A[index] ?? A[0])], '∧')], '∨'); }
        const location = source(driver), line = location ? lineAt(location).replace(/(--|\/\/).*$/, '').trim() : '';
        const condition = line.match(/^(?:if|elsif)\s+(.+?)\s+then\b/i)?.[1];
        const operators: Record<string, string> = { $eq: '=', $ne: '≠', $lt: '<', $le: '≤', $gt: '>', $ge: '≥' };
        if (operators[type]) {
            const value = binary(B), left = word(A);
            // A `case` over a generated one-hot vector: the constant selects one of its bits.
            if (type === '$eq' && !left && value && /^0*10*$/.test(value)) { return next(A[value.length - 1 - value.indexOf('1')]); }
            const equality = type === '$eq' || type === '$ne';
            if (equality && value !== undefined && own && equal(A, own)) { return (value === from) === (type === '$eq'); }
            if (equality && value !== undefined && A.length === 1) { const bit = next(A[0]); return (value === '1') === (type === '$eq') ? bit : negate(bit); }
            if (left && value !== undefined && literal(normalize(left), value)) { return compared(left, operators[type], value); }
            // The line as written keeps constant names, but only when it holds this comparison and nothing else.
            if (left && word(B) !== undefined) { return condition && !/\b(?:and|or)\b/i.test(condition) ? condition : `${left} ${operators[type]} ${word(B)}`; }
        }
        return condition ? /\b(?:and|or)\b/i.test(condition) ? `(${condition})` : condition : location ? `condición de la línea ${location.line + 1}` : name;
    };
    const controls = (cell.connections?.CTRL_IN || []).map(describe);
    fsm.inputNames = controls.map((item: { label: string }) => item.label);
    // Rows that ask for something this state makes false can never happen: they are not arrows of the machine.
    const impossible = new Set<object>();
    for (const transition of fsm.transitions) {
        const terms: string[] = [], locations: SourceLocation[] = [];
        [...transition.input].reverse().forEach((value, i) => {
            if (value === '-' || !controls[i]) { return; }
            const bit = cell.connections.CTRL_IN[i], compare = cells.find(c => c.type === '$eq' && c.connections?.Y?.length === 1 && c.connections.Y[0] === bit);
            if (compare && compare.connections.A.every((part: any) => typeof part === 'string' || statePredicates.has(part))) {
                const bits = compare.connections.A.map((part: any) => typeof part === 'string' ? part : statePredicates.get(part) === transition.from ? '1' : '0');
                if (compare.connections.B.every((part: any) => typeof part === 'string') && (equal(bits, compare.connections.B) ? '1' : '0') === value) { return; }
            }
            const input = controls[i]; if (input.source) { locations.push(input.source); }
            const term = generated(input.label) ? expression(bit, transition.from) : input.label;
            const held = value === '1' ? term : negate(term);
            if (held === false) { impossible.add(transition); }
            if (typeof held === 'string') { terms.push(splitTop(held, '∨').length > 1 ? `(${held})` : held); }
        });
        transition.condition = [...new Set(terms)].join(' ∧ ') || 'siempre';
        const positive = [...transition.input].reverse().map((value, i) => value === '1' ? controls[i] : undefined).filter(Boolean) as { label: string; source?: SourceLocation }[];
        const registers = [...new Set([registerName, ...aliases.map(normalize), ...(originalState ? originals.filter(([, net]) => equal(net.bits, originalState[1].bits)).map(([name]) => normalize(name)) : [])])].filter(name => IDENT.test(name));
        const targeted = originalSource ? transitionTarget(fsm, transition, positive, linesOf(originalSource.file), originalSource, project.language === 'vhdl', registers) : undefined;
        // With the transition's own line known, only the conditions that hold (tick, count = N) are worth showing next to it.
        const held = positive.map(item => item.source).filter((item): item is SourceLocation => Boolean(item));
        const chosen = targeted ? [...targeted, ...held.filter(item => !targeted.outside || !targeted.outside(item))] : locations;
        transition.sources = chosen.filter((item, i) => chosen.findIndex(other => other.file === item.file && other.line === item.line) === i);
    }
    fsm.transitions = fsm.transitions.filter(transition => !impossible.has(transition));
    return fsm;
}

const IDENT = /^[A-Za-z_]\w*$/;

function balanced(text: string): boolean {
    let depth = 0;
    for (const char of text) { if (char === '(') { depth++; } else if (char === ')' && --depth < 0) { return false; } }
    return depth === 0;
}

/** The comparison as written at a compiler position (`count = N`, `count == N`), not as synthesized (`lit = 6`). */
function writtenComparison(line: string, location: SourceLocation): string | undefined {
    if (location.endLine === location.line && location.endColumn > location.column + 2 && location.endColumn < line.length - 1) {
        const exact = line.slice(location.column, location.endColumn).trim();
        if (/(?:==|!=|\/=|<=|>=|[=<>])/.test(exact) && !/[;]/.test(exact)) { return exact.replace(/^\(\s*(.*?)\s*\)$/, '$1'); }
    }
    const comparisons = [...line.matchAll(/([A-Za-z_][\w.]*(?:\([^()]*\))?)\s*(==|!=|\/=|>=|<=|(?<![<>:\/!=])=(?!=)|<|>)\s*((?:[xXoObB]?"[0-9a-zA-Z_]*"|[A-Za-z_0-9][\w']*)(?:\s*[-+*]\s*[A-Za-z_0-9]\w*)*)/g)]
        .filter(match => !/^(?:next_)?state$/i.test(match[1]) || !/^[A-Z_]\w*$/.test(match[3]));
    const near = comparisons.sort((a, b) => Math.abs((a.index || 0) - location.column) - Math.abs((b.index || 0) - location.column))[0];
    return near ? `${near[1]} ${near[2]} ${near[3]}` : undefined;
}

/**
 * State names from the design's own declarations: Verilog `localparam` values, or the position of a VHDL enumeration
 * literal (how GHDL encodes it). Applied only when every state is covered and nothing disagrees with a name already
 * proved by a comparison; a constant counts only if the source compares the state with it or uses it as a case label.
 */
function nameFromDeclarations(fsm: Fsm, lines: string[], vhdl: boolean, registers: string[]): void {
    const width = fsm.states[0]?.length || 0, text = lines.join('\n'), declared = new Map<string, string>();
    const names = registers.filter(name => IDENT.test(name));
    if (!width || !names.length) { return; }
    const used = (literal: string) => new RegExp(`^\\s*(?:when\\s+)?${literal}\\s*(?::|=>)|\\b(?:${names.join('|')})\\s*(?:===?|!=|\\/=|=)\\s*${literal}\\b`, vhdl ? 'im' : 'm').test(text);
    if (vhdl) {
        if (/\benum_encoding\b|\bfsm_state\b/i.test(text)) { return; }
        const type = text.match(new RegExp(`\\bsignal\\s+[\\w\\s,]*\\b(?:${names.join('|')})\\b[\\w\\s,]*:\\s*(\\w+)`, 'i'))?.[1];
        const literals = type ? text.match(new RegExp(`\\btype\\s+${type}\\s+is\\s*\\(([^)]*)\\)`, 'i'))?.[1].split(',').map(item => item.trim()) : undefined;
        literals?.forEach((literal, index) => { if (IDENT.test(literal) && used(literal)) { declared.set(index.toString(2).padStart(width, '0'), literal); } });
    } else {
        for (const statement of text.matchAll(/\b(?:localparam|parameter)\b([^;]*)/g)) {
            for (const entry of statement[1].matchAll(/([A-Za-z_]\w*)\s*=\s*(?:(\d*)\s*'\s*[sS]?([bBdDhHoO])\s*([0-9a-fA-F_]+)|(\d+))/g)) {
                const [, name, , base, digits, decimal] = entry;
                const radix = base ? ({ b: '0b', h: '0x', o: '0o', d: '' } as Record<string, string>)[base.toLowerCase()] : '';
                let value: bigint; try { value = BigInt(decimal ?? radix + digits.replace(/_/g, '')); } catch { continue; }
                const encoding = value.toString(2).padStart(width, '0');
                if (encoding.length === width && used(name)) { declared.set(encoding, name); }
            }
        }
    }
    if (!fsm.states.every(state => declared.has(state)) || new Set(fsm.states.map(state => declared.get(state))).size !== fsm.states.length) { return; }
    const info = fsm.stateInfo!;
    const differs = (state: string) => Boolean(info[state]?.label) && declared.get(state)!.toLowerCase() !== info[state].label.toLowerCase();
    // A VHDL enumeration fixes its codes: a branch of another `case` must not name the state. Verilog constants do not.
    if (!vhdl && fsm.states.some(differs)) { return; }
    for (const state of fsm.states) { if (!info[state]?.label || differs(state)) { info[state] = { label: declared.get(state)! }; } }
}

/**
 * Where a transition is written: a reset/enable guard that assigns the register directly, else the line in the source
 * state's branch that assigns the destination (the branch line itself for staying). Also says which condition positions
 * belong to other branches (a comparison shared by several branches), so they are not offered for this one.
 */
function transitionTarget(fsm: Fsm, transition: { from: string; to: string }, positive: { label: string; source?: SourceLocation }[], lines: string[], region: SourceLocation, vhdl: boolean, registers: string[]): (SourceLocation[] & { outside?: (item: SourceLocation) => boolean }) | undefined {
    const info = fsm.stateInfo || {}, from = info[transition.from], to = info[transition.to]?.label;
    const code = (line: number) => (lines[line] || '').replace(vhdl ? /--.*$/ : /\/\/.*$/, '');
    const at = (line: number): SourceLocation => ({ file: region.file, line, column: 0, endLine: line, endColumn: (lines[line] || '').length });
    const assigns = (line: number, target: string) => new RegExp(`\\b\\w+\\s*(?:<=|(?<![=!<>])=(?!=))\\s*${target}\\b`, vhdl ? 'i' : '').test(code(line));
    // A guard that assigns the register itself (reset) wins: it does not depend on any branch.
    if (to && registers.length) {
        const register = '(?:' + registers.join('|') + ')';
        for (const guard of positive) {
            if (!guard.source || guard.source.file !== region.file) { continue; }
            for (let line = guard.source.line; line < Math.min(lines.length, guard.source.line + 6); line++) {
                if (line > guard.source.line && /^\s*(?:end\b|else\b|elsif\b|\})/i.test(code(line))) { break; }
                if (new RegExp(`\\b${register}\\s*<=\\s*${to}\\b`, vhdl ? 'i' : '').test(code(line))) { return line === guard.source.line ? [guard.source] : [guard.source, at(line)]; }
            }
        }
    }
    const starts = fsm.states.map(state => info[state]?.source?.file === region.file ? info[state]!.source!.line : undefined).filter((line): line is number => line !== undefined).sort((a, b) => a - b);
    if (!from?.source || from.source.file !== region.file || !to) { return undefined; }
    const begin = from.source.line;
    let end = begin + 1;
    while (end < lines.length && !starts.includes(end) && !/^\s*(?:end\s+case\b|endcase\b|default\b|when\s+others\b)/i.test(code(end))) { end++; }
    let caseEnd = starts.length ? starts[starts.length - 1] : begin;
    while (caseEnd < lines.length - 1 && !/^\s*(?:end\s+case\b|endcase\b)/i.test(code(caseEnd))) { caseEnd++; }
    const inOther = (item: SourceLocation) => item.file === region.file && starts.length > 0 && item.line >= starts[0] && item.line <= caseEnd && (item.line < begin || item.line >= end);
    let result: SourceLocation[] | undefined;
    if (transition.to === transition.from) { result = [at(begin)]; }
    else { for (let line = begin; line < end; line++) { if (assigns(line, to)) { result = [at(line)]; break; } } }
    if (!result) { return undefined; }
    return Object.assign(result, { outside: inOther });
}

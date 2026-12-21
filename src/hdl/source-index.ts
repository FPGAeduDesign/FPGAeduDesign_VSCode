import * as fs from 'fs';
import type { HdlProject } from './model';
import type { SourceLocation } from './presentation';

export interface DeclaredPort { name: string; direction: string; type: string; source: SourceLocation; }
export interface DeclaredUnit { name: string; source: SourceLocation; ports: DeclaredPort[]; implementation: boolean; caseSensitive?: boolean; }
export interface DeclaredInstance { name: string; module: string; }

export function declaredPortRange(type: string, language: HdlProject['language']): { left: number; right: number } | undefined {
    const range = language === 'vhdl'
        ? /^(?:std_logic_vector|std_ulogic_vector|bit_vector|signed|unsigned)\s*\(\s*(\d+)\s+(?:downto|to)\s+(\d+)\s*\)$/i.exec(type)
        : /^(?:(?:wire|reg|logic|signed|unsigned)\s+)*\[\s*(\d+)\s*:\s*(\d+)\s*\]$/.exec(type);
    if (!range) { return undefined; }
    const left = Number(range[1]), right = Number(range[2]);
    return Number.isSafeInteger(left) && Number.isSafeInteger(right) ? { left, right } : undefined;
}

/** Expand literal ranges for the pin picker. Parameterized ports need the elaborated netlist. */
export function declaredPinPorts(unit: DeclaredUnit, language: HdlProject['language']): string[] | undefined {
    if (!unit.ports.length) { return undefined; }
    const ports: string[] = [];
    for (const port of unit.ports) {
        const range = declaredPortRange(port.type, language);
        if (range) {
            const first = Math.min(range.left, range.right), last = Math.max(range.left, range.right);
            if (!Number.isSafeInteger(last) || last - first > 4096 || ports.length + last - first > 8192) { return undefined; }
            for (let bit = first; bit <= last; bit++) { ports.push(`${port.name}[${bit}]`); }
        } else if (language === 'vhdl' ? /^(std_logic|std_ulogic|bit|boolean)$/i.test(port.type) : /^(?:(?:wire|reg|logic|signed|unsigned|bit)\s*)+$/.test(port.type)) {
            ports.push(port.name);
        } else { return undefined; }
    }
    return ports;
}

/** Mask comments/strings without changing offsets used to reveal original source lines. */
export function sourceMask(text: string, vhdl: boolean): string {
    return text.replace(vhdl ? /--[^\r\n]*|"(?:[^"]|"")*"/g : /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\.|[^"\\])*"/g, part => part.replace(/[^\r\n]/g, ' '));
}
export function locationAt(file: string, text: string, offset: number): SourceLocation {
    const before = text.slice(0, offset), line = before.split('\n').length - 1, column = offset - before.lastIndexOf('\n') - 1;
    return { file, line, column, endLine: line, endColumn: (text.split(/\r?\n/)[line] || '').length };
}
function balanced(text: string, start: number): { text: string; offset: number } | undefined {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
        if (text[i] === '(') { depth++; }
        if (text[i] === ')' && --depth === 0) { return { text: text.slice(start + 1, i), offset: start + 1 }; }
    }
    return undefined;
}
function chunks(text: string, separator: string): { text: string; offset: number }[] {
    let depth = 0, begin = 0;
    const parts = [];
    for (let i = 0; i <= text.length; i++) {
        if (text[i] === '(' || text[i] === '[') { depth++; }
        if (text[i] === ')' || text[i] === ']') { depth--; }
        if (i === text.length || text[i] === separator && depth === 0) { parts.push({ text: text.slice(begin, i), offset: begin }); begin = i + 1; }
    }
    return parts;
}
export function declaredUnits(project: HdlProject): DeclaredUnit[] {
    const documents = project.includedFilePaths.map(file => { const text = fs.readFileSync(file, 'utf8'); return { file, text, mask: sourceMask(text, project.language === 'vhdl') }; });
    const units: DeclaredUnit[] = [];
    for (const { file, text, mask } of documents) {
        const pattern = project.language === 'vhdl' ? /\bentity\s+([a-zA-Z]\w*)\s+is\b/gi : /\bmodule\s+([a-zA-Z_]\w*)\b/g;
        for (const match of mask.matchAll(pattern)) {
            const start = match.index!, name = match[1], rest = mask.slice(start + match[0].length), ports: DeclaredPort[] = [];
            if (project.language === 'vhdl') {
                const end = rest.search(/\bend\s*(?:entity(?:\s+\w+)?|\w+)?\s*;/i), region = end < 0 ? rest : rest.slice(0, end);
                const p = /\bport\s*\(/i.exec(region), list = p ? balanced(region, p.index + p[0].length - 1) : undefined;
                if (list) {
                    for (const chunk of chunks(list.text, ';')) {
                        const port = /^\s*(?:signal\s+)?([\w\s,]+)\s*:\s*(inout|in|out|buffer|linkage)\b\s*([^;]+)$/i.exec(chunk.text);
                        if (!port) { continue; }
                        for (const item of port[1].matchAll(/[a-zA-Z]\w*/g)) {
                            const offset = start + match[0].length + p!.index + p![0].length + chunk.offset + chunk.text.indexOf(port[1]) + item.index!;
                            ports.push({ name: item[0], direction: port[2].toLowerCase() === 'buffer' ? 'output' : ({ in: 'input', out: 'output' } as Record<string, string>)[port[2].toLowerCase()] || port[2].toLowerCase(), type: port[3].split(':=')[0].trim(), source: locationAt(file, text, offset) });
                        }
                    }
                }
                const implementation = documents.some(document => new RegExp('\\barchitecture\\s+\\w+\\s+of\\s+' + name + '\\s+is\\b', 'i').test(document.mask));
                units.push({ name, ports, source: locationAt(file, text, start), implementation });
            } else {
                const end = rest.search(/\bendmodule\b/), region = end < 0 ? rest : rest.slice(0, end);
                let begin = 0;
                const parameter = /^\s*#\s*\(/.exec(region);
                if (parameter) { const values = balanced(region, parameter[0].length - 1); if (values) { begin = values.offset + values.text.length + 1; } }
                const first = region.indexOf('(', begin), list = first >= 0 ? balanced(region, first) : undefined;
                let direction = '', type = '';
                if (list) {
                    for (const chunk of chunks(list.text, ',')) {
                        const part = /^\s*(?:(input|output|inout)\s+)?((?:(?:wire|reg|logic|signed|unsigned)\s+|\[[^\]]+\]\s*)*)([a-zA-Z_]\w*)/.exec(chunk.text);
                        if (!part) { continue; }
                        if (part[1]) { direction = part[1]; type = part[2].trim() || 'bit'; }
                        if (!direction) { continue; }
                        const offset = start + match[0].length + list.offset + chunk.offset + chunk.text.indexOf(part[3]);
                        ports.push({ name: part[3], direction, type, source: locationAt(file, text, offset) });
                    }
                }
                const bodyStart = list ? list.offset + list.text.length + 1 : 0;
                for (const declaration of region.slice(bodyStart).matchAll(/\b(input|output|inout)\s+([^;]+);/g)) {
                    const details = /^((?:(?:wire|reg|logic|signed|unsigned)\s+|\[[^\]]+\]\s*)*)([\s\S]*)$/.exec(declaration[2])!;
                    for (const item of details[2].split(',')) {
                        const name = /^\s*([a-zA-Z_]\w*)/.exec(item)?.[1];
                        if (!name || ports.some(port => port.name === name)) { continue; }
                        const offset = start + match[0].length + bodyStart + declaration.index! + declaration[0].indexOf(name);
                        ports.push({ name, direction: declaration[1], type: details[1].trim() || 'bit', source: locationAt(file, text, offset) });
                    }
                }
                units.push({ name, ports, source: locationAt(file, text, start), implementation: true, caseSensitive: true });
            }
        }
    }
    return units;
}
export function findDeclaredUnit(units: DeclaredUnit[], module: string, attributes?: any): DeclaredUnit | undefined {
    const names = [module, String(attributes?.hdlname || '').split(' ')[0], module.replace(/^.*\\/, '').replace(/_\d+$/, '')];
    const exact = units.find(unit => names.some(name => unit.caseSensitive ? name === unit.name : name.toLowerCase() === unit.name.toLowerCase()));
    if (exact) { return exact; }
    const matches = units.filter(unit => unit.caseSensitive ? module.startsWith(unit.name + '_') : module.toLowerCase().startsWith(unit.name.toLowerCase() + '_'));
    return matches.length === 1 ? matches[0] : undefined;
}

/** Project Top names are source declarations, never parameterized synthesis aliases. */
export function findProjectTop(units: DeclaredUnit[], name: string): DeclaredUnit | undefined {
    return units.find(unit=>unit.caseSensitive?unit.name===name:unit.name.toLowerCase()===name.toLowerCase());
}

/** Preview source dependencies. Elaborated netlist instances take precedence in the design tree. */
export function declaredInstances(project: HdlProject, units: DeclaredUnit[]): Map<string, DeclaredInstance[]> {
    const instances = new Map(units.map(unit => [unit.name, [] as DeclaredInstance[]]));
    for (const file of project.includedFilePaths) {
        const mask = sourceMask(fs.readFileSync(file, 'utf8'), project.language === 'vhdl');
        if (project.language === 'vhdl') {
            const boundaries = [...mask.matchAll(/\b(?:architecture\s+\w+\s+of\s+(\w+)\s+is|entity\s+\w+\s+is|package\s+(?:body\s+)?\w+\s+is|configuration\s+\w+\s+of)\b/gi)];
            for (const [index, architecture] of boundaries.entries()) {
                if (!architecture[1]) { continue; }
                const owner = findProjectTop(units, architecture[1]);
                if (!owner) { continue; }
                const body = mask.slice(architecture.index! + architecture[0].length, boundaries[index + 1]?.index);
                const pattern = /\b([a-zA-Z]\w*)\s*:\s*(?:entity\s+(?:[a-zA-Z]\w*\.)?|component\s+)?([a-zA-Z]\w*)(?:\s*\(\s*[a-zA-Z]\w*\s*\))?\s*(?=(?:generic|port)\s+map\s*\()/gi;
                for (const match of body.matchAll(pattern)) {
                    const target = findProjectTop(units, match[2]);
                    if (target) { instances.get(owner.name)!.push({ name:match[1], module:target.name }); }
                }
            }
            continue;
        }
        for (const declaration of mask.matchAll(/\bmodule\s+([a-zA-Z_]\w*)\b([\s\S]*?)\bendmodule\b/g)) {
            const owner = instances.get(declaration[1]);
            if (!owner) { continue; }
            const body = declaration[2];
            for (const match of body.matchAll(/\b([a-zA-Z_]\w*)\s*(?=#|[a-zA-Z_]\w*\s*(?:\[[^\]]+\]\s*)?\()/g)) {
                const target = findProjectTop(units, match[1]);
                if (!target) { continue; }
                let offset = match.index! + match[0].length;
                if (body[offset] === '#') {
                    const parameter = /^#\s*\(/.exec(body.slice(offset));
                    const values = parameter && balanced(body, offset + parameter[0].length - 1);
                    if (!values) { continue; }
                    offset = values.offset + values.text.length + 1;
                }
                let instance = /^\s*([a-zA-Z_]\w*)\s*(?:\[[^\]]+\]\s*)?\(/.exec(body.slice(offset));
                while (instance) {
                    owner.push({ name:instance[1], module:target.name });
                    const ports = balanced(body, offset + instance[0].length - 1);
                    if (!ports) { break; }
                    offset = ports.offset + ports.text.length + 1;
                    instance = /^\s*,\s*([a-zA-Z_]\w*)\s*(?:\[[^\]]+\]\s*)?\(/.exec(body.slice(offset));
                }
            }
        }
    }
    return instances;
}

import type { Fsm } from './engine';

export interface FsmLayout {
    width: number; height: number; aliases?: Record<string, string>;
    nodes: { id: string; x: number; y: number; width: number; height: number }[];
    /** Direction of the arrow that marks the initial state, in radians. */
    initialAngle?: number;
    edges: { indices: number[]; text: string; full?: string; label: { x: number; y: number; width: number; height: number }; points: { x: number; y: number }[]; path?: string; control?: { x: number; y: number } }[];
}

/** Splits `a ∧ (b ∨ c)` at one operator, leaving parentheses whole. */
export function splitTop(text: string, operator: '∧' | '∨'): string[] {
    const parts: string[] = []; let depth = 0, start = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '(') { depth++; } else if (text[i] === ')') { depth--; }
        else if (!depth && text[i] === operator) { parts.push(text.slice(start, i).trim()); start = i + 1; }
    }
    parts.push(text.slice(start).trim());
    return parts;
}

/** The integers for which `name > 3` (or its negation) holds, as closed ranges. */
function ranges(term: string): { name: string; set: [number, number][] } | undefined {
    const negated = /^¬\((.*)\)$/.exec(term), match = /^([\w.\[\]]+) (=|≠|>|<|≥|≤) (\d+)$/.exec(negated ? negated[1] : term);
    if (!match) { return undefined; }
    const value = Number(match[3]);
    const operator = negated ? ({ '=': '≠', '≠': '=', '>': '≤', '≤': '>', '<': '≥', '≥': '<' } as Record<string, string>)[match[2]] : match[2];
    const set: [number, number][] = operator === '=' ? [[value, value]] : operator === '≠' ? [[-Infinity, value - 1], [value + 1, Infinity]]
        : operator === '>' ? [[value + 1, Infinity]] : operator === '≥' ? [[value, Infinity]] : operator === '<' ? [[-Infinity, value - 1]] : [[-Infinity, value]];
    return { name: match[1], set };
}

/** Whether `known` being true already makes `term` true: `¬(n > 1)` says `¬(n > 2 ∧ button)`. */
function implies(known: string, term: string): boolean {
    const a = ranges(known), b = ranges(term);
    if (a && b) { return a.name === b.name && a.set.every(([low, high]) => b.set.some(([from, to]) => low >= from && high <= to)); }
    const product = /^¬\((.*)\)$/.exec(term), factors = product ? splitTop(product[1], '∧') : [];
    return factors.length > 1 && !factors.some(factor => splitTop(factor, '∨').length > 1) && factors.some(factor => implies(known, `¬(${factor})`));
}

/** Drops, one at a time, a term that another one of the same product already says. */
function withoutRedundant(terms: string[]): boolean {
    const index = terms.findIndex((term, i) => terms.some((other, j) => i !== j && implies(other, term)));
    if (index >= 0) { terms.splice(index, 1); }
    return index >= 0;
}

/** Removes what another guard already says: `x ∨ (¬x ∧ y)` reads `x ∨ y`. */
function simplify(guards: string[]): string[][] {
    const opposite = (term: string) => /^¬\(.*\)$/.test(term) ? term.slice(2, -1) : `¬(${term})`;
    let list = guards.map(guard => splitTop(guard, '∧'));
    for (let changed = true, rounds = 0; changed && rounds < 50; rounds++) {
        changed = false;
        for (const terms of list) { while (withoutRedundant(terms)) { changed = true; } }
        list = list.filter((terms, i) => !list.some((other, j) => i !== j && other.every(term => terms.includes(term)) && (other.length < terms.length || j < i)));
        for (const terms of list) {
            for (const other of list) {
                const index = other === terms ? -1 : other.findIndex(term => terms.includes(opposite(term)) && other.every(rest => rest === term || terms.includes(rest)));
                if (index >= 0) { terms.splice(terms.indexOf(opposite(other[index])), 1); changed = true; }
            }
        }
    }
    // `estado = PARADA` already says `estado ≠ ARRANQUE`.
    const equals = /^([\w.]+) = [\w']+$/, differs = /^¬\(([\w.]+) = [\w']+\)$|^([\w.]+) ≠ [\w']+$/;
    list = list.map(terms => terms.filter(term => { const match = differs.exec(term); return !match || !terms.some(other => equals.exec(other)?.[1] === (match[1] || match[2])); }));
    return list.map(terms => terms.length ? terms : ['siempre']);
}

/** The whole condition of an arrow, simplified, in one line: what the table and the inspector show. */
export function guardText(guards: string[]): string {
    const plain = (term: string) => term.replace(/(¬)\(([\w.\[\]']+)\)/g, '$1$2').replace(/^¬\(([\w.\[\]']+)\)$/, '¬$1').replace(/^¬\(([^()=<>≠≤≥∧∨]+?) = ([^()=<>≠≤≥∧∨]+)\)$/, '$1 ≠ $2');
    return simplify([...new Set(guards)]).sort((a, b) => a.join().length - b.join().length).map(terms => terms.map(plain).join(' ∧ ')).join(' ∨ ') || 'siempre';
}

/** Text next to an arrow: the whole guard, wrapped; only very long ones are cut (the inspector keeps them). */
export function guardSummary(guards: string[]): string {
    const width = 26, limit = 5, lines: string[] = [];
    const plain = (term: string) => term.replace(/^¬\(([\w.\[\]']+)\)$/, '¬$1').replace(/^¬\(([^()=<>≠≤≥∧∨]+?) = ([^()=<>≠≤≥∧∨]+)\)$/, '$1 ≠ $2');
    simplify([...new Set(guards)]).sort((a, b) => a.join().length - b.join().length).forEach((terms, alternative) => {
        let line = alternative ? '∨' : '';
        for (const [i, term] of terms.map(plain).entries()) {
            for (const [j, word] of term.split(' ').entries()) {
                const piece = (i && !j ? '∧ ' : '') + word;
                if (line && line !== '∨' && line.length + piece.length + 1 > width) { lines.push(line); line = piece; }
                else { line += (line ? ' ' : '') + piece; }
            }
        }
        lines.push(line);
    });
    return ((lines.length > limit ? [...lines.slice(0, limit - 1), '…'] : lines).join('\n') || 'siempre').replace(/¬\(([\w.\[\]']+)\)/g, '¬$1');
}

export async function layoutFsm(fsm: Fsm): Promise<FsmLayout | undefined> {
    if (!fsm.states.length || fsm.states.length > 64) { return undefined; }
    const groups = new Map<string, number[]>();
    fsm.transitions.forEach((transition, i) => { const key = JSON.stringify([transition.from, transition.to]); if (!groups.has(key)) { groups.set(key, []); } groups.get(key)!.push(i); });
    if (groups.size > 500) { return undefined; }
    const records = [...groups].map(([key, indices], i) => ({ id: 'e' + i, pair: JSON.parse(key) as string[], indices, text: guardSummary(indices.map(index => fsm.transitions[index].condition || 'in=' + fsm.transitions[index].input)) }));
    // Staying put under a long guard reads better as "otherwise"; the inspector keeps the whole condition.
    const otherwise = (record: { pair: string[] }, text: string) => record.pair[0] === record.pair[1] && text.split('\n').length > 2 && records.some(item => item.pair[0] === record.pair[0] && item.pair[1] !== record.pair[0]) ? 'en otro caso' : text;
    for (const record of records) { record.text = otherwise(record, record.text); }
    if (fsm.states.length <= 10) { return circularLayout(fsm, records); }
    const ELK = require('elkjs/lib/elk.bundled.js');
    const result = await new ELK().layout({
        id: 'fsm',
        layoutOptions: Object.fromEntries([
            ['elk.algorithm', 'layered'],
            ['elk.direction', 'RIGHT'],
            ['elk.edgeRouting', 'ORTHOGONAL'],
            ['elk.padding', '[top=32,left=32,bottom=32,right=32]'],
            ['elk.spacing.nodeNode', '100'],
            ['elk.spacing.edgeNode', '32'],
            ['elk.spacing.edgeEdge', '32'],
            ['elk.layered.spacing.nodeNodeBetweenLayers', '130'],
            ['elk.layered.spacing.edgeNodeBetweenLayers', '36'],
            ['elk.layered.spacing.edgeEdgeBetweenLayers', '36'],
            ['elk.edgeLabels.inline', 'false'],
            ['elk.edgeLabels.placement', 'CENTER'],
        ]),
        children: fsm.states.map(state => ({ id: state, width: 76, height: 76 })),
        edges: records.map(record => ({ id: record.id, sources: [record.pair[0]], targets: [record.pair[1]], labels: [{ text: record.text, width: longest(record.text) * 7.5 + 16, height: boxHeight(record.text) }] }))
    });
    return {
        width: result.width, height: result.height, nodes: result.children,
        edges: result.edges.map((edge: any) => { const record = records.find(item => item.id === edge.id)!; return { indices: record.indices, text: record.text, full: guardText(record.indices.map(index => fsm.transitions[index].condition || 'in=' + fsm.transitions[index].input)), label: edge.labels[0], points: edge.sections?.length ? [edge.sections[0].startPoint, ...(edge.sections[0].bendPoints || []), edge.sections[0].endPoint] : [] }; })
    };
}

const longest = (text: string) => Math.max(...text.split('\n').map(line => line.length));
const boxHeight = (text: string) => 9 + 15 * text.split('\n').length;

function circularLayout(fsm: Fsm, records: { id: string; pair: string[]; indices: number[]; text: string }[]): FsmLayout {
    const aliases: Record<string, string> = {};
    const terminal = fsm.inputNames?.find(name => /^(?:count|counter|cnt)\s*=\s*TICK_\w*\s*-\s*1$/i.test(name));
    if (terminal && !fsm.inputNames?.includes('tick')) { aliases.tick = terminal; }
    const count = fsm.states.length, width = count <= 3 ? 660 : count <= 6 ? 880 : 1180, height = count <= 3 ? 520 : count <= 6 ? 760 : 980, cx = width / 2, cy = height / 2 - (count <= 6 ? 30 : 0), radius = count <= 3 ? 130 : count <= 6 ? 230 : 330;
    const states = [...fsm.states].sort(), positions = new Map<string, { x: number; y: number; angle: number }>();
    states.forEach((state, i) => { const angle = fsm.states.length === 2 ? Math.PI * (i + 1) : -Math.PI / 2 - Math.PI / states.length + Math.PI * 2 * i / states.length; positions.set(state, { x: states.length === 1 ? cx : cx + radius * Math.cos(angle), y: states.length === 1 ? cy : cy + radius * Math.sin(angle), angle }); });
    const nodes = states.map(id => { const p = positions.get(id)!; return { id, x: p.x - 38, y: p.y - 38, width: 76, height: 76 }; });
    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => a.x < b.x + b.width + 8 && a.x + a.width + 8 > b.x && a.y < b.y + b.height + 8 && a.y + a.height + 8 > b.y;
    const placed = new Map<string, FsmLayout['edges'][number]>();
    const ordered = records.slice().sort((a, b) => Number(b.pair[0] === b.pair[1]) - Number(a.pair[0] === a.pair[1]));
    // Every arrow is traced before any text is placed, so that no text is put on top of one.
    type Point = { x: number; y: number };
    const curves: Point[][] = [];
    const sample = (points: Point[]) => Array.from({ length: 41 }, (_, step) => {
        let level = points;
        while (level.length > 1) { level = level.slice(1).map((point, k) => ({ x: level[k].x + (point.x - level[k].x) * step / 40, y: level[k].y + (point.y - level[k].y) * step / 40 })); }
        return level[0];
    });
    const shapes = new Map<string, { path: string; mx: number; my: number; nx: number; ny: number; control: Point }>();
    for (const record of ordered) {
        const a = positions.get(record.pair[0])!, b = positions.get(record.pair[1])!;
        if (!a || !b) { continue; }
        if (record.pair[0] === record.pair[1]) {
            const angle = states.length === 1 ? -Math.PI / 2 : a.angle, rx = Math.cos(angle), ry = Math.sin(angle), tx = -ry, ty = rx;
            const start = { x: a.x + rx * 28 + tx * 22, y: a.y + ry * 28 + ty * 22 }, end = { x: a.x + rx * 28 - tx * 22, y: a.y + ry * 28 - ty * 22 };
            const one = { x: a.x + rx * 105 + tx * 60, y: a.y + ry * 105 + ty * 60 }, two = { x: a.x + rx * 105 - tx * 60, y: a.y + ry * 105 - ty * 60 };
            curves.push(sample([start, one, two, end]));
            shapes.set(record.id, { path: `M${start.x} ${start.y} C${one.x} ${one.y} ${two.x} ${two.y} ${end.x} ${end.y}`, control: { x: a.x + rx * 105, y: a.y + ry * 105 }, mx: a.x + rx * 106, my: a.y + ry * 106, nx: rx, ny: ry });
        } else {
            const distance = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / distance, uy = (b.y - a.y) / distance;
            let nx = -uy, ny = ux;
            const paired = records.some(item => item.pair[0] === record.pair[1] && item.pair[1] === record.pair[0]);
            const outside = ((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny >= 0 ? 1 : -1;
            const curve = outside * (paired ? (record.pair[0] < record.pair[1] ? 54 : 115) : 52);
            const qx = (a.x + b.x) / 2 + nx * curve, qy = (a.y + b.y) / 2 + ny * curve, da = Math.hypot(qx - a.x, qy - a.y), db = Math.hypot(b.x - qx, b.y - qy);
            const sx = a.x + (qx - a.x) / da * 37, sy = a.y + (qy - a.y) / da * 37, ex = b.x - (b.x - qx) / db * 37, ey = b.y - (b.y - qy) / db * 37;
            curves.push(sample([{ x: sx, y: sy }, { x: qx, y: qy }, { x: ex, y: ey }]));
            nx *= outside; ny *= outside;
            shapes.set(record.id, { path: `M${sx} ${sy} Q${qx} ${qy} ${ex} ${ey}`, control: { x: qx, y: qy }, mx: (sx + 2 * qx + ex) / 4, my: (sy + 2 * qy + ey) / 4, nx, ny });
        }
    }
    const crossed = (box: { x: number; y: number; width: number; height: number }) => curves.filter(points => points.some(point => point.x > box.x - 2 && point.x < box.x + box.width + 2 && point.y > box.y - 2 && point.y < box.y + box.height + 2)).length;
    // The arrow of the initial state comes in from the side where it meets the fewest arrows.
    let initialAngle: number | undefined;
    const initial = fsm.reset ? positions.get(fsm.reset) : undefined;
    if (initial) {
        const stem = (angle: number) => sample([{ x: initial.x + Math.cos(angle) * 80, y: initial.y + Math.sin(angle) * 80 }, { x: initial.x + Math.cos(angle) * 42, y: initial.y + Math.sin(angle) * 42 }]);
        const hits = (angle: number) => stem(angle).filter(point => curves.some(points => points.some(other => Math.hypot(other.x - point.x, other.y - point.y) < 14))).length;
        const out = states.length === 1 ? -Math.PI / 2 : initial.angle;
        initialAngle = [-75, 75, -110, 110, 180, -45, 45].map(turn => out + turn * Math.PI / 180).map(angle => ({ angle, cost: hits(angle) })).sort((a, b) => a.cost - b.cost)[0].angle;
        curves.push(stem(initialAngle));
    }
    for (const record of ordered) {
        const shape = shapes.get(record.id);
        if (!shape) { continue; }
        const guards = record.indices.map(i => { let text = fsm.transitions[i].condition || 'in=' + fsm.transitions[i].input; if (terminal && aliases.tick) { text = text.split(terminal).join('tick'); } return text; });
        const summary = guardSummary(guards), text = record.pair[0] === record.pair[1] && summary.split('\n').length > 2 && records.some(item => item.pair[0] === record.pair[0] && item.pair[1] !== record.pair[0]) ? 'en otro caso' : summary, labelWidth = longest(text) * 7.2 + 12, labelHeight = boxHeight(text);
        const { path, mx, my, nx, ny, control } = shape;
        let best: { x: number; y: number; width: number; height: number } | undefined, bestCost = Infinity;
        for (const shift of [14, 34, 54, 74, -18, -38, 94]) {
            for (const tangent of [0, -32, 32, -64, 64]) {
                const box = { x: Math.max(12, Math.min(width - labelWidth - 12, mx + nx * shift - ny * tangent - labelWidth / 2)), y: Math.max(12, Math.min(height - labelHeight - 12, my + ny * shift + nx * tangent - labelHeight / 2)), width: labelWidth, height: labelHeight };
                const cost = [...boxes, ...nodes].filter(other => overlaps(box, other)).length * 10000 + crossed(box) * 600 + Math.abs(shift) * 2 + Math.abs(tangent) * 2;
                if (cost < bestCost) { best = box; bestCost = cost; }
            }
        }
        if (bestCost >= 600) {
            for (let y = 12; y < height - labelHeight - 12; y += 32) {
                for (let x = 12; x < width - labelWidth - 12; x += 24) {
                    const box = { x, y, width: labelWidth, height: labelHeight };
                    const cost = [...boxes, ...nodes].filter(other => overlaps(box, other)).length * 10000 + crossed(box) * 600 + Math.hypot(x + labelWidth / 2 - mx, y + labelHeight / 2 - my) + 100;
                    if (cost < bestCost) { best = box; bestCost = cost; }
                }
            }
        }
        boxes.push(best!); placed.set(record.id, { indices: record.indices, text, full: guardText(guards), label: best!, points: [], path, control });
    }
    return { width, height, aliases, initialAngle, nodes, edges: records.map(record => placed.get(record.id)!).filter(Boolean) };
}

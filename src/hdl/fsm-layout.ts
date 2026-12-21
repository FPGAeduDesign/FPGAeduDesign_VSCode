import type { Fsm } from './engine';

export interface FsmLayout {
    width: number; height: number; aliases?: Record<string, string>;
    nodes: { id: string; x: number; y: number; width: number; height: number }[];
    edges: { indices: number[]; text: string; label: { x: number; y: number; width: number; height: number }; points: { x: number; y: number }[]; path?: string; control?: { x: number; y: number } }[];
}

/** Short edge text remains a summary; the full KISS2 guard is retained in the inspector. */
export function guardSummary(guards: string[]): string {
    const compact = [...new Set(guards)].sort((a, b) => a.length - b.length).map(guard => guard.replace(/¬\(([\w.]+)\)/g, '¬$1').replace(/¬\(([\w.]+)\s*=\s*[^)]+\)/g, '$1 ≠ …').replace(/([\w.]+)\s*=\s*[^∧∨]+/g, '$1 = …').trim());
    const text = compact.length > 1 ? compact[0] + ' ∨ …' : compact[0] || 'siempre';
    return text.length > 22 ? text.slice(0, 19) + '…' : text;
}

export async function layoutFsm(fsm: Fsm): Promise<FsmLayout | undefined> {
    if (!fsm.states.length || fsm.states.length > 64) { return undefined; }
    const groups = new Map<string, number[]>();
    fsm.transitions.forEach((transition, i) => { const key = JSON.stringify([transition.from, transition.to]); if (!groups.has(key)) { groups.set(key, []); } groups.get(key)!.push(i); });
    if (groups.size > 500) { return undefined; }
    const records = [...groups].map(([key, indices], i) => ({ id: 'e' + i, pair: JSON.parse(key) as string[], indices, text: guardSummary(indices.map(index => fsm.transitions[index].condition || 'in=' + fsm.transitions[index].input)) }));
    if (fsm.states.length <= 6) { return circularLayout(fsm, records); }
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
        edges: records.map(record => ({ id: record.id, sources: [record.pair[0]], targets: [record.pair[1]], labels: [{ text: record.text, width: record.text.length * 7.5 + 16, height: 24 }] }))
    });
    return {
        width: result.width, height: result.height, nodes: result.children,
        edges: result.edges.map((edge: any) => { const record = records.find(item => item.id === edge.id)!; return { indices: record.indices, text: record.text, label: edge.labels[0], points: edge.sections?.length ? [edge.sections[0].startPoint, ...(edge.sections[0].bendPoints || []), edge.sections[0].endPoint] : [] }; })
    };
}

function circularLayout(fsm: Fsm, records: { id: string; pair: string[]; indices: number[]; text: string }[]): FsmLayout {
    const aliases: Record<string, string> = {};
    const terminal = fsm.inputNames?.find(name => /^(?:count|counter|cnt)\s*=\s*TICK_\w*\s*-\s*1$/i.test(name));
    if (terminal && !fsm.inputNames?.includes('tick')) { aliases.tick = terminal; }
    const width = fsm.states.length <= 3 ? 560 : 780, height = fsm.states.length <= 3 ? 440 : 650, cx = width / 2, cy = height / 2 - 30, radius = fsm.states.length <= 3 ? 105 : 200;
    const states = [...fsm.states].sort(), positions = new Map<string, { x: number; y: number; angle: number }>();
    states.forEach((state, i) => { const angle = fsm.states.length === 2 ? Math.PI * (i + 1) : -Math.PI / 2 - Math.PI / states.length + Math.PI * 2 * i / states.length; positions.set(state, { x: states.length === 1 ? cx : cx + radius * Math.cos(angle), y: states.length === 1 ? cy : cy + radius * Math.sin(angle), angle }); });
    const nodes = states.map(id => { const p = positions.get(id)!; return { id, x: p.x - 38, y: p.y - 38, width: 76, height: 76 }; });
    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => a.x < b.x + b.width + 8 && a.x + a.width + 8 > b.x && a.y < b.y + b.height + 8 && a.y + a.height + 8 > b.y;
    const placed = new Map<string, FsmLayout['edges'][number]>();
    const ordered = records.slice().sort((a, b) => Number(b.pair[0] === b.pair[1]) - Number(a.pair[0] === a.pair[1]));
    for (const record of ordered) {
        const a = positions.get(record.pair[0])!, b = positions.get(record.pair[1])!;
        if (!a || !b) { continue; }
        const guards = record.indices.map(i => { let text = fsm.transitions[i].condition || 'in=' + fsm.transitions[i].input; if (terminal && aliases.tick) { text = text.split(terminal).join('tick'); } return text; });
        const text = guardSummary(guards), labelWidth = text.length * 7.2 + 12;
        let path: string, mx: number, my: number, nx: number, ny: number, control: { x: number; y: number };
        if (record.pair[0] === record.pair[1]) {
            const angle = states.length === 1 ? -Math.PI / 2 : a.angle, rx = Math.cos(angle), ry = Math.sin(angle), tx = -ry, ty = rx;
            const sx = a.x + rx * 28 + tx * 22, sy = a.y + ry * 28 + ty * 22, ex = a.x + rx * 28 - tx * 22, ey = a.y + ry * 28 - ty * 22;
            path = `M${sx} ${sy} C${a.x + rx * 105 + tx * 60} ${a.y + ry * 105 + ty * 60} ${a.x + rx * 105 - tx * 60} ${a.y + ry * 105 - ty * 60} ${ex} ${ey}`;
            control = { x: a.x + rx * 105, y: a.y + ry * 105 };
            mx = a.x + rx * 106; my = a.y + ry * 106; nx = rx; ny = ry;
        } else {
            const distance = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / distance, uy = (b.y - a.y) / distance;
            nx = -uy; ny = ux;
            const paired = records.some(item => item.pair[0] === record.pair[1] && item.pair[1] === record.pair[0]);
            const outside = ((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny >= 0 ? 1 : -1;
            const curve = outside * (paired ? (record.pair[0] < record.pair[1] ? 54 : 115) : 52);
            const qx = (a.x + b.x) / 2 + nx * curve, qy = (a.y + b.y) / 2 + ny * curve, da = Math.hypot(qx - a.x, qy - a.y), db = Math.hypot(b.x - qx, b.y - qy);
            const sx = a.x + (qx - a.x) / da * 37, sy = a.y + (qy - a.y) / da * 37, ex = b.x - (b.x - qx) / db * 37, ey = b.y - (b.y - qy) / db * 37;
            path = `M${sx} ${sy} Q${qx} ${qy} ${ex} ${ey}`;
            control = { x: qx, y: qy };
            nx *= outside; ny *= outside;
            mx = (sx + 2 * qx + ex) / 4; my = (sy + 2 * qy + ey) / 4;
        }
        let best: { x: number; y: number; width: number; height: number } | undefined, bestCost = Infinity;
        for (const shift of [14, 34, 54, 74, -18, -38, 94]) {
            for (const tangent of [0, -32, 32, -64, 64]) {
                const box = { x: Math.max(12, Math.min(width - labelWidth - 12, mx + nx * shift - ny * tangent - labelWidth / 2)), y: Math.max(12, Math.min(height - 36, my + ny * shift + nx * tangent - 12)), width: labelWidth, height: 24 };
                const cost = [...boxes, ...nodes].filter(other => overlaps(box, other)).length * 10000 + Math.abs(shift) + Math.abs(tangent);
                if (cost < bestCost) { best = box; bestCost = cost; }
            }
        }
        if (bestCost >= 10000) {
            for (let y = 12; y < height - 36; y += 32) {
                for (let x = 12; x < width - labelWidth - 12; x += 24) {
                    const box = { x, y, width: labelWidth, height: 24 };
                    const cost = [...boxes, ...nodes].filter(other => overlaps(box, other)).length * 10000 + Math.hypot(x + labelWidth / 2 - mx, y + 12 - my) + 100;
                    if (cost < bestCost) { best = box; bestCost = cost; }
                }
            }
        }
        boxes.push(best!); placed.set(record.id, { indices: record.indices, text, label: best!, points: [], path, control });
    }
    return { width, height, aliases, nodes, edges: records.map(record => placed.get(record.id)!).filter(Boolean) };
}

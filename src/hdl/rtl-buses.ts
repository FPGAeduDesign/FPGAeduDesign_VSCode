export function busMark(x: number, y: number, width: number): any[] {
    return ['g', { class: 'rtl-bus-mark', 'data-width': width },
        ['path', { d: `M${x - 4} ${y + 4} L${x + 4} ${y - 4}`, fill: 'none', stroke: 'var(--rtl-wire,#424642)' }],
        ['text', { x: x + 5, y: y - 6, class: 'rtl-bus-width' }, String(width)],
        ['title', {}, width + ' bits']
    ];
}

interface Segment { x1: number; y1: number; x2: number; y2: number; }
interface Anchor { net: string; width: number; x: number; y: number; }

/** Mark an external bus once, on the real segment closest to one of its ports. */
export function addBusMarks(tree: any[], ports: Record<string, { bits: unknown[] }>, traverse: (tree: any[], callbacks: { enter: (node: any) => void }) => void): void {
    const segments = new Map<string, Segment[]>();
    const anchors: Anchor[] = [];
    const marked = new Set<string>();
    traverse(tree, { enter(node) {
        const attributes = node.attr || {};
        if (attributes['data-rtl-bus']) { marked.add('net_' + attributes['data-rtl-bus']); }
        if (node.name === 'line' && typeof attributes.class === 'string' && attributes.class.startsWith('net_')) {
            const segment = { x1: Number(attributes.x1), y1: Number(attributes.y1), x2: Number(attributes.x2), y2: Number(attributes.y2) };
            if (Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) < 12) { return; }
            const wires = segments.get(attributes.class) || [];
            wires.push(segment);
            segments.set(attributes.class, wires);
            return;
        }
        if (node.name !== 'g' || !['inputExt', 'outputExt'].includes(attributes['s:type'])) { return; }
        const port = ports[String(attributes.id).slice(5)];
        if (!port || port.bits.length < 2) { return; }
        const translation = /translate\((-?[\d.]+),\s*(-?[\d.]+)\)/.exec(attributes.transform || '');
        if (!translation) { return; }
        const x = Number(translation[1]) + (attributes['s:type'] === 'inputExt' ? Number(attributes['s:width']) || 30 : 0);
        const y = Number(translation[2]) + (Number(attributes['s:height']) || 20) / 2;
        anchors.push({ net: 'net_' + port.bits.join(','), width: port.bits.length, x, y });
    } });
    for (const { net, width, x, y } of anchors) {
        const wires = segments.get(net);
        if (!wires || marked.has(net)) { continue; }
        let bestDistance = Infinity;
        let placement: [number, number] | undefined;
        for (const wire of wires) {
            const first = Math.hypot(x - wire.x1, y - wire.y1), second = Math.hypot(x - wire.x2, y - wire.y2);
            const distance = Math.min(first, second);
            if (distance >= bestDistance) { continue; }
            const fraction = Math.min(.5, 12 / Math.hypot(wire.x2 - wire.x1, wire.y2 - wire.y1));
            const ratio = first <= second ? fraction : 1 - fraction;
            placement = [wire.x1 + ratio * (wire.x2 - wire.x1), wire.y1 + ratio * (wire.y2 - wire.y1)];
            bestDistance = distance;
        }
        if (placement) { tree.push(busMark(placement[0], placement[1], width)); marked.add(net); }
    }
}

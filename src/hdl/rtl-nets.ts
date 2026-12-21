/* eslint-disable @typescript-eslint/naming-convention -- SVG/XML require these exact external attribute names. */
import { createSignalNamer } from './rtl-names';
interface Segment { attrs: Record<string, string>; }
const translation = (value: string) => {
    const match = /translate\(\s*([\d.e+-]+)[ ,]+([\d.e+-]+)\s*\)/i.exec(value || '');
    return match ? [Number(match[1]), Number(match[2])] : undefined;
};
const coordinate = (x: number, y: number) => x.toFixed(3) + ',' + y.toFixed(3);

/** Attach electrical net identities and wide hit targets to the rendered routes. */
export function annotateRtlNets(tree: any[], module: any, traverse: any): void {
    const segments = new Map<string, Segment[]>(), points = new Map<string, Set<number>>();
    const nameOf = createSignalNamer(module), labelFor = (bits: number[]) => nameOf(bits) || 'Señal interna';
    traverse(tree, { enter(node: any) {
        const attrs = node.attr || {}, match = /^net_([\d,]+)$/.exec(attrs.class || '');
        if (!match || !['line','circle'].includes(node.name)) { return; }
        const key = match[1], bits = key.split(',').map(Number);
        attrs['data-rtl-net'] = key;
        attrs['data-rtl-label'] = labelFor(bits) + ' · ' + bits.length + (bits.length === 1 ? ' bit' : ' bits');
        if (node.name !== 'line') { return; }
        const list = segments.get(key) || [];
        list.push({ attrs }); segments.set(key, list);
        for (const [x,y] of [[attrs.x1,attrs.y1],[attrs.x2,attrs.y2]]) {
            const at = coordinate(Number(x), Number(y)), values = points.get(at) || new Set<number>();
            bits.forEach(bit => values.add(bit)); points.set(at, values);
        }
    } });
    traverse(tree, { enter(node: any) {
        if (node.name !== 'g' || !String(node.attr.id || '').startsWith('cell_')) { return; }
        const origin = translation(node.attr.transform), bits = new Set<number>();
        const name = node.attr.id.slice(5), source = module.cells?.[name];
        if (!origin) { return; }
        for (const child of node.full.slice(2)) {
            if (child?.[0] !== 'g' || child[1]?.['s:pid'] === undefined) { continue; }
            const attrs = child[1], point = translation(attrs.transform) || [Number(attrs['s:x']), Number(attrs['s:y'])];
            const raw = source?.connections?.[attrs['s:pid']] || module.ports?.[name]?.bits;
            const matches = [...(points.get(coordinate(origin[0] + point[0], origin[1] + point[1])) || [])]
                .filter(bit => !raw?.length || !raw.every((value: unknown) => typeof value === 'number') || raw.includes(bit));
            if (matches.length) { attrs['data-rtl-pin-bits'] = matches.join(','); }
            if (matches.length && String(attrs.class || '').split(' ').includes('rtl-terminal')) {
                attrs['data-rtl-net'] = matches.join(',');
                attrs['data-rtl-label'] = (attrs['data-rtl-name'] || labelFor(matches)) + ' · ' + matches.length + (matches.length === 1 ? ' bit' : ' bits');
                attrs.role = 'button'; attrs.tabindex = '0';
                attrs['aria-label'] = attrs['data-rtl-label'] + '. Ctrl+Enter: ver HDL';
            }
            matches.forEach(bit => bits.add(bit));
        }
        if (bits.size) { node.attr['data-rtl-bits'] = [...bits].join(','); }
    } });
    for (const [key, lines] of segments) {
        const label = lines[0].attrs['data-rtl-label'];
        const group: any[] = ['g', {
            'data-ui-only':'', 'data-rtl-net':key, 'data-rtl-label':label,
            class:'rtl-net-hit', role:'button', tabindex:'0', 'aria-label':'Seguir ' + label + '. Ctrl+Enter: ver HDL'
        }, ['title', {}, label + ' · Ctrl/Cmd+clic: ver HDL']];
        for (const { attrs } of lines) {
            group.push(['line', {
                x1:attrs.x1,x2:attrs.x2,y1:attrs.y1,y2:attrs.y2,stroke:'transparent',
                'stroke-width':'10','stroke-opacity':'0','vector-effect':'non-scaling-stroke','pointer-events':'stroke'
            }]);
        }
        tree.push(group);
    }
}

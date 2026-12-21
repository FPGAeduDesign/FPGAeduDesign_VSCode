/* eslint-disable @typescript-eslint/naming-convention -- SVG/XML require these exact external attribute names. */
interface Choice { port: string; when: { select: string; value: number }[]; }
export type MuxSelection = 'binary' | 'priority' | 'one-hot' | 'conditional';

export function muxSelection(choices: Choice[], selectors: string[], oneHot: boolean): MuxSelection {
    if (oneHot) { return 'one-hot'; }
    if (choices.length === 2 ** selectors.length && choices.every(choice => choice.when.length === selectors.length && selectors.every(pin => choice.when.some(value => value.select === pin)))) {
        const patterns = choices.map(choice => selectors.map(pin => choice.when.find(value => value.select === pin)!.value).join(''));
        if (new Set(patterns).size === choices.length) { return 'binary'; }
    }
    const depths = choices.map(choice => choice.when.length).sort((a,b) => a - b);
    const chain = [...selectors.map((_,index) => index + 1), selectors.length];
    if (selectors.length > 1 && depths.length === chain.length && depths.every((depth,index) => depth === chain[index])) { return 'priority'; }
    return 'conditional';
}

const shorten = (label: string, count: number) => label.length <= count ? label : label.slice(0, Math.max(1, count - 1)) + '…';
const controlLabel = (label: string, count: number) => label.length <= count ? label : label.slice(0, Math.ceil((count - 1) / 2)) + '…' + label.slice(-Math.floor((count - 1) / 2));

/** A bounded symbol with distinct data rows, real controls and electrical pin anchors. */
export function muxSymbol(cell: any, nameOf: (bits: (number | string)[]) => string | undefined): any[] {
    const info = cell.fpgaeduView, inputs = Object.keys(cell.connections).filter(pin => pin.startsWith('A'));
    const selectors = Object.keys(cell.connections).filter(pin => pin.startsWith('S'));
    const controls = Object.fromEntries(selectors.map(pin => [pin, nameOf(cell.connections[pin]) || pin]));
    const names = inputs.map((pin,index) => nameOf(cell.connections[pin]) || 'D' + index);
    const conditions = info.choices.map((choice: Choice) => choice.when.map(value => controls[value.select] + '=' + value.value).join(' ∧ '));
    const dataWidth = Math.max(32, Math.min(108, ...names.map(label => label.length * 6)));
    const conditionWidth = Math.max(48, Math.min(132, ...conditions.map((label: string) => label.length * 6)));
    const controlsWidth = Math.min(320, selectors.reduce((sum,pin) => sum + Math.min(12, controls[pin].length) * 6 + 14, 0));
    const width = Math.max(144, dataWidth + conditionWidth + 28, controlsWidth);
    const lead = 28, header = 20, height = Math.max(100, inputs.length * 28 + 44), mid = header + height / 2;
    const mode = ({ binary:'Binario', priority:'Prioridad', 'one-hot':'One-hot', conditional:'Condicional' } as Record<MuxSelection,string>)[info.selection as MuxSelection];
    const symbol: any[] = ['g', { 's:type':'compact_mux', 's:width':width + lead * 2, 's:height':height + header }, ['s:alias', { val:cell.type }]];
    symbol.push(['path', { d:`M${lead} ${header}L${lead + width} ${header + 18}V${header + height - 18}L${lead} ${header + height}Z`, class:'$cell_id' }]);
    symbol.push(['text', { x:lead + width / 2, y:12, 'text-anchor':'middle', class:'compact-mux-title' }, 'MUX ' + inputs.length + ':1' + (mode ? ' · ' + mode : '')]);
    const marked = new Set<string>();
    const pin = (name: string, x: number, y: number, title: string, direction: 'input' | 'output' | 'control') => {
        const bits = cell.connections[name], key = bits.join(','), bus = bits.length > 1 && !marked.has(key);
        const group: any[] = ['g', { 's:x':x, 's:y':y, 's:pid':name, transform:`translate(${x},${y})`, class:'rtl-terminal', 'data-rtl-name':nameOf(bits) || (direction === 'control' ? controls[name] : name), ...(bus ? { 'data-rtl-bus':key } : {}) }, ['title', {}, title], ['circle', { cx:0,cy:0,r:3.2,class:'rtl-terminal-dot' }]];
        group.push(['rect', { x:-5,y:-7,width:10,height:14,fill:'transparent',stroke:'none','data-ui-only':'',class:'rtl-pin-hit' }]);
        if (direction !== 'control') {
            const end = direction === 'input' ? lead : -lead;
            group.push(['line', { x1:0,y1:0,x2:end,y2:0,class:'compact-mux-lead' }]);
            if (bus) {
                const at = end / 2;
                group.push(['path', { d:`M${at - 4} 4L${at + 4} -4`, class:'compact-bus-slash' }]);
                group.push(['text', { x:at,y:-6,'text-anchor':'middle',class:'compact-bus-width' }, String(bits.length)]);
                marked.add(key);
            }
        }
        symbol.push(group); return group;
    };
    inputs.forEach((input,index) => {
        const condition = conditions[index], y = header + 24 + index * 28;
        const group = pin(input, 0, y, names[index] + ' · ' + condition + ' · ' + cell.connections[input].length + ' bit(s)', 'input');
        group.push(['text', { x:lead + 8,y:4,class:'compact-mux-data' }, shorten(names[index], Math.floor(dataWidth / 6))]);
        group.push(['text', { x:lead + dataWidth + 18,y:4,class:'compact-mux-condition' }, shorten(condition, Math.min(26, Math.floor((width - dataWidth - 28) / 6)))]);
    });
    selectors.forEach((select,index) => {
        const at = (index + 1) * width / (selectors.length + 1), y = header + height - 18 * at / width;
        const group = pin(select, lead + at, y, 'Control ' + controls[select], 'control');
        group.push(['text', { x:0,y:-6,'text-anchor':'middle',class:'compact-mux-select' }, controlLabel(controls[select], Math.max(3, Math.min(16, Math.floor(width / (selectors.length + 1) / 6))))]);
    });
    pin('Y', width + lead * 2, mid, 'Salida · ' + cell.connections.Y.length + ' bit(s)', 'output');
    return symbol;
}

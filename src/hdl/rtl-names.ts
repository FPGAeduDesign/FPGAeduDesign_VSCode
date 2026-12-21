type Bit = number | string;
interface NamedSignal { name: string; bits: Bit[]; offset?: number; upto?: number; }

/** Reuse declared names without inventing a bus for unrelated or permuted bits. */
export function createSignalNamer(module: any): (bits: Bit[]) => string | undefined {
    const exact = new Map<string, string>(), byBit = new Map<Bit, NamedSignal[]>();
    // GHDL names an instance output "<instance>_<port>" (u_fsm_lit) and registers "n102_q": the design's own name wins.
    const pinNames = new Set(Object.entries<any>(module.cells || {}).flatMap(([cell, value]) => Object.keys(value.connections || {}).map(pin => cell + '_' + pin)));
    const synthetic = (name: string) => pinNames.has(name) || /^n\d+(?:_[oq])?$/.test(name);
    const named = [...Object.entries<any>(module.ports || {}), ...Object.entries<any>(module.netnames || {})];
    // Inside a module the design's signal (count) names a wire before the port it also drives (lit).
    const ports = new Set(Object.keys(module.ports || {}));
    const entries = [...named.filter(([name]) => !synthetic(name) && !ports.has(name)), ...named.filter(([name]) => !synthetic(name) && ports.has(name)), ...named.filter(([name]) => synthetic(name))];
    for (const [name, net] of entries) {
        if (name.startsWith('$') || net.hide_name === 1 || net.attributes?.fpgaedu_generated || !Array.isArray(net.bits)) { continue; }
        const signal: NamedSignal = { ...net, name }, key = JSON.stringify(signal.bits);
        if (!exact.has(key)) { exact.set(key, name); }
        for (const bit of new Set<Bit>(signal.bits)) {
            const list = byBit.get(bit) || []; list.push(signal); byBit.set(bit, list);
        }
    }
    return bits => {
        if (!bits?.length) { return; }
        if (bits.every(bit => typeof bit === 'string')) {
            const value = [...bits].reverse().join('');
            return bits.length === 1 ? value : /^[01]+$/.test(value) ? '0x' + BigInt('0b' + value).toString(16).padStart(Math.ceil(bits.length / 4), '0') : value;
        }
        const named = exact.get(JSON.stringify(bits));
        if (named) { return named; }
        for (const signal of byBit.get(bits[0]) || []) {
            const positions = bits.map(bit => signal.bits.indexOf(bit));
            if (positions.some(index => index < 0) || positions.some((index, i) => i > 0 && index - positions[i - 1] !== 1)) { continue; }
            const indices = positions.map(index => (signal.offset || 0) + (signal.upto ? signal.bits.length - 1 - index : index));
            return signal.name + (bits.length === 1 ? '[' + indices[0] + ']' : '[' + indices.at(-1) + ':' + indices[0] + ']');
        }
    };
}

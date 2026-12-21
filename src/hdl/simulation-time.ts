const units = new Map([
    ['s', 1000000000000000n], ['ms', 1000000000000n], ['us', 1000000000n],
    ['ns', 1000000n], ['ps', 1000n], ['fs', 1n]
]);

/** The simulator arguments and the Icarus timeout use an exact integer number of femtoseconds. */
export function simulationTime(text: unknown, defaultUnit = ''): { femtoseconds: bigint; argument: string } | undefined {
    if (typeof text !== 'string' || text.length > 48) { return undefined; }
    const [, whole, fractional = '', suffix] = /^(\d+)(?:[.,](\d+))?\s*(fs|ps|ns|us|µs|μs|ms|s)?$/i.exec(text.trim()) || [];
    if (!whole) { return undefined; }
    const unit = (suffix || defaultUnit).toLowerCase().replace(/[µμ]/, 'u');
    const scale = units.get(unit);
    if (!scale) { return undefined; }
    const divisor = 10n ** BigInt(fractional.length);
    const scaled = BigInt(whole + fractional) * scale;
    if (scaled % divisor) { return undefined; }
    const femtoseconds = scaled / divisor;
    if (femtoseconds < 1n || femtoseconds > (1n << 63n) - 1n) { return undefined; }
    const [name, factor] = [...units].find(([, amount]) => femtoseconds % amount === 0n)!;
    return { femtoseconds, argument: (femtoseconds / factor).toString() + name };
}

export function interactiveStep(text: string): number | undefined {
    const time = simulationTime(text, 'ns');
    if (!time || time.femtoseconds % 1000000n) { return undefined; }
    const ns = Number(time.femtoseconds / 1000000n);
    return ns <= 1000000 ? ns : undefined;
}

export function timeLabel(ns: number): string {
    for (const [label, size] of [['s', 1e9], ['ms', 1e6], ['µs', 1e3]] as const) {
        if (ns >= size) { return Number((ns / size).toPrecision(8)) + ' ' + label; }
    }
    return ns + ' ns';
}

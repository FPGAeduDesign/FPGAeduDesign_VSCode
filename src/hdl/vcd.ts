export interface Signal { name: string; scope?: string; reference?: string; port?: string; direction?: string; width: number; range?: { left: number; right: number }; states?: Record<string, string>; changes: [number, string][]; }
export interface Trace { timescale: string; end: number; signals: Signal[]; truncated: boolean; partialTime?: boolean; }
export const vcdPreviewBytes = 25 * 1024 * 1024;
const maxSamples = 600000;

/** Digital VCD only. Preserve X/Z; never turn unknown values into zero. */
export function parseVcd(text: string, allowEmpty = false, prefixOnly = false): Trace {
    if (text.length > vcdPreviewBytes) { throw new Error('VCD mayor de 25 MiB para el visor integrado.'); }
    const scopes: string[] = [];
    const aliases = new Map<string, Signal[]>();
    const signals: Signal[] = [];
    const timescale = text.match(/\$timescale\s+([\s\S]*?)\s*\$end/)?.[1].replace(/\s+/g, ' ').trim() || '1 ns';
    let time = 0;
    let previousTime = 0;
    let events = 0;
    let truncated = false;
    let partialTime = prefixOnly;
    for (const line of (prefixOnly ? text.slice(0, text.lastIndexOf('\n') + 1) : text).split(/\r?\n/)) {
        const row = line.trim();
        const scope = row.match(/^\$scope\s+\S+\s+(\S+)\s+\$end/);
        if (scope) { scopes.push(scope[1]); continue; }
        if (row.startsWith('$upscope')) { scopes.pop(); continue; }
        const variable = row.match(/^\$var\s+\S+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end/);
        if (variable) {
            if (signals.length >= 200) { truncated = true; continue; }
            const signal: Signal = { name: [...scopes, variable[3]].join('.'), scope: scopes.join('.'), reference: variable[3], width: +variable[1], changes: [] };
            const range = /\[(-?\d+):(-?\d+)\]$/.exec(variable[3]);
            if (range && Math.abs(Number(range[1]) - Number(range[2])) + 1 === signal.width) {
                signal.range = { left: Number(range[1]), right: Number(range[2]) };
            }
            signals.push(signal);
            aliases.set(variable[2], [...(aliases.get(variable[2]) || []), signal]);
            continue;
        }
        if (/^#\d+$/.test(row)) {
            const next = Number(row.slice(1));
            if (!Number.isSafeInteger(next) || next < time) { throw new Error('Tiempo VCD fuera del rango admitido.'); }
            if (next > time) { previousTime = time; }
            time = next; continue;
        }
        const value = row.match(/^([01xXzZ])(\S+)$/) || row.match(/^[bB]([01xXzZ]+)\s+(\S+)$/);
        if (!value) { continue; }
        const targets = aliases.get(value[2]);
        if (!targets) { continue; }
        if (events + targets.length > maxSamples) { partialTime = true; break; }
        events += targets.length;
        for (const signal of targets) {
            const raw = value[1].toLowerCase();
            const bits = raw.padStart(signal.width, /[xz]/.test(raw[0]) ? raw[0] : '0');
            const last = signal.changes[signal.changes.length - 1];
            if (last?.[0] === time) { last[1] = bits; }
            else if (last?.[1] !== bits) { signal.changes.push([time, bits]); }
        }
    }
    if (!signals.length && !allowEmpty) { throw new Error('El VCD no contiene senales digitales compatibles.'); }
    if (partialTime) {
        time = previousTime;
        for (const signal of signals) {
            while (signal.changes.length && signal.changes[signal.changes.length - 1][0] > time) { signal.changes.pop(); }
        }
    }
    return { timescale, end: time, signals, truncated: truncated || partialTime, ...(partialTime ? { partialTime } : {}) };
}

export function valueAt(signal: Signal, time: number): string {
    let low = 0;
    let high = signal.changes.length;
    while (low < high) { const middle = (low + high) >>> 1; if (signal.changes[middle][0] <= time) { low = middle + 1; } else { high = middle; } }
    return low ? signal.changes[low - 1][1] : 'x'.repeat(signal.width);
}

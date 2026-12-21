import type { HdlProject } from './model';
import type { Trace } from './vcd';

/** Explicit display aliases, never inferred from state numbers or synthesis recoding. */
export function applyWaveformStates(project: HdlProject, trace: Trace): Trace {
    const maps=project.waveformStates;
    if(!maps) { return trace; }
    for(const signal of trace.signals) {
        const name=signal.name.replace(/\s*\[[^\]]*\]$/, ''),leaf=name.split('.').pop()!;
        const labels=maps[name]||maps[leaf];
        if(labels) { signal.states=Object.fromEntries(Object.entries(labels).filter(([code])=>code.length===signal.width)); }
    }
    return trace;
}

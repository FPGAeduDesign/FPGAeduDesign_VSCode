/**
 * The flow shown in the status bar: state, time and key result of every step from the sources to the board.
 * No VS Code here, so it can be tested on its own.
 */
export type StepId = 'check' | 'synth' | 'pnr' | 'pack' | 'program';
export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'cancelled';

export interface FlowStep {
    id: StepId; state: StepState;
    started?: number; ms?: number; percent?: number;
    result?: string; log?: string;
    /** Sources, pins or tools changed after this step ran. */
    stale?: boolean;
}

export const stepLabels: Record<StepId, string> = {
    check: 'Revisar código y pines', synth: 'Síntesis', pnr: 'Colocar y enrutar', pack: 'Generar bitstream', program: 'Programar FPGA'
};

/** Names that fit in the status bar. */
export const shortLabels: Record<StepId, string> = {
    check: 'Código', synth: 'Síntesis', pnr: 'Enrutado', pack: 'Bitstream', program: 'Programar'
};

export class Flow {
    public steps: FlowStep[] = [];
    public project = '';

    constructor(private now: () => number = Date.now) { }

    /** Forget any previous run and list the steps of this project as pending. */
    public reset(project: string, build: StepId[]): void {
        this.project = project;
        this.steps = [...build, 'program' as StepId].map(id => ({ id, state: 'pending' as StepState }));
    }

    public step(id: StepId): FlowStep | undefined { return this.steps.find(step => step.id === id); }

    public start(id: StepId): void {
        const step = this.step(id);
        if (!step) { return; }
        Object.assign(step, { state: 'running', started: this.now(), ms: undefined, percent: undefined, result: undefined, log: undefined, stale: false });
    }

    public finish(id: StepId, state: 'done' | 'failed' | 'cancelled', result?: string, log?: string): void {
        const step = this.step(id);
        if (!step) { return; }
        step.ms = step.started === undefined ? undefined : this.now() - step.started;
        Object.assign(step, { state, result, log, percent: undefined });
    }

    /** What already ran no longer matches the files on disk. */
    public markStale(): boolean {
        const ran = this.steps.filter(step => step.state === 'done' && !step.stale);
        for (const step of ran) { step.stale = true; }
        return ran.length > 0;
    }

    public get running(): boolean { return this.steps.some(step => step.state === 'running'); }

    public elapsed(step: FlowStep): number | undefined {
        return step.state === 'running' && step.started !== undefined ? this.now() - step.started : step.ms;
    }
}

export function duration(ms: number): string {
    if (ms < 60000) { return (ms / 1000).toFixed(1) + ' s'; }
    const seconds = Math.round(ms / 1000);
    return Math.floor(seconds / 60) + ' min ' + seconds % 60 + ' s';
}

/** Total cells of the design, from the raw output of Yosys (both report formats). The last total is the final one. */
export function cellCount(output: string): number | undefined {
    const totals = [...output.matchAll(/^\s*(?:Number of cells:\s*(\d+)|(\d+) cells)\s*$/gm)];
    const last = totals[totals.length - 1];
    return last ? Number(last[1] ?? last[2]) : undefined;
}

export interface Timing { mhz: number; target?: number; pass: boolean }

/** The tightest clock after routing: a failing one first, otherwise the one with the smallest margin. */
export function timing(output: string): Timing | undefined {
    const clocks = new Map<string, Timing>();
    for (const match of output.matchAll(/max frequency for clock +'([^']*)': +([\d.]+) MHz(?: +\((PASS|FAIL) at ([\d.]+) MHz\))?/gi)) {
        clocks.set(match[1], { mhz: Number(match[2]), target: match[4] ? Number(match[4]) : undefined, pass: match[3]?.toUpperCase() !== 'FAIL' });
    }
    const margin = (clock: Timing) => clock.mhz / (clock.target || 1);
    return [...clocks.values()].sort((a, b) => Number(a.pass) - Number(b.pass) || margin(a) - margin(b))[0];
}

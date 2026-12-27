import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';

/**
 * netlistsvg walks wide buses recursively. A few hundred bits, as newer Yosys leaves in multiplexers,
 * overflow the normal stack, so those diagrams are drawn again in a worker with a larger one.
 */
export async function renderSvg(skin: string, netlist: unknown): Promise<string> {
    const copy = JSON.stringify(netlist);
    try { return await require('netlistsvg').render(skin, netlist); }
    catch (error) {
        if (!(error instanceof RangeError)) { throw error; }
        return renderWithLargeStack(skin, JSON.parse(copy));
    }
}

export function renderWithLargeStack(skin: string, netlist: unknown): Promise<string> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: { skin, netlist }, resourceLimits: { stackSizeMb: 64 } });
        const timer = setTimeout(() => { void worker.terminate(); reject(new Error('El esquemático es demasiado grande: selecciona un módulo menor.')); }, 60000);
        const finish = (action: () => void) => { clearTimeout(timer); action(); void worker.terminate(); };
        worker.once('message', (result: { svg?: string; error?: string }) => finish(() => result.svg ? resolve(result.svg) : reject(new Error(result.error))));
        worker.once('error', error => finish(() => reject(error)));
    });
}

if (!isMainThread && workerData?.netlist) {
    new Promise<string>(done => done(require('netlistsvg').render(workerData.skin, workerData.netlist)))
        .then(svg => parentPort!.postMessage({ svg }), error => parentPort!.postMessage({ error: String(error) }));
}

// Genera docs/ondas.png de un ejemplo: ejecuta su testbench y captura la vista Ondas de la extensión.
// Uso: node scripts/publicar/ondas.cjs <filtro, p. ej. Lite-1k/09_semaforo> [desde hasta] [señal,señal…]
// "desde" y "hasta" van en ns; sin ellos se ve toda la simulación. Por defecto salen las señales del testbench (hasta 12).
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const { EXT, NAVEGADOR, ejemplos, ossCad, pagina, temporal } = require('./comun.cjs');
const [filtro, desde, hasta, elegidas] = process.argv.slice(2);
if (!filtro) { console.error('Falta el ejemplo, p. ej. Lite-1k/09_semaforo'); process.exit(2); }

(async () => {
    const { loadProject } = require(EXT + '/out/hdl/model'), { simulate } = require(EXT + '/out/hdl/engine');
    const { toolchainEnvironment } = require(EXT + '/out/utils/toolchain-environment');
    const bin = ossCad(), tools = { env: toolchainEnvironment(bin), ...Object.fromEntries(['yosys', 'ghdl', 'iverilog', 'vvp'].map(t => [t, path.join(bin, t)])) };
    const work = temporal('ondas');
    pagina('dark', work);
    try {
        for (const ejemplo of ejemplos().filter(e => e.tag.includes(filtro))) {
            const project = loadProject(path.join(ejemplo.carpeta, ejemplo.proyecto));
            if (!project.testBenches?.length) { console.log(ejemplo.tag, 'sin testbench'); continue; }
            const dir = fs.mkdtempSync(work + '/sim-');
            const { trace } = await simulate(project, tools, () => {}, undefined, dir);
            const hoja = s => s.name.split('.').pop().replace(/\s*\[.*$/, ''), arriba = Math.min(...trace.signals.map(s => s.name.split('.').length));
            const lista = elegidas?.split(',');
            if (process.env.LISTA) { console.log(JSON.stringify({ ...trace, signals: trace.signals.map(s => [s.name, s.width, s.changes?.length]) }).slice(0, 4000)); }
            trace.signals = lista ? lista.map(n => trace.signals.find(s => s.name.replace(/\s*\[.*$/, '').endsWith(n))).filter(Boolean) : trace.signals.filter(s => s.name.split('.').length === arriba).slice(0, 12);
            const browser = await puppeteer.launch({ executablePath: NAVEGADOR, headless: true, args: ['--allow-file-access-from-files'] });
            try {
                const page = await browser.newPage();
                if (desde && hasta) {
                    const unidad = { fs: 1e-6, ps: 1e-3, ns: 1, us: 1e3, ms: 1e6 }, [, n, u] = /(\d+)\s*([a-z]+)/.exec(trace.timescale), paso = n * unidad[u], fin = Math.min(trace.end, hasta / paso);
                    // Lo posterior a "hasta" se quita: el visor acerca como mucho 4096 veces.
                    for (const s of trace.signals) { s.changes = s.changes.filter(([t]) => t <= fin); }
                    trace.end = fin;
                    const final = fin * paso;
                    const vista = { cursor: +desde, cursorB: (+desde + +hasta) / 2, start: +desde, zoom: final / (hasta - desde) };
                    await page.evaluateOnNewDocument(estado => { globalThis.__estado = estado; }, { project: project.projectPath, mode: 'testbench', testbench: trace.signals.map(s => s.name), presentation: { testbench: vista } });
                }
                await page.setViewport({ width: 1404, height: 1000, deviceScaleFactor: 2 });
                await page.goto(`file://${work}/dark.html`);
                const post = message => page.evaluate(m => window.dispatchEvent(new MessageEvent('message', { data: m })), message);
                await post({ type: 'project', project: { name: project.name, language: project.language, board: '', top: project.top, path: project.projectPath, sources: [], testBenches: project.testBenches, simulation: project.simulation, constraintsFile: 'pins.cst' } });
                await post({ type: 'simulation', mode: 'testbench', trace });
                await new Promise(resolve => setTimeout(resolve, 900));
                if (process.env.LISTA) { await page.screenshot({ path: process.env.LISTA }); }
                const svg = await page.evaluate(() => FpgaeduGraphics.snapshot(document.querySelector('#waveDiagram svg')));
                await page.setViewport({ width: Math.ceil(svg.width), height: Math.ceil(svg.height), deviceScaleFactor: 2808 / svg.width });
                await page.setContent(`<style>body{margin:0}img{display:block;width:100%}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg.svg).toString('base64')}">`, { waitUntil: 'load' });
                fs.mkdirSync(path.join(ejemplo.carpeta, 'docs'), { recursive: true });
                await page.screenshot({ path: path.join(ejemplo.carpeta, 'docs/ondas.png') });
                console.log(ejemplo.tag, trace.signals.length, 'señales');
            } finally { await browser.close(); }
            fs.rmSync(dir, { recursive: true, force: true });
        }
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
})();

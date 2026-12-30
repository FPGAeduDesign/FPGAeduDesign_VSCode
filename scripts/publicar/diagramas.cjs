// Regenera docs/fsm_*.{svg,png} y docs/estructura.{svg,png} de los ejemplos con la vista real de la extensión.
// Uso: node scripts/publicar/diagramas.cjs [filtro, p. ej. Lite-1k/09_semaforo]
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const { EXT, NAVEGADOR, ejemplos, analizar, temporal } = require('./comun.cjs');
const work = temporal('diagramas'), H = EXT + '/resources/hdl';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function pagina(theme) {
    const colors = JSON.parse(fs.readFileSync(`${EXT}/resources/themes/fpgaedu-${theme}.json`)).colors;
    const vars = Object.entries(colors).map(([k, v]) => `--vscode-${k.replace(/\./g, '-')}:${v};`).join('') + '--vscode-editor-font-family:monospace;--vscode-font-family:sans-serif;--vscode-font-size:13px;';
    let html = fs.readFileSync(H + '/index.html', 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/__NONCE__/g, 'x').replace('__VIEW__', '').replace('__HOST__', 'panel')
        .replace('__STYLE__', 'file://' + H + '/workbench.css').replace('__ICONS__', 'file://' + EXT + '/node_modules/@vscode/codicons/dist/codicon.css').replace(/__I18N__/g, '');
    for (const [key, file] of Object.entries({ GRAPHICS: 'graphics.js', WAVES: 'waves.js', WORKFLOW: 'workflow.js', RESULT_LAYOUT: 'result-layout.js', SCRIPT: 'workbench.js' })) { html = html.replace('__' + key + '__', 'file://' + H + '/' + file); }
    html = html.replace('<head>', `<head><style>:root{${vars}}</style><script>window.acquireVsCodeApi=()=>({postMessage(){},getState:()=>({}),setState(){}})</script>`).replace('<body ', `<body class="vscode-${theme}" `);
    fs.writeFileSync(`${work}/${theme}.html`, html);
}

async function dibujar(browser, theme, data, view, out) {
    const page = await browser.newPage();
    try {
        await page.setViewport({ width: 1400, height: 1100 });
        await page.goto(`file://${work}/${theme}.html`);
        const post = message => page.evaluate(m => window.dispatchEvent(new MessageEvent('message', { data: m })), message);
        await post({ type: 'project', project: data.project });
        await post({ type: 'analysis', result: data.analysis });
        if (view.fsm !== undefined) { await post({ type: 'navigate', view: 'fsm' }); await post({ type: 'selectMachine', machine: view.fsm }); }
        else { await post({ type: 'navigate', view: 'schematic' }); await post({ type: 'schematic', ...view.schematic }); }
        await wait(900);
        const shot = await page.evaluate(selector => { const s = FpgaeduGraphics.snapshot(document.querySelector(selector)); return { w: s.width, h: s.height, svg: s.svg }; }, view.fsm !== undefined ? '#fsmDiagram svg' : '#diagram svg');
        // Los nombres internos llevan la carpeta temporal de quien genera: fuera, para no publicarla ni ensuciar el historial.
        if (out.endsWith('.svg')) { fs.writeFileSync(out, shot.svg.replace(/\$[^"'<>$]*?[\\/]fpgaedu-[a-z]+-\w+[\\/]/g, '$')); return; }
        const k = Math.min(2, 3000 / shot.w, 3000 / shot.h), width = Math.ceil(shot.w * k), height = Math.ceil(shot.h * k);
        await page.setViewport({ width, height });
        await page.setContent(`<style>body{margin:0}img{display:block;width:${width}px;height:${height}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(shot.svg).toString('base64')}">`, { waitUntil: 'load' });
        await page.screenshot({ path: out });
    } finally { await page.close(); }
}

(async () => {
    const { schematic } = require(EXT + '/out/hdl/engine'), { describeCells, hierarchyLinks } = require(EXT + '/out/hdl/presentation');
    pagina('light'); pagina('dark');
    let total = 0; const bad = [];
    for (const ejemplo of ejemplos().filter(e => e.tag.includes(process.argv[2] || ''))) {
        const docs = path.join(ejemplo.carpeta, 'docs');
        const have = fs.existsSync(docs) ? fs.readdirSync(docs).filter(f => /^(fsm_.*|estructura)\.svg$/.test(f)).map(f => f.slice(0, -4)) : [];
        if (!have.length) { continue; }
        let browser;
        try {
            const { project, result: r } = await analizar(ejemplo, work);
            const data = { project: { name: project.name, language: project.language, board: ejemplo.placa.replace(/-/g, ' '), top: project.top, path: project.projectPath, sources: [], testBenches: [], simulation: { top: '' }, constraintsFile: 'pins.cst' }, analysis: JSON.parse(JSON.stringify({ ...r, netlist: undefined, diagramNetlist: undefined })) };
            const views = new Map();
            if (have.includes('estructura')) { views.set('estructura', { schematic: { module: r.top, view: 'logic', svg: await schematic(r, r.top, 'logic'), cells: describeCells(project, r, r.top, 'logic'), links: hierarchyLinks(r, r.top, 'logic') } }); }
            r.fsms.forEach((machine, i) => {
                const label = (r.modules.find(m => m.name === machine.module)?.label || machine.module).replace(/_B.*$/, ''), signal = /\$fsm\$\\?([A-Za-z0-9_]+)\$/.exec(machine.cell)?.[1];
                views.set(`fsm_${label}_${signal}`, { fsm: i });
            });
            // Avisos: diagramas que ya no corresponden a ninguna máquina, o máquinas que aún no tienen diagrama en el README.
            for (const name of have.filter(n => !views.has(n))) { bad.push(`${ejemplo.tag}: ${name} ya no existe en el diseño`); }
            for (const name of views.keys()) { if (name.startsWith('fsm_') && !have.includes(name)) { bad.push(`${ejemplo.tag}: falta ${name} (añádelo al README del ejemplo)`); } }
            browser = await puppeteer.launch({ executablePath: NAVEGADOR, headless: true, args: ['--allow-file-access-from-files'] });
            for (const name of have.filter(n => views.has(n))) {
                for (const [theme, suffix, ext] of [['light', '', 'png'], ['dark', '-oscuro', 'png'], ['light', '', 'svg']]) { await dibujar(browser, theme, data, views.get(name), `${docs}/${name}${suffix}.${ext}`); total++; }
            }
            console.log(ejemplo.tag, have.length);
        } catch (error) { bad.push(`${ejemplo.tag}: ${String(error.message).slice(0, 200)}`); }
        finally { await browser?.close(); }
    }
    fs.rmSync(work, { recursive: true, force: true });
    console.log(`exportadas ${total}, avisos ${bad.length}`);
    if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1; }
})();

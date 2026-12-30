// Capturas de la extensión en un VS Code real y aparte (perfil temporal), copiadas a los repositorios que las muestran.
// Antes: npm run package:vsix. Abre una ventana unos 5 minutos: no la toques. Uso: node scripts/publicar/capturas.cjs
const fs = require('fs'), path = require('path');
const { execFileSync, spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const { EXT, BOARDS, PERFIL, WEB, ossCad, temporal } = require('./comun.cjs');

const work = temporal('capturas'), out = path.join(work, 'out'), PORT = 9333;
const EJEMPLO = path.join(BOARDS, 'Explorer-Edge-9k/examples/vhdl/09_semaforo'), demo = path.join(work, '09_semaforo');
const settingsFile = path.join(work, 'u/User/settings.json');
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
let code, browser, page;

async function until(what, test, seconds = 90) {
    for (let i = 0; i < seconds * 2; i++) { const value = await test(); if (value) { return value; } await wait(0.5); }
    throw new Error('No apareció a tiempo: ' + what);
}
/** Ejecuta `body` dentro de las vistas de la extensión; devuelve lo primero distinto de undefined. */
async function inView(body) {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    for (const target of targets.filter(t => t.url.startsWith('vscode-webview:'))) {
        const socket = new WebSocket(target.webSocketDebuggerUrl);
        const value = await new Promise(resolve => {
            const timer = setTimeout(resolve, 5000);
            socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `(()=>{for(const d of [document,...[...document.querySelectorAll('iframe')].map(f=>f.contentDocument).filter(Boolean)]){const r=(function(document){${body}})(d);if(r!==undefined)return r}})()` } }));
            socket.onmessage = event => { const message = JSON.parse(event.data); if (message.id === 1) { clearTimeout(timer); resolve(message.result.result?.value); } };
        });
        socket.close();
        if (value !== undefined) { return value; }
    }
}
const view = (what, body) => until(what, () => inView(body));
const choose = async (selector, match) => { await view(selector, `const e=document.querySelector('${selector}');if(!e)return;const o=[...e.options].find(o=>${match});if(!o)return;e.value=o.value;e.dispatchEvent(new Event('change'));return 1`); await wait(5); };
const representation = name => choose('#rtlView', `o.value==='${name}'`);

const KEYS = { rtl: 'fpgaedu.hdl.rtl', fsm: 'fpgaedu.hdl.fsm', simulate: 'fpgaedu.hdl.runSimulation', analyze: 'fpgaedu.hdl.analyze', pins: 'fpgaedu.hdl.pins', build: 'fpgaedu.hdl.build',
    welcome: 'fpgaedu.welcome', project: 'fpgaedu.projects.focus', quiet: 'notifications.clearAll', sidebar: 'workbench.action.closeSidebar', editors: 'workbench.action.closeAllEditors', panel: 'workbench.action.closePanel', maximize: 'workbench.action.toggleMaximizedPanel', join: 'workbench.action.joinAllGroups' };
async function command(name) {
    const key = 'ABCDEFGHIJKLMN'[Object.keys(KEYS).indexOf(name)];
    await page.keyboard.down('Control'); await page.keyboard.down('Alt'); await page.keyboard.press('Key' + key);
    await page.keyboard.up('Alt'); await page.keyboard.up('Control'); await wait(1.5);
}
async function openFile(name) {
    await page.keyboard.down('Control'); await page.keyboard.press('KeyP'); await page.keyboard.up('Control'); await wait(1);
    await page.keyboard.type(name); await wait(1.2); await page.keyboard.press('Enter'); await wait(2);
}
const closeTab = label => page.evaluate(text => [...document.querySelectorAll('.tabs-container .tab')].find(t => t.getAttribute('aria-label')?.includes(text))?.querySelector('.tab-actions a')?.click(), label);
const shot = async name => {
    // Las imágenes del esquemático y de los pines ocupan todo el ancho: con dos columnas saldrían mal recortadas.
    const columns = await page.evaluate(() => document.querySelectorAll('.part.editor .editor-group-container').length);
    if (/^(rtl|vista-|pines)/.test(name) && columns !== 1) { throw new Error(`${name}: hay ${columns} columnas de editor`); }
    await command('quiet'); await page.screenshot({ path: `${out}/${name}.png` }); console.log('captura', name); };
function theme(name) {
    const settings = JSON.parse(fs.readFileSync(settingsFile));
    settings['workbench.colorTheme'] = 'FPGAeduDesign ' + name;
    fs.writeFileSync(settingsFile, JSON.stringify(settings));
}

async function capturar() {
    await wait(6); await command('welcome'); await wait(4); await shot('bienvenida');

    await command('editors'); await command('project'); await wait(4);
    const row = await until('el proyecto en la barra lateral', () => page.evaluate(() => { const r = [...document.querySelectorAll('.monaco-list-row')].find(e => /semaforo/.test(e.textContent))?.getBoundingClientRect(); return r && { x: r.left + 30, y: r.top + r.height / 2 }; }));
    await page.mouse.click(row.x, row.y); await wait(2);
    await openFile('control.vhd'); await shot('proyecto');

    await command('analyze'); await view('el esquemático', `if(document.querySelector('#diagram svg'))return 1`); await wait(5);
    await command('sidebar'); await closeTab('control.vhd'); await wait(2);
    await representation('logic'); await shot('rtl');

    await command('editors'); await openFile('control.vhd'); await command('fsm'); await view('el diagrama de estados', `if(document.querySelector('#fsmDiagram svg circle'))return 1`); await wait(3); await shot('fsm');
    await view('la tabla', `const t=document.querySelector('.fsm-table');if(!t||!t.offsetParent)return;t.open=true;t.dispatchEvent(new Event('toggle'));setTimeout(()=>{document.querySelector('#transitions tbody tr:not(.fsm-stays)').click();t.scrollIntoView({block:'end'})},300);return 1`);
    await wait(3); await shot('fsm-tabla-completa');
    const box = await view('el recorte de la tabla', `const s=document.querySelector('#fsmSelection'),t=document.querySelector('.fsm-table');if(!s||!t||!t.offsetParent)return;const a=s.getBoundingClientRect(),b=t.getBoundingClientRect();return [a.top,b.bottom,b.width].join()`);

    await command('editors'); await command('rtl'); await wait(4);
    await choose('#modules', `/^control/.test(o.textContent)`);
    for (const name of ['interface', 'blocks', 'logic', 'compact', 'gates']) { await representation(name); await shot('vista-' + name); }

    await command('editors'); await command('pins'); await wait(8); await command('join'); await wait(3); await shot('pines');

    await command('editors'); await command('simulate'); await wait(30); await command('maximize'); await wait(4); await shot('ondas'); await command('maximize'); await command('panel');

    await command('editors'); await openFile('control.vhd'); await command('rtl'); await wait(4);
    await choose('#modules', `/^control/.test(o.textContent)`); await representation('blocks');
    await command('build'); await until('el bitstream', () => fs.existsSync(path.join(demo, 'semaforo.fs')), 300); await wait(3);
    await command('panel'); await shot('implementacion');

    await command('simulate'); await wait(30); await command('sidebar');
    const top = await page.evaluate(() => document.querySelector('.part.panel').getBoundingClientRect().top);
    await page.mouse.move(700, top); await page.mouse.down(); await page.mouse.move(700, 450, { steps: 10 }); await page.mouse.up(); await wait(1.5);
    await view('el botón de ajustar', `const b=document.querySelector('#fit');if(!b)return;b.click();return 1`);
    for (const name of ['Light', 'Dim', 'Dark']) { theme(name); await wait(8); await shot('tema-' + name.toLowerCase()); }
    return box;
}

/** Recorta, comprime y deja cada imagen en su repositorio. Solo se llega aquí si salieron todas. */
function repartir(box) {
    const magick = args => execFileSync('magick', args);
    const docs = path.join(EXT, 'docs/images'), png = (from, to, ...more) => magick([`${out}/${from}.png`, ...more, '-strip', '-colors', '256', 'PNG8:' + to]);
    for (const name of ['bienvenida', 'proyecto', 'rtl', 'fsm', 'ondas', 'pines', 'implementacion', 'tema-dark', 'tema-dim', 'tema-light']) { png(name, `${docs}/${name}.png`); }
    for (const name of ['interface', 'blocks', 'logic', 'compact', 'gates']) {
        png('vista-' + name, `${docs}/vista-${name}.png`, '-crop', '1390x650+49+185', '+repage', '-fuzz', '4%', '-trim', '+repage', '-bordercolor', '#0f1120', '-border', '24', '-resize', '720x460>');
    }
    // La tabla ocupa el panel derecho: su alto y ancho se miden en la propia vista.
    const [viewTop, bottom, width] = box.split(',').map(Number), height = Math.ceil(bottom - viewTop) + 16;
    png('fsm-tabla-completa', `${docs}/fsm-tabla.png`, '-gravity', 'SouthEast', '-crop', `${Math.ceil(width) + 24}x${height}+0+22`, '+repage');
    if (fs.existsSync(PERFIL)) { png('tema-dark', path.join(PERFIL, 'img/extension.png'), '-resize', '720x450'); }
    const web = path.join(WEB, 'src/assets/extension');
    if (!fs.existsSync(web)) { console.log('Web: la rama actual no tiene la sección de la extensión; no se copia.'); return; }
    for (const [from, name, y] of [['vista-blocks', 'rtl', 100], ['ondas', 'ondas', 30], ['pines', 'pines', 30]]) {
        magick([`${out}/${from}.png`, '-crop', `1390x737+49+${y}`, '+repage', '-resize', '1336x708!', '-quality', '88', `${web}/${name}.webp`]);
    }
}

(async () => {
    const version = require(EXT + '/package.json').version, vsix = path.join(EXT, `fpgaedudesign-${version}.vsix`);
    if (!fs.existsSync(vsix)) { throw new Error('Falta ' + vsix + ': ejecuta npm run package:vsix'); }
    for (const dir of ['u/User', 'ext', 'out']) { fs.mkdirSync(path.join(work, dir), { recursive: true }); }
    fs.cpSync(EJEMPLO, demo, { recursive: true, filter: source => !/\.fpgaedu_hdl|^docs|\.fs$|_pnr\.json$/.test(path.relative(EJEMPLO, source)) });
    fs.writeFileSync(settingsFile, JSON.stringify({ 'workbench.colorTheme': 'FPGAeduDesign Dark', 'workbench.startupEditor': 'none', 'fpgaedudesign.OssCadSuite.path': path.dirname(ossCad()), 'fpgaedudesign.language': 'es',
        'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'extensions.autoCheckUpdates': false, 'editor.minimap.enabled': false, 'workbench.tips.enabled': false, 'window.commandCenter': false,
        'workbench.layoutControl.enabled': false, 'chat.commandCenter.enabled': false, 'security.workspace.trust.enabled': false }));
    fs.writeFileSync(path.join(work, 'u/User/keybindings.json'), JSON.stringify(Object.values(KEYS).map((command, i) => ({ key: 'ctrl+alt+' + 'abcdefghijklmn'[i], command }))));
    const profile = ['--user-data-dir', path.join(work, 'u'), '--extensions-dir', path.join(work, 'ext')];
    execFileSync('code', [...profile, '--install-extension', vsix], { stdio: 'ignore' });
    code = spawn('code', [...profile, `--remote-debugging-port=${PORT}`, '--new-window', '--wait', demo], { stdio: 'ignore', detached: true });
    try {
        browser = await until('VS Code', () => puppeteer.connect({ browserURL: `http://127.0.0.1:${PORT}`, defaultViewport: null, targetFilter: t => !t.url().startsWith('vscode-webview:') }).catch(() => undefined));
        page = await until('la ventana', async () => (await browser.pages()).find(p => p.url().includes('workbench')));
        await page.setViewport({ width: 1440, height: 900 });
        repartir(await capturar());
        console.log('Listo. Revisa las imágenes antes de hacer commit (git diff --stat en cada repositorio).');
        fs.rmSync(work, { recursive: true, force: true });
    } catch (error) {
        console.error('FALLO:', error.message, '· capturas parciales en', out);
        process.exitCode = 1;
    } finally {
        // Solo se cierra la ventana que abrió este script.
        await browser?.close().catch(() => {});
        try { process.kill(-code.pid); } catch { /* ya estaba cerrado */ }
    }
})();

'use strict';
// Full student flow on real hardware: new projects via the real dialogs (typed with xdotool),
// analyze, RTL, FSM, simulate, build, detect and program the board in SRAM (never Flash).
const vscode = require('vscode'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const out = process.env.E2E_OUT, root = process.env.E2E_WS, steps = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const snap = tag => { try { fs.writeFileSync(out + '.snap', tag); } catch {} };
const xdo = (...args) => execFileSync('xdotool', args);
const focus = () => { const w = execFileSync('sh', ['-c', "xdotool search --name 'Extension Development Host' | tail -1"]).toString().trim(); if (w) { xdo('windowactivate', '--sync', w); } };
const typeIn = async (text, enter = true) => { focus(); await sleep(400); xdo('type', '--delay', '25', text); await sleep(500); if (enter) { xdo('key', 'Return'); } await sleep(900); };
const selectAllType = async text => { focus(); await sleep(300); xdo('key', 'ctrl+a'); await typeIn(text); };
async function step(name, fn, shot) {
    const t = Date.now();
    try { const note = await fn(); steps.push({ name, ok: true, ms: Date.now() - t, note: note || '' }); }
    catch (e) { steps.push({ name, ok: false, ms: Date.now() - t, note: String(e && e.message || e).split('\n')[0] }); }
    if (shot) { snap(shot); await sleep(2600); }
}
const wait = async (test, ms, what) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) { return; } await sleep(300); } throw new Error('tiempo agotado: ' + what); };
async function create(kind, name) {
    const parent = path.join(root, 'proyectos');
    fs.mkdirSync(parent, { recursive: true });
    const done = vscode.commands.executeCommand('fpgaedu.hdl.createProject');
    await sleep(1500);
    await typeIn(kind === 'empty' ? 'vac' : 'ejemplo');
    await typeIn('VHDL');
    await typeIn('Nano 9K');
    await selectAllType(parent + '/');
    await typeIn(name);
    await done;
    const file = path.join(parent, name, name + '.fpgaedudesign.json');
    await wait(() => fs.existsSync(file), 8000, 'crear ' + name);
    return file;
}
module.exports.run = async () => {
    const ext = vscode.extensions.getExtension('fpgaedudesign.fpgaedudesign');
    await ext.activate();
    await sleep(2500);
    let emptyDir, exampleDir;
    await step('Crear proyecto vacío (diálogos reales)', async () => {
        const file = await create('empty', 'contador_leds'); emptyDir = path.dirname(file);
        return fs.readdirSync(emptyDir).join(', ');
    }, 'vacio');
    await step('Abrir Placa y pines (proyecto vacío)', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.pins'); await sleep(2500); }, 'pines-vacio');
    await step('Crear proyecto de ejemplo (diálogos reales)', async () => {
        const file = await create('example', 'blink_vhdl'); exampleDir = path.dirname(file);
        return fs.readdirSync(exampleDir).join(', ');
    });
    await step('Analizar + RTL', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.analyze'); await vscode.commands.executeCommand('fpgaedu.hdl.rtl'); await sleep(1500); }, 'rtl');
    await step('FSM', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.fsm'); await sleep(1500); });
    await step('Simular testbench', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.simulate'); await sleep(4000); }, 'simulacion');
    const bit = () => { const f = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.fs$/.test(e.name)) f.push(p); } }; walk(exampleDir); return f; };
    await step('Verificar herramientas', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.verifyTools'); });
    await step('Detectar FPGA', async () => { await vscode.commands.executeCommand('fpgaedu.hdl.detect'); });
    await step('Programar en SRAM sin generar antes (un solo botón)', async () => {
        await vscode.commands.executeCommand('fpgaedu.hdl.program'); await sleep(800);
        const files = bit(); if (!files.length) { throw new Error('no se generó .fs'); }
        return 'bitstream generado solo: ' + path.relative(exampleDir, files[0]) + ' · ' + Math.round(fs.statSync(files[0]).size / 1024) + ' KB';
    }, 'programado');
    fs.writeFileSync(out, JSON.stringify({ steps, emptyDir, exampleDir }, null, 2));
};

'use strict';
// Hardware flow (programs the board in SRAM, never Flash): npm run test:e2e:flow
// Side where the code opens from RTL: E2E_SUITE=columnas npm run test:e2e
// Local UI test: opens VS Code with the extension, runs real commands and checks where each tab lands.
// npm run test:e2e                   → current compiled source
// E2E_VSIX=dist/x.vsix npm run ...   → a packaged VSIX
// CODE_PATH=/path/to/code            → a given VS Code (otherwise test-electron downloads one)
// Screenshots are saved to tests/e2e/.out/ when maim and xdotool are available (X11).
const path = require('path'), fs = require('fs'), os = require('os'), { execFile, execFileSync } = require('child_process');
const { runTests } = require('@vscode/test-electron');

const repo = path.resolve(__dirname, '../..');
const outDir = path.join(__dirname, '.out');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-e2e-'));
fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
const result = path.join(outDir, 'result.json');
const flow = process.env.E2E_SUITE === 'flow';

const ws = path.join(work, 'ws');
fs.mkdirSync(path.join(work, 'user', 'User'), { recursive: true });
fs.writeFileSync(path.join(work, 'user', 'User', 'settings.json'), JSON.stringify({ 'files.simpleDialog.enable': true, 'workbench.startupEditor': 'none' }));
fs.cpSync(path.join(repo, 'examples/hdl/demo-vhdl'), path.join(ws, 'demo-vhdl'), { recursive: true, filter: p => !p.includes('.fpgaedu_hdl') });

let extension = repo;
if (process.env.E2E_VSIX) {
    const unpacked = path.join(work, 'pkg');
    fs.mkdirSync(unpacked);
    execFileSync('unzip', ['-q', path.resolve(process.env.E2E_VSIX), '-d', unpacked]);
    extension = path.join(unpacked, 'extension');
}

const has = tool => { try { execFileSync('which', [tool], { stdio: 'ignore' }); return true; } catch { return false; } };
const canShoot = process.platform === 'linux' && has('maim') && has('xdotool');
let last = '';
const timer = setInterval(() => {
    let tag; try { tag = fs.readFileSync(result + '.snap', 'utf8'); } catch { return; }
    if (tag === last || !canShoot) { return; }
    last = tag;
    const file = path.join(outDir, 'shot-' + tag + '.png');
    execFile('sh', ['-c', `w=$(xdotool search --name 'Extension Development Host' | tail -1); [ -n "$w" ] && xdotool windowactivate --sync "$w" && sleep 1.2 && maim -i "$w" "${file}"`]);
}, 300);

runTests({
    vscodeExecutablePath: process.env.CODE_PATH,
    extensionDevelopmentPath: extension,
    extensionTestsPath: path.join(__dirname, { flow: 'flow.cjs', columnas: 'columnas.cjs' }[process.env.E2E_SUITE] || 'suite.cjs'),
    extensionTestsEnv: { E2E_OUT: result, E2E_WS: ws },
    launchArgs: [ws, '--user-data-dir', path.join(work, 'user'), '--extensions-dir', path.join(work, 'exts'),
        '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-extensions']
}).then(() => 0, () => 1).then(code => {
    clearInterval(timer);
    const data = fs.existsSync(result) ? JSON.parse(fs.readFileSync(result, 'utf8')) : {};
    const summary = data.results || (data.steps || []).map(s => (s.ok ? 'PASS ' : 'FAIL ') + s.name + ' · ' + (s.ms / 1000).toFixed(1) + ' s' + (s.note ? ' · ' + s.note : '')) ;
    if (!summary.length) { summary.push('FAIL sin resultado'); }
    const logs = path.join(work, 'user', 'logs');
    const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
    for (const file of walk(logs).filter(f => /FPGAeduDesign\.log$/.test(f))) { fs.copyFileSync(file, path.join(outDir, 'output-fpgaedudesign.log')); }
    if (flow && data.exampleDir) { fs.cpSync(path.dirname(data.exampleDir), path.join(outDir, 'proyectos'), { recursive: true }); }
    console.log(summary.join('\n'));
    if (canShoot) { console.log('Capturas: ' + outDir); }
    fs.rmSync(work, { recursive: true, force: true });
    process.exit(code);
});

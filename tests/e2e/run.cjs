'use strict';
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

const ws = path.join(work, 'ws');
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
    extensionTestsPath: path.join(__dirname, 'suite.cjs'),
    extensionTestsEnv: { E2E_OUT: result },
    launchArgs: [ws, '--user-data-dir', path.join(work, 'user'), '--extensions-dir', path.join(work, 'exts'),
        '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-extensions']
}).then(() => 0, () => 1).then(code => {
    clearInterval(timer);
    const summary = fs.existsSync(result) ? JSON.parse(fs.readFileSync(result, 'utf8')).results : ['FAIL sin resultado'];
    console.log(summary.join('\n'));
    if (canShoot) { console.log('Capturas: ' + outDir); }
    fs.rmSync(work, { recursive: true, force: true });
    process.exit(code);
});

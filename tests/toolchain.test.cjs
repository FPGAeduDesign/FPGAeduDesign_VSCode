const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { resolveToolchainBinPath, toolchainEnvironment } = require('../out/utils/toolchain-environment');

test('external binary directory takes priority and legacy suite roots remain usable', () => {
    assert.equal(resolveToolchainBinPath('/external/bin', '/suite'), path.resolve('/external/bin'));
    assert.equal(resolveToolchainBinPath('', '/suite'), path.resolve('/suite/bin'));
    assert.equal(resolveToolchainBinPath(undefined, '/suite/bin'), path.resolve('/suite/bin'));
    assert.equal(resolveToolchainBinPath('', ''), undefined);
});

test('Windows child processes preserve native environment and use one PATH key', () => {
    const inherited = { Path: 'C:\\Windows\\System32', SystemRoot: 'C:\\Windows', TEMP: 'C:\\Temp', GHDL_PREFIX: 'C:\\msys64\\ucrt64\\lib\\ghdl' };
    const result = toolchainEnvironment('C:\\msys64\\ucrt64\\bin', inherited, 'win32');
    assert.equal(result.SystemRoot, inherited.SystemRoot);
    assert.equal(result.TEMP, inherited.TEMP);
    assert.equal(result.GHDL_PREFIX, inherited.GHDL_PREFIX);
    assert.equal(result.Path, undefined);
    assert.match(result.PATH, /^C:\\msys64\\ucrt64\\bin;/);
    assert.ok(result.PATH.endsWith('C:\\Windows\\System32'));
    assert.equal(inherited.PATH, undefined);
});

test('POSIX child processes keep the host PATH and GHDL library settings', () => {
    const result = toolchainEnvironment('/opt/tools/bin', { PATH: '/usr/bin', GHDL_PREFIX: '/opt/ghdl/lib' }, 'linux');
    assert.equal(result.PATH, '/opt/tools/bin:/opt/tools/lib:/opt/tools/py3bin:/usr/bin');
    assert.equal(result.GHDL_PREFIX, '/opt/ghdl/lib');
});

test('common tool folders include Python virtualenvs and ~/.local/bin, and only extend PATH as a fallback', () => {
    const os = require('os'), fs = require('fs'), path = require('path');
    const { commonToolDirectories, findExecutable } = require('../out/utils/tool-search');
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-home-'));
    try {
        const scripts = process.platform === 'win32' ? 'Scripts' : 'bin';
        fs.mkdirSync(path.join(home, 'myenv', scripts), { recursive: true });
        fs.writeFileSync(path.join(home, 'myenv', 'pyvenv.cfg'), 'home = /usr/bin');
        fs.mkdirSync(path.join(home, 'notes', 'bin'), { recursive: true });
        fs.mkdirSync(path.join(home, '.local', 'bin'), { recursive: true });
        const found = commonToolDirectories(home);
        assert.ok(found.includes(path.join(home, 'myenv', scripts)), 'virtualenv found');
        assert.ok(found.includes(path.join(home, '.local', 'bin')));
        assert.ok(!found.includes(path.join(home, 'notes', 'bin')), 'plain folders are not venvs');
        const tool = process.platform === 'win32' ? 'gowin_pack.exe' : 'gowin_pack';
        fs.writeFileSync(path.join(home, 'myenv', scripts, tool), '');
        const env = toolchainEnvironment('', { PATH: '/usr/bin' }, process.platform, [path.join(home, 'myenv', scripts)]);
        const separator = process.platform === 'win32' ? ';' : ':';
        assert.equal(env.PATH.split(separator)[0], '/usr/bin', 'system PATH keeps priority');
        assert.equal(findExecutable('gowin_pack', env.PATH), path.join(home, 'myenv', scripts, tool));
        assert.equal(findExecutable('gowin_pack', '/usr/bin-that-does-not-exist'), undefined);
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('on Windows a tool from another suite gets its own bin and lib first in PATH (DLLs), only for that process', () => {
    const { environmentFor } = require('../out/utils/toolchain-environment');
    const env = { Path: 'C:\\msys64\\ucrt64\\bin;C:\\Windows', TEMP: 'C:\\t' };
    const result = environmentFor('C:\\Users\\a\\oss-cad-suite\\bin\\nextpnr-himbaechel.exe', env, 'win32');
    assert.equal(result.Path, 'C:\\Users\\a\\oss-cad-suite\\bin;C:\\Users\\a\\oss-cad-suite\\lib;C:\\msys64\\ucrt64\\bin;C:\\Windows');
    assert.equal(result.TEMP, 'C:\\t');
    assert.equal(env.Path, 'C:\\msys64\\ucrt64\\bin;C:\\Windows', 'the shared environment is not modified');
    assert.equal(environmentFor('nextpnr-himbaechel', env, 'win32'), env, 'bare names keep the environment');
    assert.equal(environmentFor('/opt/oss/bin/nextpnr-himbaechel', { PATH: '/usr/bin' }, 'linux').PATH, '/usr/bin', 'Linux wrappers set up their own libraries');
});

test('the Python behind gowin_pack: a script shebang, a pip .exe launcher, or the interpreter shipped beside it', () => {
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { pythonForTool, acceleratorInstallArgs } = require('../out/utils/python-for-tool');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-python-'));
    try {
        const script = path.join(dir, 'gowin_pack');
        const venv = path.join(dir, 'myenv-python3'); fs.writeFileSync(venv, '');
        fs.writeFileSync(script, '#!' + venv + '\nimport sys\n');
        assert.equal(pythonForTool(script, 'linux'), venv);
        fs.writeFileSync(script, '#!/nonexistent/python3\n');
        assert.notEqual(pythonForTool(script, 'linux'), '/nonexistent/python3', 'an interpreter that does not exist is never chosen');
        fs.writeFileSync(script, '#!/usr/bin/env python3\n');
        assert.equal(pythonForTool(script, 'linux'), 'python3');
        const launcher = path.join(dir, 'gowin_pack.exe');
        // On Windows the embedded interpreter must exist; elsewhere a Windows path is not absolute and is kept as is.
        const embedded = process.platform === 'win32' ? path.join(dir, 'python.exe') : 'C:\\msys64\\ucrt64\\bin\\python.exe';
        if (process.platform === 'win32') { fs.writeFileSync(embedded, ''); }
        fs.writeFileSync(launcher, Buffer.concat([Buffer.from([0x4d, 0x5a, 0, 1, 2]), Buffer.from('\0\0#!' + embedded + '\r\nPK\x03\x04', 'latin1')]));
        assert.equal(pythonForTool(launcher, 'win32'), embedded);
        const oss = path.join(dir, 'oss'); fs.mkdirSync(path.join(oss, 'bin'), { recursive: true }); fs.mkdirSync(path.join(oss, 'lib'));
        fs.writeFileSync(path.join(oss, 'bin', 'gowin_pack.exe'), 'MZ native launcher');
        fs.writeFileSync(path.join(oss, 'lib', 'python3.exe'), '');
        assert.equal(pythonForTool(path.join(oss, 'bin', 'gowin_pack.exe'), 'win32'), path.join(oss, 'bin', '..', 'lib', 'python3.exe'));
        assert.equal(pythonForTool(path.join(dir, 'missing'), 'linux'), undefined);
        assert.ok(acceleratorInstallArgs().includes('--only-binary=:all:'));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Apicula accelerator warnings become a single note in Output', () => {
    const { GowinPackStage } = require('../out/stages/gowin-pack');
    const { ToolchainStage } = require('../out/stages/stage');
    const logged = [];
    ToolchainStage.initialize('', { logToBoth: t => logged.push(t), logToRaw: t => logged.push(t), logToSummary: () => {}, writeToBoth: () => {} }, {});
    const stage = new GowinPackStage({ basePath: '.', name: 'x', board: 'tangnano9k' });
    const raw = 'C:\\oss\\apycula\\bitmatrix.py:60: UserWarning: Numpy is not available, performance will be degraded.\n  warnings.warn("Numpy is not available, performance will be degraded.")\nC:\\oss\\apycula\\crc16.py:19: UserWarning: fastcrc is not available, performance will be degraded.\n  warnings.warn("fastcrc is not available, performance will be degraded.")\nreal line\n';
    assert.equal(stage.filterRaw(raw), 'real line\n');
    stage.onCommandEnd();
    assert.ok(logged.some(line => /Apicula works without its optional accelerators \(fastcrc, numpy\)/.test(line)));
});

test('PowerShell installers: no "$name:" inside double quotes (PowerShell reads it as a scoped variable and the whole script fails to parse)', () => {
    const fs = require('node:fs'), path = require('node:path');
    for (const file of fs.readdirSync(path.join(__dirname, '..', 'scripts')).filter(name => name.endsWith('.ps1'))) {
        const text = fs.readFileSync(path.join(__dirname, '..', 'scripts', file), 'utf8');
        const bad = [...text.matchAll(/"[^"\n]*\$(?!env:|script:|global:|local:|using:)([A-Za-z_]\w*):[^"\n]*"/g)].map(match => match[0]);
        assert.deepEqual(bad, [], file);
    }
});

// The extension runs the installer with Windows PowerShell 5.1, which reads a file without BOM as ANSI: a "✓" then
// contains a quote character and breaks the script. PowerShell 7 (pwsh) does not show this.
test('the Windows installer is readable by Windows PowerShell 5.1', () => {
    const raw = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'install-tools.ps1'));
    assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 with BOM');
    assert.match(raw.toString('utf8'), /function Msys[\s\S]{0,600}\$ErrorActionPreference = 'Continue'/, 'stderr of pacman is not fatal');
    const text = raw.toString('utf8');
    assert.match(text, /& \$bash -l \$script/, 'the MSYS2 script path is a separate argument');
    assert.doesNotMatch(text, /Msys "[^\n]*`"/, '5.1 drops quotes embedded in a command string');
});

test('a tool setting may name its folder, and a virtualenv python runs gowin_pack as a module', () => {
    const fs = require('node:fs'), path = require('node:path');
    const { toolFile, pythonModuleArgs } = require('../out/utils/tool-search');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'fpgaedu-tool-'));
    const file = path.join(dir, 'openFPGALoader');
    fs.writeFileSync(file, '');
    assert.equal(toolFile('openFPGALoader', dir + path.sep), file);
    assert.equal(toolFile('yosys', dir), dir);
    assert.equal(toolFile('openFPGALoader', ''), '');
    assert.deepEqual(pythonModuleArgs('/home/a/myenv/bin/python'), ['-m', 'apycula.gowin_pack']);
    assert.deepEqual(pythonModuleArgs('C:\\venv\\Scripts\\python.exe'), ['-m', 'apycula.gowin_pack']);
    assert.deepEqual(pythonModuleArgs('/home/a/myenv/bin/gowin_pack'), []);
    fs.rmSync(dir, { recursive: true, force: true });
});

test('GHDL position comments are read with and without "#"', () => {
    const fs = require('node:fs'), path = require('node:path');
    const Module = require('node:module'), load = Module._load;
    Module._load = function (request, ...rest) { return request === 'vscode' ? {} : load.call(this, request, ...rest); };
    let remapGhdlSources;
    try { ({ remapGhdlSources } = require('../out/hdl/fsm-presentation')); } finally { Module._load = load; }
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'fpgaedu-mark-'));
    const source = path.join(dir, 'led.vhd');
    fs.writeFileSync(source, 'entity led is\nend;\narchitecture a of led is\nbegin\n  x <= y;\nend;\n');
    const project = { basePath: dir, includedFilePaths: [source] }, file = path.join(dir, 'converted.v');
    for (const open of ['/*', '/*#']) {
        const netlist = { modules: { led: { cells: { c: { attributes: { src: file + ':3.1-3.9' } } } } } };
        remapGhdlSources(project, netlist, { file, text: `module led;\n  ${open} led.vhd:5:3 */\n  assign x = y;\nendmodule\n` });
        assert.equal(netlist.modules.led.cells.c.attributes.src, source + ':5.3', open);
    }
    fs.rmSync(dir, { recursive: true, force: true });
});

test('tools get an ASCII alias of folders with accents; names like "Wilder. H" are left alone', () => {
    const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
    const { asciiText } = require('../out/utils/ascii-path');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-ascii-'));
    const dotted = path.join(root, 'Wilder. H'), accented = path.join(dotted, 'Diseño'), sibling = accented + ' 2';
    fs.mkdirSync(accented, { recursive: true });
    fs.writeFileSync(path.join(accented, 'top.v'), 'module top; endmodule\n');
    const before = { flag: process.env.FPGAEDU_ASCII_ALIAS, shared: process.env.PUBLIC };
    process.env.FPGAEDU_ASCII_ALIAS = '1'; process.env.PUBLIC = path.join(root, 'public');
    try {
        assert.equal(asciiText(path.join(dotted, 'top.v'), [dotted]), path.join(dotted, 'top.v'));
        const { asciiLaunch } = require('../out/utils/ascii-path');
        const launch = asciiLaunch('ghdl', ['--synth', path.join(accented, 'top.v')], os.tmpdir(), {});
        assert.match(launch.args[1], /^[\x20-\x7e]+$/, 'sources outside the working folder are aliased too');
        const script = asciiText(`read_verilog "${accented}/top.v"; write_json "${sibling}/x.json"`, [accented]);
        const alias = /read_verilog "([^"]+)\/top\.v"/.exec(script)[1];
        assert.match(alias, /^[\x20-\x7e]+$/);
        assert.equal(fs.realpathSync(path.join(alias, 'top.v')), fs.realpathSync(path.join(accented, 'top.v')));
        assert.ok(script.includes(sibling), 'a different folder that shares the prefix is not touched');
        const tcl = value => value.replace(/[\\"$\[\]]/g, '\\$&');
        const money = path.join(dotted, 'Señal $1');
        fs.mkdirSync(money);
        assert.doesNotMatch(asciiText(`yosys read_rtlil "${tcl(path.join(money, 'fsm.il'))}"`, [money]), /Se/, 'Tcl-escaped paths are rewritten too');
    } finally {
        for (const [name, value] of [['FPGAEDU_ASCII_ALIAS', before.flag], ['PUBLIC', before.shared]]) { if (value === undefined) { delete process.env[name]; } else { process.env[name] = value; } }
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test('English translation: exact texts, templates, concatenations and untouched user text', () => {
    const { createTranslator } = require('../resources/hdl/i18n.js');
    const tr = createTranslator(require('../resources/i18n/en.json'));
    assert.equal(tr('Analizar RTL'), 'Analyze RTL');
    assert.equal(tr('  Cancelar '), '  Cancel ');
    assert.equal(tr('La etapa GowinPackStage falló (2). Revisa Output · FPGAeduDesign.'), 'Stage GowinPackStage failed (2). Check Output · FPGAeduDesign.');
    assert.equal(tr('Ruta de gowinPack'), 'Path of gowinPack');
    assert.equal(tr('led_sweep_top'), 'led_sweep_top');
    assert.equal(tr('count = N'), 'count = N');
});

test('the welcome page speaks both languages and only opens the official links', () => {
    const Module = require('node:module'), load = Module._load;
    Module._load = function (request, ...rest) { return request === 'vscode' ? {} : load.call(this, request, ...rest); };
    let welcomeHtml;
    try { ({ welcomeHtml } = require('../out/welcome')); } finally { Module._load = load; }
    const root = require('node:path').join(__dirname, '..');
    for (const [lang, word] of [['es', 'Tu primer circuito en 4 pasos'], ['en', 'Your first circuit in 4 steps']]) {
        const html = welcomeHtml(lang, root, 'n', 'logo.png');
        assert.ok(html.includes(word));
        for (const id of ['youtube', 'tiktok', 'instagram', 'facebook', 'linkedin', 'github', 'whatsapp', 'telegram', 'paypal', 'star', 'web']) { assert.ok(html.includes(`data-link="${id}"`), id); }
        assert.doesNotMatch(html, /undefined/);
        assert.ok(html.includes('src="yape-qr.png"') && html.includes('data-open="donate"'));
        const first = welcomeHtml(lang, root, 'n', 'logo.png', 'ask', '<Ana>');
        assert.ok(first.includes('data-language="es"') && first.includes('data-language="en"'));
        assert.ok(!first.includes('data-link=') && !first.includes('machu_picchu'), 'only the language question the first time');
        const hello = welcomeHtml(lang, root, 'n', 'logo.png', 'hello', 'Ana');
        assert.ok(hello.includes('machu_picchu') && hello.includes('data-start="page"') && hello.includes(lang === 'es' ? '¡Hola, Ana!' : 'Hi, Ana!'));
        assert.ok(hello.includes(lang === 'es' ? '>bandera<' : '>flag<'), 'the signals are named in the chosen language');
        const meaning = lang === 'es' ? 'FPGA Educación &amp; Diseño' : 'FPGA Education &amp; Design';
        assert.ok(html.includes(meaning) && hello.includes(meaning) && first.includes('Educación') && first.includes('Education'), 'the name is spelled out');
        const themed = welcomeHtml(lang, root, 'n', 'logo.png', 'theme', 'Ana', 'keep');
        for (const id of ['keep', 'dark', 'dim', 'light']) { assert.ok(themed.includes(`data-theme="${id}"`), id); }
        assert.ok(themed.includes('data-theme="keep" aria-pressed="true"'), 'keeping your theme is the default');
        const asked = welcomeHtml(lang, root, 'n', 'logo.png', 'name', '<Ana">');
        assert.ok(asked.includes('value="&lt;Ana&quot;&gt;"') && asked.includes(lang === 'es' ? '¿Cómo te llamas?' : 'What is your name?'));
        assert.ok(first.indexOf('>Español<') < first.indexOf('>English<') && first.includes('class="main" data-language="es"'), 'Spanish first and highlighted');
        assert.doesNotMatch(first + hello + html, / style="/, 'inline styles are blocked by the page policy');
        assert.ok(html.includes(lang === 'es' ? 'Hecho en <b>Cusco - Perú</b>' : 'Made in <b>Cusco - Peru</b>'));
    }
});

test('every manifest text has a Spanish and an English version', () => {
    const used = [...require('node:fs').readFileSync(require('node:path').join(__dirname, '../package.json'), 'utf8').matchAll(/%(fpgaedu\.\d+)%/g)].map(match => match[1]);
    for (const file of ['../package.nls.json', '../package.nls.es.json']) { assert.deepEqual(used.filter(key => !require(file)[key]), [], file); }
});

test('a webview translates what it shows now and what appears later, leaving code alone', async () => {
    const fs = require('node:fs'), path = require('node:path'), { JSDOM } = require('jsdom');
    const dom = new JSDOM('<body><button title="Cancelar">Analizar RTL</button><pre>Cancelar</pre><p id="p"></p></body>', { runScripts: 'outside-only' });
    dom.window.eval(fs.readFileSync(path.join(__dirname, '../resources/hdl/i18n.js'), 'utf8'));
    dom.window.FpgaeduI18n.start(require('../resources/i18n/en.json'));
    await new Promise(resolve => setTimeout(resolve, 20));
    const d = dom.window.document;
    d.getElementById('p').textContent = 'Analizando RTL…';
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(d.querySelector('button').textContent, 'Analyze RTL');
    assert.equal(d.querySelector('button').title, 'Cancel');
    assert.equal(d.querySelector('pre').textContent, 'Cancelar');
    assert.equal(d.getElementById('p').textContent, 'Analyzing RTL…');
    dom.window.close();
});

test('the greeting uses the first name and ignores generic accounts', () => {
    const Module = require('node:module'), load = Module._load;
    Module._load = function (request, ...rest) { return request === 'vscode' ? {} : load.call(this, request, ...rest); };
    let friendlyName;
    try { ({ friendlyName } = require('../out/welcome')); } finally { Module._load = load; }
    assert.equal(friendlyName('Ana María Quispe', 'aq'), 'Ana');
    assert.equal(friendlyName('', 'roly'), 'Roly');
    for (const account of ['user', 'Admin', 'estudiante01', 'root', '']) { assert.equal(friendlyName('', account), '', account); }
});

test('first run: language, name, theme, greeting and page', async () => {
    const Module = require('node:module'), load = Module._load, root = require('node:path').join(__dirname, '..');
    const settings = {}, state = new Map(), listeners = {}, notices = [];
    let receive;
    const panel = { webview: { asWebviewUri: uri => uri, onDidReceiveMessage: handler => { receive = handler; } }, onDidDispose() {}, reveal() {} };
    const vscode = {
        Uri: { joinPath: () => 'logo.png' }, ViewColumn: { One: 1 }, ConfigurationTarget: { Global: 1 }, ExtensionMode: { Test: 3 },
        env: { language: 'en' }, commands: { registerCommand: () => ({}), executeCommand: async () => {} },
        window: { createWebviewPanel: () => panel, showInformationMessage: async text => { notices.push(text); } },
        workspace: {
            getConfiguration: () => ({ get: (key, fallback) => settings[key] ?? fallback, inspect: key => ({ globalValue: settings[key] }), update: async (key, value) => { settings[key] = value; listeners.change({ affectsConfiguration: () => true }); } }),
            onDidChangeConfiguration: handler => { listeners.change = handler; return {}; }
        }
    };
    Module._load = function (request, ...rest) { return request === 'vscode' ? vscode : load.call(this, request, ...rest); };
    const fresh = () => { for (const key of Object.keys(require.cache)) { if (/out[\\/](welcome|themes|i18n|utils[\\/]settings)\.js$/.test(key)) { delete require.cache[key]; } } };
    try {
        fresh();
        require('../out/welcome').registerWelcome({ subscriptions: [], extensionMode: 1, extensionUri: { fsPath: root }, globalState: { get: key => state.get(key), update: async (key, value) => { state.set(key, value); } } });
        await new Promise(resolve => setTimeout(resolve, 20));
        assert.ok(panel.webview.html.includes('data-language="en"') && !panel.webview.html.includes('machu_picchu'));
        await receive({ language: 'es' });
        assert.ok(panel.webview.html.includes('¿Cómo te llamas?'));
        settings.colorTheme = 'Mi tema';
        await receive({ name: '  Ana  ' });
        assert.ok(panel.webview.html.includes('data-theme="keep" aria-pressed="true"'));
        await receive({ theme: 'light' });
        assert.equal(settings.colorTheme, 'FPGAeduDesign Light');
        assert.ok(panel.webview.html.includes('data-theme="light" aria-pressed="true"'));
        await receive({ theme: 'keep' });
        assert.equal(settings.colorTheme, 'Mi tema', 'keeping your theme gives it back');
        await receive({ start: 'hello' });
        assert.ok(panel.webview.html.includes('¡Hola, Ana!') && panel.webview.html.includes('machu_picchu'));
        assert.equal(notices.length, 0, 'the reload notice waits for the start button');
        await receive({ start: 'page' });
        assert.ok(panel.webview.html.includes('Tu primer circuito'));
        assert.equal(notices.length, 1);
        assert.equal(state.get('fpgaedu.name'), 'Ana');
    } finally { Module._load = load; fresh(); }
});

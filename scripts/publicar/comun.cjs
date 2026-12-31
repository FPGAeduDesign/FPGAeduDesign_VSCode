// Rutas y análisis compartidos por los scripts de publicación. Los repositorios se esperan uno al lado del otro.
const fs = require('fs'), path = require('path'), os = require('os');
const EXT = path.resolve(__dirname, '../..'), RAIZ = path.dirname(EXT);
const BOARDS = path.join(RAIZ, 'development_boards'), PERFIL = path.join(RAIZ, 'perfil-github'), WEB = path.join(RAIZ, 'fpgaedudesign-web');
const NAVEGADOR = process.env.NAVEGADOR || '/usr/bin/brave';

function ossCad() {
    const tools = path.join(os.homedir(), 'tools');
    const found = [process.env.OSS_CAD_BIN,
        ...(fs.existsSync(tools) ? fs.readdirSync(tools).filter(n => n.startsWith('oss-cad')).sort().reverse().map(n => path.join(tools, n, 'oss-cad-suite/bin')) : []),
        path.join(os.homedir(), 'oss-cad-suite/bin')].find(dir => dir && fs.existsSync(path.join(dir, 'yosys')));
    if (!found) { throw new Error('No encuentro OSS CAD Suite; define OSS_CAD_BIN'); }
    return found;
}

/** Todos los ejemplos VHDL con proyecto: { tag, placa, nombre, carpeta, proyecto }. */
function ejemplos() {
    const list = [];
    for (const placa of fs.readdirSync(BOARDS).filter(n => /^(Explorer|Kallpax)-/.test(n)).sort()) {
        const base = path.join(BOARDS, placa, 'examples/vhdl');
        if (!fs.existsSync(base)) { continue; }
        for (const nombre of fs.readdirSync(base).sort()) {
            const carpeta = path.join(base, nombre);
            const proyecto = fs.statSync(carpeta).isDirectory() && fs.readdirSync(carpeta).find(f => f.endsWith('.fpgaedudesign.json'));
            if (proyecto) { list.push({ tag: placa.replace('Explorer-', '') + '/' + nombre, placa, nombre, carpeta, proyecto }); }
        }
    }
    return list;
}

/** Analiza una copia del ejemplo, para no escribir nada dentro del repositorio. */
async function analizar(ejemplo, work) {
    const { loadProject } = require(EXT + '/out/hdl/model'), { analyze } = require(EXT + '/out/hdl/engine');
    const { toolchainEnvironment } = require(EXT + '/out/utils/toolchain-environment');
    const bin = ossCad(), tools = { env: toolchainEnvironment(bin), ...Object.fromEntries(['yosys', 'ghdl', 'iverilog', 'vvp'].map(t => [t, path.join(bin, t)])) };
    const dir = path.join(work, 'ejemplo');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.cpSync(ejemplo.carpeta, dir, { recursive: true, filter: source => !/\.fpgaedu_hdl|^docs|\.fs$/.test(path.relative(ejemplo.carpeta, source)) });
    const project = loadProject(path.join(dir, ejemplo.proyecto));
    return { project, result: await analyze(project, tools, () => {}) };
}

/** Página de la vista real de la extensión, lista para abrirla con puppeteer. */
function pagina(theme, work) {
    const H = EXT + '/resources/hdl';
    const colors = JSON.parse(fs.readFileSync(`${EXT}/resources/themes/fpgaedu-${theme}.json`)).colors;
    const vars = Object.entries(colors).map(([k, v]) => `--vscode-${k.replace(/\./g, '-')}:${v};`).join('') + '--vscode-editor-font-family:monospace;--vscode-font-family:sans-serif;--vscode-font-size:13px;';
    let html = fs.readFileSync(H + '/index.html', 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/__NONCE__/g, 'x').replace('__VIEW__', '').replace('__HOST__', 'panel')
        .replace('__STYLE__', 'file://' + H + '/workbench.css').replace('__ICONS__', 'file://' + EXT + '/node_modules/@vscode/codicons/dist/codicon.css').replace(/__I18N__/g, '');
    for (const [key, file] of Object.entries({ GRAPHICS: 'graphics.js', WAVES: 'waves.js', WORKFLOW: 'workflow.js', RESULT_LAYOUT: 'result-layout.js', SCRIPT: 'workbench.js' })) { html = html.replace('__' + key + '__', 'file://' + H + '/' + file); }
    html = html.replace('<head>', `<head><style>:root{${vars}}</style><script>window.acquireVsCodeApi=()=>({postMessage(){},getState:()=>globalThis.__estado||({}),setState(){}})</script>`).replace('<body ', `<body class="vscode-${theme}" `);
    fs.writeFileSync(`${work}/${theme}.html`, html);
}

const temporal = nombre => fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-' + nombre + '-'));
module.exports = { EXT, RAIZ, BOARDS, PERFIL, WEB, NAVEGADOR, ossCad, ejemplos, analizar, pagina, temporal };

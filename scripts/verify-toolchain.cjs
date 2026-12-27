/**
 * Before adopting new tool versions: run everything the extension does, on real projects.
 *   npm run verify:toolchain -- <tool bin folder, or "path"> <folder with projects> [...]
 * Each project is analyzed (RTL and state diagrams), drawn, simulated and built down to the bitstream.
 * The projects are copied to a temporary folder first, and the board is never programmed.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { loadProject } = require('../out/hdl/model');
const { analyze, schematic, simulate } = require('../out/hdl/engine');
const { ToolchainStage } = require('../out/stages/stage');
const { getBuildStages } = require('../out/stages');
const { toolchainEnvironment } = require('../out/utils/toolchain-environment');

const [binArgument, ...folders] = process.argv.slice(2);
if (!binArgument || !folders.length) { console.error('Usage: npm run verify:toolchain -- <bin|path> <projects folder> [...]'); process.exit(2); }
const bin = binArgument === 'path' ? '' : path.resolve(binArgument);
const tools = { env: toolchainEnvironment(bin), ...Object.fromEntries(['yosys', 'ghdl', 'iverilog', 'vvp'].map(tool => [tool, bin ? path.join(bin, tool) : tool])) };

function projects(folder) {
    const entries = fs.readdirSync(folder, { withFileTypes: true });
    const own = entries.filter(entry => entry.isFile() && entry.name.endsWith('.fpgaedudesign.json')).map(entry => path.join(folder, entry.name));
    return own.length ? own : entries.filter(entry => entry.isDirectory() && !entry.name.startsWith('.')).flatMap(entry => projects(path.join(folder, entry.name)));
}

async function verify(file, work) {
    const copy = path.join(work, path.basename(path.dirname(file)));
    fs.cpSync(path.dirname(file), copy, { recursive: true, filter: source => !/\.fpgaedu_hdl|\.fs$|_pnr\.json$/.test(source) });
    const project = loadProject(path.join(copy, path.basename(file)));
    const messages = [], log = text => messages.push(text), done = [];
    let step = 'analyze';
    try {
        const result = await analyze(project, tools, log);
        const lost = messages.find(text => /^FSM view: (could not|detection could not)/.test(text));
        if (lost) { throw new Error(lost); }
        done.push('fsm=' + result.fsms.length);
        step = 'diagram';
        for (const module of result.modules) { await schematic(result, module.name); }
        if (project.testBenches && project.testBenches !== 'auto' && project.testBenches.length) {
            step = 'simulate';
            await simulate(project, tools, log);
            done.push('sim');
        }
        step = 'build';
        const summary = [];
        ToolchainStage.initialize(bin, { logToBoth: log, writeToBoth: log, logToRaw: log, logToSummary: line => summary.push(line) }, {});
        let previous;
        for (const Stage of getBuildStages(project)) {
            step = Stage.name;
            const stage = new Stage(project), code = await stage.runProg(previous);
            if (code !== 0) { throw new Error('exit ' + code + ': ' + messages.join('').split('\n').filter(line => /error/i.test(line)).slice(-3).join(' | ')); }
            previous = stage;
        }
        const text = summary.join('\n');
        // A design without a clock has no frequency to report.
        if (!/Number of cells/.test(text) || /max frequency for clock/i.test(messages.join('')) && !/max frequency/i.test(text)) { step = 'summary'; throw new Error('the Output summary lost the cell count or the frequency'); }
        const speed = /max frequency[^:]*: ([\d.]+ MHz \(\w+)/i.exec(text);
        done.push(speed ? speed[1] + ')' : 'no clock');
        return { ok: true, detail: done.join(' · ') };
    } catch (error) {
        return { ok: false, detail: step + ': ' + String(error.message || error).split('\n')[0].slice(0, 220) };
    }
}

(async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-verify-'));
    let failed = 0, total = 0;
    for (const folder of folders) {
        for (const file of projects(path.resolve(folder)).sort()) {
            const { ok, detail } = await verify(file, fs.mkdtempSync(path.join(work, 'p')));
            total++; failed += ok ? 0 : 1;
            console.log((ok ? 'OK    ' : 'FAIL  ') + path.basename(path.dirname(file)).padEnd(24) + detail);
        }
    }
    fs.rmSync(work, { recursive: true, force: true });
    console.log(`\n${total - failed}/${total} projects passed` + (failed ? ': do not adopt these versions yet.' : '.'));
    process.exit(failed || !total ? 1 : 0);
})();

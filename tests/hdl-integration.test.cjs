const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createProject } = require('../out/hdl/templates');
const { loadProject } = require('../out/hdl/model');
const { analyze, simulate, schematic } = require('../out/hdl/engine');
const { describeCells, cellReference } = require('../out/hdl/presentation');
const { ToolchainStage } = require('../out/stages/stage');
const { getBuildStages } = require('../out/stages');
const { toolchainEnvironment } = require('../out/utils/toolchain-environment');

const bin = process.env.HDL_TOOLCHAIN_BIN;
test('real HDL flow: elaborate, extract FSM, render hierarchy, simulate and generate bitstreams', { skip: !bin, timeout: 300000 }, async t => {
    const parent = process.env.HDL_ARTIFACT_DIR || os.tmpdir(); fs.mkdirSync(parent, { recursive: true });
    const root = fs.mkdtempSync(path.join(parent, 'FPGAedu HDL [test] $value '));
    const tools = { env: toolchainEnvironment(bin), ...Object.fromEntries(['yosys', 'ghdl', 'iverilog', 'vvp'].map(tool => [tool, path.join(bin, tool)])) };
    const log = text => fs.appendFileSync(path.join(root, 'tools.log'), text + '\n');
    try {
        for (const language of ['vhdl', 'verilog', 'systemverilog']) {
            await t.test(language + ': full flow for Tang Nano 9K', async () => {
                const project = loadProject(createProject(root, language, language, 'tangnano9k'));
                const result = await analyze(project, tools, log);
                assert.equal(result.modules.length, 2); assert.equal(result.fsms.length, 1); assert.equal(result.fsms[0].states.length, 3);
                assert.ok(result.fsms[0].transitions.length >= 3);
                for (const module of result.modules) { const svg = await schematic(result, module.name); assert.match(svg, /<svg/); assert.ok(svg.length > 1000); }
                const sim = await simulate(project, tools, log);
                assert.match(sim.output, /PASS: 24 flancos verificados/);
                assert.ok(sim.trace.signals.some(signal => /state_view/.test(signal.name)));
                assert.ok(sim.trace.signals.some(signal => /\.led$/.test(signal.name) && signal.changes.some(([, value]) => value === '1')));
                ToolchainStage.initialize(bin, { logToBoth: log, logToRaw: log, logToSummary: () => {}, writeToBoth: log }, {});
                let previous;
                for (const Stage of getBuildStages(project)) {
                    const stage = new Stage(project); assert.equal(await stage.runProg(previous), 0, 'See tools.log'); previous = stage;
                }
                assert.ok(fs.statSync(path.join(project.basePath, project.name + '.fs')).size > 1000);
            });
        }
        for (const language of ['vhdl', 'verilog', 'systemverilog']) {
            await t.test(language + ': default Tang Nano 9K example (structural LED sweep with FSM) down to the bitstream', async () => {
                const project = loadProject(createProject(root, 'sweep-' + language, language, 'tangnano9k', 'example'));
                assert.equal(project.top, 'led_sweep_top');
                const result = await analyze(project, tools, log);
                assert.equal(result.modules.length, 5, result.modules.map(module => module.name).join());
                assert.equal(result.fsms.length, 1); assert.equal(result.fsms[0].states.length, 3);
                for (const module of result.modules) { assert.match(await schematic(result, module.name), /<svg/); }
                const fsmModule = result.modules.find(module => module.label === 'sweep_fsm').name;
                const cells = describeCells(project, result, fsmModule);
                const register = cells.find(cell => cell.label === 'Registro → count');
                assert.ok(register, cells.map(cell => cell.label).join(' | '));
                const target = cellReference(project, result, fsmModule, register.name).location;
                assert.match(fs.readFileSync(target.file, 'utf8').split(/\r?\n/)[target.line], /count\s*<=/, 'a register opens where its signal is assigned');
                assert.ok(!cells.some(cell => /^\$/.test(cell.label)), 'every cell type is translated');
                const sim = await simulate(project, tools, log);
                assert.match(sim.output, /PASS: 26 pasos del barrido verificados/);
                ToolchainStage.initialize(bin, { logToBoth: log, logToRaw: log, logToSummary: () => {}, writeToBoth: log }, {});
                let previous;
                for (const Stage of getBuildStages(project)) {
                    const stage = new Stage(project); assert.equal(await stage.runProg(previous), 0, 'See tools.log'); previous = stage;
                }
                assert.ok(fs.statSync(path.join(project.basePath, project.name + '.fs')).size > 1000);
            });
        }
        await t.test('VHDL auto falls back to GHDL --synth when the plugin is absent', async () => {
            const project = loadProject(path.join(root, 'vhdl/vhdl.fpgaedudesign.json'));
            project.ghdlPlugin = 'fpgaedu_nonexistent_plugin';
            const result = await analyze(project, tools, log);
            assert.equal(result.fsms[0].states.length, 3);
        });
        await t.test('invalid HDL stops analysis and a failing assertion stops simulation', async () => {
            const project = loadProject(createProject(root, 'invalid', 'vhdl', 'tangnano9k'));
            const tb = project.testBenches[0]; const validTb = fs.readFileSync(tb, 'utf8');
            fs.writeFileSync(tb, validTb.replace('report "PASS:', 'assert false report "FAIL" severity failure;\n        report "PASS:'));
            await assert.rejects(simulate(project, tools, log), /assertion failure|FAIL/);
            fs.writeFileSync(project.includedFilePaths[0], 'invalid vhdl');
            await assert.rejects(analyze(project, tools, log), /termino con/);
        });
        await t.test('a combinational design honestly reports no FSM', async () => {
            const project = loadProject(createProject(root, 'combinational', 'verilog', 'tangnano9k'));
            fs.writeFileSync(project.includedFilePaths[1], 'module demo_top(input clk, output led); assign led=clk; endmodule');
            const result = await analyze(project, tools, log); assert.equal(result.fsms.length, 0);
        });
        console.log('HDL artifacts:', root);
    } finally { if (!process.env.HDL_ARTIFACT_DIR) fs.rmSync(root, { recursive: true, force: true }); }
});

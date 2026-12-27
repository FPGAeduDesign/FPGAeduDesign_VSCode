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
// Windows CI: MSYS2 has the analysis/simulation tools; its bitstream flow is checked by the install workflow.
const skipBitstream = Boolean(process.env.HDL_SKIP_BITSTREAM);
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
                if (skipBitstream) return;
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
                // Every state carries its name and opens its own branch; every transition opens the line that makes it.
                const fsm = result.fsms[0], text = location => fs.readFileSync(location.file, 'utf8').split(/\r?\n/)[location.line];
                const named = Object.fromEntries(fsm.states.map(state => [fsm.stateInfo?.[state]?.label, fsm.stateInfo?.[state]?.source]));
                assert.deepEqual(Object.keys(named).sort(), ['ALL_OFF', 'FILL_LEFT', 'FILL_RIGHT']);
                for (const [label, source] of Object.entries(named)) { assert.ok(source, label + ' has a source'); assert.match(text(source), new RegExp('^\\s*(?:when\\s+)?' + label + '\\s*(?::|=>)', 'i')); }
                const code = Object.fromEntries(fsm.states.map(state => [state, fsm.stateInfo[state].label]));
                for (const transition of fsm.transitions) {
                    const first = transition.sources?.[0]; assert.ok(first, `${code[transition.from]} → ${code[transition.to]} has a source`);
                    const line = text(first), from = code[transition.from], to = code[transition.to];
                    if (/^reset$/.test(transition.condition)) assert.match(line, /reset/, 'a reset transition opens its guard');
                    else if (from === to) assert.match(line, new RegExp('\\b' + from + '\\b'), 'staying opens the branch');
                    else assert.match(line, new RegExp('\\b' + from + '\\b.*\\bnext_state\\s*<?=\\s*' + to + '\\b'), `${from} → ${to} opens the assignment in its branch`);
                    assert.doesNotMatch(transition.condition, /\blit\b|= 6\b/, 'conditions read as written in the source · ' + JSON.stringify({ inputs: fsm.inputNames, comparisons: Object.entries(result.netlist.modules[fsm.module].cells).filter(([, cell]) => cell.type === '$eq').map(([name, cell]) => [name.slice(-30), String(cell.attributes?.src || '').split(/[\\/]/).pop()]) }));
                }
                for (const module of result.modules) { assert.match(await schematic(result, module.name), /<svg/); }
                const fsmModule = result.modules.find(module => module.label === 'sweep_fsm').name;
                const cells = describeCells(project, result, fsmModule);
                const register = cells.find(cell => cell.label === 'Registro → count');
                assert.ok(register, cells.map(cell => cell.label).join(' | '));
                const target = cellReference(project, result, fsmModule, register.name).location;
                assert.match(fs.readFileSync(target.file, 'utf8').split(/\r?\n/)[target.line], /count\s*<=/, 'a register opens where its signal is assigned');
                assert.ok(!cells.some(cell => /^\$/.test(cell.label)), 'every cell type is translated');
                // Clicking any digital element opens code about that element, never just the entity/module declaration.
                const fallbacks = [];
                for (const module of result.modules) for (const view of ['logic', 'gates', 'compact']) for (const cell of describeCells(project, result, module.name, view)) {
                    if (cell.kind === 'port' || cell.type === '$fsm') continue; // the FSM block opens the state register's declaration
                    const reference = cellReference(project, result, module.name, cell.name, view);
                    if (!['exact', 'related'].includes(reference.kind)) fallbacks.push(`${module.label}/${view}: ${cell.label || cell.name} → ${reference.kind}`);
                }
                assert.deepEqual(fallbacks, [], 'every cell has its own source position');
                const sim = await simulate(project, tools, log);
                assert.match(sim.output, /PASS: 26 pasos del barrido verificados/);
                if (skipBitstream) return;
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
        await t.test('a VHDL state machine without reset still gets its state diagram', async () => {
            const project = loadProject(createProject(root, 'noreset', 'vhdl', 'tangnano9k'));
            fs.writeFileSync(project.includedFilePaths[1], `library ieee; use ieee.std_logic_1164.all;
entity demo_top is port (clk : in std_logic; led : out std_logic); end entity;
architecture rtl of demo_top is
    type estado_t is (ROJO, VERDE, AMBAR);
    signal estado : estado_t := ROJO;
begin
    process (clk) begin
        if rising_edge(clk) then
            case estado is
                when ROJO => estado <= VERDE;
                when VERDE => estado <= AMBAR;
                when AMBAR => estado <= ROJO;
            end case;
        end if;
    end process;
    led <= '1' when estado = VERDE else '0';
end architecture;
`);
            const result = await analyze(project, tools, log);
            assert.equal(result.fsms.length, 1); assert.equal(result.fsms[0].states.length, 3);
        });
        await t.test('a combinational design honestly reports no FSM', async () => {
            const project = loadProject(createProject(root, 'combinational', 'verilog', 'tangnano9k'));
            fs.writeFileSync(project.includedFilePaths[1], 'module demo_top(input clk, output led); assign led=clk; endmodule');
            const result = await analyze(project, tools, log); assert.equal(result.fsms.length, 0);
        });
        console.log('HDL artifacts:', root);
    } finally { if (!process.env.HDL_ARTIFACT_DIR) fs.rmSync(root, { recursive: true, force: true }); }
});

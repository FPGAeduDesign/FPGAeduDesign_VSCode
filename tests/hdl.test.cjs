const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createProject } = require('../out/hdl/templates');
const { boards, loadProject } = require('../out/hdl/model');
const { parseVcd, valueAt } = require('../out/hdl/vcd');
const { parseKiss } = require('../out/hdl/engine');
const { execute, Cancellation } = require('../out/hdl/process');
const { createYosysCommand, isSynthesisFile } = require('../out/utils/yosys-command');

test('each language and every original board creates a self-contained project', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-'));
    try {
        for (const language of ['vhdl', 'verilog', 'systemverilog']) {
            for (const board of boards) {
                const file = createProject(root, language + '-' + board.id, language, board.id);
                const project = loadProject(file);
                assert.equal(project.language, language); assert.equal(project.board, board.id);
                assert.equal(project.includedFilePaths.length, 2); assert.equal(project.testBenches.length, 1);
                assert.ok(fs.existsSync(project.constraintsFile)); assert.equal(project.programMode, 'ram');
            }
        }
        assert.throws(() => createProject(root, '../escape', 'vhdl', 'tangnano9k'), /nombre/);
        assert.throws(() => createProject(root, 'vhdl-tangnano9k', 'vhdl', 'tangnano9k'), /existe/);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('the chosen language rejects mixed sources and testbenches', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-mix-'));
    try {
        const file = createProject(root, 'single', 'vhdl', 'icestick');
        const raw = JSON.parse(fs.readFileSync(file));
        fs.writeFileSync(path.join(path.dirname(file), 'other.sv'), '');
        fs.writeFileSync(file, JSON.stringify({ ...raw, includedFiles: [...raw.includedFiles, 'other.sv'] }));
        assert.throws(() => loadProject(file), /mixtos/);
        fs.writeFileSync(file, JSON.stringify({ ...raw, testBenches: ['other.sv'] }));
        assert.throws(() => loadProject(file), /testbench/);
        fs.writeFileSync(file, JSON.stringify({ ...raw, simulation: { top: 'bad;top', stopTime: '1ns' } }));
        assert.throws(() => loadProject(file), /Identificador/);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('SystemVerilog selects the -sv frontend and is discovered without its TB', () => {
    const command = createYosysCommand({ top: 'top', language: 'systemverilog', includedFilePaths: ['design.sv'] }, 'yosys', () => []);
    assert.match(command.command[2], /read_verilog -sv/);
    assert.equal(isSynthesisFile('design.sv'), true); assert.equal(isSynthesisFile('design_tb.sv'), false);
});

test('VCD keeps hierarchical aliases, buses, X/Z and the last value in a delta cycle', () => {
    const trace = parseVcd('$timescale 1 ps $end\n$scope module tb $end\n$var wire 1 ! clk $end\n$var wire 4 @ bus [3:0] $end\n$scope module dut $end\n$var wire 1 ! clk $end\n$upscope $end\n$upscope $end\n#0\n0!\nbx @\n#5\n1!\nb0010 @\nb0011 @\n#10\n0!\nbz @\n#15');
    assert.equal(trace.timescale, '1 ps'); assert.equal(trace.end, 15);
    assert.equal(trace.signals[2].name, 'tb.dut.clk');
    assert.equal(valueAt(trace.signals[0], 5), '1'); assert.equal(valueAt(trace.signals[2], 5), '1');
    assert.equal(valueAt(trace.signals[1], 0), 'xxxx'); assert.equal(valueAt(trace.signals[1], 7), '0011'); assert.equal(valueAt(trace.signals[1], 11), 'zzzz');
    assert.throws(() => parseVcd('#9007199254740993'), /rango/);
});

test('KISS2 conditions come from extracted transitions including self loops', () => {
    const fsm = parseKiss('.i 1\n.o 1\n.r 00\n0 00 00 0\n1 00 01 1\n- 01 00 0\n', 'controller', 'state');
    assert.deepEqual(fsm.states, ['00', '01']); assert.equal(fsm.transitions[2].input, '-'); assert.equal(fsm.reset, '00');
});

test('tool failures propagate and cancellation terminates the running command', async () => {
    await assert.rejects(execute(process.execPath, ['-e', 'process.exit(7)'], process.cwd(), process.env), /termino con 7/);
    const token = new Cancellation();
    const task = execute(process.execPath, ['-e', 'setTimeout(()=>{},10000)'], process.cwd(), process.env, () => {}, token);
    setTimeout(() => token.cancel(), 50);
    await assert.rejects(task, /cancelada/);
});

test('fractional milliseconds normalize exactly, and interactive steps support µs and ms', () => {
    const {simulationTime, interactiveStep} = require('../out/hdl/simulation-time');
    assert.deepEqual(simulationTime('1,5 ms'),{argument:'1500us',femtoseconds:1500000000000n});
    assert.equal(interactiveStep('25 µs'),25000);
    assert.equal(interactiveStep('1 ms'),1000000);
    assert.equal(interactiveStep('0.5 ns'),undefined);
    assert.equal(simulationTime('0 ms'),undefined);
});

test('a partial VCD ends before the last unverified timestamp', () => {
    const {parseVcd} = require('../out/hdl/vcd');
    const input = ['\u0024var wire 4 ! data [4:7] \u0024end','#0','b0000 !','#10','b0101 !','#20','b0011 !','partial'].join('\n');
    const trace = parseVcd(input,false,true);
    assert.equal(trace.partialTime,true);
    assert.equal(trace.end,10);
    assert.deepEqual(trace.signals[0].range,{left:4,right:7});
    assert.deepEqual(trace.signals[0].changes,[[0,'0000'],[10,'0101']]);
});

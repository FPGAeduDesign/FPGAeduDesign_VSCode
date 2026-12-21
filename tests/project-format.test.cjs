const { test } = require('node:test');
const assert = require('node:assert/strict');
const files = require('../out/utils/project-files');

test('project file names use the .fpgaedudesign.json suffix', () => {
    assert.equal(files.PROJECT_GLOB, '**/*.fpgaedudesign.json');
    assert.equal(files.projectNameFromFile('/p/demo.fpgaedudesign.json'), 'demo');
    assert.equal(files.withProjectSuffix('demo'), 'demo.fpgaedudesign.json');
    assert.equal(files.withProjectSuffix('demo.fpgaedudesign.json'), 'demo.fpgaedudesign.json');
});

test('the example is the board default: a structural LED sweep on Tang Nano 9K, the FSM demo where LEDs are not listed', () => {
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { createProject } = require('../out/hdl/templates');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-example-'));
    try {
        const sweep = JSON.parse(fs.readFileSync(createProject(root, 'barrido', 'verilog', 'tangnano9k', 'example'), 'utf8'));
        assert.equal(sweep.top, 'led_sweep_top');
        assert.deepEqual(sweep.includedFiles, ['reset_gen.v', 'tick_gen.v', 'sweep_fsm.v', 'led_pattern.v', 'led_sweep_top.v']);
        const top = fs.readFileSync(path.join(root, 'barrido', 'led_sweep_top.v'), 'utf8');
        for (const instance of ['u_reset', 'u_tick', 'u_fsm', 'u_leds']) { assert.match(top, new RegExp('\\b' + instance + '\\b')); }
        assert.doesNotMatch(top, /always|assign/, 'the Top is purely structural');
        assert.match(top, /Roly S\. Gutierrez Benito/);
        const pins = fs.readFileSync(path.join(root, 'barrido', 'pins.cst'), 'utf8');
        assert.match(pins, /IO_LOC "led\[5\]" 16;/);
        assert.match(fs.readFileSync(path.join(root, 'barrido', 'LEEME.md'), 'utf8'), /100000 110000 111000 111100 111110 111111 000000 000001/);
        const demo = JSON.parse(fs.readFileSync(createProject(root, 'demo', 'vhdl', 'icestick', 'example'), 'utf8'));
        assert.equal(demo.top, 'demo_top');
        assert.throws(() => createProject(root, 'nope', 'vhdl', 'icestick', 'sweep'), /barrido/);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

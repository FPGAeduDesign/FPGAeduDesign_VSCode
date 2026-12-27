const { test } = require('node:test'), assert = require('node:assert/strict');
const { Flow, cellCount, timing, duration } = require('../out/hdl/flow');

test('each step keeps its state, time and result; what ran becomes outdated after a change', () => {
    let time = 1000;
    const flow = new Flow(() => time);
    flow.reset('p', ['check', 'synth', 'pnr', 'pack']);
    assert.deepEqual(flow.steps.map(step => step.id), ['check', 'synth', 'pnr', 'pack', 'program']);
    assert.ok(flow.steps.every(step => step.state === 'pending'));
    assert.equal(flow.markStale(), false);
    flow.start('synth'); time = 3500;
    assert.equal(flow.running, true);
    assert.equal(flow.elapsed(flow.step('synth')), 2500);
    flow.finish('synth', 'done', '11 celdas', '/tmp/synth.log'); time = 9000;
    assert.equal(flow.elapsed(flow.step('synth')), 2500);
    assert.equal(flow.running, false);
    assert.equal(flow.markStale(), true);
    assert.equal(flow.step('synth').stale, true);
    assert.equal(flow.step('pnr').stale, undefined);
    flow.start('synth');
    assert.equal(flow.step('synth').stale, false);
    assert.equal(flow.step('synth').result, undefined);
});

test('results are read from both Yosys report formats and from the routed timing of nextpnr', () => {
    assert.equal(cellCount('=== top ===\n\n   Number of cells:     12\n'), 12);
    assert.equal(cellCount('=== a ===\n      3 cells\n=== design hierarchy ===\n   1543 cells\n'), 1543);
    assert.equal(cellCount('nothing'), undefined);
    const routed = "Info: Max frequency for clock 'clk': 80.00 MHz (PASS at 27.00 MHz)\n" +
        "Info: Max frequency for clock 'clk': 66.24 MHz (PASS at 27.00 MHz)\nInfo: Max frequency for clock 'pixel': 30.00 MHz (PASS at 25.20 MHz)\n";
    assert.deepEqual(timing(routed), { mhz: 30, target: 25.2, pass: true });
    assert.equal(timing(routed + "ERROR: Max frequency for clock 'clk': 20.00 MHz (FAIL at 27.00 MHz)\n").pass, false);
    assert.equal(timing('no clocks'), undefined);
    assert.equal(duration(2449), '2.4 s');
    assert.equal(duration(75000), '1 min 15 s');
});

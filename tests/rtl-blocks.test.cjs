const test = require('node:test'), assert = require('node:assert');
const { schematicModule, circuitView } = require('../out/hdl/schematic-view');

const cell = (type, inputs, outputs) => ({ type, attributes: {},
    connections: { ...inputs, ...outputs },
    port_directions: Object.fromEntries([...Object.keys(inputs).map(pin => [pin, 'input']), ...Object.keys(outputs).map(pin => [pin, 'output'])]) });
// q <= q xor d, and y = q and d
const design = {
    ports: { clk: { direction: 'input', bits: [2] }, d: { direction: 'input', bits: [3] }, y: { direction: 'output', bits: [6] } },
    netnames: { q: { hide_name: 0, bits: [4] } },
    cells: {
        $next: cell('$xor', { A: [4], B: [3] }, { Y: [5] }),
        $state: cell('$dff', { CLK: [2], D: [5] }, { Q: [4] }),
        $out: cell('$and', { A: [4], B: [3] }, { Y: [6] })
    }
};
const analysis = { netlist: { modules: { top: design } }, diagramNetlist: { modules: { top: design } } };

test('a register and each output become one box with whole signals as pins', () => {
    const cells = schematicModule(analysis, 'top', 'blocks').cells;
    assert.deepStrictEqual(Object.keys(cells), ['$block$q', '$block$y']);
    assert.deepStrictEqual(Object.keys(cells.$block$q.connections).sort(), ['clk', 'd', 'q'], 'its own value stays inside');
    assert.ok(cells.$block$q.connections.clk[0] !== 2, 'the clock pin stays without its wire');
    assert.ok(!schematicModule(analysis, 'top', 'blocks').ports.clk);
    assert.deepStrictEqual(cells.$block$y.connections, { q: [4], d: [3], y: [6] });
});

test('a box opens to its own circuit', () => {
    const inside = schematicModule(analysis, 'top', 'block:q');
    assert.deepStrictEqual(Object.keys(inside.cells).sort(), ['$next', '$state']);
    assert.deepStrictEqual(Object.keys(inside.ports).sort(), ['clk', 'd', 'q']);
    assert.strictEqual(circuitView('block:q'), 'block:q');
    assert.strictEqual(circuitView('anything'), 'logic');
});

test('an inout port of the interface box has its wire, and its symbol lies beyond it', () => {
    const { interfacePreview } = require('../out/hdl/schematic-view');
    const svg = interfacePreview({ top: 'top', includedFilePaths: [] }, { top: 'top', netlist: { modules: { top: { ports: { sda: { direction: 'inout', bits: [2] } } } } } }, 'top').svg;
    const tip = Number(/class="port-wire" d="M\d+ \d+ H(\d+)"/.exec(svg)[1]);
    const xs = /class="port-glyph" points="([^"]+)"/.exec(svg)[1].split(' ').map(point => Number(point.split(',')[0]));
    assert.strictEqual(Math.min(...xs), tip);
});

test('the box of an inout holds its driver instead of feeding itself', () => {
    const pad = { ports: { low: { direction: 'input', bits: [2] }, sda: { direction: 'inout', bits: [3] } }, netnames: {},
        cells: { $drive: cell('$mux', { A: ['z'], B: ['0'], S: [2] }, { Y: [3] }) } };
    const cells = schematicModule({ netlist: { modules: { top: pad } }, diagramNetlist: { modules: { top: pad } } }, 'top', 'blocks').cells;
    assert.deepStrictEqual(cells.$block$sda.fpgaeduView.members, ['$drive']);
    assert.deepStrictEqual(cells.$block$sda.connections, { low: [2], sda: [3] });
});

test('a comparison already said by another one is left out of a state machine condition', () => {
    const { guardText } = require('../out/hdl/fsm-layout');
    assert.strictEqual(guardText(['seg1 ∧ ¬(resto > 2 ∧ peaton) ∧ ¬(resto > 1)']), 'seg1 ∧ ¬(resto > 1)');
    assert.strictEqual(guardText(['n > 1 ∧ n > 4']), 'n > 4');
    assert.strictEqual(guardText(['¬(n > 2 ∧ a) ∧ n > 1']), '¬(n > 2 ∧ a) ∧ n > 1', 'nothing is dropped when it still matters');
    assert.strictEqual(guardText(['n > 1 ∧ m > 4']), 'n > 1 ∧ m > 4');
});

test('a negated product is never written as if only its first comparison were negated', () => {
    const { guardText, guardSummary } = require('../out/hdl/fsm-layout');
    for (const read of [guardText, guardSummary]) { assert.strictEqual(read(['¬(n = 9 ∧ acaba)']), '¬(n = 9 ∧ acaba)'); }
    assert.strictEqual(guardText(['¬(n = ultimo)']), 'n ≠ ultimo');
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { schematic } = require('../out/hdl/engine');

test('bidirectional ports are wired to their instance and drawn with a double-ended symbol', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-inout-'));
    const netlist = { modules: {
        top: { ports: { sda: { direction: 'inout', bits: [2] } }, netnames: {}, cells: { u: { type: 'pad', port_directions: { sda: 'inout' }, connections: { sda: [2] } } } },
        pad: { ports: { sda: { direction: 'inout', bits: [2] } }, netnames: {}, cells: {} }
    } };
    const analysis = { directory, top: 'top', netlist, modules: [{ name: 'top', ports: [], cells: 1 }, { name: 'pad', ports: [], cells: 0 }], fsms: [] };
    const svg = await schematic(analysis, 'top');
    assert.match(svg, /data-direction="inout"/);
    assert.match(svg, /M0,10 L10,0 L20,0 L30,10 L20,20 L10,20 Z/);
    assert.match(svg, /class="net_2[ "]/, 'the port is wired to the instance pin');
    assert.equal(netlist.modules.top.ports.sda.direction, 'inout', 'the netlist itself is not changed');
    fs.rmSync(directory, { recursive: true, force: true });
});

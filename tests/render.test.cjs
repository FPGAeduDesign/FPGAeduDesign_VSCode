const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { renderSvg, renderWithLargeStack } = require('../out/hdl/render');

test('diagrams are drawn both directly and in the worker with a larger stack', async () => {
    const skin = fs.readFileSync(path.join(__dirname, '../resources/hdl/classic.svg'), 'utf8');
    const netlist = () => ({ modules: { top: { ports: { a: { direction: 'input', bits: [2] }, y: { direction: 'output', bits: [3] } }, netnames: {},
        cells: { n: { type: '$not', port_directions: { A: 'input', Y: 'output' }, connections: { A: [2], Y: [3] } } } } } });
    assert.match(await renderSvg(skin, netlist()), /<svg/);
    assert.match(await renderWithLargeStack(skin, netlist()), /<svg/);
});

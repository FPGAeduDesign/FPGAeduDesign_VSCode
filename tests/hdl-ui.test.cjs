const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('workbench buttons, extracted FSM, SVG filtering and interactive time cursor', () => {
    const resource = path.join(__dirname, '../resources/hdl');
    const dom = new JSDOM(fs.readFileSync(path.join(resource, 'index.html'), 'utf8'), { runScripts: 'outside-only' });
    const window = dom.window; const document = window.document; const messages = [];
    window.acquireVsCodeApi = () => ({ postMessage: data => messages.push(data) });
    window.eval(fs.readFileSync(path.join(resource, 'waves.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(resource, 'graphics.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(resource, 'workbench.js'), 'utf8'));
    const send = data => window.dispatchEvent(new window.MessageEvent('message', { data }));
    try {
        assert.equal(messages[0].type, 'ready');
        assert.equal(document.querySelector('[data-command=analyze]').disabled, true);
        document.querySelector('[data-command=create]').click(); assert.equal(messages.at(-1).type, 'create');
        send({ type: 'project', project: { path: '/demo/p.fpgaedudesign.json', name: '<safe>', language: 'vhdl', board: 'Tang Nano 9K', top: 'demo_top', simulation: { top: 'demo_tb' }, sources: ['controller.vhd'] } });
        assert.equal(document.querySelector('#project h2').textContent, '<safe>'); assert.equal(document.querySelector('#project safe'), null);
        assert.equal(document.querySelector('[data-command=analyze]').disabled, false);
        const fsms = [{ module: 'controller', cell: 'state', states: ['00', '01'], reset: '00', transitions: [{ from: '00', to: '01', input: '1', output: '0' }, { from: '01', to: '00', input: '-', output: '1' }] }];
        send({ type: 'analysis', result: { top: 'demo_top', modules: [{ name: 'demo_top', cells: 2 }], fsms, directory: '/analysis' } });
        assert.equal(document.querySelectorAll('#fsmDiagram circle').length, 2); const transitions = document.querySelector('.fsm-table');
        transitions.open = true; transitions.dispatchEvent(new window.Event('toggle'));
        assert.equal(document.querySelectorAll('#transitions tbody tr').length, 2);
        send({ type: 'schematic', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><script>bad()</script><foreignObject/><text onclick="bad()">safe</text></svg>' });
        assert.equal(document.querySelector('#diagram script'), null); assert.equal(document.querySelector('#diagram foreignObject'), null); assert.equal(document.querySelector('#diagram text').hasAttribute('onclick'), false);
        send({ type: 'simulation', directory: '/simulation', output: 'PASS', trace: { timescale: '1 ns', end: 20, truncated: false, signals: [{ name: 'tb.clk', width: 1, changes: [[0, '0'], [5, '1'], [10, '0'], [15, '1']] }, { name: 'tb.state', width: 2, changes: [[0, '00'], [10, '01']] }] } });
        document.querySelector('#edge').click(); assert.match(document.querySelector('#time').textContent, /^5 /);
        document.querySelector('#next').click(); assert.match(document.querySelector('#time').textContent, /^10 /);
        assert.match(document.querySelector('#waveDiagram').textContent, /0x1/);
        document.querySelector('#restart').click(); assert.match(document.querySelector('#time').textContent, /^0 /);
        send({ type: 'busy', value: true, action: 'simulate' }); assert.equal(document.querySelector('[data-command=analyze]').disabled, true); assert.equal(document.querySelector('#cancel').disabled, false);
        send({ type: 'error', text: 'assertion failed' }); assert.equal(document.querySelector('#notice').classList.contains('error'), true);
        send({ type: 'clearTrace' }); assert.equal(document.querySelector('#next').disabled, true);
    } finally { window.close(); }
});

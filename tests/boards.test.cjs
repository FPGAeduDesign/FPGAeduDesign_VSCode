const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const { boardDefinitions, dualPurposeOptions } = require('../out/boards');
const edge = boardDefinitions.find(board => board.id === 'explorer-edge-9k-v1');
const signals = edge.peripherals.flatMap(item => item.signals);
const pin = name => signals.find(signal => signal.name === name).pin;
const panel = () => { const context = {}; new Function('globalThis', fs.readFileSync(path.join(root, 'webview-js/board-panel.js'), 'utf8'))(context); return context.FpgaBoards; };

test('every board has its photos, valid zones and one voltage per pin', () => {
    for (const board of boardDefinitions) {
        for (const view of board.views) { assert.ok(fs.existsSync(path.join(root, 'resources/boards', board.id, view.image)), view.image); }
        const voltage = new Map(), names = new Set();
        for (const peripheral of board.peripherals) {
            for (const [view, [x, y, width, height]] of Object.entries(peripheral.zones || {})) {
                const size = board.views.find(item => item.id === view).size;
                assert.ok(x >= 0 && y >= 0 && x + width <= size[0] && y + height <= size[1], peripheral.id + ' fits in ' + view);
            }
            for (const signal of peripheral.signals) {
                assert.ok(!names.has(signal.name), signal.name); names.add(signal.name);
                if (!signal.io) { continue; }
                assert.ok(!voltage.has(signal.pin) || voltage.get(signal.pin) === signal.io, 'pin ' + signal.pin);
                voltage.set(signal.pin, signal.io);
            }
        }
    }
});

test('Explorer Edge-9k V1.0 follows the schematic', () => {
    assert.deepEqual([0, 1, 2, 3].map(i => pin(`sw[${i}]`)), ['15', '14', '13', '11']);
    assert.deepEqual([pin('adc_scl'), pin('adc_sda'), pin('flash_cs'), pin('flash_mosi'), pin('flash_miso'), pin('flash_clk')], ['57', '56', '60', '61', '62', '59']);
    // Bank 3 is powered at 1.8 V, the rest at 3.3 V.
    for (const signal of signals) {
        if (!signal.io) { continue; }
        const number = Number(signal.pin);
        assert.equal(signal.io, number <= 16 || number >= 79 ? 'LVCMOS18' : 'LVCMOS33', signal.name);
    }
});

test('the dual-purpose options follow the pins of the .cst', () => {
    const options = text => dualPurposeOptions(edge.id, text).map(item => item.option);
    assert.deepEqual(options('IO_LOC "led[0]" 47;\n// IO_LOC "x" 55;\n'), []);
    assert.deepEqual(options('IO_LOC "led[7]" 55;'), ['sspi_as_gpio']);
    assert.deepEqual(options('IO_LOC "a" 60;\nIO_LOC "tmds" 54,53;'), ['sspi_as_gpio', 'mspi_as_gpio']);
    assert.deepEqual(dualPurposeOptions('tangnano9k', 'IO_LOC "a" 55;'), []);
});

test('ports are matched by name, and a pin is never given twice', () => {
    const boards = panel();
    const where = ports => Object.fromEntries(boards.match(edge, ports).map(item => [item.port, item.signal && item.signal.pin]));
    assert.deepEqual(where(['clk', 'led[7]', 'seg[0]', 'an[3]', 'btn1', 'btn2', 'uart_tx', 'sw1', 'unknown']),
        { clk: '52', 'led[7]': '55', 'seg[0]': '84', 'an[3]': '4', btn1: '49', btn2: '48', uart_tx: '51', sw1: '15', unknown: undefined });
    assert.deepEqual(where(['led0', 'led1', 'btn']), { led0: '47', led1: '53', btn: '49' });
    const proposed = boards.propose(edge, ['led[2]', 'btn[0]', 'clk'], [{ name: 'clk', location: '52' }]);
    assert.deepEqual(proposed.map(item => item.problem), [undefined, 'taken', 'assigned']);
    assert.equal(proposed[1].by, 'led[2]');
});

test('the example of the board is the sweep over its eight LEDs', () => {
    const { boards } = require('../out/hdl/model');
    const board = boards.find(item => item.id === edge.id);
    assert.equal(board.label, 'Explorer Edge-9k V1.0');
    assert.deepEqual(board.leds, ['47', '53', '49', '48', '50', '51', '54', '55']);
    assert.equal(board.clock, '52');
});

test('editor: choose a peripheral on the photo, assign, automatic assignment and voltage warnings', async () => {
    const messages = [];
    const template = fs.readFileSync(path.join(root, 'src/panels/constraints-editor.ts'), 'utf8');
    const dom = new JSDOM(template.slice(template.indexOf('<!DOCTYPE html>'), template.indexOf('</html>') + 7), { runScripts: 'outside-only' });
    const { window } = dom, { document } = window;
    try {
        window.acquireVsCodeApi = () => ({ postMessage: message => messages.push(message) });
        window.TextDecoder = TextDecoder;
        window.TextEncoder = TextEncoder;
        window.requestAnimationFrame = callback => callback();
        const loaded = new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/board-panel.js'), 'utf8'));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/constraints-editor.js'), 'utf8'));
        await loaded;
        const send = (type, body) => window.dispatchEvent(new window.MessageEvent('message', { data: { type, body } }));
        const definitions = [{ ...edge, views: edge.views.map(view => ({ ...view, uri: 'img:' + view.image })) }];
        send('init', { editable: true, board: edge.id, boardLocked: true, definitions, language: 'es', uri: 'file:///tmp/pins.cst',
            value: new TextEncoder().encode('IO_LOC "sw0" 15;\nIO_PORT "sw0" IO_TYPE=LVCMOS33;\n') });
        await new Promise(resolve => setImmediate(resolve));
        const $ = selector => document.querySelector(selector);
        const rows = () => document.getElementById('constraints-table').rowsData;
        assert.equal($('#board-name').textContent, 'Explorer Edge-9k V1.0');
        assert.equal($('#registry-board').getAttribute('src'), 'img:board.png');
        assert.match($('.panel-warnings').textContent, /sw0: LVCMOS33 no corresponde/);
        $('.panel-warnings button').click();
        assert.equal(rows()[0].standard, 'LVCMOS18');
        assert.equal($('.panel-warnings').textContent, '');

        $('.board-zone[data-peripheral="leds"]').click();
        $('.panel-signal[data-pin="47"]').click();
        send('portResponse', { ports: ['led[0]', 'clk'] });
        const choice = $('#pad-port-picker select');
        choice.value = 'led[0]';
        choice.dispatchEvent(new window.Event('change'));
        $('#pad-port-picker button').click();
        assert.deepEqual([rows()[0].name, rows()[0].location, rows()[0].standard], ['led[0]', '47', 'LVCMOS33']);

        // A peripheral of the back side turns the board over.
        $('.panel-chip[data-peripheral="adc"]').click();
        assert.equal($('#registry-board').getAttribute('src'), 'img:back.jpg');

        $('.panel-auto').click();
        send('portResponse', { ports: ['clk', 'led[0]', 'led[7]', 'nada'] });
        assert.match($('.panel-proposal').textContent, /Sin pin propuesto: nada/);
        $('.panel-proposal .panel-main').click();
        assert.equal(rows().find(row => row.name === 'led[7]').location, '55');
        assert.equal(rows().find(row => row.name === 'clk').location, '52');
        assert.equal(messages.at(-1).editType, 'template');
        assert.match($('.panel-warnings').textContent, /led\[7\] · pin 55: LD8 · SCL/);

        // A group nobody asked for comes in with the board's own names.
        $('.panel-chip[data-peripheral="display"]').click();
        $('.panel-head .panel-main').click();
        send('portResponse', { ports: ['clk'] });
        assert.equal(rows().filter(row => /^(seg|dig)/.test(row.name)).length, 12);
    } finally { window.close(); }
});

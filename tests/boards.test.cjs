const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const { boardDefinitions, dualPurposeOptions, loaderTarget, unusedPins, withUnusedPins } = require('../out/boards');
const edge = boardDefinitions.find(board => board.id === 'explorer-edge-9k-v1');
const signals = edge.peripherals.flatMap(item => item.signals);
const pin = name => signals.find(signal => signal.name === name).pin;
const panel = () => { const context = {}; new Function('globalThis', fs.readFileSync(path.join(root, 'webview-js/board-panel.js'), 'utf8'))(context); return context.FpgaBoards; };

test('every board has its photos, valid zones and one voltage per pin', () => {
    for (const board of boardDefinitions) {
        for (const view of board.views) { assert.ok(fs.existsSync(path.join(root, 'resources/boards', board.id, view.image)), view.image); }
        const voltage = new Map(), names = new Set();
        for (const peripheral of board.peripherals) {
            const rects = Object.entries(peripheral.zones || {}).flatMap(([view, area]) => (Array.isArray(area[0]) ? area : [area]).map(rect => [view, rect]));
            for (const [view, [x, y, width, height]] of rects) {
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
    assert.deepEqual([0, 1, 2, 3].map(i => pin(`sw[${i}]`)), ['11', '13', '14', '15']);
    assert.deepEqual([pin('adc_scl'), pin('adc_sda'), pin('flash_cs'), pin('flash_mosi'), pin('flash_miso'), pin('flash_clk')], ['57', '56', '60', '61', '62', '59']);
    // The chip on V1.0 answers IDCODE 0x0100581B: GW1NR-9 without C. A 9C bitstream is refused by the board.
    assert.equal(edge.chipdb, 'GW1N-9');
    // Bank 3 is powered at 1.8 V, the rest at 3.3 V.
    for (const signal of signals) {
        if (!signal.io) { continue; }
        const number = Number(signal.pin);
        assert.equal(signal.io, number <= 16 || number >= 79 ? 'LVCMOS18' : 'LVCMOS33', signal.name);
    }
});

test('the dual-purpose options follow the pins of the .cst', () => {
    const options = text => dualPurposeOptions(edge.id, text).map(item => item.option);
    // Unused LD7 and LD8 also need their pins released to be pulled down.
    assert.deepEqual(options('IO_LOC "led[0]" 47;\n// IO_LOC "x" 60;\n'), ['sspi_as_gpio']);
    assert.deepEqual(options('IO_LOC "led[7]" 55;'), ['sspi_as_gpio']);
    assert.deepEqual(options('IO_LOC "a" 60;\nIO_LOC "tmds" 54,53;'), ['sspi_as_gpio', 'mspi_as_gpio']);
    assert.deepEqual(dualPurposeOptions('tangnano9k', 'IO_LOC "a" 55;'), []);
});

test('ports are matched by name, and a pin is never given twice', () => {
    const boards = panel();
    const where = ports => Object.fromEntries(boards.match(edge, ports).map(item => [item.port, item.signal && item.signal.pin]));
    assert.deepEqual(where(['clk', 'led[7]', 'seg[0]', 'an[3]', 'btn1', 'btn2', 'uart_tx', 'sw1', 'unknown']),
        { clk: '52', 'led[7]': '55', 'seg[0]': '84', 'an[3]': '4', btn1: '49', btn2: '48', uart_tx: '51', sw1: '11', unknown: undefined });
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
        window.eval(fs.readFileSync(path.join(root, 'webview-js/pin-cards.js'), 'utf8'));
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
        assert.match($('.panel-warnings').textContent, /sw0: el pin 15 necesita Pull Down/);
        $('.panel-warnings button').click();
        assert.equal(rows()[0].pullMode, 'Pull Down');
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
        $('.panel-chip[data-peripheral="switches"]').click();
        $('.panel-signal[data-pin="14"]').click();
        send('portResponse', { ports: ['otro'] });
        const free = $('#pad-port-picker select');
        free.value = 'otro';
        free.dispatchEvent(new window.Event('change'));
        $('#pad-port-picker button').click();
        assert.deepEqual([rows()[0].standard, rows()[0].pullMode], ['LVCMOS18', 'Pull Down']);
        assert.match($('.panel-warnings').textContent, /led\[7\] · pin 55: LD8 · SCL/);

        // A group nobody asked for comes in with the board's own names.
        $('.panel-chip[data-peripheral="display"]').click();
        $('.panel-head .panel-main').click();
        send('portResponse', { ports: ['clk'] });
        assert.equal(rows().filter(row => /^(seg|dig)/.test(row.name)).length, 12);
    } finally { window.close(); }
});

test('the pin editor takes the board from the project that owns the .cst, whatever folder is open', () => {
    const os = require('node:os');
    const { projectFileOfConstraints } = require('../out/utils/project-files');
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-'));
    try {
        fs.mkdirSync(path.join(folder, 'constraints'));
        const project = path.join(folder, 'demo.fpgaedudesign.json');
        fs.writeFileSync(project, JSON.stringify({ board: edge.id, constraintsFile: 'constraints/pins.cst' }));
        assert.equal(projectFileOfConstraints(path.join(folder, 'constraints', 'pins.cst')), project);
        assert.equal(projectFileOfConstraints(path.join(folder, 'other.cst')), undefined);
    } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('every unused pin of the board gets an input with pull-down, and nothing else changes', () => {
    const cst = 'IO_LOC "a" 47;\nIO_LOC "tmds" 71;\n';
    const pins = unusedPins(edge.id, cst);
    for (const pin of [53, 55, 63, 85, 16]) { assert.ok(pins.includes(pin), 'pin ' + pin); }
    // Used, the other side of a used pair, the clock and the flash stay as they are.
    for (const pin of [47, 71, 70, 52, 59, 60, 61, 62]) { assert.ok(!pins.includes(pin), 'pin ' + pin); }
    const netlist = { modules: { top: { attributes: { top: '00000000000000000000000000000001' }, ports: { a: { direction: 'output', bits: [2] } }, cells: {}, netnames: { a: { bits: [2] } } } } };
    const added = withUnusedPins(netlist, cst, edge.id);
    const top = added.netlist.modules.top, bits = Object.values(top.cells).flatMap(cell => [...cell.connections.I, ...cell.connections.O]);
    assert.equal(Object.keys(top.cells).length, pins.length);
    const nets = bits.filter(bit => bit !== '0');
    assert.equal(new Set([2, ...nets]).size, nets.length + 1, 'no net is shared');
    // LD5 to LD8 have their lines held up by the board: they are driven to 0, open drain.
    assert.deepEqual(Object.keys(top.ports).filter(name => name !== 'a' && top.ports[name].direction === 'output'), ['fpgaedu_idle_50', 'fpgaedu_idle_51', 'fpgaedu_idle_54', 'fpgaedu_idle_55']);
    assert.ok(added.constraints.includes('IO_PORT "fpgaedu_idle_50" IO_TYPE=LVCMOS33 OPEN_DRAIN=ON DRIVE=4;'));
    assert.ok(added.constraints.startsWith(cst) && added.constraints.includes('IO_PORT "fpgaedu_idle_63" PULL_MODE=DOWN;'));
    assert.equal(withUnusedPins(netlist, cst, 'tangnano9k'), undefined);
});

test('Kallpax Core-20k V1.0: chip, clock, configuration pins and idle pins', () => {
    const kallpax = boardDefinitions.find(board => board.id === 'kallpax-core-20k-v1');
    assert.deepEqual([kallpax.device, kallpax.chipdb, kallpax.frequency], ['GW2AR-LV18EQ144C8/I7', 'GW2A-18C', 100]);
    const options = text => dualPurposeOptions(kallpax.id, text).map(item => item.option);
    // LED3 is on SCLK: used or idle, the SSPI pins are always released. The flash is only touched when the design asks for it.
    assert.deepEqual(options('IO_LOC "clk" 6;'), ['sspi_as_gpio']);
    assert.deepEqual(options('IO_LOC "flash_sclk" 93;'), ['sspi_as_gpio', 'mspi_as_gpio']);
    const idle = unusedPins(kallpax.id, 'IO_LOC "clk" 6;');
    // LEDs, the audio amplifier and the Ethernet transmitter must not float up.
    for (const pin of [9, 11, 15, 24, 26, 28, 30, 33, 48, 54, 56, 57]) { assert.ok(idle.includes(pin), 'pin ' + pin); }
    // UART, I2C, the flash and what other chips drive stay as they are.
    for (const pin of [3, 4, 6, 41, 43, 44, 60, 93, 94, 95, 96, 131, 132]) { assert.ok(!idle.includes(pin), 'pin ' + pin); }
    const matched = panel().match(kallpax, ['tmds_data_p[1]', 'tmds_clk_p', 'cam_data[0]', 'sw[7]', 'btn[2]', 'rx']);
    assert.deepEqual(matched.map(item => item.signal.pin), ['138,137', '134,133', '121', '32', '38', '3']);
});

test('a board with its own programmer is reached by its cable, the others by their openFPGALoader profile', () => {
    assert.deepEqual(loaderTarget('kallpax-core-20k-v1'), ['-c', 'ft2232']);
    assert.deepEqual(loaderTarget(edge.id), ['-b', 'tangnano9k']);
    assert.deepEqual(loaderTarget('tangnano20k'), ['-b', 'tangnano20k']);
});

test('failed dedicated routing is a note when the net feeds logic and a warning when it feeds a clock', () => {
    const { ToolchainStage } = require('../out/stages/stage'), { NextPnrGowinStage } = require('../out/stages/nextpnr');
    const summary = [];
    ToolchainStage.initialize('', { logToBoth() {}, logToRaw() {}, writeToBoth() {}, logToSummary: line => summary.push(line) }, {});
    const stage = new NextPnrGowinStage({});
    stage.onCommandPrintLine("Warning: Failed to route net 'u_captura.pclk' from X26Y0/F6 to X25Y2/D2 using dedicated routing.");
    stage.onCommandPrintLine("Warning: Failed to route net 'rapido' from X29Y0/F6 to X29Y1/CLK0 using dedicated routing.");
    stage.onCommandEnd();
    const text = summary.join('\n');
    assert.match(text, /Note: u_captura\.pclk enters through a clock-capable pin but feeds logic/);
    assert.match(text, /Warning: Failed to route net 'rapido'/);
    assert.doesNotMatch(text, /Failed to route net 'u_captura/);
});

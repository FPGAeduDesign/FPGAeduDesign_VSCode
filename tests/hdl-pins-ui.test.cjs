const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('assign a free board pad to a Top port, then move that row to a second pad', async () => {
    const root = path.join(__dirname, '..'), messages = [];
    const template = fs.readFileSync(path.join(root, 'src/panels/constraints-editor.ts'), 'utf8');
    const html = template.slice(template.indexOf('<!DOCTYPE html>'), template.indexOf('</html>') + 7);
    const dom = new JSDOM(html, { runScripts:'outside-only' });
    const { window } = dom, { document } = window;
    try {
        window.acquireVsCodeApi = () => ({ postMessage: message => messages.push(message) });
        window.TextDecoder = TextDecoder;
        window.TextEncoder = TextEncoder;
        window.requestAnimationFrame = callback => callback();
        const loaded = new Promise(resolve => window.addEventListener('load', resolve, { once:true }));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/constraints-editor.js'), 'utf8'));
        await loaded;
        const send = (type, body) => window.dispatchEvent(new window.MessageEvent('message', { data:{type,body} }));
        send('init', { editable:true, board:'tangnano9k', boardLocked:true, value:new TextEncoder().encode('// Prueba\n'), uri:'file:///tmp/pins.cst' });
        await new Promise(resolve => setImmediate(resolve));
        const [first, second] = document.querySelectorAll('.pin-btn');
        const pin = first.getAttribute('pinNumber'), otherPin = second.getAttribute('pinNumber');
        first.click();
        assert.equal(messages.at(-1).type,'getPorts');
        send('portResponse',{ports:['clk','led[0]']});
        const field = document.querySelector('#pad-port-picker select');
        field.value = 'led[0]';
        field.dispatchEvent(new window.Event('change'));
        document.querySelector('#pad-port-picker button').click();
        assert.equal(messages.at(-1).rowValue.name,'led[0]');
        assert.equal(messages.at(-1).rowValue.location,pin);
        assert.equal(document.querySelector('#pad-port-picker').hidden,true);
        const location = document.querySelector('#constraints-table tbody tr td:nth-child(2) button');
        assert.equal(location.textContent,pin);
        location.click();
        second.click();
        assert.equal(messages.at(-1).field,'location');
        assert.equal(messages.at(-1).newValue,otherPin);
    } finally { window.close(); }
});

test('a board described by data lists every Top port and assigns, moves and frees its pin from the row', async () => {
    const root = path.join(__dirname, '..'), messages = [];
    const { boardDefinitions } = require('../out/boards');
    const template = fs.readFileSync(path.join(root, 'src/panels/constraints-editor.ts'), 'utf8');
    const html = template.slice(template.indexOf('<!DOCTYPE html>'), template.indexOf('</html>') + 7);
    const dom = new JSDOM(html, { runScripts:'outside-only' });
    const { window } = dom, { document } = window;
    try {
        window.acquireVsCodeApi = () => ({ postMessage: message => messages.push(message) });
        window.TextDecoder = TextDecoder;
        window.TextEncoder = TextEncoder;
        window.requestAnimationFrame = callback => callback();
        const loaded = new Promise(resolve => window.addEventListener('load', resolve, { once:true }));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/board-panel.js'), 'utf8'));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/pin-cards.js'), 'utf8'));
        window.eval(fs.readFileSync(path.join(root, 'webview-js/constraints-editor.js'), 'utf8'));
        await loaded;
        const send = (type, body) => window.dispatchEvent(new window.MessageEvent('message', { data:{type,body} }));
        const definitions = boardDefinitions.map(board => ({ ...board, views: board.views.map(view => ({ ...view, uri: view.image })) }));
        send('init', { editable:true, board:'explorer-lite-1k-v1', boardLocked:true, definitions, language:'es', value:new TextEncoder().encode(''), uri:'file:///tmp/pins.cst' });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(messages.at(-1).type, 'getPorts');
        send('portResponse', { ports:['scl', 'led[0]'] });
        const title = () => document.querySelector('.card-count').textContent;
        const choose = (name, pin) => {
            const select = document.querySelector(`select[aria-label="Pin de ${name}"]`);
            select.value = pin;
            select.dispatchEvent(new window.Event('change'));
        };
        const shown = name => document.querySelector(`select[aria-label="Pin de ${name}"]`).selectedOptions[0].textContent;
        assert.match(title(), /0 de 2 puertos/);
        assert.match(document.querySelector('#port-ask').textContent, /scl.*SCL · 28 \(sugerido\)/);
        choose('scl', '28');
        assert.equal(messages.at(-1).editType, 'addition');
        assert.equal(messages.at(-1).rowValue.location, '28');
        assert.equal(shown('scl'), 'SCL · 28');
        assert.equal(document.querySelector('.port-card[data-group="i2c"] code').textContent, 'scl');
        document.querySelector('.port-use').click();
        assert.match(title(), /2 de 2 puertos ✓/);
        choose('led[0]', '23');
        assert.ok(messages.some(message => message.editType === 'change' && message.field === 'location' && message.newValue === '23'));
        choose('led[0]', '');
        assert.equal(messages.at(-1).editType, 'deletion');
        assert.match(title(), /1 de 2 puertos$/);
        assert.equal(document.querySelector('#show-templates').hidden, true);
    } finally { window.close(); }
});

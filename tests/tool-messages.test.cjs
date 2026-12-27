const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stderrLabeller } = require('../out/utils/tool-messages');

const labels = lines => { const label = stderrLabeller(); return lines.map(line => label(line).trim().split(':')[0]); };

test('GHDL notes and warnings are not shown as errors, with their source excerpt', () => {
    assert.deepEqual(labels(['/p/pantalla.vhd:48:22:note: found ROM "n322", width: 8 bits, depth: 80', '        return FUENTE(letra * 5 + col);', '                     ^']), ['Note', 'Note', 'Note']);
    assert.deepEqual(labels(['C:\\p\\top.vhd:3:5:warning: signal "a" is never assigned', 'signal a : bit;', '       ^']), ['Warning', 'Warning', 'Warning']);
    assert.deepEqual(labels(['Warning: Resizing cell port top.u.a from 2 bits to 1 bits.']), ['Warning']);
});

test('real errors keep the Error label, also right after a note', () => {
    const note = '/p/a.vhd:1:1:note: found ROM';
    for (const error of ["ERROR: Module `\\x' referenced is not part of the design.", '/p/a.vhd:9:3:error: no declaration for "x"', '/p/a.vhd:9:3: no declaration for "x"']) {
        assert.equal(labels([note, error])[1], 'Error', error);
        assert.equal(labels([error])[0], 'Error', error);
    }
    assert.deepEqual(labels([note, 'x <= y;', '^', 'yosys: cannot open shared object file']), ['Note', 'Note', 'Note', 'Error']);
});

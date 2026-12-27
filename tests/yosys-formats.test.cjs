const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ToolchainStage } = require('../out/stages/stage');
const { YosysGowinStage } = require('../out/stages/yosys-synth');
const { rtlilCellName } = require('../out/hdl/engine');

test('the cell count is summarised from old and new Yosys statistics', () => {
    const summary = lines => {
        const out = [];
        ToolchainStage.initialize('', { logToBoth() {}, logToRaw() {}, logToSummary: line => out.push(line.trim().replace(/\s+/g, ' ')), writeToBoth() {} }, {});
        const stage = new YosysGowinStage({});
        for (const line of ['=== top ===', ...lines, '2.51. Executing CHECK pass.']) { stage.onCommandPrintLine(line); }
        stage.onCommandEnd();
        return out.filter(line => /cells|^DFF|^ALU|scopeinfo|wires|submodules/.test(line));
    };
    const expected = ['Number of cells: 9', 'ALU 4', 'DFF 4'];
    assert.deepEqual(summary(['   Number of wires:  22', '   Number of cells:  9', '     $scopeinfo  1', '     ALU   4', '     DFF   4']), expected);
    assert.deepEqual(summary(['       22 wires', '        9 cells', '        1   $scopeinfo', '        8 submodules', '        4   ALU', '        4   DFF']), expected);
});

test('an RTLIL cell is named the same in old and new Yosys', () => {
    assert.equal(rtlilCellName('$fsm$\\estado$243'), '$fsm$\\estado$243');
    assert.equal(rtlilCellName('$priv@1088  # $fsm$\\estado$243'), '$fsm$\\estado$243');
});

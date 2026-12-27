const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ToolchainStage } = require('../out/stages/stage');
const { YosysGowinStage } = require('../out/stages/yosys-synth');

test('the ABC abort is a note only when the netlist was already written', () => {
    const summary = [];
    ToolchainStage.initialize('', { logToBoth() {}, logToRaw() {}, logToSummary: line => summary.push(line.trim()), writeToBoth() {} }, {});
    const warning = 'Warning: ABC: execution of command ""abc" -s -f /tmp/abc.script 2>&1" failed: return code 134.';
    const run = steps => { summary.length = 0; const stage = new YosysGowinStage({}); for (const line of [...steps.map(step => 'ABC: + ' + step), warning]) { stage.onCommandPrintLine(line); } return summary[0]; };
    assert.match(run(['&read x', '&if -v', '&write -n out.aig', '&mfs']), /^Note: /);
    assert.match(run(['&read x', '&write -n out.aig', '&mfs', '&ps -l']), /^Note: /);
    assert.match(run(['&read x', '&if -v']), /^Warning: /);
    assert.match(run(['&read x', '&write -n out.aig', '&mfs', '&read y', '&dch -f']), /^Warning: /);
});

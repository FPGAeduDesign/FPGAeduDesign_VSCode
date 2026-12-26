const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { primitiveLibraries } = require('../out/hdl/model');

function fakeYosys(files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yosys-')), bin = path.join(root, 'bin'), share = path.join(root, 'share', 'yosys', 'gowin');
    fs.mkdirSync(bin, { recursive: true }); fs.mkdirSync(share, { recursive: true });
    const yosys = path.join(bin, process.platform === 'win32' ? 'yosys.exe' : 'yosys');
    fs.writeFileSync(yosys, '');
    for (const file of files) { fs.writeFileSync(path.join(share, file), ''); }
    return { yosys, env: { PATH: bin } };
}

const extra = (board, yosys, env) => primitiveLibraries(board, yosys, env)[1].split('/').pop();

test('reads the Gowin primitives file that the installed Yosys ships', () => {
    const single = fakeYosys(['cells_xtra.v']), split = fakeYosys(['cells_xtra_gw1n.v', 'cells_xtra_gw2a.v', 'cells_xtra_gw5a.v']);
    assert.strictEqual(extra('explorer-edge-9k-v1', single.yosys, single.env), 'cells_xtra.v');
    assert.strictEqual(extra('explorer-edge-9k-v1', split.yosys, split.env), 'cells_xtra_gw1n.v');
    assert.strictEqual(extra('tangnano20k', split.yosys, split.env), 'cells_xtra_gw2a.v');
    assert.strictEqual(extra('tangnano9k', 'yosys', split.env), 'cells_xtra_gw1n.v', 'found through PATH');
});

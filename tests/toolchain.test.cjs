const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { resolveToolchainBinPath, toolchainEnvironment } = require('../out/utils/toolchain-environment');

test('external binary directory takes priority and legacy suite roots remain usable', () => {
    assert.equal(resolveToolchainBinPath('/external/bin', '/suite'), path.resolve('/external/bin'));
    assert.equal(resolveToolchainBinPath('', '/suite'), path.resolve('/suite/bin'));
    assert.equal(resolveToolchainBinPath(undefined, '/suite/bin'), path.resolve('/suite/bin'));
    assert.equal(resolveToolchainBinPath('', ''), undefined);
});

test('Windows child processes preserve native environment and use one PATH key', () => {
    const inherited = { Path: 'C:\\Windows\\System32', SystemRoot: 'C:\\Windows', TEMP: 'C:\\Temp', GHDL_PREFIX: 'C:\\msys64\\ucrt64\\lib\\ghdl' };
    const result = toolchainEnvironment('C:\\msys64\\ucrt64\\bin', inherited, 'win32');
    assert.equal(result.SystemRoot, inherited.SystemRoot);
    assert.equal(result.TEMP, inherited.TEMP);
    assert.equal(result.GHDL_PREFIX, inherited.GHDL_PREFIX);
    assert.equal(result.Path, undefined);
    assert.match(result.PATH, /^C:\\msys64\\ucrt64\\bin;/);
    assert.ok(result.PATH.endsWith('C:\\Windows\\System32'));
    assert.equal(inherited.PATH, undefined);
});

test('POSIX child processes keep the host PATH and GHDL library settings', () => {
    const result = toolchainEnvironment('/opt/tools/bin', { PATH: '/usr/bin', GHDL_PREFIX: '/opt/ghdl/lib' }, 'linux');
    assert.equal(result.PATH, '/opt/tools/bin:/opt/tools/lib:/opt/tools/py3bin:/usr/bin');
    assert.equal(result.GHDL_PREFIX, '/opt/ghdl/lib');
});

test('common tool folders include Python virtualenvs and ~/.local/bin, and only extend PATH as a fallback', () => {
    const os = require('os'), fs = require('fs'), path = require('path');
    const { commonToolDirectories, findExecutable } = require('../out/utils/tool-search');
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-home-'));
    try {
        const scripts = process.platform === 'win32' ? 'Scripts' : 'bin';
        fs.mkdirSync(path.join(home, 'myenv', scripts), { recursive: true });
        fs.writeFileSync(path.join(home, 'myenv', 'pyvenv.cfg'), 'home = /usr/bin');
        fs.mkdirSync(path.join(home, 'notes', 'bin'), { recursive: true });
        fs.mkdirSync(path.join(home, '.local', 'bin'), { recursive: true });
        const found = commonToolDirectories(home);
        assert.ok(found.includes(path.join(home, 'myenv', scripts)), 'virtualenv found');
        assert.ok(found.includes(path.join(home, '.local', 'bin')));
        assert.ok(!found.includes(path.join(home, 'notes', 'bin')), 'plain folders are not venvs');
        const tool = process.platform === 'win32' ? 'gowin_pack.exe' : 'gowin_pack';
        fs.writeFileSync(path.join(home, 'myenv', scripts, tool), '');
        const env = toolchainEnvironment('', { PATH: '/usr/bin' }, process.platform, [path.join(home, 'myenv', scripts)]);
        const separator = process.platform === 'win32' ? ';' : ':';
        assert.equal(env.PATH.split(separator)[0], '/usr/bin', 'system PATH keeps priority');
        assert.equal(findExecutable('gowin_pack', env.PATH), path.join(home, 'myenv', scripts, tool));
        assert.equal(findExecutable('gowin_pack', '/usr/bin-that-does-not-exist'), undefined);
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('on Windows a tool from another suite gets its own bin and lib first in PATH (DLLs), only for that process', () => {
    const { environmentFor } = require('../out/utils/toolchain-environment');
    const env = { Path: 'C:\\msys64\\ucrt64\\bin;C:\\Windows', TEMP: 'C:\\t' };
    const result = environmentFor('C:\\Users\\a\\oss-cad-suite\\bin\\nextpnr-himbaechel.exe', env, 'win32');
    assert.equal(result.Path, 'C:\\Users\\a\\oss-cad-suite\\bin;C:\\Users\\a\\oss-cad-suite\\lib;C:\\msys64\\ucrt64\\bin;C:\\Windows');
    assert.equal(result.TEMP, 'C:\\t');
    assert.equal(env.Path, 'C:\\msys64\\ucrt64\\bin;C:\\Windows', 'the shared environment is not modified');
    assert.equal(environmentFor('nextpnr-himbaechel', env, 'win32'), env, 'bare names keep the environment');
    assert.equal(environmentFor('/opt/oss/bin/nextpnr-himbaechel', { PATH: '/usr/bin' }, 'linux').PATH, '/usr/bin', 'Linux wrappers set up their own libraries');
});

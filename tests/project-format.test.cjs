const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const files = require('../out/utils/project-files');

test('project file names: both suffixes are recognised and legacy ones map to the new format', () => {
    assert.ok(files.isProjectFile('/p/demo.fpgaedudesign.json'));
    assert.ok(files.isProjectFile('/p/demo.lushay.json'));
    assert.ok(!files.isProjectFile('/p/package.json'));
    assert.equal(files.projectNameFromFile('/p/demo.fpgaedudesign.json'), 'demo');
    assert.equal(files.projectNameFromFile('/p/demo.lushay.json'), 'demo');
    assert.equal(files.migratedProjectPath('/p/demo.lushay.json'), '/p/demo.fpgaedudesign.json');
    assert.equal(files.migratedProjectPath('/p/demo.fpgaedudesign.json'), '/p/demo.fpgaedudesign.json');
    assert.equal(files.withProjectSuffix('demo'), 'demo.fpgaedudesign.json');
    assert.equal(files.withProjectSuffix('demo.lushay.json'), 'demo.lushay.json');
    assert.deepEqual(files.preferCurrentFormat(['/a/x.lushay.json', '/a/x.fpgaedudesign.json', '/b/y.lushay.json']), ['/a/x.fpgaedudesign.json', '/b/y.lushay.json']);
});

function settingsWith(store) {
    const scopes = { 1: 'globalValue', 2: 'workspaceValue' };
    const vscode = {
        ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
        workspace: {
            getConfiguration: section => ({
                inspect: key => store[section + '.' + key] || { },
                get: (key, fallback) => {
                    const value = store[section + '.' + key] || {};
                    return value.workspaceValue ?? value.globalValue ?? fallback;
                },
                update: async (key, value, target) => {
                    const entry = store[section + '.' + key] ||= {};
                    entry[scopes[target]] = value;
                }
            })
        }
    };
    const original = Module._load;
    Module._load = function (name, ...args) { return name === 'vscode' ? vscode : original.call(this, name, ...args); };
    try {
        delete require.cache[require.resolve('../out/utils/settings')];
        return { settings: require('../out/utils/settings'), vscode };
    } finally { Module._load = original; }
}

test('settings fall back to lushay.* and fpgaedu.* until fpgaedudesign.* is set', async () => {
    const store = {
        'lushay.Toolchain.binPath': { globalValue: 'C:/msys64/ucrt64/bin' },
        'fpgaedu.ui.internalTabs': { workspaceValue: true }
    };
    const { settings, vscode } = settingsWith(store);
    assert.equal(settings.getSetting('Toolchain.binPath', ''), 'C:/msys64/ucrt64/bin');
    assert.equal(settings.getSetting('ui.internalTabs', false), true);
    assert.equal(settings.getSetting('Build.toolchain', 'open-source'), 'open-source');
    await settings.updateSetting('Toolchain.binPath', '/opt/oss-cad-suite/bin', vscode.ConfigurationTarget.Workspace);
    assert.equal(settings.getSetting('Toolchain.binPath', ''), '/opt/oss-cad-suite/bin');
    assert.equal(store['lushay.Toolchain.binPath'].globalValue, 'C:/msys64/ucrt64/bin');
});

test('copying legacy settings keeps their scope, skips keys already set and leaves the old ones in place', async () => {
    const store = {
        'lushay.Toolchain.binPath': { globalValue: '/old/bin', workspaceValue: '/ws/bin' },
        'lushay.Build.overrideYosysPath': { globalValue: '/old/yosys' },
        'fpgaedudesign.Build.overrideYosysPath': { globalValue: '/new/yosys' },
        'fpgaedu.ui.internalTabs': { globalValue: true }
    };
    const { settings } = settingsWith(store);
    assert.equal(settings.pendingLegacySettings().length, 3);
    assert.equal(await settings.migrateLegacySettings(), 3);
    assert.deepEqual(store['fpgaedudesign.Toolchain.binPath'], { globalValue: '/old/bin', workspaceValue: '/ws/bin' });
    assert.deepEqual(store['fpgaedudesign.Build.overrideYosysPath'], { globalValue: '/new/yosys' });
    assert.deepEqual(store['fpgaedudesign.ui.internalTabs'], { globalValue: true });
    assert.equal(store['lushay.Toolchain.binPath'].globalValue, '/old/bin');
    assert.equal(settings.pendingLegacySettings().length, 0);
});

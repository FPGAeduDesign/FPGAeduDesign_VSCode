const { test } = require('node:test');
const assert = require('node:assert/strict');
const files = require('../out/utils/project-files');

test('project file names use the .fpgaedudesign.json suffix', () => {
    assert.equal(files.PROJECT_GLOB, '**/*.fpgaedudesign.json');
    assert.equal(files.projectNameFromFile('/p/demo.fpgaedudesign.json'), 'demo');
    assert.equal(files.withProjectSuffix('demo'), 'demo.fpgaedudesign.json');
    assert.equal(files.withProjectSuffix('demo.fpgaedudesign.json'), 'demo.fpgaedudesign.json');
});

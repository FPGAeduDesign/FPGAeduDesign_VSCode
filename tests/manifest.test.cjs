const { test } = require('node:test');
const assert = require('node:assert/strict');
const manifest = require('../package.json');
const { validateManifest } = require('../scripts/validate-manifest.cjs');

test('the shipped manifest places every native tree in a valid contributed container', () => {
    const views = validateManifest(manifest);
    assert.equal(manifest.contributes.viewsContainers.activitybar[0].id, 'fpgaedu-explorer');
    for (const id of ['fpgaedu.projects', 'fpgaedu.design', 'fpgaedu.simulation', 'fpgaedu.tools']) {
        assert.ok(views.has(id));
        assert.ok(manifest.contributes.views['fpgaedu-explorer'].some(view => view.id === id));
    }
});

test('the 0.7.0 dotted container is rejected before packaging, while dotted view IDs remain valid', () => {
    const broken = JSON.parse(JSON.stringify(manifest));
    broken.contributes.viewsContainers.activitybar[0].id = 'fpgaedu.explorer';
    broken.contributes.views['fpgaedu.explorer'] = broken.contributes.views['fpgaedu-explorer'];
    delete broken.contributes.views['fpgaedu-explorer'];
    assert.throws(() => validateManifest(broken), /Invalid view container ID: fpgaedu\.explorer/);
    assert.doesNotThrow(() => validateManifest(manifest));
});

test('views cannot refer to a container missing from the shipped declaration', () => {
    const broken = JSON.parse(JSON.stringify(manifest));
    broken.contributes.views['fpgaedu-missing'] = broken.contributes.views['fpgaedu-explorer'];
    delete broken.contributes.views['fpgaedu-explorer'];
    assert.throws(() => validateManifest(broken), /undeclared container: fpgaedu-missing/);
});

test('release preparation preserves FPGAeduDesign identity and author when packaging from a different repository owner', () => {
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { spawnSync } = require('node:child_process');
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedudesign-identity-'));
    try {
        fs.mkdirSync(path.join(folder, 'scripts'));
        const prepare = path.join(folder, 'scripts', 'prepare-fork.cjs');
        const file = path.join(folder, 'package.json');
        fs.copyFileSync(path.join(__dirname, '../scripts/prepare-fork.cjs'), prepare);
        fs.writeFileSync(file, JSON.stringify(manifest));
        const env = {
            ...process.env, GITHUB_REPOSITORY:'AnotherOwner/HDLWorkbench',
            GITHUB_REF:'refs/tags/v' + manifest.version
        };
        const result = spawnSync(process.execPath, [prepare], { env, encoding:'utf8' });
        assert.equal(result.status, 0, result.stderr);
        const packaged = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.equal(packaged.name, 'fpgaedudesign');
        assert.equal(packaged.publisher, 'fpgaedudesign');
        assert.equal(packaged.displayName, 'FPGAeduDesign HDL Workbench');
        assert.equal(packaged.author.name, 'Roly Sandro Gutierrez Benito');
        assert.equal(packaged.repository.url, 'https://github.com/AnotherOwner/HDLWorkbench.git');
        const before = fs.readFileSync(file, 'utf8');
        const wrongTag = spawnSync(process.execPath, [prepare], {
            env:{ ...env, GITHUB_REF:'refs/tags/v0.0.0' }, encoding:'utf8'
        });
        assert.notEqual(wrongTag.status, 0);
        assert.equal(fs.readFileSync(file, 'utf8'), before);
        fs.writeFileSync(file, JSON.stringify({ ...packaged, name:'lushay-code-vhdl' }));
        const oldIdentity = spawnSync(process.execPath, [prepare], { env, encoding:'utf8' });
        assert.notEqual(oldIdentity.status, 0);
        assert.match(oldIdentity.stderr, /Expected Marketplace identity/);
    } finally { fs.rmSync(folder, { recursive:true, force:true }); }
});

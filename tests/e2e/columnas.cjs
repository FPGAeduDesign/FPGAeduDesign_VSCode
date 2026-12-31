// Which side the code opens on when an RTL element is clicked: E2E_SUITE=columnas node tests/e2e/run.cjs
const vscode = require('vscode'), fs = require('fs'), path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
exports.run = async () => {
    const results = [], out = process.env.E2E_OUT, run = (...a) => vscode.commands.executeCommand(...a);
    const groups = () => vscode.window.tabGroups.all.map(g => g.viewColumn + ':' + (g.tabs.map(t => t.label).join('+') || '-')).join(' | ');
    const columnOf = label => vscode.window.tabGroups.all.find(g => g.tabs.some(t => t.label.includes(label)))?.viewColumn;
    try {
        const ext = vscode.extensions.getExtension('fpgaedudesign.fpgaedudesign');
        await ext.activate();
        const mod = require(path.join(ext.extensionPath, 'out', 'hdl', 'workbench.js'));
        const cls = Object.values(mod).find(v => v?.prototype?.revealSource);
        let wb; const original = cls.prototype.openView;
        cls.prototype.openView = function (...a) { wb = this; return original.apply(this, a); };
        const dir = path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, 'demo-vhdl');
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.vhd')), top = files.find(f => /top\.vhd$/.test(f)), other = files.find(f => f !== top && !/tb/.test(f)) || top;
        const click = async f => { await wb.revealSource({ file: path.join(dir, f), line: 3, column: 0, endLine: 3, endColumn: 4 }); await wait(700); };
        const openTop = async () => vscode.window.showTextDocument(await vscode.workspace.openTextDocument(path.join(dir, top)), { viewColumn: 1, preview: false });
        await run('fpgaedu.hdl.activateProject', path.join(dir, 'demo-vhdl.fpgaedudesign.json'));
        const cases = {
            'sin nada abierto': async () => { },
            'con la bienvenida de VS Code': async () => { await run('workbench.action.openWalkthrough'); await wait(1500); },
            'con la bienvenida de la extensión': async () => { await run('fpgaedu.welcome'); await wait(1000); },
            'dos clics seguidos sin nada abierto': async () => { },
            'con el código abierto': openTop,
            'bienvenida cerrada después del RTL': async () => { await run('workbench.action.openWalkthrough'); await wait(1500); },
        };
        for (const [name, prepare] of Object.entries(cases)) {
            await run('workbench.action.closeAllEditors'); await run('workbench.action.joinAllGroups'); await wait(400);
            await prepare();
            await run('fpgaedu.hdl.rtl'); await wait(1500);
            if (/cerrada/.test(name)) { await run('workbench.action.focusFirstEditorGroup'); await run('workbench.action.closeActiveEditor'); await wait(600); }
            const before = groups(); if (/seguidos/.test(name)) { void click(other); } await click(top); const first = groups();
            const focus = /RTL/.test(vscode.window.tabGroups.activeTabGroup.activeTab?.label || '');
            const ok = focus && columnOf(top) === 1 && columnOf('RTL') === 2 && vscode.window.tabGroups.all.length === 2, active = vscode.window.tabGroups.activeTabGroup.activeTab?.label || '';
            await click(other); const second = groups();
            const stable = columnOf(other) === 1 && columnOf('RTL') === 2 && vscode.window.tabGroups.all.length === 2;
            results.push(`${ok && stable ? 'PASS' : 'FAIL'} ${name}\n     RTL: ${before}\n     clic 1: ${first} (foco: ${active})\n     clic 2: ${second}`);
        }
    } catch (error) { results.push('FAIL excepción: ' + (error.stack || error)); }
    fs.writeFileSync(out, JSON.stringify({ results }));
};

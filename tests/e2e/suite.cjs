const vscode = require('vscode'), fs = require('fs'), path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
exports.run = async () => {
    const results = [], out = process.env.E2E_OUT;
    const check = (ok, text) => results.push((ok ? 'PASS ' : 'FAIL ') + text);
    const groups = () => vscode.window.tabGroups.all.map(g => ({ column: g.viewColumn, tabs: g.tabs.map(t => t.label) }));
    const columnOf = label => vscode.window.tabGroups.all.find(g => g.tabs.some(t => t.label.includes(label)))?.viewColumn;
    try {
        const ext = vscode.extensions.getExtension('fpgaedudesign.fpgaedudesign');
        check(!!ext, 'extensión cargada');
        await ext.activate();
        const ws = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const project = path.join(ws, 'demo-vhdl', 'demo-vhdl.fpgaedudesign.json');
        await vscode.commands.executeCommand('fpgaedu.hdl.activateProject', project);
        const top = fs.readdirSync(path.dirname(project)).find(f => /top\.vhd$/.test(f));
        await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(path.join(ws, 'demo-vhdl', top)), { viewColumn: vscode.ViewColumn.One });
        await vscode.commands.executeCommand('fpgaedu.hdl.open'); await wait(500);
        check(!groups().some(g => g.tabs.some(t => /Proyecto|Herramientas/.test(t))), 'Abrir no crea pestañas Proyecto/Herramientas');
        await vscode.commands.executeCommand('fpgaedu.hdl.analyze'); await wait(500);
        await vscode.commands.executeCommand('fpgaedu.hdl.rtl'); await wait(2500);
        check(columnOf('RTL') === 2, 'RTL arriba a la derecha (grupo 2)');
        await vscode.commands.executeCommand('fpgaedu.hdl.fsm'); await wait(1500);
        check(columnOf('FSM') === 2, 'FSM en el mismo grupo que RTL');
        await vscode.commands.executeCommand('fpgaedu.hdl.simulate'); await wait(3000);
        check(vscode.window.tabGroups.all.length === 2 && columnOf('Waves') === undefined, 'simular deja 2 grupos: las ondas van al panel inferior, no a un editor');
        check(columnOf(top) === 1, 'el código sigue a la izquierda (grupo 1)');
        await vscode.commands.executeCommand('fpgaedu.hdl.rtl'); await wait(800);
        check(columnOf('RTL') === 2 && vscode.window.tabGroups.all.length === 2, 'reabrir RTL no mueve ni crea grupos');
        fs.writeFileSync(out + '.snap', 'simulacion'); await wait(4000);
        // The former layout is one setting away: waves in a bottom editor group.
        await vscode.workspace.getConfiguration('fpgaedudesign').update('waves.location', 'editor', vscode.ConfigurationTarget.Global); await wait(2500);
        check(vscode.window.tabGroups.all.length === 3 && columnOf('Waves') === 3, 'waves.location = editor vuelve a abrir las ondas en el grupo inferior (grupo 3)');
        await vscode.workspace.getConfiguration('fpgaedudesign').update('waves.location', undefined, vscode.ConfigurationTarget.Global); await wait(2500);
        check(columnOf('Waves') === undefined, 'volver a panel cierra la pestaña de editor de las ondas');
        await vscode.commands.executeCommand('fpgaedu.hdl.layoutDesign'); await wait(1500);
        check(vscode.window.tabGroups.all.length <= 2, 'Disposición Diseño deja 2 grupos como máximo');
        fs.writeFileSync(out + '.snap', 'diseno'); await wait(4000);
        // Tools view: a missing tool shows ✗, the install row and the status bar warning (only in this isolated profile).
        await vscode.workspace.getConfiguration('fpgaedudesign').update('Build.overrideGowinPackPath', '/no/existe/gowin_pack', vscode.ConfigurationTarget.Global);
        await wait(800);
        await vscode.commands.executeCommand('fpgaedu.tools.focus'); await wait(500);
        fs.writeFileSync(out + '.snap', 'herramientas'); await wait(4000);
        check(true, 'vista Herramientas con una herramienta faltante (captura)');
    } catch (error) { check(false, 'excepción: ' + (error && error.stack || error)); }
    fs.writeFileSync(out, JSON.stringify({ results, groups: groups() }, null, 2));
    if (results.some(r => r.startsWith('FAIL'))) { throw new Error(results.join('\n')); }
};

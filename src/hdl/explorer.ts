import { tr } from '../i18n';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { boards, HdlProject, loadProject } from './model';
import { PROJECT_GLOB } from '../utils/project-files';
import { declaredInstances, declaredUnits, findDeclaredUnit, findProjectTop } from './source-index';
import type { Analysis } from './engine';
import { simulationTime, timeLabel } from './simulation-time';

export interface SimulationUi {
    path: string; mode: 'interactive' | 'testbench'; target: string; stepNs: number; steps: number;
    prepared: boolean; selected: string; watches: string[];
    signals: { name: string; width: number; direction?: string; scope?: string; port?: string }[];
}
export interface ExplorerSnapshot {
    project?: HdlProject;
    analysis?: Analysis;
    testbench?: { file: string; top: string };
    interactive?: string;
    waves: string[]; simulationUi?: SimulationUi;
    tools: { mode: string; bin: string; overrides: Record<string, string>; status?: { key: string; executable: string; purpose: string; found?: string }[] };
}
export interface ExplorerNode {
    id: string; label: string; description?: string; icon?: string; file?: string;
    children?: ExplorerNode[]; loadChildren?: () => ExplorerNode[]; expanded?: boolean; context?: string;
    command?: vscode.Command; projectPath?: string; color?: string; kind?: 'sources' | 'tests'; signal?: string; unit?: string;
}

/** Native trees inherit VS Code's theme, keyboard navigation and Collapse All. */
export class HdlExplorer implements vscode.Disposable {
    private disposables: vscode.Disposable[] = [];
    private providers: vscode.EventEmitter<ExplorerNode | undefined>[] = [];
    private files: string[] = [];
    private openedProjects: string[];
    private hiddenProjects: Set<string>;
    private expanded: Record<string, boolean>;
    private generation = 0;

    constructor(private context: vscode.ExtensionContext, private snapshot: () => ExplorerSnapshot) {
        this.expanded = context.workspaceState.get<Record<string, boolean>>('fpgaedu.explorer.expanded', {});
        this.openedProjects = context.workspaceState.get<string[]>('fpgaedu.projects.opened', []);
        this.hiddenProjects = new Set(context.workspaceState.get<string[]>('fpgaedu.projects.hidden', []));
        for (const kind of ['projects', 'design', 'simulation', 'tools', 'signals']) {
            const event = new vscode.EventEmitter<ExplorerNode | undefined>();
            this.providers.push(event); this.disposables.push(event);
            const tree = vscode.window.createTreeView<ExplorerNode>('fpgaedu.' + kind, {
                showCollapseAll: true,
                treeDataProvider: {
                    onDidChangeTreeData: event.event,
                    getTreeItem: item => {
                        const view = this.treeItem(item);
                        view.label = tr(view.label);
                        view.description = tr(view.description);
                        view.tooltip = tr(view.tooltip);
                        return view;
                    },
                    getChildren: item => item ? item.loadChildren?.() || item.children || [] : this.nodes(kind)
                }
            });
            // The manifest names follow the language of VS Code; here they follow the one of the extension.
            tree.title = tr({ projects: 'Proyectos', design: 'Diseño', simulation: 'Simulación', tools: 'Herramientas', signals: 'Señales' }[kind]);
            const save = (item: ExplorerNode, expanded: boolean) => {
                this.expanded[item.id] = expanded;
                void context.workspaceState.update('fpgaedu.explorer.expanded', this.expanded);
            };
            this.disposables.push(tree, tree.onDidExpandElement(e => save(e.element, true)), tree.onDidCollapseElement(e => save(e.element, false)));
        }
        const watcher = vscode.workspace.createFileSystemWatcher(PROJECT_GLOB);
        this.disposables.push(watcher, watcher.onDidCreate(() => void this.discover()), watcher.onDidDelete(() => void this.discover()), watcher.onDidChange(() => this.refresh()));
        this.disposables.push(vscode.workspace.onDidChangeWorkspaceFolders(() => void this.discover()));
        void this.discover();
    }

    public async discover(): Promise<void> {
        const generation = ++this.generation;
        const files = await vscode.workspace.findFiles(PROJECT_GLOB, '**/{node_modules,.git,.fpgaedu_hdl}/**', 100);
        if (generation !== this.generation) { return; }
        this.files = files.map(file => file.fsPath).sort(); this.refresh();
    }
    public refresh(): void { for (const provider of this.providers) { provider.fire(undefined); } }
    public projectPaths(): string[] {
        return [...new Set([...this.files, ...this.openedProjects])]
            .filter(file => !this.hiddenProjects.has(file) && fs.existsSync(file)).sort();
    }
    public isHidden(file: string): boolean { return this.hiddenProjects.has(file); }
    public rememberProject(file: string): void {
        if (this.hiddenProjects.delete(file)) {
            void this.context.workspaceState.update('fpgaedu.projects.hidden', [...this.hiddenProjects]);
        }
        if (this.openedProjects.includes(file)) { return; }
        this.openedProjects = [...this.openedProjects.filter(project => fs.existsSync(project)), file];
        void this.context.workspaceState.update('fpgaedu.projects.opened', this.openedProjects);
    }
    public async forgetProject(file: string): Promise<void> {
        this.hiddenProjects.add(file);
        this.openedProjects = this.openedProjects.filter(project => project !== file);
        await this.context.workspaceState.update('fpgaedu.projects.hidden', [...this.hiddenProjects]);
        await this.context.workspaceState.update('fpgaedu.projects.opened', this.openedProjects);
        this.refresh();
    }
    public dispose(): void { this.generation++; for (const disposable of this.disposables) { disposable.dispose(); } }

    private treeItem(node: ExplorerNode): vscode.TreeItem {
        const state = node.children?.length || node.loadChildren ? ((this.expanded[node.id] ?? node.expanded) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed) : vscode.TreeItemCollapsibleState.None;
        const item = new vscode.TreeItem(node.label, state);
        item.id = node.id; item.description = node.description; item.tooltip = node.file || [node.label, node.description].filter(Boolean).join(' · ');
        item.contextValue = node.context; item.command = node.command;
        if (node.file) { item.resourceUri = vscode.Uri.file(node.file); }
        if (node.icon) { item.iconPath = node.color ? new vscode.ThemeIcon(node.icon, new vscode.ThemeColor(node.color)) : new vscode.ThemeIcon(node.icon); }
        return item;
    }

    private nodes(kind: string): ExplorerNode[] {
        const state = this.snapshot(), project = state.project;
        const command = (name: string, ...args: unknown[]): vscode.Command => ({ command: 'fpgaedu.hdl.' + name, title: '', arguments: args });
        const source = (file: string, testbench = false, owner = project?.projectPath, isTop = false): ExplorerNode => ({ id: 'file:' + owner + ':' + file, label: path.basename(file), file, projectPath: owner, kind: testbench ? 'tests' : 'sources', icon: testbench ? 'beaker' : 'file-code', context: testbench ? 'fpgaedu.testbench' : 'fpgaedu.source', command: command('file', file), description: testbench ? state.testbench?.file === file ? 'activo' : undefined : isTop ? 'Top' : undefined });
        if (kind === 'projects') {
            const paths = this.projectPaths();
            if (project) { paths.unshift(project.projectPath); }
            return [...new Set(paths)].map(file => {
                try {
                    const entry = project?.projectPath === file ? project : loadProject(file), active = entry === project,units=declaredUnits(entry),top=findProjectTop(units,entry.top);
                    return { id: 'project:' + file, label: entry.name, description: `${entry.language.toUpperCase()}${active ? ' · activo' : ''}`, icon: 'folder-opened', file, projectPath: file,
                        command: command('activateProject', file), context: 'fpgaedu.project', expanded: active,
                        children: [
                            { id: file+':top',label:'Top',description:top?top.name:entry.top?'No encontrado · '+entry.top:'Sin seleccionar',icon:top?'circuit-board':'target',context:'fpgaedu.top',projectPath:file,command:command('chooseTop',{projectPath:file}) },
                            { id: file + ':sources', label: 'Sources', icon: 'folder', context: 'fpgaedu.sources', projectPath: file, kind: 'sources', expanded: true, children: entry.includedFilePaths.map(sourceFile => source(sourceFile, false, file, sourceFile===top?.source.file)) },
                            { id: file + ':tests', label: 'Testbenches', icon: 'folder', context: 'fpgaedu.tests', projectPath: file, kind: 'tests', children: (Array.isArray(entry.testBenches) ? entry.testBenches : []).map(testFile => source(testFile, true, file)) },
                            { id: file + ':pins', label: path.basename(entry.constraintsFile), description: boards.find(board => board.id === entry.board)?.label, file: entry.constraintsFile, icon: 'plug', command: command('projectPins', file) }
                        ] };
                } catch { return { id: 'project:' + file, label: path.basename(file), description: 'Revisar configuración', icon: 'warning', file, projectPath:file, context:'fpgaedu.project', command: command('file', file) }; }
            });
        }
        if (kind === 'tools') {
            const status = state.tools.status;
            const tool = (name: string, label = name): ExplorerNode => {
                const found = status?.find(item => item.key === name || (name === 'iverilog' && item.executable === 'iverilog'));
                if (!found) { return { id: 'tool:' + name, label, description: state.tools.overrides[name] || (state.tools.mode === 'bin' ? path.join(state.tools.bin, name) : 'PATH'), icon: 'wrench', command: command('tools') }; }
                return found.found
                    ? { id: 'tool:' + name, label, description: found.found, icon: 'pass-filled', color: 'testing.iconPassed', command: command('tools') }
                    : { id: 'tool:' + name, label, description: 'No instalado · ' + found.executable, icon: 'error', color: 'testing.iconFailed', command: { command: 'fpgaedu.hdl.installTools', title: 'Instalar' } };
            };
            const missing = status?.filter(item => !item.found) || [];
            return [
                ...(missing.length ? [{ id: 'tools:install', label: 'Instalar lo que falta', description: 'falta ' + missing.length + ' de ' + status!.length, icon: 'cloud-download', color: 'testing.iconFailed', command: { command: 'fpgaedu.hdl.installTools', title: 'Instalar lo que falta' } }] : []),
                { id: 'tools:search', label: state.tools.mode === 'bin' ? 'Directorio bin' : 'PATH del sistema', description: state.tools.bin || 'Automático', icon: 'folder-library', command: command('tools') },
                { id: 'tools:synthesis', label: 'Síntesis e implementación', icon: 'circuit-board', children: [tool('yosys', 'Yosys'), tool('ghdl', 'GHDL'), tool('nextpnr'), tool('gowinPack', 'Gowin pack')] },
                { id: 'tools:simulation', label: 'Simulación', icon: 'pulse', children: [tool('ghdl', 'GHDL'), tool('iverilog', 'Icarus Verilog'), tool('vvp')] },
                { id: 'tools:program', label: 'Programación', icon: 'plug', children: [tool('openFPGALoader')] }
            ].map((item, index) => {
                // VS Code keeps a row's open/closed state by id: a group with a missing tool gets its own id, so it opens.
                const failing = item.children?.some(child => child.icon === 'error');
                return { ...item, id: failing ? item.id + ':falta' : item.id, expanded: failing || undefined, children: item.children?.map(child => ({ ...child, id: child.id + ':' + index })) };
            });
        }
        if (!project) { return []; }
        const ui = state.simulationUi, mode = ui?.mode || ((Array.isArray(project.testBenches) && project.testBenches.length) ? 'testbench' : 'interactive');
        if (kind === 'simulation') {
            if (!project.includedFilePaths.length && !state.testbench) { return []; }
            const settings: ExplorerNode[] = [{ id: 'sim:mode', label: 'Modo', description: mode === 'interactive' ? 'Interactivo' : 'Testbench', icon: 'settings', command: command('simulationSetting', 'mode') }];
            if (mode === 'interactive') {
                settings.push({ id: 'sim:target', label: 'Módulo', description: ui?.target || project.top || 'Seleccionar…', icon: 'symbol-class', command: command('simulationSetting', 'target') },
                    { id: 'sim:step', label: 'Paso', description: timeLabel(ui?.stepNs || 5), icon: 'watch', command: command('simulationSetting', 'stepNs') },
                    { id: 'sim:steps', label: 'Intervalos', description: `${ui?.steps || 32} · ${timeLabel((ui?.stepNs || 5) * (ui?.steps || 32))}`, icon: 'list-ordered', command: command('simulationSetting', 'steps') });
            } else {
                const duration = simulationTime(project.simulation.stopTime);
                settings.push({ id: 'sim:testbench', label: state.testbench ? path.basename(state.testbench.file) : 'Seleccionar testbench…', description: state.testbench?.top, icon: 'beaker', command: command('simulationSetting', 'testbench') },
                    { id: 'sim:stopTime', label: 'Tiempo máximo', description: duration ? timeLabel(Number(duration.femtoseconds) / 1e6) : project.simulation.stopTime, icon: 'watch', command: command('simulationSetting', 'stopTime') });
            }
            return [{ id: 'sim:setup', label: 'Configuración', icon: 'settings-gear', expanded: true, children: settings },
                ...state.waves.map(mode => ({
                    id: 'sim:result:' + mode, label: 'Waves · ' + (mode === 'interactive' ? 'Interactivo' : 'Testbench'),
                    description: project.language === 'vhdl' ? 'GHW' : 'VCD', command: command('view', 'waves', { mode }), icon: 'graph-line'
                }))
            ];
        }
        if (kind === 'signals') {
            if (!ui?.signals.length) { return []; }
            const signalNode = (signal: SimulationUi['signals'][number], prefix: string): ExplorerNode => {
                const watched = ui.watches.includes(signal.name);
                return { id: prefix + ':' + signal.name, label: signal.name.split('.').slice(-1)[0] || signal.name, signal: signal.name,
                    description: [signal.width > 1 ? '[' + signal.width + ']' : '', watched ? 'visible' : '', signal.direction === 'input' ? 'entrada' : signal.direction === 'output' ? 'salida' : ''].filter(Boolean).join(' · '),
                    icon: signal.width > 1 ? 'symbol-array' : 'symbol-variable', context: (watched ? 'fpgaedu.signal.visible' : 'fpgaedu.signal.available') + (ui.mode === 'interactive' && signal.direction === 'input' && signal.width === 1 ? '.input' : ''),
                    command: command(watched ? 'selectSignal' : 'addSignal', signal.name) };
            };
            const scopes = [...new Set(ui.signals.map(signal => signal.scope || signal.name.slice(0, Math.max(0, signal.name.lastIndexOf('.'))) || 'Diseño'))];
            return [{ id: 'signals:watched', label: 'En el visor', description: String(ui.watches.length), icon: 'eye', expanded: true, children: ui.watches.flatMap(name => { const signal = ui.signals.find(signal => signal.name === name); return signal ? [signalNode(signal, 'watched')] : []; }) },
                { id: 'signals:available', label: 'Disponibles', description: String(ui.signals.length), icon: 'list-tree', expanded: true, children: scopes.map(scope => ({ id: 'signals:scope:' + scope, label: scope, icon: 'symbol-namespace', children: ui.signals.filter(signal => (signal.scope || signal.name.slice(0, Math.max(0, signal.name.lastIndexOf('.'))) || 'Diseño') === scope).map(signal => signalNode(signal, 'available')) })) }];
        }
        return this.designNodes(project, state.analysis);
    }

    private designNodes(project: HdlProject, analysis?: Analysis): ExplorerNode[] {
        const declared = declaredUnits(project), dependencies = declaredInstances(project, declared);
        const compiled = new Map(analysis?.modules.map(unit => [unit.name, unit]));
        const modules = analysis?.netlist.modules || {};
        const top = analysis?.top || findProjectTop(declared, project.top)?.name;
        const represented = new Set<string>(), reached = new Set<string>();
        const instancesFor = (module: string) => compiled.has(module)
            ? Object.entries<any>(modules[module]?.cells || {}).filter(([,cell]) => compiled.has(cell.type))
                .map(([name,cell]) => ({ name, module:cell.type as string }))
            : dependencies.get(module) || [];
        const markReachable = (module: string): void => {
            if (reached.has(module)) { return; }
            reached.add(module);
            const unit = findDeclaredUnit(declared, module, modules[module]?.attributes);
            if (unit) { represented.add(unit.name); }
            for (const child of instancesFor(module)) { markReachable(child.module); }
        };
        const nodeFor = (module: string, route: string[], ancestors: Set<string>, instance?: string): ExplorerNode => {
            const unit = findDeclaredUnit(declared, module, modules[module]?.attributes);
            const id = project.projectPath + ':design:' + JSON.stringify(route), root = route.length === 1 && module === top;
            const cycle = ancestors.has(module);
            const node: ExplorerNode = {
                id, label:unit?.name || compiled.get(module)?.label || module,
                description:root ? 'Top' : instance, icon:root ? 'circuit-board' : 'symbol-class',
                context:unit ? 'fpgaedu.unit' : undefined, unit:unit?.name, projectPath:project.projectPath, expanded:root,
                command:{ command:'fpgaedu.hdl.view', title:'', arguments:['schematic', { module, representation:root && compiled.has(module) ? 'logic' : 'interface' }] }
            };
            if (cycle) { return node; }
            const branch = new Set(ancestors).add(module);
            const instances = instancesFor(module);
            const machines = (analysis?.fsms || []).flatMap((fsm, index) => fsm.module === module ? [{ fsm, index }] : []);
            if (instances.length || machines.length) {
                node.loadChildren = () => [
                    ...instances.map((child, index) => nodeFor(child.module, [...route, child.name, String(index)], branch, child.name)),
                    ...machines.map(({ fsm, index }) => ({
                        id:id + ':fsm:' + index, label:'FSM ' + (index + 1), description:fsm.states.length + ' estados', icon:'type-hierarchy-sub',
                        command:{ command:'fpgaedu.hdl.view', title:'', arguments:['fsm', { machine:index }] }
                    }))
                ];
            }
            return node;
        };
        if (top) { markReachable(top); }
        const roots = top ? [nodeFor(top, [top], new Set())] : [];
        const extra: ExplorerNode[] = [];
        const allModules = [...new Set([...compiled.keys(), ...declared.map(unit => unit.name)])];
        const instantiated = new Set(allModules.flatMap(module => instancesFor(module).map(child => child.module)));
        for (const module of [...allModules.filter(name => !instantiated.has(name)), ...allModules]) {
            const unit = findDeclaredUnit(declared, module, modules[module]?.attributes);
            if (!reached.has(module) && (!unit || !represented.has(unit.name))) {
                markReachable(module);
                extra.push(nodeFor(module, [module], new Set()));
            }
        }
        if (!top) { return extra; }
        if (extra.length) {
            roots.push({ id:project.projectPath + ':design:others', label:'Otros diseños', icon:'library', children:extra });
        }
        return roots;
    }
}

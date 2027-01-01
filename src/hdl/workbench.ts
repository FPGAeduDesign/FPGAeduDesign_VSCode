import { ui, tr, webviewTranslation, toEnglish } from '../i18n';
import { editorIcon } from '../utils/editor-icons';
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createHash, randomBytes } from 'crypto';
import { boards, HdlProject, loadProject, Language } from './model';
import { loaderTarget } from '../boards';
import { createProject, projectNameError } from './templates';
import { Analysis, analyze, schematic, simulate, Tools } from './engine';
import { Cancellation, execute, programmingProgress } from './process';
import { acceleratorInstallArgs, missingAccelerators, pythonForTool } from '../utils/python-for-tool';
import { noDeviceFound, ProgrammerUsbError, summarizeLoaderOutput, usbOpenFailure } from './loader-output';
import { environmentFor, resolveToolchainBinPath, toolchainEnvironment } from '../utils/toolchain-environment';
import { affectsSetting, affectsToolSettings, getSetting, SETTINGS_SECTION, updateSetting } from '../utils/settings';
import { PROJECT_GLOB } from '../utils/project-files';
import { ToolchainStage } from '../stages/stage';
import { getBuildStages, requiredBuildTools, RequiredTool } from '../stages';
import { cellCount, Flow, StepId, timing } from './flow';
import { FlowStatus } from './flow-status';
import { findExecutable, forgetToolDirectories, toolFile } from '../utils/tool-search';
import { describeCells, focusColumns, hierarchyLinks, moduleSource, cellReference, netReference, SourceLocation } from './presentation';
import { designTargets, testbenchTops, prepareInteractive, runInteractive, defaultStimuli, validateStimuli, InteractiveSession } from './interactive';
import { decodeDiagramImage, ImageFormat } from './image-export';
import { schematicModule, interfacePreview, RtlView, interfaceCell, hasGateView, circuitView } from './schematic-view';
import { declaredPinPorts, declaredUnits, findDeclaredUnit, findProjectTop } from './source-index';
import { HdlExplorer, ExplorerSnapshot, ExplorerNode, SimulationUi } from './explorer';
import { editProjectFiles, setProjectTop, setSimulationLimit, createHdlFile } from './project-edit';
import { interactiveStep, simulationTime, timeLabel } from './simulation-time';

/** Editor viewers. Project and tools live in the sidebar and native pickers. */
const viewTitles: Record<string, string> = { schematic: 'RTL', fsm: 'FSM', waves: 'Waves' };
/** Code stays in group 1; viewers open top-right; waves get the full-width bottom group. */
const viewColumn = (view: string): vscode.ViewColumn => view === 'waves' ? vscode.ViewColumn.Three : vscode.ViewColumn.Two;
type LayoutKind = 'design' | 'simulation';
const editorLayouts: Record<LayoutKind, object> = {
    design: { orientation: 0, groups: [{ size: 0.5 }, { size: 0.5 }] },
    simulation: { orientation: 1, groups: [{ size: 0.55, groups: [{ size: 0.5 }, { size: 0.5 }] }, { size: 0.45 }] }
};
const viewIcons: Record<string, string> = { project: 'project', schematic: 'circuit-board', fsm: 'type-hierarchy', waves: 'pulse', tools: 'settings-gear' };
type SimulationConfig = Pick<SimulationUi, 'mode' | 'target' | 'stepNs' | 'steps'>;

/** A build or programming step cannot start because an executable is not installed or not configured. */
class MissingToolsError extends Error {
    constructor(readonly tools: RequiredTool[]) {
        super('Falta ' + tools.map(tool => tool.executable + ' (' + tool.purpose + ')').join(', ') + '. Instálalo o configura su ruta en Herramientas.');
    }
}

/** Same file: on Windows VS Code says c:\\… and Node C:\\…, so compare without case. */
function samePath(a: string, b: string): boolean {
    return process.platform === 'win32' ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase() : path.resolve(a) === path.resolve(b);
}

export class HdlWorkbench implements vscode.Disposable {
    private panel?: vscode.WebviewPanel;
    private projectPath?: string;
    private analysis?: Analysis;
    private signature = '';
    private cancellation?: Cancellation;
    private busy = false;
    private interactive?: InteractiveSession;
    private interactiveSignature = '';
    private chosenTestbench?: { file: string; top: string };
    private testbenchDesignSignature = '';
    private waveFiles = new Map<string, string>();
    private panels = new Map<string, vscode.WebviewPanel>();
    private ready = new Map<string, Promise<void>>();
    private hydrated = new Set<string>();
    private cached = new Map<string, any>();
    private explorer?: HdlExplorer;
    private simulationUi?: SimulationUi;
    private choosingProject = false;
    private built?: { signature: string; files: { file: string; digest: string }[] };
    private previousView = 'project';
    private output = vscode.window.createOutputChannel('FPGAeduDesign', 'fpga-toolchain-output');
    private operationStatus?: vscode.StatusBarItem;
    private statusTimer?: NodeJS.Timeout;
    private sourceDecoration?: vscode.TextEditorDecorationType;
    private sourceFocus?: vscode.TextEditorDecorationType;
    private sourceEditor?: vscode.TextEditor;
    private leftGroup?: Promise<void>;
    private sourceRequest = 0;
    private autoTimer?: NodeJS.Timeout;
    private pendingAnalysis?: string;
    private automatic?: { project: string; cancel: Cancellation; done: Promise<void> };
    private autoDirectory?: string;
    private lastAutomaticSignature?: string;
    private diagramRequest = 0;
    private autoOpenedFsmFor?: string;
    private flow = new Flow();
    private flowStatus = new FlowStatus();
    private flowTimer?: NodeJS.Timeout;

    constructor(private context: vscode.ExtensionContext, private select: (project?: HdlProject) => void) {
        this.projectPath = context.workspaceState.get<string>('fpgaedu.project');
        context.subscriptions.push(this, this.output, this.flowStatus);
        context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => { if (affectsSetting(event, 'ui.internalTabs')) { this.sendUiSettings(); } if (affectsSetting(event, 'waves.location')) { void this.moveWaves().catch(error => this.log('No se pudieron mover las ondas: ' + String(error))); } if (affectsToolSettings(event)) { this.updateToolStatus(); this.invalidateBuild(); this.sendToolSettings(); } }));
        context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(document => this.documentSaved(document.uri.fsPath)));
        const register = (name: string, handler: (...args: any[]) => any) => context.subscriptions.push(vscode.commands.registerCommand('fpgaedu.hdl.' + name, async (...args: any[]) => {
            try { return await handler(...args); } catch (error) { await ui.showErrorMessage(String(error)); }
        }));
        register('open', (file?: string | ExplorerNode) => this.open(typeof file === 'string' ? file : file?.projectPath));
        register('createProject', () => this.addProject());
        register('chooseProject', () => this.choose());
        register('activateProject', (file: string) => this.useProject(file, false));
        register('removeProject', (node: ExplorerNode) => this.removeProject(node));
        register('layoutDesign', () => this.applyLayout('design'));
        register('wavesWindow', async () => {
            if (this.wavesInPanel()) { await this.openView('waves'); await vscode.commands.executeCommand('workbench.action.toggleMaximizedPanel'); return; }
            await this.openView('waves');
            await vscode.commands.executeCommand('workbench.action.moveEditorToNewWindow');
        });
        register('layoutSimulation', async () => { await this.applyLayout(this.wavesInPanel() ? 'design' : 'simulation'); await this.openView('waves'); });
        register('exportWaves', () => this.chooseImageFormat('waves'));
        if (typeof vscode.window.registerWebviewViewProvider === 'function') {
            context.subscriptions.push(vscode.window.registerWebviewViewProvider('fpgaedu.waves', { resolveWebviewView: view => this.resolveWavesView(view) }, { webviewOptions: { retainContextWhenHidden: true } }));
        }
        register('refresh', () => this.explorer?.discover());
        register('view', (view: string, options?: any) => this.navigate(view, options));
        register('file', async (file: string) => { const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file)); await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One, preview: false }); });
        register('projectPins', async (file: string) => { await this.useProject(file); await this.openConstraints(); });
        register('testbench', (file: string) => this.selectTestbench(file));
        register('useTestbench', async (node: ExplorerNode) => {
            if (node?.projectPath && node.file) {
                await this.useProject(node.projectPath, false);
                await this.selectTestbench(node.file);
            }
        });
        register('createSource', (node?: ExplorerNode) => this.newHdlFile('sources', node));
        register('createTestbench', (node?: ExplorerNode) => this.newHdlFile('tests', node));
        register('addSources', (node?: ExplorerNode) => this.projectFiles('add', 'sources', node));
        register('addTests', (node?: ExplorerNode) => this.projectFiles('add', 'tests', node));
        register('removeFile', (node: ExplorerNode) => this.projectFiles('remove', node.kind || 'sources', node));
        register('sourceUp', (node: ExplorerNode) => this.projectFiles('up', 'sources', node));
        register('sourceDown', (node: ExplorerNode) => this.projectFiles('down', 'sources', node));
        register('chooseTop', (node?: ExplorerNode) => this.chooseTop(node));
        register('simulationSetting', (key: string) => this.simulationSetting(key));
        register('runSimulation', () => this.runSimulation());
        register('cancel', () => this.cancellation?.cancel());
        register('signals', () => vscode.commands.executeCommand('fpgaedu.signals.focus'));
        for (const [name, action] of Object.entries({ addSignal: 'add', removeSignal: 'remove', selectSignal: 'select', signalClock: 'clock', signalPulse: 'pulse' })) {
            register(name, (value: string | ExplorerNode) => this.waveCommand({ action, name: typeof value === 'string' ? value : value.signal }));
        }
        register('simulate', async (file?: string) => { if (file) { await this.useProject(file); } await this.openView('waves'); await this.action('simulate'); });
        for (const view of ['schematic', 'fsm', 'waves', 'tools']) { register(view === 'schematic' ? 'rtl' : view, () => this.openView(view)); }
        register('pins', () => this.openConstraints());
        register('logs', () => this.output.show(true));
        register('flowMenu', async (log?: string) => {
            const picked = await ui.showQuickPick([
                { label: 'Generar bitstream', command: 'build' },
                { label: 'Programar FPGA en SRAM', description: 'Se borra al apagar la placa', command: 'program' },
                { label: 'Programar FPGA en Flash', description: 'Se conserva al apagar la placa', command: 'programFlash' },
                ...(log ? [{ label: 'Ver la salida de la última programación', command: 'flowLog' }] : [])
            ], { title: 'Flujo' });
            if (picked) { await vscode.commands.executeCommand('fpgaedu.hdl.' + picked.command, log); }
        });
        register('flowLog', async (file: string) => { await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(file)), { preview: true }); });
        register('build', async () => { await this.ensureProject(); await this.action('build'); });
        register('program', async () => { await this.ensureProject(); await this.action('program', undefined, { mode: 'ram' }); });
        register('programFlash', async () => { await this.ensureProject(); await this.action('program', undefined, { mode: 'flash' }); });
        register('verifyTools', () => this.action('tools'));
        register('installTools', () => this.installTools());
        register('detect', async () => { await this.ensureProject(); await this.action('detect'); });
        register('toggleAutoAnalyze', () => this.toggleAutoAnalyze());
        register('pinsSaved', (file: string) => this.documentSaved(file));
        register('analyze', async () => {
            await this.ensureProject();
            await this.action('analyze', undefined, { openLogic: true });
        });
        register('constraints', () => this.openConstraints());
        register('exportImage', async () => { const view = [...this.panels].find(([, panel]) => panel === this.panel)?.[0]; if (view && ['schematic', 'fsm', 'waves'].includes(view)) { await this.chooseImageFormat(view); } });
        this.renderFlow();
        if (typeof vscode.window.createTreeView === 'function') { this.explorer = new HdlExplorer(context, () => this.explorerSnapshot()); context.subscriptions.push(this.explorer); }
        // Checking the tools only looks for files; deferred so activation stays fast.
        const toolCheck = setTimeout(() => { try { this.updateToolStatus(); } catch { /* reported when used */ } }, 1500);
        context.subscriptions.push({ dispose: () => clearTimeout(toolCheck) });
        context.subscriptions.push(vscode.commands.registerCommand('fpgaedu.hdl.ports', (constraints?: string) => {
            if (!this.projectPath) { return undefined; }
            const project = loadProject(this.projectPath);
            if (constraints && path.normalize(constraints) !== project.constraintsFile) { return undefined; }
            if (!this.analysis || this.signature !== this.fingerprint(project)) {
                const declaration = findProjectTop(declaredUnits(project), project.top);
                return declaration ? declaredPinPorts(declaration, project.language) : [];
            }
            const ports = this.analysis.netlist.modules[this.analysis.top]?.ports || {};
            return Object.entries(ports).flatMap(([name, value]) => {
                const port = value as { bits: unknown[]; offset?: number };
                return port.bits.length === 1 && !port.offset ? [name] : port.bits.map((_, i) => `${name}[${i + (port.offset || 0)}]`);
            });
        }));
        const pending = context.globalState.get<string>('fpgaedu.pendingProject');
        if (pending && vscode.workspace.workspaceFolders?.some(folder => path.dirname(pending) === folder.uri.fsPath)) {
            void context.globalState.update('fpgaedu.pendingProject', undefined);
            void this.useProject(pending, false).then(() => this.focusProjects()).catch(error => ui.showErrorMessage(String(error)));
        } else {
            this.sendProject();
        }
    }

    public dispose(): void {
        this.cancellation?.cancel();
        this.resetAutomatic();
        this.clearSource();
        this.sourceDecoration?.dispose(); this.sourceFocus?.dispose();
        if (this.statusTimer) { clearTimeout(this.statusTimer); }
        if (this.flowTimer) { clearInterval(this.flowTimer); }
        this.operationStatus?.dispose();
        for (const panel of [...this.panels.values()]) { panel.dispose(); }
        this.panels.clear();
    }

    private explorerSnapshot(): ExplorerSnapshot {
        let project: HdlProject | undefined; try { if (this.projectPath) { project = loadProject(this.projectPath); } } catch { /* The project row reports invalid configuration. */ }
        const settings = this.searchTools();
        return { project, analysis: this.cached.get('rtlStatus')?.stale ? undefined : this.analysis, testbench: this.chosenTestbench, interactive: this.interactive?.target, waves: [...this.waveFiles.keys()], simulationUi: this.simulationUi || { ...this.simulationConfig(), path: this.projectPath || '', prepared: false, selected: '', watches: [], signals: [] }, tools: { ...settings, status: this.toolChecklist().map(tool => ({ key: tool.key, executable: tool.executable, purpose: tool.purpose, found: tool.found })) } };
    }

    public async open(file?: string): Promise<void> {
        if (file) { await this.useProject(file, false); }
        await vscode.commands.executeCommand('fpgaedu.projects.focus');
    }

    private async ensureProject(): Promise<void> {
        if (this.projectPath && fs.existsSync(this.projectPath)) { return; }
        const found = await vscode.workspace.findFiles(PROJECT_GLOB, '**/{node_modules,.fpgaedu_hdl}/**', 100);
        const files = found.map(file => file.fsPath).filter(file => !this.explorer?.isHidden(file));
        if (files.length === 1) { await this.useProject(files[0], false); }
    }

    private async navigate(view: string, options?: any): Promise<void> {
        if (view === 'pins') { await this.openConstraints(); return; }
        if (view === 'build' || view === 'program') { await vscode.commands.executeCommand('fpgaedu.hdl.' + view); return; }
        if (view === 'tools' || view === 'project') { await this.openView(view); return; }
        if (!viewTitles[view]) { return; }
        await this.openView(view);
        const target = this.panels.get(view);
        if (view === 'schematic' && typeof options?.module === 'string') { await this.showModule(options.module, options.representation || 'interface'); }
        if (view === 'fsm' && Number.isInteger(options?.machine)) { void target?.webview.postMessage({ type: 'selectMachine', machine: options.machine }); }
        if (view === 'waves' && ['interactive', 'testbench'].includes(options?.mode)) { await this.configureSimulation({ mode: options.mode }); }
    }

    private async openView(view: string): Promise<void> {
        if (view === 'tools') { await this.configureTools(); return; }
        if (view === 'project') { await vscode.commands.executeCommand('fpgaedu.projects.focus'); return; }
        if (!viewTitles[view]) { return; }
        await this.ensureProject();
        if (view === 'waves' && this.wavesInPanel() && await this.openWavesPanel()) { return; }
        let panel = this.panels.get(view);
        const createdNow = !panel;
        if (!panel) {
            await this.prepareLayout(view);
            const resources = vscode.Uri.joinPath(this.context.extensionUri, 'resources', 'hdl');
            panel = vscode.window.createWebviewPanel('fpgaedu.hdl.' + view, 'FPGAeduDesign · ' + viewTitles[view], { viewColumn: viewColumn(view), preserveFocus: false }, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: this.webviewRoots() });
            panel.iconPath = editorIcon(this.context.extensionUri, viewIcons[view]);
            this.attachWebview(view, panel, resources);
        }
        this.panel = panel; if (view !== 'tools') { this.previousView = view; }
        // An existing viewer stays wherever the user moved it.
        panel.reveal(createdNow ? viewColumn(view) : undefined, false);
        await this.ready.get(view);
    }


    private webviewRoots(): vscode.Uri[] {
        return [vscode.Uri.joinPath(this.context.extensionUri, 'resources', 'hdl'), vscode.Uri.joinPath(this.context.extensionUri, 'node_modules', '@vscode', 'codicons', 'dist')];
    }

    /** Loads the workbench page into an editor panel or the bottom-panel waves view and wires its messages. */
    private attachWebview(view: string, created: vscode.WebviewPanel, resources: vscode.Uri, host: 'editor' | 'panel' = 'editor'): void {
        this.panels.set(view, created);
        let readyResolve!: () => void;
        this.ready.set(view, new Promise(resolve => { readyResolve = resolve; }));
        const nonce = randomBytes(18).toString('base64');
        let html = fs.readFileSync(path.join(resources.fsPath, 'index.html'), 'utf8').replace(/__NONCE__/g, nonce).replace(/__CSP__/g, created.webview.cspSource).replace('__VIEW__', view).replace('__HOST__', host);
        for (const [token, file] of Object.entries({ script: 'workbench.js', waves: 'waves.js', graphics: 'graphics.js', workflow: 'workflow.js', resultLayout: 'result-layout.js', style: 'workbench.css', logo: 'logo.png' })) { html = html.replace('__' + (token === 'resultLayout' ? 'RESULT_LAYOUT' : token.toUpperCase()) + '__', created.webview.asWebviewUri(vscode.Uri.joinPath(resources, file)).toString()); }
        html = html.replace(/<body[^>]*>/, body => body + webviewTranslation(nonce, created.webview.asWebviewUri(vscode.Uri.joinPath(resources, 'i18n.js')).toString()));
        html = html.replace('__ICONS__', created.webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'node_modules', '@vscode', 'codicons', 'dist', 'codicon.css')).toString());
        created.onDidDispose(() => { readyResolve(); if (this.panels.get(view) !== created) { return; } if (host === 'panel') { this.wavesViewClosed = Date.now(); } this.ready.delete(view); this.hydrated.delete(view); this.panels.delete(view); if (this.panel === created) { this.panel = undefined; } });
        created.onDidChangeViewState(event => { if (event.webviewPanel.active) { this.panel = created; if (view !== 'tools') { this.previousView = view; } } });
        created.webview.onDidReceiveMessage(async message => {
            if (!message || typeof message.type !== 'string') { return; }
            if (message.type === 'ready') {
                this.hydrated.add(view); this.sendProject(); this.sendToolSettings();
                void created.webview.postMessage({ type: 'viewContext', view });
                for (const [key, cached] of this.cached) { if (this.messageFor(view, cached)) { void created.webview.postMessage(cached); } }
                if (view === 'waves') { void created.webview.postMessage({ type: 'waveControl', action: 'configure', ...this.simulationConfig() }); }
                readyResolve(); return;
            }
            const projectPath = this.projectPath;
            try { await this.message(message, view); }
            catch (error) {
                this.logError(error);
                if (this.projectPath !== projectPath) { return; }
                const summary = (error instanceof Error ? error.message : String(error)).split(/\r?\n/)[0].slice(0, 180);
                if (['source', 'fsmSource', 'netSource'].includes(message.type)) { this.showOperation('$(info) ' + summary, true); }
                else { void created.webview.postMessage({ type: 'error', text: summary, action: message.type, projectPath }); }
            }
        });
        created.webview.html = html;
    }

    /** Waves live in the bottom panel (next to Output and Terminal) unless fpgaedudesign.waves.location is "editor". */
    private wavesInPanel(): boolean {
        return !this.wavesPanelUnavailable && getSetting<string>('waves.location', 'panel') !== 'editor' && typeof vscode.window.registerWebviewViewProvider === 'function';
    }

    private resolveWavesView(webviewView: vscode.WebviewView): void {
        webviewView.title = tr('Ondas');
        webviewView.webview.options = { enableScripts: true, localResourceRoots: this.webviewRoots() };
        const listeners: ((event: { webviewPanel: vscode.WebviewPanel }) => void)[] = [];
        // The rest of the workbench speaks to editor panels: the view answers the same members.
        const host = {
            webview: webviewView.webview, viewType: 'fpgaedu.waves', title: 'Ondas', viewColumn: undefined, options: {},
            get visible() { return webviewView.visible; }, get active() { return webviewView.visible; },
            reveal: (_column?: vscode.ViewColumn, preserveFocus?: boolean) => webviewView.show(preserveFocus),
            dispose: () => { /* The user closes panel views; the extension only hides them. */ },
            onDidDispose: webviewView.onDidDispose,
            onDidChangeViewState: (listener: (event: { webviewPanel: vscode.WebviewPanel }) => void) => { listeners.push(listener); return { dispose() { listeners.splice(listeners.indexOf(listener), 1); } }; }
        } as unknown as vscode.WebviewPanel;
        webviewView.onDidChangeVisibility(() => { for (const listener of [...listeners]) { listener({ webviewPanel: host }); } });
        const previous = this.panels.get('waves');
        if (previous && previous !== host) { previous.dispose(); }
        this.attachWebview('waves', host, vscode.Uri.joinPath(this.context.extensionUri, 'resources', 'hdl'), 'panel');
        this.wavesViewResolved?.();
    }
    private wavesViewResolved?: () => void;
    /** When the bottom-panel view was last disposed: tells moveWaves that it was open. */
    private wavesViewClosed = 0;
    /** Set when VS Code has not registered the bottom-panel view (for example, updated without reloading the window). */
    private wavesPanelUnavailable = false;

    /** fpgaedudesign.waves.location changed: let go of the waves in the old place and show them in the new one. */
    private async moveWaves(): Promise<void> {
        const host = this.panels.get('waves');
        // Hiding the panel view (its "when" clause) may dispose it before this event: reopen if it was there or there are waves to show.
        if (!host) { if (this.waveFiles.size || Date.now() - this.wavesViewClosed < 5000) { await this.openView('waves'); } return; }
        const inPanel = host.viewColumn === undefined;
        if (inPanel === this.wavesInPanel()) { return; }
        if (inPanel) { this.panels.delete('waves'); this.ready.delete('waves'); this.hydrated.delete('waves'); if (this.panel === host) { this.panel = undefined; } }
        else { host.dispose(); }
        await this.openView('waves');
    }

    private async openWavesPanel(): Promise<boolean> {
        let host = this.panels.get('waves');
        if (host && host.viewColumn !== undefined) { host.dispose(); host = undefined; }   // an editor tab from the "editor" setting
        if (!host) {
            const resolved = new Promise<void>(resolve => { this.wavesViewResolved = resolve; });
            let opened = false;
            for (const command of ['fpgaedu.waves.focus', 'workbench.view.extension.fpgaedu-waves']) {
                try { await vscode.commands.executeCommand(command); opened = true; break; } catch { /* Try the next way in, then the editor. */ }
            }
            if (opened) { await Promise.race([resolved, new Promise(resolve => setTimeout(resolve, 5000))]); }
            this.wavesViewResolved = undefined;
            host = this.panels.get('waves');
            if (!host) {
                // Never leave a simulation without waves: fall back to the editor tab of earlier versions.
                this.wavesPanelUnavailable = true;
                this.log('The Waves tab of the bottom panel is not available yet, so waves open in the editor. Run Developer: Reload Window to use the panel.');
                void ui.showInformationMessage?.('Las ondas se abrieron en el editor: recarga la ventana para tenerlas en el panel inferior, junto a Output y Terminal.', 'Recargar ventana').then(pick => { if (pick) { void vscode.commands.executeCommand('workbench.action.reloadWindow'); } });
                return false;
            }
        } else { host.reveal(undefined, false); }
        this.panel = host; this.previousView = 'waves';
        await this.ready.get('waves');
        return true;
    }

    /** Adds the bottom group the first time waves open, unless the user already has three or more groups. */
    private async prepareLayout(view: string): Promise<void> {
        if (view !== 'waves' || this.wavesInPanel() || (vscode.window.tabGroups?.all.length ?? 0) >= 3) { return; }
        await this.applyLayout('simulation');
    }

    private async applyLayout(kind: LayoutKind): Promise<void> {
        await vscode.commands.executeCommand('vscode.setEditorLayout', editorLayouts[kind]);
    }

    private async message(message: any, view: string): Promise<void> {
        if (message.type === 'waveUi' && view === 'waves') { this.receiveWaveUi(message); return; }
        if (message.type === 'focusSignals') { await vscode.commands.executeCommand('fpgaedu.signals.focus'); return; }
        if (message.type === 'focusProjects') { await vscode.commands.executeCommand('fpgaedu.projects.focus'); return; }
        if (message.type === 'projectConfig') { if (this.projectPath) { const document = await vscode.workspace.openTextDocument(vscode.Uri.file(this.projectPath)); await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One, preview: false }); } return; }
        if (message.type === 'simulationSetup') { await vscode.commands.executeCommand('fpgaedu.simulation.focus'); return; }
        if (message.type === 'openView') { await this.navigate(message.view, message); return; }
        if (message.type === 'returnView') { await this.openView(this.previousView === 'tools' ? 'project' : this.previousView); return; }
        if (message.type === 'cancel') { this.cancellation?.cancel(); return; }
        if (message.type === 'imageFormat' || message.type === 'exportImage') { if (message.type === 'imageFormat') { await this.chooseImageFormat(view); } else { await this.saveImage({ ...message, view }); } return; }
        if (message.type === 'logs') { this.output.show(true); return; }
        if (message.type === 'clearSource') { this.clearSource(); return; }
        if (message.type === 'module') { await this.showModule(message.module, message.view); return; }
        if (message.type === 'source') { await this.openSource(message); return; }
        if (message.type === 'fsmSource') { await this.openFsmSource(message); return; }
        if (message.type === 'netSource') { await this.openNetSource(message); return; }
        if (this.busy && message.type === 'interactiveRun') {
            this.post({ type: 'interactiveDeferred', session: message.session });
            return;
        }
        if (this.busy) { return; }
        if (message.type === 'create') { await this.addProject(); }
        else if (message.type === 'choose') { await this.choose(); }
        else if (message.type === 'settings') { await vscode.commands.executeCommand('workbench.action.openSettings', SETTINGS_SECTION); }
        else if (message.type === 'toolSettings') { this.sendToolSettings(); }
        else if (message.type === 'saveToolSettings') { await this.saveToolSettings(message); }
        else if (message.type === 'constraints') { await this.openConstraints(); }
        else if (message.type === 'constraintsText') { if (this.projectPath) { const doc = await vscode.workspace.openTextDocument(loadProject(this.projectPath).constraintsFile); await vscode.window.showTextDocument(doc, vscode.ViewColumn.One); } }
        else if (message.type === 'chooseTestbench') { await this.chooseTestbench(); }
        else if (message.type === 'testbenchSource') { if (this.chosenTestbench) { await this.revealSource({ file: this.chosenTestbench.file, line: 0, column: 0, endLine: 0, endColumn: 0 }); } }
        else if (message.type === 'exportWave') { await this.exportWave(message.mode); }
        else if (['analyze', 'simulate', 'build', 'program', 'detect', 'interactivePrepare', 'interactiveRun', 'tools', 'report'].includes(message.type)) {
            if (message.type === 'simulate') { await this.openView('waves'); }
            await this.action(message.type, typeof message.module === 'string' ? message.module : undefined, message);
        }
    }

    private messageFor(view: string, message: any): boolean {
        if (message.type === 'analysis') { return ['schematic', 'fsm', 'project'].includes(view); }
        if (message.type === 'rtlStatus') { return ['schematic', 'fsm'].includes(view); }
        if (message.type === 'schematic') { return view === 'schematic'; }
        if (['simulation', 'interactiveReady', 'interactiveInvalidated', 'interactiveDeferred', 'clearTrace', 'testbenchInvalidated'].includes(message.type)) { return view === 'waves'; }
        if (message.type === 'error' && ['simulate', 'interactivePrepare', 'interactiveRun'].includes(message.action)) { return view === 'waves'; }
        if (['toolSettings', 'toolsSaved'].includes(message.type)) { return view === 'tools'; }
        if (message.type === 'imageExportRequest') { return message.view === view; }
        return true;
    }

    private post(message: any): void {
        if (['invalidated', 'projectReset'].includes(message.type)) {
            for (const key of ['analysis', 'schematic', 'rtlStatus', 'interactiveReady', 'simulation:testbench', 'simulation:interactive']) { this.cached.delete(key); }
            this.built = undefined;
            void vscode.commands.executeCommand('setContext', 'fpgaedu.bitstreamReady', false);
            if (message.type === 'invalidated' && this.flow.markStale()) { this.renderFlow(); }
            if (this.simulationUi) { this.simulationUi = { ...this.simulationUi, prepared: false, signals: [], watches: [], selected: '' }; }
            this.interactive = undefined; this.interactiveSignature = ''; this.waveFiles.clear();
        }
        if (message.type === 'testbenchInvalidated') { this.cached.delete('simulation:testbench'); }
        if (message.type === 'interactiveInvalidated') {
            for (const key of ['interactiveReady', 'simulation:interactive']) { this.cached.delete(key); }
        }
        if (message.type === 'buildState') { void vscode.commands.executeCommand('setContext', 'fpgaedu.bitstreamReady', message.status === 'complete'); return; }
        if (['analysis', 'schematic', 'rtlStatus', 'interactiveReady', 'toolSettings', 'busy'].includes(message.type)) { this.cached.set(message.type, message); }
        if (message.type === 'simulation') { this.cached.set('simulation:' + (message.mode || 'testbench'), message); }
        for (const [view, panel] of this.panels) { if (this.hydrated.has(view) && this.messageFor(view, message)) { void panel.webview.postMessage(message); } }
        if (message.type === 'busy') {
            void vscode.commands.executeCommand('setContext', 'fpgaedu.busy', message.value);
            void vscode.commands.executeCommand('setContext', 'fpgaedu.operation', message.value ? message.action : '');
        }
        if (['project', 'projectReset', 'analysis', 'rtlStatus', 'busy', 'simulation', 'interactiveReady', 'testbenchInvalidated', 'interactiveInvalidated', 'invalidated', 'toolSettings'].includes(message.type)) { this.explorer?.refresh(); this.renderFlow(); }
    }
    private simulationConfig(): SimulationConfig {
        let project: HdlProject | undefined; try { if (this.projectPath) { project = loadProject(this.projectPath); } } catch { /* Empty workspace. */ }
        const saved = this.simulationUi || this.context.workspaceState.get<Partial<SimulationUi>>('fpgaedu.simulation.' + this.projectPath, {});
        const targets=project?designTargets(project):[];
        const target=targets.includes(saved.target||'')?saved.target!:project&&targets.includes(project.top)?project.top:targets.length===1?targets[0]:'';
        return { mode: ['interactive', 'testbench'].includes(saved.mode || '') ? saved.mode as 'interactive' | 'testbench' : (Array.isArray(project?.testBenches) && project!.testBenches.length ? 'testbench' : 'interactive'), target, stepNs: saved.stepNs || 5, steps: saved.steps || 32 };
    }

    private receiveWaveUi(message: any): void {
        const state = message.state;
        if (!state || state.path !== this.projectPath || !['interactive', 'testbench'].includes(state.mode) || !Array.isArray(state.signals) || state.signals.length > 20000 || !Array.isArray(state.watches) || state.watches.length > 48 || typeof state.target !== 'string' || !Number.isInteger(state.stepNs) || state.stepNs < 1 || state.stepNs > 1000000 || ![16, 32, 64, 128, 256, 512].includes(state.steps)) { return; }
        if (state.signals.some((signal: any) => !signal || typeof signal.name !== 'string' || signal.name.length > 4096 || !Number.isInteger(signal.width) || signal.width < 1)) { return; }
        this.simulationUi = { path: state.path, mode: state.mode, target: state.target, stepNs: state.stepNs, steps: state.steps, prepared: Boolean(state.prepared), selected: typeof state.selected === 'string' ? state.selected : '', watches: state.watches.filter((name: unknown) => typeof name === 'string' && state.signals.some((signal: any) => signal.name === name)), signals: state.signals.map((signal: any) => ({ name: signal.name, width: signal.width, direction: signal.direction, scope: signal.scope, port: signal.port })) };
        void this.context.workspaceState.update('fpgaedu.simulation.' + this.projectPath, this.simulationConfig());
        this.explorer?.refresh();
    }

    private async waveCommand(options: Record<string, unknown>): Promise<void> {
        await this.openView('waves');
        void this.panels.get('waves')?.webview.postMessage({ type: 'waveControl', ...options });
    }

    private async configureSimulation(changes: Partial<SimulationConfig>): Promise<void> {
        const file = this.projectPath;
        if (!file) { return; }
        const current = this.simulationConfig();
        const config = { ...current, ...changes };
        if (this.simulationUi) {
            const reset = config.mode !== current.mode || config.target !== current.target;
            this.simulationUi = { ...this.simulationUi, ...config, ...(reset ? { signals: [], watches: [], selected: '' } : {}) };
        }
        await this.context.workspaceState.update('fpgaedu.simulation.' + file, config);
        if (this.projectPath !== file) { return; }
        this.explorer?.refresh();
        void this.panels.get('waves')?.webview.postMessage({ type: 'waveControl', action: 'configure', ...config });
    }

    private async runSimulation(): Promise<void> {
        if (this.busy) { return; }
        await this.ensureProject();
        const file = this.projectPath;
        if (!file) { throw new Error('Añade un proyecto desde Proyectos.'); }
        const config = this.simulationConfig();
        if (config.mode === 'testbench') {
            if (!this.chosenTestbench?.top || !fs.existsSync(this.chosenTestbench.file)) {
                if (!await this.simulationSetting('testbench')) { return; }
            }
        } else if (!config.target && !await this.simulationSetting('target')) { return; }
        if (file === this.projectPath && !this.busy) { await this.waveCommand({ action: 'run' }); }
    }

    private async simulationSetting(key: string): Promise<boolean> {
        if (this.busy) { throw new Error('Espera a que termine la simulación antes de cambiar su preparación.'); }
        await this.ensureProject();
        if (!this.projectPath) { throw new Error('Añade un proyecto desde Proyectos.'); }
        const project = loadProject(this.projectPath), config = this.simulationConfig();
        if (key === 'testbench') {
            const files = Array.isArray(project.testBenches) ? project.testBenches : [];
            if (!files.length) { return this.chooseTestbench(); }
            const pick = await ui.showQuickPick(
                [...files.map(file => ({ label: path.basename(file), description: path.relative(project.basePath, file), file })), { label: 'Elegir otro archivo…', file: '' }],
                { title: 'Seleccionar testbench' }
            );
            if (!pick || this.projectPath !== project.projectPath) { return false; }
            return pick.file ? this.selectTestbench(pick.file) : this.chooseTestbench();
        }
        if (key === 'stopTime') {
            const value = await ui.showInputBox({
                title: 'Tiempo máximo del testbench', value: project.simulation.stopTime,
                prompt: 'El testbench puede finalizar antes de este tiempo.',
                validateInput: text => simulationTime(text) ? undefined : 'Usa una duración positiva, por ejemplo 20 µs o 1.5 ms.'
            });
            if (value === undefined || this.projectPath !== project.projectPath || this.busy) { return false; }
            const current = this.editableProject(project.projectPath);
            if (simulationTime(value)?.argument !== current.simulation.stopTime) {
                setSimulationLimit(current, value);
                this.documentSaved(project.projectPath);
            }
            return true;
        }
        let changes: Partial<SimulationConfig> | undefined;
        if (key === 'mode') {
            const modes: (vscode.QuickPickItem & { mode: SimulationConfig['mode'] })[] = [
                { label: 'Estímulos interactivos', mode: 'interactive' },
                { label: 'Archivo testbench', mode: 'testbench' }
            ];
            const choice = await ui.showQuickPick(modes, { title: 'Modo de simulación' });
            if (choice) { changes = { mode: choice.mode }; }
        } else if (key === 'target') {
            const targets = designTargets(project);
            if (!targets.length) { throw new Error('Crea o añade una entidad o módulo en Sources antes de simular.'); }
            const target = targets.length === 1 ? targets[0] : await ui.showQuickPick(targets, { title: 'Módulo para simulación interactiva' });
            if (target) { changes = { target }; }
        } else if (key === 'stepNs') {
            const value = await ui.showInputBox({
                title: 'Duración de cada intervalo', value: timeLabel(config.stepNs),
                prompt: 'La ventana es el paso multiplicado por el número de intervalos.',
                validateInput: text => interactiveStep(text) !== undefined ? undefined : 'Usa un múltiplo de 1 ns, hasta 1 ms por intervalo. Ejemplo: 10 µs.'
            });
            const stepNs = value === undefined ? undefined : interactiveStep(value);
            if (stepNs !== undefined) { changes = { stepNs }; }
        } else if (key === 'steps') {
            const steps = await ui.showQuickPick(['16', '32', '64', '128', '256', '512'], { title: 'Número de intervalos' });
            if (steps) { changes = { steps: Number(steps) }; }
        }
        if (!changes || this.projectPath !== project.projectPath || this.busy) { return false; }
        await this.configureSimulation(changes);
        return true;
    }

    private editableProject(file?: string): HdlProject {
        if (this.busy) { throw new Error('Espera a que termine la operación.'); }
        const selected = file || this.projectPath;
        if (!selected) { throw new Error('Abre un proyecto HDL.'); }
        if (vscode.workspace.textDocuments.some(document => document.uri.fsPath === selected && document.isDirty)) { throw new Error('Guarda primero el archivo del proyecto para conservar tus cambios.'); }
        return loadProject(selected);
    }

    private async refreshEditedProject(file: string, previousTop?: string): Promise<void> {
        if (file !== this.projectPath) { await this.useProject(file); }
        else {
            const config=this.simulationConfig(),project=loadProject(file),targets=designTargets(project);
            if (config.target===previousTop || !targets.includes(config.target)) { config.target=project.top; }
            await this.context.workspaceState.update('fpgaedu.simulation.'+file,config);
            this.resetAutomatic(); this.clearSource();
            this.analysis=undefined;this.interactive=undefined;this.simulationUi=undefined;this.signature='';this.waveFiles.clear();this.post({type:'invalidated'});
            if (this.chosenTestbench && !(project.testBenches as string[]).includes(this.chosenTestbench.file)) { this.chosenTestbench=undefined;await this.context.workspaceState.update('fpgaedu.tb.'+file,undefined); }
            this.sendProject();void this.panels.get('waves')?.webview.postMessage({type:'waveControl',action:'configure',...config});
        }
        await this.explorer?.discover();
    }

    private async newHdlFile(kind: 'sources' | 'tests', node?: ExplorerNode): Promise<void> {
        const project=this.editableProject(node?.projectPath),ext=project.language==='vhdl'?'vhd':project.language==='systemverilog'?'sv':'v';
        const name=await ui.showInputBox({title:kind==='sources'?'Crear archivo HDL en Sources':'Crear testbench',prompt:'Se crea en la carpeta del proyecto y se añade solo ese archivo.',value:(kind==='sources'?'design':'design_tb')+'.'+ext,validateInput:value=>!value.trim()||/[\\/]/.test(value)?'Indica un nombre de archivo, sin rutas.':undefined});
        if(name===undefined) { return; }
        const current=this.editableProject(project.projectPath),file=createHdlFile(current,kind,name.trim());
        if (kind==='tests') {
            const top=testbenchTops(file,project.language==='vhdl')[0];this.chosenTestbench={file,top};
            const raw=JSON.parse(fs.readFileSync(project.projectPath,'utf8'));raw.simulation={...raw.simulation,top};fs.writeFileSync(project.projectPath,JSON.stringify(raw,null,4)+'\n');
            await this.context.workspaceState.update('fpgaedu.tb.'+project.projectPath,this.chosenTestbench);
        }
        await this.refreshEditedProject(project.projectPath,project.top);
        const document=await vscode.workspace.openTextDocument(vscode.Uri.file(file));await vscode.window.showTextDocument(document,{viewColumn:vscode.ViewColumn.One,preview:false});
    }

    private async projectFiles(operation: 'add' | 'remove' | 'up' | 'down', kind: 'sources' | 'tests', node?: ExplorerNode): Promise<void> {
        let project = this.editableProject(node?.projectPath), files = node?.file ? [node.file] : [];
        if (operation === 'add') {
            const extension = project.language === 'vhdl' ? ['vhd', 'vhdl'] : project.language === 'systemverilog' ? ['sv'] : ['v'];
            const selected = await ui.showOpenDialog({ canSelectMany: true, defaultUri: vscode.Uri.file(project.basePath), openLabel: kind === 'sources' ? 'Añadir fuentes al proyecto' : 'Añadir testbenches al proyecto', filters: { ['HDL']: extension } });
            if (!selected?.length) { return; } files = selected.map(uri => uri.fsPath);
        }
        project = this.editableProject(project.projectPath);
        editProjectFiles(project, kind, operation, files);
        await this.refreshEditedProject(project.projectPath, project.top);
    }

    private async chooseTop(node?: ExplorerNode): Promise<void> {
        if (!await vscode.workspace.saveAll(false)) { return; }
        const project=this.editableProject(node?.projectPath),all=declaredUnits(project),units=node?.unit?all.filter(unit=>unit.name===node.unit):node?.kind==='sources'&&node.file?all.filter(unit=>unit.source.file===node.file):all;
        if (!units.length) { throw new Error('Crea o añade una entidad o módulo en Sources y guarda el archivo antes de seleccionar Top.'); }
        const choice=units.length===1?units[0]:await ui.showQuickPick(units.map(unit=>({label:unit.name,description:path.basename(unit.source.file),unit})),{title:'Seleccionar entidad/módulo Top'}).then(pick=>pick?.unit);
        if(!choice) { return; }
        if (choice.name === project.top) { await this.useProject(project.projectPath, false); return; }
        setProjectTop(this.editableProject(project.projectPath),choice.name);await this.refreshEditedProject(project.projectPath,project.top);
    }

    private async chooseImageFormat(view: string): Promise<void> {
        if (!['active', 'schematic', 'fsm', 'waves'].includes(view)) { return; }
        const choice = await ui.showQuickPick([{ label: 'SVG', description: 'Vectorial, conserva la nitidez al ampliar', value: 'svg' as ImageFormat }, { label: 'PNG', description: 'Imagen para documentos o compartir', value: 'png' as ImageFormat }], { title: 'Exportar imagen de la vista' });
        if (choice) { this.post({ type: 'imageExportRequest', view, format: choice.value }); }
    }
    private async saveImage(message: any): Promise<void> {
        if (!['schematic', 'fsm', 'waves'].includes(message.view) || !['svg', 'png'].includes(message.format)) { throw new Error('Vista o formato de exportación no válido.'); }
        const bytes = decodeDiagramImage(message.format, message.data);
        const folder = this.projectPath ? path.dirname(this.projectPath) : vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || this.context.extensionPath;
        const destination = await ui.showSaveDialog({ defaultUri: vscode.Uri.file(path.join(folder, 'FPGAeduDesign-' + message.view + '.' + message.format)), filters: { [String(message.format).toUpperCase()]: [message.format] }, saveLabel: 'Guardar imagen' });
        if (destination) { await vscode.workspace.fs.writeFile(destination, bytes); this.post({ type: 'notice', text: 'Imagen guardada: ' + destination.fsPath }); }
    }
    private async openConstraints(): Promise<void> {
        if (!this.projectPath) { await this.ensureProject(); }
        if (!this.projectPath) { return; }
        const project = loadProject(this.projectPath); this.select(project);
        if (!fs.existsSync(project.constraintsFile)) { throw new Error('No existe el archivo de restricciones configurado: ' + project.constraintsFile); }
        await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(project.constraintsFile), 'lushay-code.constraintsEditor', { viewColumn: vscode.ViewColumn.Two, preview: false });
    }

    private async openFsmSource(message: any): Promise<void> {
        if (!this.analysis || !this.projectPath || this.signature !== this.fingerprint(loadProject(this.projectPath))) { throw new Error('Analiza las fuentes actuales antes de navegar por la FSM.'); }
        if (vscode.workspace.textDocuments.some(document => document.isDirty && loadProject(this.projectPath!).includedFilePaths.some(file => samePath(file, document.uri.fsPath)))) { throw new Error('Guarda las fuentes y vuelve a analizar para actualizar las posiciones de la FSM.'); }
        const fsm = Number.isInteger(message.machine) ? this.analysis.fsms[message.machine] : undefined;
        if (!fsm) { return; }
        const locations: SourceLocation[] = typeof message.state === 'string' ? [fsm.stateInfo?.[message.state]?.source].filter(Boolean) as SourceLocation[] : Array.isArray(message.transitions) ? message.transitions.filter((i: unknown) => Number.isInteger(i)).flatMap((i: number) => fsm.transitions[i]?.sources || []).slice(0, 32) : [];
        if (locations.length) {
            await this.revealSource(locations[0]);
            const editor = vscode.window.visibleTextEditors.find(item => samePath(item.document.uri.fsPath, locations[0].file));
            if (editor) { editor.selections = locations.filter(item => samePath(item.file, locations[0].file)).map(item => { const line = editor.document.lineAt(Math.min(item.line, editor.document.lineCount - 1)); return new vscode.Selection(line.range.start, line.range.end); }); }
        } else {
            const location = fsm.source || moduleSource(loadProject(this.projectPath), fsm.module, this.analysis);
            if (location) { await this.revealSource(location); }
        }
    }
    private log = (text: string): void => { this.output.append(text.endsWith('\n') ? text : text + '\n'); };
    private logError = (error: unknown): void => { this.log(toEnglish(String(error))); };

    /** Runs tools without flooding Output: their full text appears only if something fails (or with output.verbose). */
    private async quietly<T>(title: string, run: (log: (text: string) => void) => Promise<T>): Promise<T> {
        if (getSetting<boolean>('output.verbose', false)) { return run(this.log); }
        const full: string[] = [], started = Date.now();
        this.log(title);
        try {
            const result = await run(text => { full.push(text.endsWith('\n') ? text : text + '\n'); if (/^FSM( view)?[ :]/.test(text)) { this.log(text); } });
            this.log('    Done in ' + ((Date.now() - started) / 1000).toFixed(1) + ' s');
            return result;
        } catch (error) {
            this.log(full.join(''));
            throw error;
        }
    }

    private async useProject(file: string, revealTop = true): Promise<void> {
        if (this.busy) { throw new Error('Espera a que termine la operación antes de cambiar de proyecto.'); }
        const project = loadProject(file);
        this.explorer?.rememberProject(file);
        if (this.projectPath === file) { this.sendProject(); return; }
        this.resetAutomatic(); this.clearSource();
        this.post({ type: 'projectReset' });
        this.simulationUi = undefined;
        this.projectPath = file; this.analysis = undefined; this.signature = ''; this.interactive = undefined; this.waveFiles.clear();
        this.chosenTestbench = this.context.workspaceState.get<{ file: string; top: string }>('fpgaedu.tb.' + file);
        if (!this.chosenTestbench || !fs.existsSync(this.chosenTestbench.file)) { this.chosenTestbench = Array.isArray(project.testBenches) && project.testBenches[0] ? { file: project.testBenches[0], top: project.simulation.top } : undefined; }
        await this.context.workspaceState.update('fpgaedu.project', file);
        this.select(project);
        this.sendProject();
        this.sendToolSettings();
        void this.panels.get('waves')?.webview.postMessage({ type: 'waveControl', action: 'configure', ...this.simulationConfig() });
        const location = revealTop ? moduleSource(project, project.top || 'top') : undefined;
        if (location) { await this.revealSource(location); }
    }

    private async removeProject(node?: ExplorerNode): Promise<void> {
        if (!node?.projectPath || !this.explorer) { return; }
        if (this.busy) { throw new Error('Espera a que termine la operación antes de quitar un proyecto.'); }
        const file = node.projectPath;
        await this.explorer.forgetProject(file);
        if (this.projectPath !== file) { return; }
        for (const candidate of this.explorer.projectPaths()) {
            try { loadProject(candidate); } catch { continue; }
            await this.useProject(candidate, false);
            return;
        }
        this.resetAutomatic();
        this.clearSource();
        this.projectPath = undefined;
        this.analysis = undefined;
        this.signature = '';
        this.simulationUi = undefined;
        this.chosenTestbench = undefined;
        this.testbenchDesignSignature = '';
        this.post({ type:'projectReset' });
        for (const [view, panel] of [...this.panels]) {
            if (view !== 'tools') { panel.dispose(); }
        }
        this.select(undefined);
        await this.context.workspaceState.update('fpgaedu.project', undefined);
        for (const key of ['hasSources','canSimulate','autoAnalyze']) {
            await vscode.commands.executeCommand('setContext', 'fpgaedu.' + key, false);
        }
        this.sendToolSettings();
        this.explorer.refresh();
    }

    private sendProject(): void {
        if (!this.projectPath || !fs.existsSync(this.projectPath)) { return; }
        try {
            const project = loadProject(this.projectPath);
            this.select(project);
            if (!this.chosenTestbench) { const saved = this.context.workspaceState.get<{ file: string; top: string }>('fpgaedu.tb.' + this.projectPath); if (saved && fs.existsSync(saved.file)) { this.chosenTestbench = saved; } }
            if (!this.chosenTestbench && Array.isArray(project.testBenches) && project.testBenches[0]) { this.chosenTestbench = { file: project.testBenches[0], top: project.simulation.top }; }
            void vscode.commands.executeCommand('setContext', 'fpgaedu.hasSources', project.includedFilePaths.length > 0);
            void vscode.commands.executeCommand('setContext', 'fpgaedu.autoAnalyze', this.autoEnabled(project.projectPath));
            void vscode.commands.executeCommand('setContext', 'fpgaedu.canSimulate', project.includedFilePaths.length > 0 || Boolean(this.chosenTestbench));
            this.post({ type: 'project', project: { name: project.name, language: project.language, board: boards.find(board => board.id === project.board)?.label, top: project.top, path: this.projectPath, constraintsFile: path.relative(project.basePath, project.constraintsFile), interfacePreview: interfacePreview(project), sources: project.includedFilePaths.map(file => path.relative(project.basePath, file)), testBenches: project.testBenches, simulation: project.simulation, debugTargets: designTargets(project), selectedTestbench: this.chosenTestbench ? { file: path.relative(project.basePath, this.chosenTestbench.file), top: this.chosenTestbench.top } : undefined } });
        } catch (error) { this.post({ type: 'error', text: String(error) }); }
    }

    private async choose(): Promise<void> {
        if (this.busy) { throw new Error('Espera a que termine la operación antes de cambiar de proyecto.'); }
        const files = await ui.showOpenDialog({
            canSelectMany: false, openLabel: 'Abrir proyecto HDL', filters: { ['Proyecto FPGAeduDesign (.fpgaedudesign.json)']: ['json'] },
            defaultUri: this.projectPath ? vscode.Uri.file(path.dirname(this.projectPath)) : undefined
        });
        if (files?.[0]) {
            await this.useProject(files[0].fsPath, false);
            await this.focusProjects();
        }
    }

    private async chooseTestbench(): Promise<boolean> {
        if (!this.projectPath) { return false; }
        const project = loadProject(this.projectPath);
        const files = await ui.showOpenDialog({ canSelectMany: false, defaultUri: vscode.Uri.file(project.basePath), openLabel: 'Elegir testbench', filters: { ['HDL']: project.language === 'vhdl' ? ['vhd', 'vhdl'] : project.language === 'systemverilog' ? ['sv'] : ['v'] } });
        if (!files?.[0] || this.projectPath !== project.projectPath) { return false; }
        return this.selectTestbench(files[0].fsPath);
    }

    private async selectTestbench(file: string): Promise<boolean> {
        const projectPath = this.projectPath;
        if (!projectPath || this.busy) { return false; }
        const project = loadProject(projectPath), tops = testbenchTops(file, project.language === 'vhdl');
        if (!tops.length) { throw new Error('No se encontró una entidad o módulo en el archivo seleccionado.'); }
        const top = tops.length === 1 ? tops[0] : await ui.showQuickPick(tops, { title: 'Entidad o módulo superior del testbench' });
        if (!top || this.projectPath !== projectPath || this.busy) { return false; }
        if (this.chosenTestbench?.file !== file || this.chosenTestbench.top !== top) {
            this.chosenTestbench = { file, top };
            await this.context.workspaceState.update('fpgaedu.tb.' + projectPath, this.chosenTestbench);
            if (this.projectPath !== projectPath) { return false; }
            this.waveFiles.delete('testbench');
            this.sendProject();
            this.post({ type: 'testbenchInvalidated' });
        }
        await this.configureSimulation({ mode: 'testbench' });
        return true;
    }

    private async exportWave(mode: string): Promise<void> {
        const file = this.waveFiles.get(mode);
        if (!file || !fs.existsSync(file)) { throw new Error('Ejecuta una simulación antes de guardar las ondas.'); }
        const extension = path.extname(file).slice(1);
        const destination = await ui.showSaveDialog({ defaultUri: vscode.Uri.file(path.join(path.dirname(this.projectPath!), 'ondas.' + extension)), filters: { [extension.toUpperCase()]: [extension] }, saveLabel: 'Guardar ondas' });
        if (destination) { fs.copyFileSync(file, destination.fsPath); this.post({ type: 'notice', text: 'Ondas guardadas: ' + destination.fsPath }); }
    }

    private readonly toolSettings: Record<string, string> = { yosys: 'overrideYosysPath', ghdl: 'overrideGhdlPath', iverilog: 'overrideIverilogPath', vvp: 'overrideVvpPath', nextpnr: 'overrideNextpnrPath', gowinPack: 'overrideGowinPackPath', openFPGALoader: 'overrideOpenFpgaLoaderPath' };

    private sendUiSettings(): void { this.post({ type: 'uiSettings', internalTabs: getSetting<boolean>('ui.internalTabs', false) }); }

    private sendToolSettings(): void {
        this.sendUiSettings();
        this.post({ type: 'toolSettings', ...this.searchTools() });
    }

    /** Native replacement for the former Tools page: search mode, bin folder, per-tool path, verification. */
    private async configureTools(): Promise<void> {
        const current = this.searchTools();
        type Item = vscode.QuickPickItem & { action: 'verify' | 'path' | 'bin' | 'tool' };
        const items: Item[] = [
            { label: '$(check) Verificar herramientas', description: 'Síntesis, simulación, bitstream y programación', action: 'verify' },
            { label: '$(search) Buscar en el PATH del sistema', description: current.mode === 'path' ? 'en uso' : '', action: 'path' },
            { label: '$(folder) Elegir carpeta bin…', description: current.mode === 'bin' ? current.bin : 'OSS CAD Suite, MSYS2…', action: 'bin' },
            { label: '$(wrench) Ruta de una herramienta concreta…', action: 'tool' }
        ];
        const choice = await ui.showQuickPick(items, { title: 'Herramientas HDL', placeHolder: this.projectPath ? 'Los cambios se guardan en el proyecto activo' : 'Los cambios se guardan en el espacio de trabajo' });
        if (!choice) { return; }
        if (choice.action === 'verify') { await this.action('tools'); return; }
        let { mode, bin } = current;
        const overrides = { ...current.overrides };
        if (choice.action === 'path') { mode = 'path'; bin = ''; }
        else if (choice.action === 'bin') {
            const folders = await ui.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: 'Usar esta carpeta bin', defaultUri: bin ? vscode.Uri.file(bin) : undefined });
            if (!folders?.[0]) { return; }
            mode = 'bin'; bin = folders[0].fsPath;
        } else {
            const tool = await ui.showQuickPick(Object.keys(this.toolSettings).map(name => ({ label: name, description: overrides[name] || 'automático' })), { title: 'Elige la herramienta' });
            if (!tool) { return; }
            const value = await ui.showInputBox({ title: 'Ruta de ' + tool.label, prompt: 'Ruta completa del ejecutable. Déjalo vacío para buscarlo automáticamente.', value: overrides[tool.label] || '' });
            if (value === undefined) { return; }
            overrides[tool.label] = value.trim();
        }
        await this.saveToolSettings({ mode, bin, overrides });
        this.explorer?.refresh();
        void vscode.window.setStatusBarMessage?.('$(check) Herramientas guardadas', 4000);
    }

    private async saveToolSettings(message: any): Promise<void> {
        if (!['path', 'bin'].includes(message.mode) || typeof message.bin !== 'string' || !message.overrides || typeof message.overrides !== 'object') { throw new Error('Configuración de herramientas no válida.'); }
        const values = Object.entries(this.toolSettings).map(([tool, setting]) => [setting, message.overrides[tool]]);
        if (message.bin.length > 8192 || values.some(([, value]) => typeof value !== 'string' || value.length > 8192)) { throw new Error('Ruta de herramienta no válida.'); }
        if (message.mode === 'bin' && !message.bin.trim()) { throw new Error('Indica el directorio bin.'); }
        if(this.projectPath) {
            const project=this.editableProject(),raw=JSON.parse(fs.readFileSync(project.projectPath,'utf8'));
            raw.toolchain={mode:message.mode,bin:message.mode==='bin'?message.bin.trim():'',overrides:Object.fromEntries(Object.keys(this.toolSettings).map(tool=>[tool,message.overrides[tool].trim()]))};
            fs.writeFileSync(project.projectPath,JSON.stringify(raw,null,4)+'\n');this.invalidateBuild();this.sendToolSettings();this.post({type:'toolsSaved'});this.post({type:'notice',text:'Herramientas guardadas para este proyecto. La ventana continúa abierta.'});return;
        }
        if(!vscode.workspace.workspaceFolders?.length) { throw new Error('Crea o abre un proyecto antes de guardar sus herramientas.'); }
        await updateSetting('Toolchain.binPath', message.mode === 'bin' ? message.bin.trim() : '', vscode.ConfigurationTarget.Workspace);
        await updateSetting('OssCadSuite.path', '', vscode.ConfigurationTarget.Workspace);
        for (const [setting, value] of values) { await updateSetting('Build.' + setting, value.trim(), vscode.ConfigurationTarget.Workspace); }
        this.sendToolSettings();
        this.post({ type: 'toolsSaved' });
        this.post({ type: 'notice', text: 'Herramientas guardadas para este espacio de trabajo. La sesión continúa abierta.' });
    }

    private async openSource(message: any): Promise<void> {
        if (!this.projectPath) { return; }
        const project = loadProject(this.projectPath);
        let location: SourceLocation | undefined;
        if (Number.isInteger(message.index) && message.index >= 0 && message.index < project.includedFilePaths.length) {
            location = { file: project.includedFilePaths[message.index], line: 0, column: 0, endLine: 0, endColumn: 0 };
        } else {
            const module = typeof message.module === 'string' ? message.module : project.top || 'top';
            if (typeof message.cell === 'string') {
                if (vscode.workspace.textDocuments.some(document => document.isDirty && project.includedFilePaths.some(file => samePath(file, document.uri.fsPath)))) { throw new Error('Guarda las fuentes para actualizar las referencias de código.'); }
                if (message.view === 'interface' && (!this.analysis || this.signature !== this.fingerprint(project))) {
                    const unit = findDeclaredUnit(declaredUnits(project), module);
                    location = message.cell === interfaceCell ? unit?.source : unit?.ports.find(port => port.name.toLowerCase() === message.cell.toLowerCase())?.source;
                } else {
                    if (!this.analysis || this.signature !== this.fingerprint(project)) { throw new Error('Analiza las fuentes actuales para localizar esta celda.'); }
                    const reference = cellReference(project, this.analysis, module, message.cell, message.view === 'interface' ? 'interface' : circuitView(message.view));
                    location = reference.location;
                    const kinds: Record<string, string> = { exact: 'exact', related: 'related', declaration: 'declaration', module: 'module only', none: 'no source' };
                    this.log(`RTL ${module.replace(/^\$paramod\\/, '').split('\\')[0]} · ${message.cell} (${message.view || 'logic'}) → ${location ? path.basename(location.file) + ':' + (location.line + 1) : '—'} [${kinds[reference.kind] || reference.kind}]`);
                    if (reference.kind === 'none' || reference.kind === 'module') {
                        // Without this, a missing reference cannot be diagnosed from a user's machine.
                        const cell = schematicModule(this.analysis, module, message.view || 'logic')?.cells?.[message.cell];
                        this.log(`  source in the netlist: ${cell ? cell.attributes?.src || '(the cell has no src)' : '(not a cell)'} · type ${cell?.type || '—'} · ${process.platform} · project ${project.basePath}`);
                    }
                    if (reference.alternatives?.length) {
                        const choice = await ui.showQuickPick(reference.alternatives.map(position => ({ label: path.basename(position.file) + ':' + (position.line + 1), description: fs.readFileSync(position.file, 'utf8').split(/\r?\n/)[position.line]?.trim(), position })), { title: 'Selecciona una ubicación en el HDL' });
                        if (!choice) { return; }
                        location = choice.position;
                    }
                }
            } else { location = moduleSource(project, module, this.analysis); }
        }
        if (!location) { throw new Error('La netlist no conserva una posición de código para este elemento. Puedes abrir la fuente del módulo.'); }
        await this.revealSource(location);
    }

    private async openNetSource(message: any): Promise<void> {
        if (!this.projectPath || message.projectPath && message.projectPath !== this.projectPath) { return; }
        const project = loadProject(this.projectPath), result = this.analysis;
        if (vscode.workspace.textDocuments.some(document => document.isDirty && project.includedFilePaths.some(file => samePath(file, document.uri.fsPath)))) { throw new Error('Guarda las fuentes para actualizar las referencias de código.'); }
        if (!result || this.signature !== this.fingerprint(project)) { throw new Error('Analiza las fuentes actuales para localizar esta ruta.'); }
        const module = typeof message.module === 'string' ? message.module : result.top;
        if (!result.modules.some(item => item.name === module) || !Array.isArray(message.bits) || !message.bits.length || message.bits.length > 16384 || message.bits.some((bit: unknown) => !Number.isSafeInteger(bit) || Number(bit) < 0)) { return; }
        const view = circuitView(message.view);
        const hints = Array.isArray(message.cells) ? message.cells.filter((name: unknown) => typeof name === 'string' && name.length <= 16384).slice(0, 64) : [];
        const reference = netReference(project, result, module, message.bits, view, hints);
        let location = reference.location;
        if (!location) { throw new Error('Esta ruta no conserva un origen HDL. Selecciona su bloque para inspeccionarlo.'); }
        const request = ++this.sourceRequest;
        if (reference.alternatives?.length) {
            const choice = await ui.showQuickPick(reference.alternatives.map(position => ({ label:path.basename(position.file) + ':' + (position.line + 1), description:fs.readFileSync(position.file, 'utf8').split(/\r?\n/)[position.line]?.trim(), position })), { title:'Origen HDL de la ruta' });
            if (!choice) { return; }
            location = choice.position;
        }
        if (request === this.sourceRequest && this.projectPath === project.projectPath && this.analysis === result && this.signature === this.fingerprint(loadProject(project.projectPath))) { await this.revealSource(location); }
    }

    /**
     * The group for HDL opened from a view: never the group of the view that asked (RTL, FSM, Waves), or revealing that
     * view again would cover the source. The file's own group if it is visible, else the first group with code, else the left
     * one. A view alone in group 1 (nothing was open, or the welcome tab was closed) first gets an empty group to its left.
     */
    private async sourceColumn(file: string): Promise<vscode.ViewColumn> {
        const own = this.panel?.viewColumn, same = samePath;
        const visible = vscode.window.visibleTextEditors.find(editor => editor.viewColumn !== undefined && editor.viewColumn !== own && same(editor.document.uri.fsPath, file));
        if (visible?.viewColumn) { return visible.viewColumn; }
        const groups = vscode.window.tabGroups?.all || [];
        const code = groups.find(group => group.viewColumn !== own && group.tabs.some(tab => typeof (tab.input as { uri?: unknown } | undefined)?.uri === 'object' && !(tab.input as { viewType?: string }).viewType));
        if (code) { return code.viewColumn; }
        if (own === vscode.ViewColumn.One) {
            // Two quick clicks share one split.
            this.leftGroup ??= this.splitLeft().finally(() => { this.leftGroup = undefined; });
            await this.leftGroup;
        }
        return vscode.ViewColumn.One;
    }

    private async splitLeft(): Promise<void> {
        this.panel?.reveal(undefined, false);
        await vscode.commands.executeCommand('workbench.action.newGroupLeft');
    }

    private async revealSource(location: SourceLocation): Promise<void> {
        const request = ++this.sourceRequest;
        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(location.file));
        if (request !== this.sourceRequest) { return; }
        const start = document.validatePosition(new vscode.Position(location.line, location.column));
        const end = document.validatePosition(new vscode.Position(location.endLine, location.endColumn));
        const range = new vscode.Range(start, end.isBefore(start) ? start : end);
        const alone = this.panel?.viewColumn === vscode.ViewColumn.One, viewColumn = await this.sourceColumn(location.file);
        if (request !== this.sourceRequest) { return; }
        const editor = await vscode.window.showTextDocument(document, { viewColumn, preserveFocus: true, preview: false, selection: range });
        if (request !== this.sourceRequest) { return; }
        if (typeof vscode.window.createTextEditorDecorationType === 'function') {
            this.sourceDecoration ??= vscode.window.createTextEditorDecorationType({
                isWholeLine: true, backgroundColor: new vscode.ThemeColor('editor.rangeHighlightBackground')
            });
            this.sourceFocus ??= vscode.window.createTextEditorDecorationType({
                backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'), borderStyle: 'solid', borderWidth: '1px', borderRadius: '2px',
                borderColor: new vscode.ThemeColor('editor.findMatchBorder')
            });
            this.sourceEditor?.setDecorations(this.sourceDecoration, []); this.sourceEditor?.setDecorations(this.sourceFocus, []);
            editor.setDecorations(this.sourceDecoration, [range]);
            // Box the exact operator or expression the RTL element stands for, inside the softly lit line.
            const columns = start.line === end.line ? focusColumns(document.lineAt(start.line).text, start.character, end.character) : undefined;
            editor.setDecorations(this.sourceFocus, columns ? [new vscode.Range(start.line, columns[0], start.line, columns[1])] : []);
            this.sourceEditor = editor;
        }
        editor.selection = new vscode.Selection(range.start, range.start);
        editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
        // The new left group takes the focus: give it back to the view that was clicked.
        this.panel?.reveal(undefined, !alone);
    }

    private clearSource(): void {
        this.sourceRequest++;
        if (this.sourceDecoration) { this.sourceEditor?.setDecorations(this.sourceDecoration, []); }
        if (this.sourceFocus) { this.sourceEditor?.setDecorations(this.sourceFocus, []); }
        this.sourceEditor = undefined;
    }

    private async focusProjects(): Promise<void> {
        await vscode.commands.executeCommand('workbench.view.extension.fpgaedu-explorer');
        await vscode.commands.executeCommand('fpgaedu.projects.focus');
    }

    private async addProject(): Promise<void> {
        if (this.choosingProject) { return; }
        if (this.busy) { throw new Error('Espera a que termine la operación antes de cambiar de proyecto.'); }
        this.choosingProject = true;
        try {
            const actions: (vscode.QuickPickItem & { action: 'empty' | 'example' | 'open' })[] = [
                { label: '$(new-file) Crear proyecto vacío', description: 'Configuración y pines', action: 'empty' },
                { label: '$(beaker) Crear proyecto de ejemplo', description: 'Ejemplo de la placa (Tang Nano 9K: barrido de LEDs estructural con FSM) para validar todo el flujo', action: 'example' },
                { label: '$(folder-opened) Abrir proyecto existente', description: '.fpgaedudesign.json', action: 'open' }
            ];
            const choice = await ui.showQuickPick(actions, { title: 'Añadir proyecto HDL', placeHolder: 'Elige cómo empezar' });
            if (!choice) { return; }
            if (choice.action === 'open') { await this.choose(); return; }

            const languages: (vscode.QuickPickItem & { language: Language })[] = [
                { label: 'VHDL', language: 'vhdl' },
                { label: 'Verilog', language: 'verilog' },
                { label: 'SystemVerilog', language: 'systemverilog' }
            ];
            const language = await ui.showQuickPick(languages, { title: 'Lenguaje del proyecto', placeHolder: 'Selecciona el lenguaje de Sources' });
            if (!language) { return; }
            const board = await ui.showQuickPick(
                boards.map(item => ({ label: item.label, description: item.family + ' · ' + item.frequency + ' MHz', id: item.id })),
                { title: 'Placa del proyecto', placeHolder: 'Busca una placa' }
            );
            if (!board) { return; }
            const previousParent = this.context.workspaceState.get<string>('fpgaedu.projectParent');
            const defaultUri = previousParent && fs.existsSync(previousParent)
                ? vscode.Uri.file(previousParent) : vscode.workspace.workspaceFolders?.[0]?.uri;
            const [folder] = await ui.showOpenDialog({
                title: 'Carpeta donde crear el proyecto', openLabel: 'Elegir carpeta',
                defaultUri, canSelectFiles: false, canSelectFolders: true, canSelectMany: false
            }) || [];
            if (!folder) { return; }
            const name = await ui.showInputBox({
                title: 'Nombre del proyecto HDL', placeHolder: 'p. ej., registro_4bits',
                prompt: 'Se creará una carpeta nueva dentro de ' + folder.fsPath,
                validateInput: value => projectNameError(folder.fsPath, value.trim())
            });
            if (name === undefined) { return; }
            if (this.busy) { throw new Error('Espera a que termine la operación antes de crear un proyecto.'); }
            const file = createProject(folder.fsPath, name.trim(), language.language, board.id, choice.action, this.searchTools());
            await this.useProject(file, false);
            await this.context.workspaceState.update('fpgaedu.projectParent', folder.fsPath);
            await this.focusProjects();
        } finally { this.choosingProject = false; }
    }

    /**
     * Tool locations for running them. On Windows, a tool found through PATH or the common folders is passed as an
     * absolute path, so environmentFor can put its own DLL folder first (OSS CAD Suite next to MSYS2).
     */
    private runTools(): {mode:'path'|'bin';bin:string;overrides:Record<string,string>} {
        const tools = this.searchTools();
        if (process.platform !== 'win32' || tools.bin) { return tools; }
        const overrides = { ...tools.overrides };
        for (const tool of this.toolChecklist()) {
            if (tool.key && !overrides[tool.key]?.trim() && tool.found) { overrides[tool.key] = tool.found; }
        }
        return { ...tools, overrides };
    }

    private installing = false;

    /**
     * Installs what is missing with the installer shipped in the extension (scripts/), as a VS Code task: it runs in a
     * terminal where sudo or Windows can ask for confirmation, and its end is known, so the tools are checked again.
     */
    public async installTools(): Promise<void> {
        if (this.installing) { void ui.showInformationMessage('La instalación ya está en marcha: mira la terminal «Instalar herramientas HDL».'); return; }
        forgetToolDirectories();
        const missing = this.toolChecklist().filter(tool => !tool.found);
        if (!missing.length) {
            const accelerators = await this.apiculaAccelerators();
            if (accelerators?.missing.length) {
                const pack = this.toolChecklist().find(tool => tool.key === 'gowinPack')?.found || '';
                const alternative = process.platform === 'win32' ? await this.acceleratedGowinPack(pack) : undefined;
                if (alternative) { await this.useGowinPack(alternative, accelerators.missing); return; }
                if (process.platform === 'win32' && /oss-cad-suite/i.test(pack)) {
                    void ui.showWarningMessage(`Al gowin_pack de OSS CAD Suite le faltan aceleradores (${accelerators.missing.join(', ')}) y en Windows su Python no puede instalarlos. Funciona igual, pero más lento. El gowin_pack de MSYS2 los trae: instala MSYS2 con scripts/install-tools.ps1 y configura su carpeta en Herramientas.`, 'Configurar rutas').then(pick => { if (pick) { void this.configureTools(); } });
                    return;
                }
                await this.installAccelerators(accelerators.python, accelerators.missing); return;
            }
            void ui.showInformationMessage('Las siete herramientas ya están instaladas.', 'Verificar versiones').then(pick => { if (pick) { void this.action('tools'); } });
            return;
        }
        const names = missing.map(tool => tool.executable).join(', ');
        const scripts = path.join(this.context.extensionPath, 'scripts');
        let execution: vscode.ProcessExecution, detail: string;
        if (process.platform === 'win32') {
            execution = new vscode.ProcessExecution('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(scripts, 'install-tools.ps1'), '-NoSettings'], { cwd: scripts });
            detail = 'Se instalará MSYS2 (si falta) con sus paquetes de Yosys, GHDL, Icarus, Apicula y openFPGALoader, y nextpnr para Gowin desde OSS CAD Suite (≈ 600 MB). Windows puede pedir confirmación.';
        } else if (process.platform === 'linux') {
            execution = new vscode.ProcessExecution('bash', [path.join(scripts, 'install-tools.sh')], { cwd: scripts });
            detail = 'Se instalará OSS CAD Suite (versión probada) en ~/oss-cad-suite (≈ 500 MB, con todas las herramientas) y una regla USB para programar la placa sin sudo: la terminal pedirá tu contraseña.';
        } else {
            void ui.showWarningMessage('La instalación automática está disponible en Windows y Linux. En macOS instala OSS CAD Suite y configura su carpeta bin en Herramientas.', 'Abrir OSS CAD Suite')
                .then(pick => { if (pick) { void vscode.env.openExternal(vscode.Uri.parse('https://github.com/YosysHQ/oss-cad-suite-build/releases/tag/2026-12-24')); } });
            return;
        }
        const ok = await ui.showWarningMessage(`Faltan: ${names}.`, { modal: true, detail }, 'Instalar');
        if (ok !== 'Instalar') { return; }
        const task = new vscode.Task({ type: 'fpgaedu-install' }, vscode.TaskScope.Global, 'Instalar herramientas HDL', 'FPGAeduDesign', execution);
        task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, focus: true, panel: vscode.TaskPanelKind.Dedicated, clear: true };
        this.installing = true;
        this.showOperation('$(sync~spin) Instalando herramientas HDL');
        try {
            const running = await vscode.tasks.executeTask(task);
            const code = await new Promise<number | undefined>(resolve => {
                const listener = vscode.tasks.onDidEndTaskProcess(event => { if (event.execution === running) { listener.dispose(); resolve(event.exitCode); } });
            });
            forgetToolDirectories();
            const still = this.toolChecklist().filter(tool => !tool.found);
            this.explorer?.refresh(); this.updateToolStatus();
            if (!still.length) {
                this.showOperation('$(check) Herramientas instaladas', true);
                void ui.showInformationMessage('Herramientas instaladas: las siete responden.' + (process.platform === 'win32' ? ' Para programar por USB, instala una vez el driver WinUSB con Zadig (detalle en la terminal).' : ''), 'Verificar versiones').then(pick => { if (pick) { void this.action('tools'); } });
            } else {
                this.showOperation('$(error) Faltan herramientas', true);
                void ui.showErrorMessage(`La instalación terminó${code ? ' con errores (código ' + code + ')' : ''} y aún falta: ${still.map(tool => tool.executable).join(', ')}. Revisa la terminal «Instalar herramientas HDL».`, 'Configurar rutas').then(pick => { if (pick) { void this.configureTools(); } });
            }
        } finally { this.installing = false; }
    }

    /** The interpreter behind gowin_pack and the optional accelerators it lacks; undefined if it cannot be determined. */
    private async apiculaAccelerators(): Promise<{ python: string; missing: string[] } | undefined> {
        const pack = this.toolChecklist().find(tool => tool.key === 'gowinPack')?.found;
        const python = pack && pythonForTool(pack);
        if (!python) { return undefined; }
        const missing = await missingAccelerators(python, environmentFor(python, toolchainEnvironment(this.runTools().bin)));
        return missing ? { python, missing } : undefined;
    }

    /** Windows: another installed gowin_pack whose Python already has every accelerator (MSYS2 ships them). */
    private async acceleratedGowinPack(current: string): Promise<string | undefined> {
        for (const directory of ['C:\\msys64\\ucrt64\\bin', 'C:\\msys64\\mingw64\\bin']) {
            const candidate = path.join(directory, 'gowin_pack.exe');
            if (candidate.toLowerCase() === current.toLowerCase() || !fs.existsSync(candidate)) { continue; }
            const python = pythonForTool(candidate);
            const missing = python ? await missingAccelerators(python, environmentFor(python, process.env)) : undefined;
            if (missing && !missing.length) { return candidate; }
        }
        return undefined;
    }

    private async useGowinPack(candidate: string, missing: string[]): Promise<void> {
        const ok = await ui.showInformationMessage(`A tu gowin_pack le faltan aceleradores opcionales (${missing.join(', ')}). El de MSYS2 los tiene.`,
            { modal: true, detail: `Se usará para generar el bitstream:\n${candidate}\n(ajuste fpgaedudesign.Build.overrideGowinPackPath)` }, 'Usar el de MSYS2');
        if (ok !== 'Usar el de MSYS2') { return; }
        await updateSetting('Build.overrideGowinPackPath', candidate, vscode.ConfigurationTarget.Global);
        void ui.showInformationMessage('Listo: el bitstream se generará con el gowin_pack de MSYS2, con aceleradores.');
    }

    /** pip install of the accelerators into gowin_pack's own interpreter, as a task the student can watch. */
    private async installAccelerators(python: string, missing: string[]): Promise<void> {
        const ok = await ui.showInformationMessage(`Las siete herramientas están instaladas. A Apicula le faltan aceleradores opcionales: ${missing.join(', ')}.`,
            { modal: true, detail: `Hacen más rápida la generación del bitstream. Se instalan con pip en el Python de gowin_pack:\n${python}` }, 'Instalar aceleradores');
        if (ok !== 'Instalar aceleradores') { return; }
        const execution = new vscode.ProcessExecution(python, acceleratorInstallArgs(), { env: environmentFor(python, toolchainEnvironment(this.runTools().bin)) as Record<string, string> });
        const task = new vscode.Task({ type: 'fpgaedu-install' }, vscode.TaskScope.Global, 'Instalar aceleradores de Apicula', 'FPGAeduDesign', execution);
        task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, focus: false, panel: vscode.TaskPanelKind.Dedicated, clear: true };
        this.installing = true;
        try {
            const running = await vscode.tasks.executeTask(task);
            await new Promise<void>(resolve => { const listener = vscode.tasks.onDidEndTaskProcess(event => { if (event.execution === running) { listener.dispose(); resolve(); } }); });
            const still = (await missingAccelerators(python, environmentFor(python, toolchainEnvironment(this.runTools().bin)))) ?? missing;
            if (!still.length) { void ui.showInformationMessage('Aceleradores de Apicula instalados.'); }
            else { void ui.showWarningMessage(`No se pudieron instalar: ${still.join(', ')}. Apicula sigue funcionando sin ellos; revisa la terminal «Instalar aceleradores de Apicula».`); }
        } finally { this.installing = false; }
    }

    private toolStatus?: vscode.StatusBarItem;
    /** A status bar warning while a tool is missing; clicking it installs. Hidden when everything is in place. */
    private updateToolStatus(): void {
        if (typeof vscode.window.createStatusBarItem !== 'function') { return; }
        const missing = this.toolChecklist().filter(tool => !tool.found);
        if (!missing.length) { this.toolStatus?.hide(); return; }
        if (!this.toolStatus) {
            this.toolStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 39);
            this.toolStatus.command = 'fpgaedu.hdl.installTools';
            this.context.subscriptions.push(this.toolStatus);
        }
        this.toolStatus.text = missing.length === 1 ? '$(warning) Falta 1 herramienta HDL' : `$(warning) Faltan ${missing.length} herramientas HDL`;
        this.toolStatus.tooltip = 'Falta: ' + missing.map(tool => tool.executable + ' (' + tool.purpose + ')').join(', ') + '\nClic para instalarlas';
        this.toolStatus.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        this.toolStatus.show();
    }

    /** The seven tools of the flow for the active board, with the file each one resolves to (or undefined). */
    private toolChecklist(): (RequiredTool & { found?: string; version?: string[] })[] {
        let board = 'tangnano9k';
        try { if (this.projectPath) { board = loadProject(this.projectPath).board; } } catch { /* default board */ }
        const build = requiredBuildTools(board, true).map(tool => tool.executable === 'nextpnr-himbaechel' && !this.resolveTool(tool.key, tool.executable).found && this.resolveTool(tool.key, 'nextpnr-gowin').found ? { ...tool, executable: 'nextpnr-gowin' } : tool);
        return [
            ...build.map(tool => ({ ...tool, version: tool.executable === 'yosys' ? ['-V'] : tool.executable === 'ghdl' ? ['--version'] : tool.executable.startsWith('nextpnr') ? ['--version'] : undefined })),
            { key: 'iverilog', executable: 'iverilog', purpose: 'simulación Verilog', version: ['-V'] },
            { key: 'vvp', executable: 'vvp', purpose: 'simulación Verilog', version: ['-V'] },
            { key: 'openFPGALoader', executable: 'openFPGALoader', purpose: 'programar la placa', version: ['-V'] }
        ].map(tool => ({ ...tool, found: this.resolveTool(tool.key, tool.executable).found }));
    }

    private searchTools(): {mode:'path'|'bin';bin:string;overrides:Record<string,string>} {
        let local: HdlProject | undefined;try { if(this.projectPath) { local=loadProject(this.projectPath); } } catch { /* Tool settings remain available to repair a project. */ }
        const search=local?.toolchain,bin=search?(search.mode==='bin'?path.resolve(local!.basePath,search.bin):''):resolveToolchainBinPath(getSetting<string>('Toolchain.binPath',''),getSetting<string>('OssCadSuite.path',''))||'';
        return {mode:bin?'bin':'path',bin,overrides:Object.fromEntries(Object.entries(this.toolSettings).map(([tool,setting])=>[tool,toolFile(tool,search?.overrides?.[tool]??getSetting<string>('Build.'+setting,''))]))};
    }

    private tools(): Tools {
        const {bin,overrides}=this.runTools(),executable=(tool:string)=>overrides[tool]?.trim()||(bin?path.join(bin,tool):tool);
        return {yosys:executable('yosys'),ghdl:executable('ghdl'),iverilog:executable('iverilog'),vvp:executable('vvp'),env:toolchainEnvironment(bin)};
    }

    private fingerprint(project: HdlProject): string {
        const hash = createHash('sha256');
        const raw = JSON.parse(fs.readFileSync(project.projectPath, 'utf8'));
        for (const key of ['toolchain', 'simulation', 'testBenches', 'testbenchTop']) { delete raw[key]; }
        hash.update(project.projectPath);hash.update(JSON.stringify(raw));
        for (const file of project.includedFilePaths) { hash.update(file); hash.update(fs.readFileSync(file)); }
        return hash.digest('hex');
    }

    private buildFingerprint(project: HdlProject): string {
        return createHash('sha256').update(this.fingerprint(project)).update(fs.readFileSync(project.constraintsFile)).update(JSON.stringify(this.explorerSnapshot().tools)).digest('hex');
    }

    private testbenchFingerprint(project: HdlProject, design = this.fingerprint(project)): string {
        return JSON.stringify([design, project.simulation, project.testBenches]);
    }

    private invalidateInteractive(): void {
        const session = this.interactive?.bench;
        this.interactive = undefined; this.interactiveSignature = '';
        this.waveFiles.delete('interactive');
        if (this.simulationUi?.mode === 'interactive') {
            this.simulationUi = { ...this.simulationUi, prepared: false };
        }
        this.post({ type: 'interactiveInvalidated', session });
    }

    private invalidateBuild(): void {
        if (!this.built || !this.projectPath) { return; }
        try { if (this.built.signature === this.buildFingerprint(loadProject(this.projectPath))) { return; } } catch { /* Missing or invalid files make the previous build stale. */ }
        this.built = undefined;
        this.post({ type: 'buildState', status: 'stale' });
        if (this.flow.markStale()) { this.renderFlow(); }
    }

    private autoEnabled(file: string): boolean {
        return this.context.workspaceState.get<boolean>('fpgaedu.autoAnalyze.' + file, true) !== false;
    }

    private async toggleAutoAnalyze(): Promise<void> {
        await this.ensureProject();
        const file = this.projectPath;
        if (!file) { return; }
        const enabled = !this.autoEnabled(file);
        await this.context.workspaceState.update('fpgaedu.autoAnalyze.' + file, enabled);
        if (this.projectPath !== file) { return; }
        void vscode.commands.executeCommand('setContext', 'fpgaedu.autoAnalyze', enabled);
        if (typeof vscode.window.setStatusBarMessage === 'function') {
            vscode.window.setStatusBarMessage(enabled ? 'Análisis al guardar activado' : 'Análisis al guardar desactivado', 3000);
        }
        this.lastAutomaticSignature = undefined;
        if (enabled) { this.queueAnalysis(file); }
        else {
            this.pendingAnalysis = undefined;
            if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = undefined; }
            this.automatic?.cancel.cancel();
            if (this.cached.get('rtlStatus')?.stale) { this.rtlStatus('stale'); }
        }
    }

    private documentSaved(file: string): void {
        if (file === this.chosenTestbench?.file) {
            this.waveFiles.delete('testbench'); this.post({ type: 'testbenchInvalidated' });
        }
        if (!this.projectPath) { return; }
        try {
            const project = loadProject(this.projectPath);
            const source = project.includedFilePaths.includes(file);
            if (!source && file !== project.constraintsFile && file !== project.projectPath) { return; }
            this.invalidateBuild();
            if (!source && file !== project.projectPath) { return; }
            const signature = this.fingerprint(project);
            if (this.analysis && this.signature !== signature) { this.clearSource(); this.rtlStatus('stale'); }
            if (this.interactive && this.interactiveSignature !== signature) { this.invalidateInteractive(); }
            if (this.waveFiles.has('testbench') && this.testbenchDesignSignature !== this.testbenchFingerprint(project, signature)) {
                this.waveFiles.delete('testbench'); this.post({ type: 'testbenchInvalidated' });
            }
            if (!this.analysis || !source) { this.sendProject(); }
            if (source && project.top && this.signature !== signature && this.autoEnabled(project.projectPath)) { this.queueAnalysis(project.projectPath); }
        } catch (error) {
            if (file === this.projectPath) { this.invalidateBuild(); this.rtlStatus('error'); this.logError(error); }
        }
    }

    private rtlStatus(status: 'running' | 'stale' | 'error' | 'fresh' | 'interface'): void {
        this.post({ type: 'rtlStatus', status, stale: status !== 'fresh' && status !== 'interface' && !!this.analysis });
    }

    private removeAutoDirectory(directory?: string): void {
        if (directory) { fs.rm(directory, { recursive: true, force: true }, error => { if (error) { this.logError(error); } }); }
    }

    private resetAutomatic(): void {
        if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = undefined; }
        this.pendingAnalysis = undefined;
        this.lastAutomaticSignature = undefined;
        this.automatic?.cancel.cancel();
        this.removeAutoDirectory(this.autoDirectory);
        this.autoDirectory = undefined;
    }

    private queueAnalysis(projectPath: string): void {
        if (this.autoTimer) { clearTimeout(this.autoTimer); }
        this.pendingAnalysis = projectPath;
        this.autoTimer = setTimeout(() => { this.autoTimer = undefined; this.startAutomatic(); }, 180);
    }

    private startAutomatic(): void {
        const file = this.pendingAnalysis;
        if (!file || this.busy || this.automatic || this.autoTimer) { return; }
        this.pendingAnalysis = undefined;
        if (file !== this.projectPath || !vscode.workspace.isTrusted || !this.autoEnabled(file)) { return; }
        const task = { project: file, cancel: new Cancellation(), done: Promise.resolve() };
        this.automatic = task;
        task.done = this.analyzeOnSave(file, task.cancel).finally(() => {
            if (this.automatic === task) { this.automatic = undefined; }
            this.startAutomatic();
        });
    }

    private async analyzeOnSave(file: string, cancel: Cancellation): Promise<void> {
        let directory: string | undefined;
        try {
            const project = loadProject(file), signature = this.fingerprint(project);
            if (this.signature === signature || this.lastAutomaticSignature === signature) { return; }
            const top = findProjectTop(declaredUnits(project), project.top);
            if (!top) { return; }
            if (project.language === 'vhdl' && !top.implementation) {
                if (!this.analysis) { this.rtlStatus('interface'); }
                return;
            }
            this.lastAutomaticSignature = signature;
            this.rtlStatus('running');
            this.log('Analyze on save · ' + project.top);
            directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-analysis-'));
            const result = await this.quietly('RTL analysis · ' + project.top, log => analyze(project, this.tools(), log, cancel, directory));
            if (cancel.cancelled || this.projectPath !== file || signature !== this.fingerprint(loadProject(file))) { return; }
            const previous = this.cached.get('schematic');
            const module = result.modules.some(item => item.name === previous?.module) ? previous.module : result.top;
            const view: RtlView = previous?.view || (this.panels.has('schematic') ? 'logic' : 'interface');
            const diagram = await this.makeDiagram(project, result, module, view);
            if (cancel.cancelled || this.projectPath !== file || signature !== this.fingerprint(loadProject(file))) { return; }
            this.publishAnalysis(result, signature, diagram, previous?.module === module && previous?.view === view, directory);
            directory = undefined;
        } catch (error) {
            if (!cancel.cancelled && this.projectPath === file) { this.logError(error); this.rtlStatus('error'); }
        } finally {
            this.removeAutoDirectory(directory);
        }
    }

    private async makeDiagram(project: HdlProject, result: Analysis, module: string, view: RtlView): Promise<any> {
        if (view === 'interface') { return interfacePreview(project, result, module); }
        if (view === 'gates' && !hasGateView(result, module)) { view = 'logic'; }
        return { module, view, svg: await schematic(result, module, view), cells: describeCells(project, result, module, view), links: hierarchyLinks(result, module, view) };
    }

    private publishAnalysis(result: Analysis, signature: string, diagram: any, preserveView = false, directory?: string): void {
        this.removeAutoDirectory(this.autoDirectory);
        this.autoDirectory = directory;
        this.analysis = result; this.signature = signature;
        this.clearSource();
        this.diagramRequest++;
        this.post({ type: 'analysis', preserveView, result: { ...result, sourceSignature: signature, netlist: undefined, diagramNetlist: undefined } });
        if (diagram) { this.post({ type: 'schematic', ...diagram, preserveView }); }
        this.rtlStatus('fresh');
    }

    private async showModule(requested: unknown, representation: unknown): Promise<void> {
        if (!this.projectPath) { return; }
        const project = loadProject(this.projectPath), result = this.analysis;
        const module = typeof requested === 'string' ? requested : result?.top || project.top;
        const view: RtlView = representation === 'interface' ? 'interface' : circuitView(representation);
        const request = ++this.diagramRequest;
        const current = result && this.signature === this.fingerprint(project);
        if (view === 'interface' && !current) {
            const preview = interfacePreview(project, undefined, module);
            if (preview) { this.post({ type: 'schematic', ...preview }); }
            return;
        }
        if (!current) { this.rtlStatus('stale'); return; }
        const diagram = await this.makeDiagram(project, result, module, view);
        if (diagram && this.diagramRequest === request && this.projectPath === project.projectPath && this.analysis === result && this.signature === this.fingerprint(loadProject(project.projectPath))) {
            this.post({ type: 'schematic', ...diagram });
        }
    }

    private loader(): { file: string; env: NodeJS.ProcessEnv } {
        const {bin,overrides}=this.runTools();
        return {file:overrides.openFPGALoader?.trim()||(bin?path.join(bin,'openFPGALoader'):'openFPGALoader'),env:toolchainEnvironment(bin)};
    }

    private showOperation(text: string, done = false): void {
        if (typeof vscode.window.createStatusBarItem !== 'function') { return; }
        if (this.statusTimer) { clearTimeout(this.statusTimer); }
        if (!this.operationStatus) {
            this.operationStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 40);
            this.operationStatus.command = 'fpgaedu.hdl.logs';
            this.operationStatus.tooltip = tr('Abrir Output · FPGAeduDesign');
        }
        this.operationStatus.text = tr(text);
        this.operationStatus.show();
        if (done) { this.statusTimer = setTimeout(() => this.operationStatus?.hide(), 9000); }
    }

    private async action(type: string, _module?: string, options?: any): Promise<void> {
        if (this.busy) { return; }
        if (!vscode.workspace.isTrusted) { throw new Error('Activa la confianza del espacio de trabajo de VS Code para ejecutar herramientas HDL.'); }
        if (type !== 'tools' && !this.projectPath) { throw new Error('Crea o abre un proyecto HDL (.fpgaedudesign.json).'); }
        this.busy = true; this.cancellation = new Cancellation(); this.post({ type: 'busy', value: true, action: type });
        const hardware = ['build', 'program', 'detect'].includes(type);
        const task = this.automatic;
        try {
            if (task) {
                if (type !== 'analyze') { this.pendingAnalysis ??= task.project; }
                this.lastAutomaticSignature = undefined;
                task.cancel.cancel();
                await task.done;
            }
            if (type !== 'interactiveRun' && !await vscode.workspace.saveAll(false)) { throw new Error('No se pudieron guardar los archivos antes de ejecutar.'); }
            const tools = this.tools();
            if (type === 'tools') {
                forgetToolDirectories();
                const all = this.toolChecklist();
                const checks: string[] = [], missing: string[] = [];
                const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || this.context.extensionPath;
                for (const tool of all) {
                    const found = tool.found;
                    if (!found) { missing.push(tool.executable); checks.push(`✗ ${tool.executable} (${tool.purpose}): no encontrado`); continue; }
                    let version = '';
                    if (tool.version) {
                        try { const result = await execute(found, tool.version, cwd, tools.env, () => {}, this.cancellation, true, 15000); version = (result.stdout + result.stderr).split(/\r?\n/).map(line => line.trim()).find(Boolean) || ''; }
                        catch (error) { if (this.cancellation.cancelled) { throw error; } version = (String(error).split(/\r?\n/).find(line => /\d+\.\d+/.test(line)) || '').trim(); }
                    }
                    checks.push(`✓ ${tool.executable}${version ? ' · ' + version.slice(0, 90) : ''}\n    ${found}`);
                }
                const accelerators = await this.apiculaAccelerators();
                if (accelerators?.missing.length) { checks.push(`⚠ Apicula sin aceleradores opcionales: ${accelerators.missing.join(', ')} (funciona, pero más lento; Instalar lo que falta los añade)\n    ${accelerators.python}`); }
                else if (accelerators) { checks.push(`✓ Apicula con aceleradores (${'numpy, msgspec, fastcrc'})\n    ${accelerators.python}`); }
                this.log(checks.map(check => check.split('\n').map(toEnglish).join('\n')).join('\n'));
                this.output.show(true);
                void (missing.length
                    ? ui.showWarningMessage?.(`No se encontró: ${missing.join(', ')}.`, 'Instalar ahora', 'Configurar rutas').then(pick => {
                        if (pick === 'Instalar ahora') { void this.installTools(); }
                        else if (pick) { void this.configureTools(); }
                    })
                    : ui.showInformationMessage?.(`Las ${all.length} herramientas responden. Detalle en Output · FPGAeduDesign.`));
                this.post({ type: 'notice', text: checks.join('\n') }); return;
            }
            let project = loadProject(this.projectPath!);
            if (['analyze','build'].includes(type)) {
                const units=declaredUnits(project);
                if(!units.length) { throw new Error('Crea o añade una entidad/módulo en Sources antes de analizar o implementar.'); }
                if(!findProjectTop(units,project.top)) {
                    const choice=units.length===1?units[0]:await ui.showQuickPick(units.map(unit=>({label:unit.name,description:path.basename(unit.source.file),unit})),{title:'Elige el Top antes de continuar'}).then(pick=>pick?.unit);
                    if(!choice) { this.post({type:'notice',text:'Operación cancelada: selecciona Top en el árbol del proyecto.'});return; }
                    setProjectTop(project,choice.name);project=loadProject(project.projectPath);this.post({type:'notice',text:'Top actualizado: '+choice.name});
                }
            }
            this.select(project);
            if (type !== 'interactiveRun') { this.sendProject(); }
            if (type === 'analyze') {
                const declaration = findProjectTop(declaredUnits(project), project.top);
                if (project.language === 'vhdl' && declaration && !declaration.implementation) {
                    this.post({ type: 'schematic', ...interfacePreview(project) });
                    this.rtlStatus('interface');
                    await this.openView('schematic');
                    return;
                }
                const signature = this.fingerprint(project);
                this.lastAutomaticSignature = signature;
                this.rtlStatus('running');
                const result = await this.quietly('RTL analysis · ' + project.top, log => analyze(project, tools, log, this.cancellation));
                const diagram = options?.openLogic
                    ? await this.makeDiagram(project, result, result.top, 'logic')
                    : interfacePreview(project, result, result.top);
                if (signature !== this.fingerprint(project)) { throw new Error('Las fuentes cambiaron durante el analisis. Vuelve a analizar.'); }
                this.publishAnalysis(result, signature, diagram);
                const fsmKey = project.projectPath + ':' + project.top;
                const directFsm = !this.panels.has('fsm') && this.autoOpenedFsmFor !== fsmKey && result.fsms.length === 1 && result.fsms[0].module === result.top;
                if (directFsm) { this.autoOpenedFsmFor = fsmKey; }
                await this.openView(directFsm ? 'fsm' : 'schematic');
            } else if (type === 'interactivePrepare') {
                this.interactive = undefined;
                const signature = this.fingerprint(project);
                const session = await this.quietly('Interactive simulation · preparing', log => prepareInteractive(project, options.target || project.top, tools, log, this.cancellation));
                if (signature !== this.fingerprint(project)) { throw new Error('Las fuentes cambiaron. Prepara de nuevo el módulo.'); }
                this.interactive = session; this.interactiveSignature = signature;
                let stimuli = defaultStimuli(session), restored = false;
                try { const saved = JSON.parse(fs.readFileSync(path.join(project.basePath, '.fpgaedu_hdl', 'interactive-inputs.json'), 'utf8')); if (saved.target === session.target) { stimuli = validateStimuli(session, saved); restored = true; } } catch { /* New or incompatible sessions start from visible defaults. */ }
                if ([16, 32, 64, 128, 256, 512].includes(options?.steps) && Number.isInteger(options?.stepNs) && options.stepNs >= 1 && options.stepNs <= 1000000) {
                    if (!restored) { stimuli = defaultStimuli(session, options.steps, options.stepNs); }
                    for (const values of Object.values(stimuli.inputs)) { while (values.length < options.steps) { values.push(values[values.length - 1]); } values.length = options.steps; }
                    stimuli.steps = options.steps; stimuli.stepNs = options.stepNs;
                }
                this.post({ type: 'interactiveReady', target: session.target, session: session.bench, ports: session.ports, ...stimuli });
            } else if (type === 'interactiveRun') {
                if (this.interactive && (options.target !== this.interactive.target || options.session && options.session !== this.interactive.bench)) { return; }
                if (!this.interactive || this.interactiveSignature !== this.fingerprint(project)) { this.invalidateInteractive(); return; }
                const signature = this.interactiveSignature;
                const result = await this.quietly('Interactive simulation · running', log => runInteractive(project, this.interactive!, options, tools, log, this.cancellation));
                if (signature !== this.interactiveSignature || signature !== this.fingerprint(loadProject(project.projectPath))) {
                    if (this.interactive) { this.invalidateInteractive(); }
                    return;
                }
                this.waveFiles.set('interactive', result.waveFile);
                this.post({ type: 'simulation', ...result, output: undefined });
            } else if (type === 'simulate') {
                const selected = this.chosenTestbench;
                const simulationProject = selected ? { ...project, testBenches: [...new Set([...(Array.isArray(project.testBenches) ? project.testBenches : []), selected.file])], simulation: { ...project.simulation, top: selected.top } } : project;
                const signature = this.testbenchFingerprint(project);
                const testbenchSignature = () => createHash('sha256').update((simulationProject.testBenches as string[]).map(file => fs.readFileSync(file).toString('base64')).join('|')).digest('hex');
                const savedTestbenchSignature = testbenchSignature();
                const result = await this.quietly('Simulation · ' + (simulationProject.simulation?.top || ''), log => simulate(simulationProject, tools, log, this.cancellation));
                if (!getSetting<boolean>('output.verbose', false)) {
                    // Signals are still undefined at time zero: those NUMERIC_STD warnings say nothing about the design.
                    const report = (result.output || '').split(/\r?\n/).filter(line => !/@0ms:\(assertion warning\): NUMERIC_STD\..*metavalue/.test(line)).join('\n').trim();
                    if (report) { this.log(report); }
                }
                if (signature !== this.testbenchFingerprint(loadProject(project.projectPath)) || savedTestbenchSignature !== testbenchSignature()) { throw new Error('Las fuentes o el testbench cambiaron durante la simulación. Vuelve a ejecutarlo.'); }
                this.waveFiles.set('testbench', result.waveFile);
                this.testbenchDesignSignature = signature;
                this.post({ type: 'simulation', mode: 'testbench', ...result, output: undefined });
            } else if (type === 'report') {
                if (!this.analysis || this.signature !== this.fingerprint(project)) { throw new Error('Analiza las fuentes actuales antes de abrir el informe.'); }
                await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(path.join(this.analysis.directory, 'informe.md')));
            } else if (type === 'build') {
                await this.buildBitstream(project);
                return;
            } else if (type === 'detect' || type === 'program') {
                if (type === 'detect') { this.requireTools([{ key: 'openFPGALoader', executable: 'openFPGALoader', purpose: 'detectar la placa' }]); }
                const loader = this.loader();
                const args = loaderTarget(project.board);
                if (type === 'detect') { args.push('--detect'); }
                else {
                    if (!['ram', 'flash'].includes(options?.mode)) { throw new Error('Selecciona RAM o Flash.'); }
                    if (!this.built || this.built.signature !== this.buildFingerprint(project) || !this.built.files.length || this.built.files.some(item => !fs.existsSync(item.file) || createHash('sha256').update(fs.readFileSync(item.file)).digest('hex') !== item.digest)) {
                        await this.buildBitstream(project, 'The bitstream does not match the current sources, pins and tools: building it before programming.');
                    }
                    this.requireTools([{ key: 'openFPGALoader', executable: 'openFPGALoader', purpose: 'programar la placa' }]);
                    if (!this.built) { throw new Error('No hay bitstream para programar.'); }
                    args.push(this.built.files[0].file); if (options.mode === 'flash') { args.push('-f'); }
                }
                this.output.show(true);
                const destination = options?.mode === 'flash' ? 'Flash' : 'SRAM';
                const headline = type === 'detect' ? 'Detectando FPGA' : 'Programando FPGA · ' + destination;
                if (type === 'detect') { this.showOperation('$(sync~spin) ' + headline); }
                const progress = programmingProgress(percent => {
                    const step = this.flow.step('program');
                    if (step) { step.percent = percent; this.renderFlow(); }
                });
                const verbose = getSetting<boolean>('programmer.verbose', false);
                if (verbose && type === 'program') { args.push('-v'); }
                const started = Date.now();
                let loaderOutput = '';
                if (type === 'program') { this.startStep('program'); }
                const run = async (): Promise<string> => {
                    let text = '';
                    try {
                        await execute(loader.file, args, project.basePath, loader.env, chunk => { text += chunk + '\n'; if (verbose) { this.log(chunk); } loaderOutput += chunk + '\n'; if (type === 'program') { progress(chunk); } }, this.cancellation);
                        return text;
                    } catch (error) {
                        if (!verbose) { this.log(text); }
                        const detail = text + '\n' + (error instanceof Error ? error.message : String(error));
                        if (!this.cancellation?.cancelled && usbOpenFailure(detail)) { throw new ProgrammerUsbError(process.platform, detail); }
                        if (!this.cancellation?.cancelled && noDeviceFound(detail)) { throw new Error('No se encontró la FPGA. Revisa que la placa esté conectada por USB y que el perfil sea ' + (boards.find(board => board.id === project.board)?.label || project.board) + '.'); }
                        throw error;
                    }
                };
                let text: string;
                try {
                    try { text = await run(); }
                    catch (error) {
                        // Windows' libusb sometimes refuses the first open right after another program used the cable.
                        if (!(error instanceof ProgrammerUsbError)) { throw error; }
                        this.log('Could not open the USB programmer; retrying in 1 s…');
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        text = await run();
                    }
                } catch (error) {
                    if (type === 'program') { this.endStep('program', this.cancellation?.cancelled ? 'cancelled' : 'failed', undefined, this.writeStepLog(project, 'program', loaderOutput + String(error))); }
                    throw error;
                }
                if (type === 'program') { this.endStep('program', 'done', destination, this.writeStepLog(project, 'program', loaderOutput)); }
                if (!verbose) { for (const line of summarizeLoaderOutput(text)) { this.log(line); } }
                const seconds = ((Date.now() - started) / 1000).toFixed(1);
                this.log(type === 'detect' ? 'Detection finished.' : 'Programmed to ' + destination + ' · ' + seconds + ' s.' + (verbose ? '' : ' (Full detail: setting fpgaedudesign.programmer.verbose)'));
                if (type === 'detect') { this.showOperation('$(check) FPGA detectada', true); }
                return;
            }
        } catch (error) {
            const cancelled = this.cancellation?.cancelled;
            const summary = cancelled ? 'Operación cancelada' : (error instanceof Error ? error.message : String(error)).split(/\r?\n/)[0].slice(0, 180);
            if (type === 'build') { this.post({ type: 'buildState', status: 'error', files: [] }); }
            this.logError(error);
            if (type === 'analyze') { this.rtlStatus(cancelled ? 'stale' : 'error'); }
            else if (hardware) {
                this.output.show(true);
                // A step already marked in the status bar says it; the long message would push the steps aside.
                if (type !== 'detect' && this.flow.steps.some(step => step.state === 'failed' || step.state === 'cancelled')) { this.operationStatus?.hide(); }
                else { this.showOperation((cancelled ? '$(circle-slash) ' : '$(error) ') + summary, true); }
                if (error instanceof ProgrammerUsbError) {
                    void ui.showErrorMessage?.(error.message, 'Reintentar').then(pick => { if (pick === 'Reintentar') { void this.action(type, undefined, options); } });
                }
                if (error instanceof MissingToolsError) {
                    void ui.showErrorMessage?.(error.message, 'Instalar ahora', 'Configurar rutas').then(pick => {
                        if (pick === 'Instalar ahora') { void this.installTools(); }
                        else if (pick) { void this.configureTools(); }
                    });
                }
            }
            else { this.post({ type: 'error', text: summary, action: type, revision: options?.revision }); }
            if (type === 'analyze' && !this.panels.get('schematic')?.visible && !this.panels.get('fsm')?.visible && !cancelled) {
                this.showOperation('$(error) Error de análisis RTL', true);
            }
        } finally {
            this.busy = false; this.cancellation = undefined;
            this.post({ type: 'busy', value: false }); this.startAutomatic();
        }
    }

    /** Where an executable would be taken from (override, bin folder or PATH plus common folders) and whether it exists. */
    private resolveTool(key: string, executable: string): { file: string; found?: string } {
        const { bin, overrides } = this.searchTools(), env = toolchainEnvironment(bin);
        const file = (key && overrides[key]?.trim()) || (bin ? path.join(bin, executable) : executable);
        const searchPath = env.PATH ?? Object.entries(env).find(([name]) => name.toLowerCase() === 'path')?.[1] ?? '';
        return { file, found: findExecutable(file, searchPath) };
    }

    private requireTools(tools: RequiredTool[]): void {
        const missing = tools.filter(tool => !this.resolveTool(tool.key, tool.executable).found);
        if (missing.length) { throw new MissingToolsError(missing); }
    }

    private buildTools(project: HdlProject): RequiredTool[] {
        const vhdl = project.language === 'vhdl', tools = requiredBuildTools(project.board, vhdl);
        // Older OSS CAD Suite releases only ship nextpnr-gowin.
        return tools.map(tool => tool.executable === 'nextpnr-himbaechel' && !this.resolveTool(tool.key, tool.executable).found && this.resolveTool(tool.key, 'nextpnr-gowin').found ? { ...tool, executable: 'nextpnr-gowin' } : tool);
    }

    private async buildBitstream(project: HdlProject, reason?: string): Promise<void> {
        // Each build starts with a clean Output; the complete log of every step stays in .fpgaedu_hdl/flow.
        this.output.clear();
        if (reason) { this.log(reason); }
        this.output.show(true);
        this.operationStatus?.hide();
        this.built = undefined;
        this.resetFlow(project);
        this.renderFlow();
        this.requireTools(this.buildTools(project));
        const signature = this.buildFingerprint(project);
        const files = await this.build(project);
        if (signature !== this.buildFingerprint(project)) { throw new Error('Las fuentes, pines o herramientas cambiaron durante la implementación. Genera de nuevo.'); }
        this.built = { signature, files: files.map(file => ({ file: path.resolve(project.basePath, file), digest: createHash('sha256').update(fs.readFileSync(path.resolve(project.basePath, file))).digest('hex') })) };
        this.post({ type: 'buildState', status: 'complete', files: this.built.files.map(item => path.basename(item.file)) });
    }

    private stepId(stageName: string): StepId {
        return /check/i.test(stageName) ? 'check' : /yosys/i.test(stageName) ? 'synth' : /nextpnr/i.test(stageName) ? 'pnr' : 'pack';
    }

    private resetFlow(project: HdlProject): void {
        let steps: StepId[] = [];
        try { steps = getBuildStages(project).map(stage => this.stepId(stage.name)); } catch { /* Invalid settings are reported when building. */ }
        this.flow.reset(project.projectPath, steps);
    }

    private renderFlow(): void {
        let project: HdlProject | undefined;
        try { if (this.projectPath && fs.existsSync(this.projectPath)) { project = loadProject(this.projectPath); } } catch { /* An invalid project has no steps. */ }
        if (project && this.flow.project !== project.projectPath) { this.resetFlow(project); }
        this.flowStatus.render(this.flow, !!project);
    }

    private startStep(id: StepId): void {
        this.flow.start(id);
        // The elapsed time of the running step advances in the side bar.
        this.flowTimer ??= setInterval(() => this.renderFlow(), 1000);
        this.renderFlow();
    }

    private endStep(id: StepId, state: 'done' | 'failed' | 'cancelled', result?: string, log?: string): void {
        this.flow.finish(id, state, result, log);
        if (!this.flow.running && this.flowTimer) { clearInterval(this.flowTimer); this.flowTimer = undefined; }
        this.renderFlow();
    }

    private stepResult(id: StepId, output: string, stage: ToolchainStage): string | undefined {
        if (id === 'synth') { const cells = cellCount(output); return cells === undefined ? undefined : cells + ' celdas'; }
        if (id === 'pnr') { const clock = timing(output); return clock && clock.mhz.toFixed(1) + ' MHz' + (clock.pass ? '' : ' · no cumple ' + clock.target + ' MHz'); }
        if (id === 'pack') { return stage.getFilesCreated().map(file => path.basename(file)).join(', ') || undefined; }
        return undefined;
    }

    private writeStepLog(project: HdlProject, id: StepId, text: string): string | undefined {
        try {
            const folder = path.join(project.basePath, '.fpgaedu_hdl', 'flow'), file = path.join(folder, id + '.log');
            fs.mkdirSync(folder, { recursive: true });
            fs.writeFileSync(file, text);
            return file;
        } catch { return undefined; /* A read-only folder must not stop the build. */ }
    }

    private async build(project: HdlProject): Promise<string[]> {
        const {bin,overrides}=this.runTools();
        // By default Output shows each stage's summary; the raw text of a stage appears only if it fails.
        const verbose = getSetting<boolean>('output.verbose', false);
        let raw: string[] = [];
        // The log of each step, opened from the Flow section: the raw tool output and the messages of the stage.
        const keep = (text: string) => { raw.push(text.endsWith('\n') ? text : text + '\n'); };
        const both = (text: string) => { keep(text); this.log(text); };
        ToolchainStage.initialize(bin || '', { logToBoth: both, writeToBoth: both,
            logToRaw: verbose ? both : keep,
            logToSummary: verbose ? () => {} : text => { if (!/^\s*Note:/.test(text)) { this.log(text); } } }, overrides);
        let previous: ToolchainStage | undefined;
        const stages = getBuildStages(project);
        for (const stageClass of stages) {
            if (this.cancellation?.cancelled) { throw new Error('Operacion cancelada.'); }
            const stage = new stageClass(project);
            const id = this.stepId(stageClass.name);
            this.post({ type: 'buildState', status: 'running', files: [] });
            const unsubscribe = this.cancellation?.subscribe(() => stage.cancel());
            const timer = setTimeout(() => stage.cancel(), 300000);
            let code;
            raw = [];
            this.startStep(id);
            try { code = await stage.runProg(previous); }
            catch (error) { this.endStep(id, 'failed', undefined, this.writeStepLog(project, id, raw.join('') + String(error))); throw error; }
            finally { clearTimeout(timer); unsubscribe?.(); }
            const output = raw.join(''), log = this.writeStepLog(project, id, output);
            this.endStep(id, this.cancellation?.cancelled ? 'cancelled' : code === 0 ? 'done' : 'failed', this.stepResult(id, output, stage), log);
            if (this.cancellation?.cancelled) { throw new Error('Operacion cancelada.'); }
            if (code !== 0) {
                if (!verbose && output) { this.log('\n--- Full output of the failed stage ---\n' + output); }
                throw new Error(`La etapa ${stageClass.name} falló (${code}). Revisa Output · FPGAeduDesign.`);
            }
            previous = stage;
        }
        const files = previous?.getFilesCreated() || [];
        if (!files.length || files.some(file => !fs.existsSync(path.resolve(project.basePath, file)))) { throw new Error('La implementación no produjo un bitstream válido. Consulta Registro.'); }
        this.log('Bitstream: ' + files.join(', '));
        return files;
    }
}

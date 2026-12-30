import { language, webviewTranslation } from '../i18n';
import { boardDefinitions } from '../boards';
import { editorIcon } from '../utils/editor-icons';
import { getSetting } from '../utils/settings';
import { prepareYosysCommand } from '../hdl/frontend';
import { Cancellation, execute } from '../hdl/process';
import path = require("path");
import { loadProject } from '../hdl/model';
import { projectFileOfConstraints } from '../utils/project-files';
import { workspace, Disposable as VSCodeDisposable, window as vsCodeWindow, commands, ExtensionContext, EventEmitter, CancellationToken, CustomDocumentBackup, Uri, ViewColumn, WebviewPanel, window, CustomDocument, CustomEditorProvider, CustomDocumentBackupContext, CustomDocumentContentChangeEvent, CustomDocumentEditEvent, CustomDocumentOpenContext, Event, Webview } from "vscode";
import { parseProjectFile, ProjectFile } from "../projecfile";
import { portsFromYosysLine, PreparedYosysCommand } from '../utils/yosys-command';
import { toolchainEnvironment, resolveToolchainBinPath } from '../utils/toolchain-environment';

export function disposeAll(disposables: VSCodeDisposable[]): void {
    while (disposables.length) {
        const item = disposables.pop();
        if (item) {
            item.dispose();
        }
    }
}

export abstract class Disposable {
    private _isDisposed = false;

    protected _disposables: VSCodeDisposable[] = [];

    public dispose(): any {
        if (this._isDisposed) {
            return;
        }
        this._isDisposed = true;
        disposeAll(this._disposables);
    }

    protected _register<T extends VSCodeDisposable>(value: T): T {
        if (this._isDisposed) {
            value.dispose();
        } else {
            this._disposables.push(value);
        }
        return value;
    }

    protected get isDisposed(): boolean {
        return this._isDisposed;
    }
}

interface ConstraintsRowEdit {
    editType: 'change';
    rowIndex: number;
    field: string;
    newValue: string;
}

interface ConstraintsRowDeletion {
    editType: 'deletion';
    rowIndex: number;
    rowValue: any;
}

interface ConstraintsRowAddition {
    editType: 'addition';
    rowIndex: number;
    rowValue: any;
}

interface ConstraintsTemplateAddition {
    editType: 'template';
    rowIndex: number;
    rowValues: any[];
}

type ConstraintsFileEdit = ConstraintsRowEdit | ConstraintsRowDeletion | ConstraintsRowAddition | ConstraintsTemplateAddition;

interface ConstraintsFileDelegate {
    getFileData(): Promise<Uint8Array>;
}
class ConstraintsFileDocument extends Disposable implements CustomDocument {
    static async create(
        uri: Uri,
        backupId: string | undefined,
        delegate: ConstraintsFileDelegate
    ): Promise<ConstraintsFileDocument | PromiseLike<ConstraintsFileDocument>> {
        // If we have a backup, read that. Otherwise read the resource from the workspace
        const dataFile = typeof backupId === 'string' ? Uri.parse(backupId) : uri;
        const fileData = await ConstraintsFileDocument.readFile(dataFile);
        return new ConstraintsFileDocument(uri, fileData, delegate);
    }
    private static async readFile(uri: Uri): Promise<Uint8Array> {
        if (uri.scheme === 'untitled') {
            return new Uint8Array();
        }
        return new Uint8Array(await workspace.fs.readFile(uri));
    }

    private readonly _uri: Uri;
    private _documentData: Uint8Array;
    private _edits: Array<ConstraintsFileEdit> = [];
    private _savedEdits: Array<ConstraintsFileEdit> = [];
    private readonly _delegate: ConstraintsFileDelegate;

    private constructor(
        uri: Uri,
        initialContent: Uint8Array,
        delegate: ConstraintsFileDelegate
    ) {
        super();
        this._uri = uri;
        this._documentData = initialContent;
        this._delegate = delegate;
    }
    public get uri() { return this._uri; }

    public get documentData(): Uint8Array { return this._documentData; }

    private readonly _onDidDispose = this._register(new EventEmitter<void>());
    /**
     * Fired when the document is disposed of.
     */
    public readonly onDidDispose = this._onDidDispose.event;

    private readonly _onDidChangeDocument = this._register(new EventEmitter<{
        readonly content?: Uint8Array;
        readonly edits: readonly ConstraintsFileEdit[];
    }>());
    /**
     * Fired to notify webviews that the document has changed.
     */
    public readonly onDidChangeContent = this._onDidChangeDocument.event;

    private readonly _onDidChange = this._register(new EventEmitter<{
        readonly label: string,
        undo(): void,
        redo(): void,
    }>());
    /**
     * Fired to tell VS Code that an edit has occurred in the document.
     *
     * This updates the document's dirty indicator.
     */
    public readonly onDidChange = this._onDidChange.event;

    /**
     * Called by VS Code when there are no more references to the document.
     *
     * This happens when all editors for it have been closed.
     */
    dispose(): void {
        this._onDidDispose.fire();
        super.dispose();
    }

    /**
     * Called when the user edits the document in a webview.
     *
     * This fires an event to notify VS Code that the document has been edited.
     */
    makeEdit(edit: ConstraintsFileEdit) {
        this._edits.push(edit);

        this._onDidChange.fire({
            label: 'Update',
            undo: async () => {
                this._edits.pop();
                this._onDidChangeDocument.fire({
                    content: this.documentData,
                    edits: this._edits,
                });
            },
            redo: async () => {
                this._edits.push(edit);
                this._onDidChangeDocument.fire({
                    content: this.documentData,
                    edits: this._edits,
                });
            }
        });
    }

    /**
     * Called by VS Code when the user saves the document.
     */
    async save(cancellation: CancellationToken): Promise<void> {
        await this.saveAs(this.uri, cancellation);
        this._savedEdits = Array.from(this._edits);
    }

    /**
     * Called by VS Code when the user saves the document to a new location.
     */
    async saveAs(targetResource: Uri, cancellation: CancellationToken): Promise<void> {
        const fileData = await this._delegate.getFileData();
        if (cancellation.isCancellationRequested) {
            return;
        }
        await workspace.fs.writeFile(targetResource, fileData);
    }

    /**
     * Called by VS Code when the user calls `revert` on a document.
     */
    async revert(_cancellation: CancellationToken): Promise<void> {
        const diskContent = await ConstraintsFileDocument.readFile(this.uri);
        this._documentData = diskContent;
        this._edits = this._savedEdits;
        this._onDidChangeDocument.fire({
            content: diskContent,
            edits: this._edits,
        });
    }

    /**
     * Called by VS Code to backup the edited document.
     *
     * These backups are used to implement hot exit.
     */
    async backup(destination: Uri, cancellation: CancellationToken): Promise<CustomDocumentBackup> {
        await this.saveAs(destination, cancellation);

        return {
            id: destination.toString(),
            delete: async () => {
                try {
                    await workspace.fs.delete(destination);
                } catch {
                    // noop
                }
            }
        };
    }
}

export class ConstraintsEditor implements CustomEditorProvider<ConstraintsFileDocument> {
    public static currentPanel: ConstraintsEditor | undefined;
    private _disposables: Disposable[] = [];

    private static newConstraintsFileId: number = 1;
    private static getOssCadSuitePath: undefined | (() => Promise<string | undefined>);
    private static getSelectedProject: undefined | (() => {name: string, path: string} | undefined);
    private static getOverridePaths: undefined | (() => Promise<Record<string, string>>);

    public static register(context: ExtensionContext, getOssCadSuitePath: (() => Promise<string | undefined>), getSelectedProject: () => {name: string, path: string} | undefined, getOverridePaths: () => Promise<Record<string, string>>): VSCodeDisposable {
        ConstraintsEditor.getSelectedProject = getSelectedProject;
        ConstraintsEditor.getOssCadSuitePath = getOssCadSuitePath;
        ConstraintsEditor.getOverridePaths = getOverridePaths;
        commands.registerCommand('lushay-code.constraintsEditor.new', () => {
            const workspaceFolders = workspace.workspaceFolders;
            if (!workspaceFolders) {
                vsCodeWindow.showErrorMessage("Creating new Paw Draw files currently requires opening a workspace");
                return;
            }

            const uri = Uri.joinPath(workspaceFolders[0].uri, `new-${ConstraintsEditor.newConstraintsFileId++}.pawdraw`)
                .with({ scheme: 'untitled' });

            commands.executeCommand('vscode.openWith', uri, ConstraintsEditor.viewType);
        });

        return window.registerCustomEditorProvider(
            ConstraintsEditor.viewType,
            new ConstraintsEditor(context),
            {
                // For this demo extension, we enable `retainContextWhenHidden` which keeps the
                // webview alive even when it is not visible. You should avoid using this setting
                // unless is absolutely required as it does have memory overhead.
                webviewOptions: {
                    retainContextWhenHidden: true,
                },
                supportsMultipleEditorsPerDocument: false,
            });
    }

    private static readonly viewType = 'lushay-code.constraintsEditor';

    /**
     * Tracks all known webviews
     */
    private readonly webviews = new WebviewCollection();

    // private constructor(private panel: WebviewPanel, extensionUri: Uri) {
    //     this.panel.onDidDispose(this.dispose, null, this._disposables);
    //     this.panel.webview.html = this.getHTML(extensionUri);
    //     panel.webview.onDidReceiveMessage((message: any) => {

    //     }, undefined, this._disposables);
    // }
    constructor(
        private readonly _context: ExtensionContext
    ) { }

    private readonly _onDidChangeCustomDocument = new EventEmitter<CustomDocumentEditEvent<ConstraintsFileDocument>>();
    public readonly onDidChangeCustomDocument = this._onDidChangeCustomDocument.event;

    async saveCustomDocument(document: ConstraintsFileDocument, cancellation: CancellationToken): Promise<void> {
        await document.save(cancellation);
        await commands.executeCommand('fpgaedu.hdl.pinsSaved', document.uri.fsPath);
    }
    saveCustomDocumentAs(document: ConstraintsFileDocument, destination: Uri, cancellation: CancellationToken): Thenable<void> {
        return document.saveAs(destination, cancellation);
    }
    revertCustomDocument(document: ConstraintsFileDocument, cancellation: CancellationToken): Thenable<void> {
        return document.revert(cancellation);
    }
    backupCustomDocument(document: ConstraintsFileDocument, context: CustomDocumentBackupContext, cancellation: CancellationToken): Thenable<CustomDocumentBackup> {
        return document.backup(context.destination, cancellation);
    }
    async openCustomDocument(uri: Uri, openContext: CustomDocumentOpenContext, token: CancellationToken): Promise<ConstraintsFileDocument> {
        const document: ConstraintsFileDocument = await ConstraintsFileDocument.create(uri, openContext.backupId, {
            getFileData: async () => {
                const webviewsForDocument = Array.from(this.webviews.get(document.uri));
                if (!webviewsForDocument.length) {
                    throw new Error('Could not find webview to save for');
                }
                const panel = webviewsForDocument[0];
                const response = await this.postMessageWithResponse<number[]>(panel, 'getFileData', {uri: document.uri.toString()});
                return new Uint8Array(response);
            }
        });

        const listeners: VSCodeDisposable[] = [];

        listeners.push(document.onDidChange(e => {
            // Tell VS Code that the document has been edited by the use.
            this._onDidChangeCustomDocument.fire({
                document,
                ...e,
            });
        }));

        listeners.push(document.onDidChangeContent(e => {
            // Update all webviews when the document changes
            for (const webviewPanel of this.webviews.get(document.uri)) {
                this.postMessage(webviewPanel, 'update', {
                    edits: e.edits,
                    content: e.content,
                    uri: document.uri.toString(),
                });
            }
        }));

        document.onDidDispose(() => disposeAll(listeners));

        return document;
    }
    async resolveCustomEditor(
        document: ConstraintsFileDocument,
        webviewPanel: WebviewPanel,
        _token: CancellationToken
    ): Promise<void> {
        webviewPanel.iconPath = editorIcon(this._context.extensionUri, 'plug');
        // Add the webview to our internal set of active webviews
        this.webviews.add(document.uri, webviewPanel);

        // Setup initial content for the webview
        webviewPanel.webview.options = {
            enableScripts: true,
        };
        webviewPanel.webview.html = this.getHTML(webviewPanel.webview);

        webviewPanel.webview.onDidReceiveMessage(e => this.onMessage(document, e));
        const selectedProject = ConstraintsEditor.getSelectedProject?.();
        // The board comes from the project that owns this file, wherever VS Code is opened.
        const owner = document.uri.scheme === 'file' ? projectFileOfConstraints(document.uri.fsPath) : undefined;
        let projectFile: ProjectFile | undefined;
        try { projectFile = owner ? loadProject(owner) : await parseProjectFile(undefined, selectedProject?.path); }
        catch { projectFile = await parseProjectFile(undefined, selectedProject?.path); }
        const portLookup = new Cancellation();
        webviewPanel.onDidDispose(() => portLookup.cancel());
        // Wait for the webview to be properly ready before we init
        webviewPanel.webview.onDidReceiveMessage(e => {
            if (e.type === 'ready') {
                
                if (document.uri.scheme === 'untitled') {
                    this.postMessage(webviewPanel, 'init', {
                        untitled: true,
                        editable: true,
                        uri: document.uri.toString(),
                        board: projectFile?.board || 'tangnano9k', boardLocked: Boolean(projectFile), ...this.definedBoards(webviewPanel.webview)
                    });
                } else {
                    const editable = workspace.fs.isWritableFileSystem(document.uri.scheme);

                    this.postMessage(webviewPanel, 'init', {
                        value: document.documentData,
                        editable,
                        uri: document.uri.toString(),
                        board: projectFile?.board || 'tangnano9k', boardLocked: Boolean(projectFile), ...this.definedBoards(webviewPanel.webview)
                    });
                }
            } else if (e.type === 'getPorts') {
                void this.getPorts(webviewPanel, document.uri.fsPath, projectFile, portLookup);
            }
        });
    }

    private _requestId = 1;
    private readonly _callbacks = new Map<number, (response: any) => void>();

    private postMessageWithResponse<R = unknown>(panel: WebviewPanel, type: string, body: any): Promise<R> {
        const requestId = this._requestId++;
        const p = new Promise<R>(resolve => this._callbacks.set(requestId, resolve));
        panel.webview.postMessage({ type, requestId, body });
        return p;
    }

    private postMessage(panel: WebviewPanel, type: string, body: any): void {
        panel.webview.postMessage({ type, body });
    }

    private onMessage(document: ConstraintsFileDocument, message: any) {
        switch (message.type) {
            case 'edit':
                document.makeEdit(message as ConstraintsFileEdit);
                return;
            case 'workbench':
                void commands.executeCommand('fpgaedu.hdl.open');
                return;
            case 'response':
                {
                    const callback = this._callbacks.get(message.requestId);
                    callback?.(message.body);
                    return;
                }
        }
    }

    private async getPorts(webview: WebviewPanel, constraints: string, project: ProjectFile | undefined, cancel: Cancellation): Promise<void> {
        let invocation: PreparedYosysCommand | undefined;
        let ports: string[] = [];
        try {
            const cached = await commands.executeCommand<string[] | undefined>('fpgaedu.hdl.ports', constraints);
            if (Array.isArray(cached)) { ports = cached; return; }
            if (!workspace.isTrusted || !project || !project.top || path.normalize(constraints) !== path.resolve(project.basePath, project.constraintsFile)) { return; }
            const bin = resolveToolchainBinPath(getSetting<string>('Toolchain.binPath', ''), getSetting<string>('OssCadSuite.path', '')) || '';
            const overrides = await ConstraintsEditor.getOverridePaths?.() || {};
            const tool = (name: string) => overrides[name] || (bin ? path.join(bin, name) : name);
            const env = toolchainEnvironment(bin);
            invocation = await prepareYosysCommand(project, tool('yosys'), top => [`hierarchy -top ${top}`, `portlist ${top}`], {
                ghdl: tool('ghdl'), env, cancel
            });
            const [file, ...args] = invocation.command;
            const result = await execute(file, args, project.basePath, env, undefined, cancel, true, 30000);
            ports = result.stdout.split('\n').flatMap(portsFromYosysLine);
        } catch {
            // The picker can still use manual assignments or a subsequent RTL result.
        } finally {
            invocation?.dispose();
            if (!cancel.cancelled) { this.postMessage(webview, 'portResponse', { ports }); }
        }
    }

    // public static render(extensionUri: Uri) {
    //     if (ConstraintsEditor.currentPanel) {
    //         ConstraintsEditor.currentPanel.panel.reveal(ViewColumn.One);
    //     } else {
    //         const panel = window.createWebviewPanel(
    //             'constraintsEditor',
    //             'Constraints Editor',
    //             ViewColumn.One,
    //             {
    //                 enableScripts: true
    //             }
    //         )
    //         ConstraintsEditor.currentPanel = new ConstraintsEditor(panel, extensionUri);;
    //     }
    // }
    
    // private dispose() {
    //     ConstraintsEditor.currentPanel = undefined;
    //     this.panel.dispose();
    //     while (this._disposables.length) {
    //         const disposable = this._disposables.pop();
    //         if (disposable) {
    //             disposable.dispose();
    //         }
    //     }
    // }

    /** Boards described by data, with their photos reachable from the webview. */
    private definedBoards(webview: Webview) {
        const definitions = boardDefinitions.map(board => ({ ...board, views: board.views.map(view => ({ ...view,
            uri: String(webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'resources', 'boards', board.id, view.image))) })) }));
        return { definitions, language: language() };
    }

    private getHTML(webview: Webview): string {
        const boardPanelUri = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-panel.js'));
        const pinCardsUri = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'pin-cards.js'));
        const toolkitUri = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'node_modules', '@vscode', 'webview-ui-toolkit', 'dist', 'toolkit.js'));
        const mainUri = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'constraints-editor.js'));
        const codiconsUri = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'node_modules', '@vscode', 'codicons', 'dist', 'codicon.css'));
        const boardImageTangNano20K = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-tangnano20k.png'));
        const boardImageTangNano9K = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-tangnano9k.png'));
        const boardImageTangNano4K = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-tangnano4k.png'));
        const boardImageTangNano1K = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-tangnano1k.png'));
        const boardImageTangNano = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-tangnano.png'));
        const boardImageIceBreaker = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-icebreaker.png'));
        const boardImageIcestick = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-icestick.png'));
        const boardImageOrangeCrab = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-orangecrab.png'));
        const boardImageUPduino31 = webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'webview-js', 'board-layout-upduino31.png'));

        return `
            <!DOCTYPE html>
            <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <script type="module" src="${toolkitUri}"></script>
                    <script type="module" src="${boardPanelUri}"></script>
                    <script type="module" src="${pinCardsUri}"></script>
                    <script type="module" src="${mainUri}"></script>
                    <link rel="stylesheet" href="${codiconsUri}">
                    <title>FPGAeduDesign · Placa y pines</title>
                    <style>
                        section {
                            margin: 10px 0px;
                        }
                        #table-split {
                            display: flex;
                            flex-grow: 1;
                            overflow: hidden;
                        }
                        #table-split > #table-side {
                            flex-grow: 1;
                            box-sizing: border-box;
                            padding-right: 10px;
                            display: flex;
                            flex-direction: column;
                        }
                        #table-split > #panel-side {
                            border-left: 1px solid rgba(255,255,255,0.2);
                            padding-left: 10px;
                            box-sizing: border-box;
                            width: 300px;
                        }
                        #panel-side > #edit-row {
                            height: 100%;
                            overflow: hidden;
                            display: flex;
                            flex-direction: column;
                        }
                        .hide {
                            display: none !important;
                        }
                        .highlight {
                            background: rgba(255, 255, 255, 0.1);
                        }
                        #edit-panel-title {
                            display: flex;
                            align-items: center;
                        }
                        #edit-panel-title span {
                            flex-grow: 1
                        }
                        #table-title-section {
                            display: flex;
                            align-items: center;
                            align-content: center;
                            gap: 4px;
                        }
                        #table-title-section > h2 {
                            flex-grow: 1;
                        }
                        #edit-window {
                            flex-grow: 1;
                            overflow: auto;
                        }
                        #edit-window > section > label {
                            display: block;
                            margin-bottom: 4px;
                        }
                        #table {
                            flex-grow: 1;
                            overflow: auto;
                        }
                        #template-options {
                            margin-bottom: 10px;
                        }
                        #template-options > p {
                            margin-bottom: 2px;
                            margin-top: 2px;
                        }
                        #popup {
                            position: absolute;
                            left: 50%;
                            width: 400px;
                            background: #2d2d2d;
                            top: 50%;
                            transform: translate(-50%, -50%);
                            padding: 25px 25px;
                            border: 1px solid rgba(255, 255, 255, 0.1);
                        }
                        #popup-container {
                            position: absolute;
                            top: 0;
                            left: 0;
                            right: 0;
                            bottom: 0;
                            background: rgba(0,0,0,0.2);
                        }
                        #board-popup {
                            position: absolute;
                            text-align: center;
                            left: 50%;
                            width: 650px;
                            background: #2d2d2d;
                            top: 50%;
                            transform: translate(-50%, -50%);
                            padding: 25px 25px;
                            border: 1px solid rgba(255, 255, 255, 0.1);
                        }
                        #port-popup-container {
                            position: absolute;
                            top: 0;
                            left: 0;
                            right: 0;
                            bottom: 0;
                            background: rgba(0,0,0,0.2);
                        }
                        #port-popup {
                            position: absolute;
                            left: 50%;
                            width: 400px;
                            background: #2d2d2d;
                            top: 50%;
                            transform: translate(-50%, -50%);
                            padding: 25px 25px;
                            border: 1px solid rgba(255, 255, 255, 0.1);
                        }
                        #board-popup-container {
                            position: absolute;
                            top: 0;
                            left: 0;
                            right: 0;
                            bottom: 0;
                            background: rgba(0,0,0,0.2);
                        }
                        #editor-container {
                            max-height: 100%;
                            overflow: hidden;
                            height: 100%;
                            position: absolute;
                            top: 0;
                            left: 20px;
                            right: 20px;
                            bottom: 0;
                            display: flex;
                            flex-direction: column;
                        }
                        #editor-container h1 {
                            margin-top: 4px;
                            margin-bottom: 4px;
                        }
                        #board-container {
                            text-align: center;
                            width: 600px;
                            position: relative;
                            margin: auto;
                        }
                        #board-container img {
                            width: 600px;
                        }
                        .pin-btn {
                            position: absolute;
                        }
                        .pin-btn:hover {
                            color: #17a665 !important;
                            background: #FFF !important;
                        }
                        .pin-btn.selected {
                            color: #17a665;
                            background: #FFF;
                        }
                        .pin-btn.used {
                            color: #000;
                            background: rgba(255,255,255,0.8);
                        }
                        .pin-btn.used.selected {
                            color: red;
                            background: #FFF;
                        }
                        vscode-data-grid-cell:focus, vscode-data-grid-cell:active {
                            background: unset;
                            border: unset;
                            color: unset;
                        }
                        #port-outer-container {
                            margin-bottom: 10px;
                        }
                        body {font-family:var(--vscode-font-family,system-ui);font-size:var(--vscode-font-size,13px);color:var(--vscode-foreground);background:var(--vscode-editor-background);}
                        #popup,#port-popup,#board-popup {background:var(--vscode-editor-background);color:var(--vscode-foreground);border-color:var(--vscode-panel-border);max-width:calc(100% - 24px);box-sizing:border-box;max-height:calc(100% - 24px);overflow:auto;padding:16px;}
                        #board-popup {position:fixed;}
                        #board-scroll {max-width:100%;overflow:auto;margin:10px 0;}
                        #table-split {gap:10px;}
                        #panel-side {background:var(--vscode-sideBar-background);border-color:var(--vscode-panel-border)!important;}
                        .pin-btn {font-family:var(--vscode-font-family);}
                        #editor-container h1 {font-size:var(--vscode-font-size,13px);font-weight:500;display:flex;gap:12px;align-items:center;flex-wrap:wrap;}
                        @media(max-width:650px){#table-split{flex-direction:column;overflow:auto;}#table-split>#panel-side{width:100%;max-height:none;border-left:0;padding-left:0;}#table-side{min-height:170px;flex-shrink:0;}#editor-container{left:10px;right:10px;}}

                        body{margin:0;padding:10px;box-sizing:border-box;}#editor-container{position:static;max-height:none;height:auto;overflow:visible;margin:0;}#editor-container h1{font-weight:500;gap:10px;}
                        #pins-workspace{display:grid;grid-template-columns:minmax(280px,1fr) minmax(330px,1.2fr);gap:16px;align-items:start;}
                        #pins-workspace #table-split{display:flex;flex-direction:column;overflow:visible;min-width:0;grid-column:1;grid-row:1;}#pins-workspace #table-side{padding-right:0;}#pins-workspace #panel-side{width:100%;padding-left:0;border-left:0!important;border-top:1px solid var(--vscode-panel-border);}
                        #table{max-height:260px;overflow:auto;}#table-title-section{flex-wrap:wrap;}#table-title-section h2{font-size:13px;font-weight:500;}
                        #board-popup-container.board-inline{position:static;inset:auto;background:transparent;grid-column:2;grid-row:1;min-width:0;}
                        .board-inline #board-popup{position:static;transform:none;max-width:none;max-height:none;width:100%;border:1px solid var(--vscode-panel-border);border-radius:4px;padding:12px;overflow:hidden;text-align:left;box-sizing:border-box;}
                        .board-inline #board-popup h3{font-size:13px;font-weight:500;margin:0 0 8px;}.board-inline #board-popup p{color:var(--vscode-descriptionForeground);font-size:var(--vscode-font-size,13px);line-height:1.5;}
                        .board-inline #board-scroll{width:100%;overflow:hidden;position:relative;}.board-inline #board-container{margin:0;transform-origin:top left;}.board-inline #board-container img{display:block;}
                        #popup-container,#port-popup-container{position:fixed;z-index:50;}#popup,#port-popup{position:fixed;}
                        @media(max-width:800px){#pins-workspace{grid-template-columns:minmax(0,1fr);}#board-popup-container.board-inline{grid-column:1;grid-row:1;}#pins-workspace #table-split{grid-column:1;grid-row:2;}.board-inline #board-popup{padding:8px;}}

                        #constraints-table{width:100%;border-collapse:collapse;font:var(--vscode-font-size,13px) var(--vscode-font-family,system-ui);}#constraints-table th,#constraints-table td{padding:7px 10px;border-bottom:1px solid var(--vscode-panel-border);text-align:left;}#constraints-table th{font-size:11px;font-weight:600;color:var(--vscode-descriptionForeground);}#constraints-table td:first-child{font-family:var(--vscode-editor-font-family,monospace);}#constraints-table tbody tr{cursor:pointer;}#constraints-table tr.highlight{background:var(--vscode-list-activeSelectionBackground,var(--vscode-list-inactiveSelectionBackground));color:var(--vscode-list-activeSelectionForeground,var(--vscode-foreground));}#constraints-table td:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:-1px;}
                        /* Native buttons share the image coordinate system; their x/y denote centers. */
                        #pin-container{position:absolute;inset:0;pointer-events:none;}.pin-btn{position:absolute;width:15px;height:15px;min-width:0;min-height:0;padding:0;margin:0;transform:translate(-50%,-50%);box-sizing:border-box;border:1px solid transparent;border-radius:50%;background:transparent!important;color:#fff;pointer-events:auto;cursor:pointer;outline-offset:2px;}.pin-btn.used{background:#b64e42!important;border-color:#fff;}.pin-btn.selected,.pin-btn.used.selected{background:#19865b!important;border-color:#fff;}.pin-btn:hover{background:#1476b6!important;border-color:#fff;}.pin-btn:focus-visible{outline:2px solid #158ddd;}
                        .board-inline #board-scroll{overflow:auto;max-height:420px;}.board-inline #board-stage{position:relative;flex:none;}.board-inline #board-container{position:absolute;top:0;left:0;margin:0;}.board-inline #board-container img{width:600px;max-width:none;}
                        /* Boards described by data: the photo has no frames; a zone only shows when pointed at or chosen. */
                        #zone-container{position:absolute;inset:0;pointer-events:none;}.board-zone{position:absolute;pointer-events:auto;cursor:pointer;padding:0;border:2px solid transparent;border-radius:6px;background:transparent;}
                        .board-zone:hover,.board-zone:focus-visible{border-color:var(--vscode-focusBorder,#3fae5a);background:rgba(63,174,90,.18);}.board-zone.selected{border-color:#3fae5a;background:rgba(63,174,90,.22);box-shadow:0 0 10px #3fae5a;}
                        #board-panel[hidden]{display:none;}#board-panel h4{margin:8px 0 4px;font-size:13px;}#board-panel p{margin:4px 0;}#board-panel small{color:var(--vscode-descriptionForeground);}
                        #board-panel button{font:inherit;cursor:pointer;color:var(--vscode-foreground);background:transparent;border:1px solid var(--vscode-panel-border,#555);border-radius:4px;padding:3px 9px;}
                        #board-panel button[aria-pressed="true"]{border-color:#3fae5a;background:rgba(63,174,90,.2);}
                        #board-panel button.panel-main{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border-color:transparent;}
                        .panel-bar,.panel-chips,.panel-actions,.panel-head{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;}.panel-auto{margin-left:auto;}.panel-head h4{margin:0 auto 0 0!important;}
                        .panel-line,#board-panel button.panel-signal{display:grid;grid-template-columns:minmax(64px,auto) 60px 44px minmax(60px,1fr) minmax(0,1.3fr);gap:8px;align-items:center;width:100%;text-align:left;}
                        .panel-line{grid-template-columns:auto minmax(60px,1fr) minmax(90px,1fr) minmax(0,1fr);padding:2px 0;}#board-panel button.panel-signal{border-width:0 0 1px;border-radius:0;}
                        #board-panel button.panel-signal:hover{background:var(--vscode-list-hoverBackground);}#board-panel button.panel-signal.used{background:rgba(63,174,90,.14);}
                        .panel-name{overflow-wrap:anywhere;}.panel-warning{display:flex;gap:8px;align-items:center;margin:4px 0;padding:4px 8px;border-left:3px solid var(--vscode-editorWarning-foreground,#d7a800);}
                        #board-panel details>summary{cursor:pointer;color:var(--vscode-editorWarning-foreground,#d7a800);margin:6px 0;}.pin-key.hide{display:none;}
                        #board-panel .panel-bad{color:var(--vscode-errorForeground,#f66);}
                        #pad-port-picker {display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0;}
                        #pad-port-picker[hidden] {display:none;}
                        #pad-port-picker select,#pad-port-picker button,.constraint-cell {
                            border:1px solid var(--vscode-dropdown-border, transparent);border-radius:3px;padding:4px 7px;
                            background:var(--vscode-dropdown-background);color:var(--vscode-dropdown-foreground);font:inherit;
                        }
                        #pad-port-picker button,.constraint-cell {cursor:pointer;}
                        #pad-port-picker button:disabled {opacity:.55;cursor:default;}
                        #pad-port-picker select {max-width:100%;}
                        #auto-slot button{font:inherit;cursor:pointer;border:0;border-radius:2px;padding:5px 11px;background:var(--vscode-button-background);color:var(--vscode-button-foreground);}
                        #refresh-ports{font:inherit;cursor:pointer;background:transparent;color:var(--vscode-foreground);border:1px solid var(--vscode-panel-border,#555);border-radius:2px;padding:4px 9px;}
                        #refresh-ports[hidden],#show-templates[hidden],#board-fit[hidden],#ports-note[hidden],.panel-bar[hidden]{display:none;}
                        #ports-note{margin:4px 0;color:var(--vscode-descriptionForeground);}
                        #proposal-slot .panel-line{display:grid;grid-template-columns:auto minmax(60px,1fr) minmax(90px,1fr) minmax(0,1fr);gap:8px;align-items:center;padding:2px 0;}
                        #proposal-slot .panel-actions{display:flex;gap:6px;margin:6px 0;}#proposal-slot button{font:inherit;cursor:pointer;color:var(--vscode-foreground);background:transparent;border:1px solid var(--vscode-panel-border,#555);border-radius:4px;padding:3px 9px;}
                        #proposal-slot button.panel-main{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border-color:transparent;}
                        #proposal-slot h4{margin:8px 0 4px;}#proposal-slot small{color:var(--vscode-descriptionForeground);}
                        .cards-mode h1{width:100%;}#card-tools{display:flex;flex:1;justify-content:flex-end;align-items:center;gap:12px;flex-wrap:wrap;font-weight:400;}#card-tools[hidden],#auto-slot[hidden],#port-cards[hidden],#port-ask[hidden]{display:none;}
                        #port-search{font:inherit;width:190px;padding:5px 9px;border-radius:4px;border:1px solid var(--vscode-panel-border,#555);background:var(--vscode-dropdown-background);color:var(--vscode-dropdown-foreground);}
                        .card-progress{width:140px;height:6px;border-radius:3px;background:var(--vscode-panel-border,#333);overflow:hidden;}.card-progress i{display:block;height:100%;background:#3fae5a;}.card-progress[hidden]{display:none;}
                        #editor-container.cards-mode #pins-workspace{grid-template-columns:minmax(340px,460px) minmax(360px,1fr);}
                        .cards-mode #table-title-section,.cards-mode #table,.cards-mode .board-zoom,.cards-mode #board-popup h3,.cards-mode #board-selection-hint,.cards-mode .panel-chips,.cards-mode .panel-detail>small,.cards-mode .panel-detail .panel-signal{display:none!important;}
                        .cards-mode #board-popup-container.board-inline{position:sticky;top:8px;align-self:start;}.cards-mode .board-inline #board-popup{border:0;background:transparent;padding:0;}.cards-mode .board-inline #board-scroll{max-height:none;margin:0;overflow:hidden;}
                        .port-card{border:1px solid var(--vscode-panel-border,#333);border-radius:8px;padding:10px 14px;margin:0 0 10px;background:var(--vscode-sideBar-background);}.port-card[hidden]{display:none;}
                        .port-card.pending{border-color:var(--vscode-editorWarning-foreground,#d7a800);}.port-card.selected{border-color:#3fae5a;}
                        .port-card header{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;cursor:pointer;}.port-card header small,#port-ask small{color:var(--vscode-descriptionForeground);}
                        .port-row{display:grid;grid-template-columns:minmax(118px,.8fr) 14px minmax(0,1.3fr) 92px;gap:8px;align-items:center;padding:4px 6px;border-radius:4px;cursor:pointer;}.port-row[hidden]{display:none;}
                        .port-row.selected,.port-row.asked{background:var(--vscode-list-hoverBackground);}.port-row code{overflow-wrap:anywhere;font-size:12px;}.port-row.unknown code{font-style:italic;color:var(--vscode-descriptionForeground);}
                        .port-row .port-pin{max-width:none;}.port-arrow{color:var(--vscode-descriptionForeground);}.port-ok{color:#3fae5a;text-align:center;}.port-miss{color:var(--vscode-editorWarning-foreground,#d7a800);text-align:center;}
                        #port-cards button,#port-ask button{font:inherit;cursor:pointer;border-radius:4px;border:1px solid var(--vscode-panel-border,#555);background:transparent;color:var(--vscode-foreground);padding:4px 10px;}
                        #port-cards button.port-add{border:0;color:var(--vscode-descriptionForeground);padding:4px 0;}
                        #port-cards button.port-use,#port-ask button.ask-best{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border-color:transparent;}
                        #port-ask{text-align:left;margin:10px 0;padding:12px 14px;border:1px solid var(--vscode-editorWarning-foreground,#d7a800);border-radius:8px;background:var(--vscode-sideBar-background);}
                        #port-ask small{display:block;margin:4px 0 8px;}.ask-choices{display:flex;flex-wrap:wrap;gap:6px;}
                        @media(max-width:800px){#editor-container.cards-mode #pins-workspace{grid-template-columns:minmax(0,1fr);}.cards-mode #board-popup-container.board-inline{position:static;}}
                        #turn-board{font:inherit;cursor:pointer;background:transparent;color:var(--vscode-foreground);border:1px solid var(--vscode-panel-border,#555);border-radius:2px;padding:4px 9px;}#turn-board[hidden]{display:none;}
                        .cards-mode .board-inline #board-popup.standing{display:grid;grid-template-columns:auto minmax(260px,1fr);grid-template-rows:auto 1fr;column-gap:16px;align-items:start;}
                        .cards-mode #board-popup.standing #board-scroll{grid-column:1;grid-row:1/span 2;overflow:hidden;}.cards-mode #board-popup.standing #port-ask{grid-column:2;grid-row:1;margin-top:0;}.cards-mode #board-popup.standing #board-panel{grid-column:2;grid-row:2;text-align:left;}.cards-mode #board-popup.standing #pad-port-picker{grid-column:2;}
                        .port-pin{width:100%;max-width:240px;font:inherit;padding:4px 6px;border-radius:3px;background:var(--vscode-dropdown-background);color:var(--vscode-dropdown-foreground);border:1px solid var(--vscode-dropdown-border,transparent);}
                        #constraints-table tr.port-pending td:first-child{box-shadow:inset 3px 0 var(--vscode-editorWarning-foreground,#d7a800);}
                        #constraints-table tr.port-pending .port-pin{border-color:var(--vscode-editorWarning-foreground,#d7a800);}
                        #constraints-table tr.port-unknown td:first-child{color:var(--vscode-descriptionForeground);font-style:italic;}
                        .constraint-cell {border-color:transparent;background:transparent;text-align:start;overflow-wrap:anywhere;}
                        .constraint-cell:hover {background:var(--vscode-list-hoverBackground);}
                        #pin-options>summary {cursor:pointer;color:var(--vscode-descriptionForeground);}
                        .board-zoom{display:flex;gap:6px;align-items:center;flex-wrap:wrap;color:var(--vscode-descriptionForeground);font-size:var(--vscode-font-size,13px);}.board-zoom button,.board-zoom select{font:inherit;color:var(--vscode-dropdown-foreground,var(--vscode-foreground));background:var(--vscode-dropdown-background,var(--vscode-sideBar-background));border:1px solid var(--vscode-dropdown-border,var(--vscode-panel-border));border-radius:3px;padding:4px 7px;cursor:pointer;}.board-zoom button:focus-visible,.board-zoom select:focus-visible{outline:1px solid var(--vscode-focusBorder);}.board-zoom button[aria-pressed=true]{border-color:var(--vscode-focusBorder);}.pin-key{display:flex;flex-wrap:wrap;gap:14px;margin:10px 0 0;color:var(--vscode-descriptionForeground);font-size:12px;}.pin-key span{display:flex;align-items:center;gap:5px;}.pin-key i{width:8px;height:8px;border-radius:50%;background:#b64e42;display:inline-block;}.pin-key .selected i{background:#19865b;}
                    </style>
                </head>
                <body>
                    ${webviewTranslation(undefined, webview.asWebviewUri(Uri.joinPath(this._context.extensionUri, 'resources', 'hdl', 'i18n.js')).toString())}
                    <div id="editor-container">
                        <h1><vscode-button id="back-workbench" appearance="icon" aria-label="Volver al Workbench"><span class="codicon codicon-arrow-left"></span></vscode-button> Placa y pines
                        <vscode-dropdown id="board-select" position="below">
                            <vscode-option>Tang Nano 9K</vscode-option>
                            <vscode-option>Tang Nano 20K</vscode-option>
                            <vscode-option>Tang Nano 4K</vscode-option>
                            <vscode-option>Tang Nano 1K</vscode-option>
                            <vscode-option>Tang Nano</vscode-option>
                            <vscode-option>iCEBreaker</vscode-option>
                            <vscode-option>iCEStick</vscode-option>
                            <vscode-option>Orange Crab</vscode-option>
                            <vscode-option>UPduino 3.1</vscode-option>
                        </vscode-dropdown><span id="board-name" hidden></span>
                        </h1>
                        <div id="table-split">
                            <div id="table-side">
                                <section id="table-title-section">
                                    <h2>Restricciones</h2>
                                    <vscode-button id="show-templates" appearance="primary" aria-label="Añadir plantilla">
                                        Añadir plantilla <span slot="start" class="codicon codicon-plus"></span>
                                    </vscode-button>
                                    <vscode-button id="add-constraint" appearance="primary" aria-label="Añadir señal">
                                        Añadir señal <span slot="start" class="codicon codicon-plus"></span>
                                    </vscode-button>
                                </section>
                                <section id="table">
                                    <p class="hide" id="no-constraints-msg">Sin asignaciones en este archivo</p>
                                    <table id="constraints-table" aria-label="Asignaciones de pines" tabindex="0"></table>
                                </section>
                            </div>
                            <div id="panel-side">
                                <section id="edit-row">
                                  <details id="pin-options"><summary>Opciones avanzadas</summary>
                                    <h3 id="edit-panel-title">
                                        <span>Asignación seleccionada</span>
                                        <vscode-button id="remove-constraint" appearance="icon" aria-label="Remove Constraint">
                                            <span class="codicon codicon-trash"></span>
                                        </vscode-button>
                                    </h3>
                                    <p id="no-constraint">Selecciona una asignación para editarla</p>
                                    <section class="hide" id="edit-window">
                                        <section>
                                            <label>Señal</label>
                                            <vscode-text-field id="edit-port-name"></vscode-text-field>
                                            <vscode-link id="select-port" href="#">Elegir puerto del top</vscode-link>
                                        </section>
                                        <section>
                                            <label>Pin</label>
                                            <vscode-text-field id="edit-port-location"></vscode-text-field>
                                            <vscode-link id="select-pin" href="#">Seleccionar pin en la placa</vscode-link>
                                        </section>
                                        <section>
                                            <label>Resistencias:</label>
                                            <vscode-dropdown id="pull-select" position="below">
                                                <vscode-option>None</vscode-option>
                                                <vscode-option>Pull Up</vscode-option>
                                                <vscode-option>Pull Down</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                        <section>
                                            <label>Corriente:</label>
                                            <vscode-dropdown id="drive-select" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>4ma</vscode-option>
                                                <vscode-option>8ma</vscode-option>
                                                <vscode-option>12ma</vscode-option>
                                                <vscode-option>16ma</vscode-option>
                                                <vscode-option>24ma</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                        <section>
                                            <label>Frequency (MHz):</label>
                                            <vscode-text-field id="frequency"></vscode-text-field>
                                        </section>
                                        <section>
                                            <label>Slew Rate:</label>
                                            <vscode-dropdown id="slew-select" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>Slow</vscode-option>
                                                <vscode-option>Fast</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                        <section>
                                            <label>Termination:</label>
                                            <vscode-dropdown id="term-select" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>OFF</vscode-option>
                                                <vscode-option>50</vscode-option>
                                                <vscode-option>75</vscode-option>
                                                <vscode-option>100</vscode-option>
                                        </section>
                                        <section>  
                                            <label>Diff. Resistor:</label>
                                            <vscode-dropdown id="diff-resistor-select" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>OFF</vscode-option>
                                                <vscode-option>100</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                        <section>
                                            <label>IO Standard:</label>
                                            <vscode-dropdown id="standard-select" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>LVCMOS33</vscode-option>
                                                <vscode-option>LVCMOS25</vscode-option>
                                                <vscode-option>LVCMOS18</vscode-option>
                                                <vscode-option>LVCMOS15</vscode-option>
                                                <vscode-option>LVCMOS12</vscode-option>
                                                <vscode-option>SSTL25_I</vscode-option>
                                                <vscode-option>SSTL25_II</vscode-option>
                                                <vscode-option>SSTL33_I</vscode-option>
                                                <vscode-option>SSTL33_II</vscode-option>
                                                <vscode-option>SSTL18_I</vscode-option>
                                                <vscode-option>SSTL18_II</vscode-option>
                                                <vscode-option>SSTL15</vscode-option>
                                                <vscode-option>HSTL18_I</vscode-option>
                                                <vscode-option>HSTL18_II</vscode-option>
                                                <vscode-option>HSTL15_I</vscode-option>
                                                <vscode-option>PCI33</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                        <section>
                                            <label>IO Standard:</label>
                                            <vscode-dropdown id="standard-select-ecp5" position="below">
                                                <vscode-option>Unset</vscode-option>
                                                <vscode-option>LVCMOS25</vscode-option>
                                                <vscode-option>LVDS</vscode-option>
                                                <vscode-option>LVDS25E</vscode-option>
                                                <vscode-option>BLVDS25</vscode-option>
                                                <vscode-option>BLVDS25E</vscode-option>
                                                <vscode-option>LVPECL33</vscode-option>
                                                <vscode-option>LVPECL33E</vscode-option>
                                                <vscode-option>MLVDS</vscode-option>
                                                <vscode-option>MLVDS25E</vscode-option>
                                                <vscode-option>SLVS</vscode-option>
                                                <vscode-option>SUBLVDS</vscode-option>
                                                <vscode-option>HSUL12</vscode-option>
                                                <vscode-option>HSUL12D</vscode-option>
                                                <vscode-option>SSTL15_I</vscode-option>
                                                <vscode-option>SSTL15_II</vscode-option>
                                                <vscode-option>SSTL15D_I</vscode-option>
                                                <vscode-option>SSTL15D_II</vscode-option>
                                                <vscode-option>SSTL135_I</vscode-option>
                                                <vscode-option>SSTL135_II</vscode-option>
                                                <vscode-option>SSTL135D_I</vscode-option>
                                                <vscode-option>SSTL135D_II</vscode-option>
                                                <vscode-option>SSTL18_I</vscode-option>
                                                <vscode-option>SSTL18_II</vscode-option>
                                                <vscode-option>SSTL18D_I</vscode-option>
                                                <vscode-option>SSTL18D_II</vscode-option>
                                                <vscode-option>LVTTL33D</vscode-option>
                                                <vscode-option>LVTTL33</vscode-option>
                                                <vscode-option>LVCMOS33</vscode-option>
                                                <vscode-option>LVCMOS25</vscode-option>
                                                <vscode-option>LVCMOS18</vscode-option>
                                                <vscode-option>LVCMOS15</vscode-option>
                                                <vscode-option>LVCMOS12</vscode-option>
                                                <vscode-option>LVCMOS33D</vscode-option>
                                                <vscode-option>LVCMOS25D</vscode-option>
                                                <vscode-option>LVCMOS18D</vscode-option>
                                            </vscode-dropdown>
                                        </section>
                                    </section>
                                  </details>
                                </section>
                            </div>
                        </div>
                    </div>
                    <div class="hide" id="popup-container">
                        <div id="popup">
                            <h3>Plantillas de pines</h3>
                            <div id="template-options">
                                
                            </div>
                            <vscode-button id="add-constraint-templates">Añadir señales</vscode-button>
                            <vscode-button appearance="secondary" id="cancel-templates">Cerrar</vscode-button>
                        </div>
                    </div>
                    <div class="hide" id="board-popup-container">
                        <div id="board-popup">
                            <h3>Placa interactiva</h3><div class="board-zoom"><button id="board-fit" type="button" title="Ajustar al ancho disponible sin ampliar" aria-pressed="true">Ajustar</button><select id="board-scale" aria-label="Escala de la placa"><option value="fit">Ajustado</option><option value="0.5">50 %</option><option value="0.75">75 %</option><option value="1">100 % · 1:1</option><option value="1.5">150 %</option><option value="2">200 %</option></select></div><p id="board-selection-hint" role="status">Selecciona una asignación y después un pin de la placa.</p>
                            <div id="board-scroll"><div id="board-container">
                                <img class="board-pic hide" id="tangnano20k-board" src="${boardImageTangNano20K}" />
                                <img class="board-pic hide" id="tangnano9k-board" src="${boardImageTangNano9K}" />
                                <img class="board-pic hide" id="tangnano4k-board" src="${boardImageTangNano4K}" />
                                <img class="board-pic hide" id="tangnano1k-board" src="${boardImageTangNano1K}" />
                                <img class="board-pic hide" id="tangnano-board" src="${boardImageTangNano}" />
                                <img class="board-pic hide" id="icebreaker-board" src="${boardImageIceBreaker}" />
                                <img class="board-pic hide" id="icestick-board" src="${boardImageIcestick}" />
                                <img class="board-pic hide" id="orangecrab-board" src="${boardImageOrangeCrab}" />
                                <img class="board-pic hide" id="upduino31-board" src="${boardImageUPduino31}" />
                                <div id="pin-container"></div>
                            </div></div>
                            <div class="pin-key" aria-label="Estado de los pines"><span class="selected"><i aria-hidden="true"></i>Seleccionado</span><span><i aria-hidden="true"></i>Asignado a otra señal</span></div><vscode-button appearance="secondary" id="cancel-board">Cerrar</vscode-button>
                        </div>
                    </div>
                    <div class="hide" id="port-popup-container">
                        <div id="port-popup">
                            <h3>Seleccionar puerto</h3>
                            <div id="port-outer-container">
                                <vscode-progress-ring id="port-loading" class="hide"></vscode-progress-ring>
                                <div class="hide" id="port-container"></div>
                                <div class="hide" id="no-ports">No Ports found, check your top module is defined and has no errors</div>
                            </div>
                            <vscode-button appearance="primary" id="save-port-selection">Seleccionar puerto</vscode-button>
                            <vscode-button appearance="secondary" id="cancel-port">Cerrar</vscode-button>
                        </div>
                    </div>
                </body>
            </html>`;
    }
}

/**
 * Tracks all webviews.
 */
class WebviewCollection {

    private readonly _webviews = new Set<{
        readonly resource: string;
        readonly webviewPanel: WebviewPanel;
    }>();

    /**
     * Get all known webviews for a given uri.
     */
    public *get(uri: Uri): Iterable<WebviewPanel> {
        const key = uri.toString();
        for (const entry of this._webviews) {
            if (entry.resource === key) {
                yield entry.webviewPanel;
            }
        }
    }

    /**
     * Add a new webview to the collection.
     */
    public add(uri: Uri, webviewPanel: WebviewPanel) {
        const entry = { resource: uri.toString(), webviewPanel };
        this._webviews.add(entry);

        webviewPanel.onDidDispose(() => {
            this._webviews.delete(entry);
        });
    }
}

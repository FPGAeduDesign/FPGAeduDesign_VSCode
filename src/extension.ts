import { registerWelcome } from './welcome';
import { tr } from './i18n';
import * as vscode from 'vscode';
import { statSync } from 'fs';
import { ConstraintsEditor } from './panels/constraints-editor';
import { HdlWorkbench } from './hdl/workbench';
import { resolveToolchainBinPath } from './utils/toolchain-environment';
import { getSetting } from './utils/settings';

let selectedProject: { name: string; path: string } | undefined;

export function activate(context: vscode.ExtensionContext): void {
    new HdlWorkbench(context, project => {
        selectedProject = project ? { path: project.projectPath, name: project.name } : undefined;
    });
    const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
    status.text = '$(circuit-board) FPGAeduDesign';
    status.tooltip = tr('Abrir la bienvenida de FPGAeduDesign');
    status.command = 'fpgaedu.welcome';
    status.show();
    context.subscriptions.push(status);
    registerWelcome(context);
    context.subscriptions.push(ConstraintsEditor.register(context, toolchainBinPath, () => selectedProject, toolOverrides));
}

/** Configured tool directory, if it exists. Tools are otherwise looked up on PATH. */
async function toolchainBinPath(): Promise<string | undefined> {
    const bin = resolveToolchainBinPath(getSetting<string>('Toolchain.binPath', ''), getSetting<string>('OssCadSuite.path', ''));
    try { return bin && statSync(bin).isDirectory() ? bin : undefined; } catch { return undefined; }
}

async function toolOverrides(): Promise<Record<string, string>> {
    return {
        yosys: getSetting<string>('Build.overrideYosysPath', ''),
        ghdl: getSetting<string>('Build.overrideGhdlPath', ''),
        nextpnr: getSetting<string>('Build.overrideNextpnrPath', ''),
        openFPGALoader: getSetting<string>('Build.overrideOpenFpgaLoaderPath', ''),
        gowinPack: getSetting<string>('Build.overrideGowinPackPath', '')
    };
}

export function deactivate(): void { /* nothing to release */ }

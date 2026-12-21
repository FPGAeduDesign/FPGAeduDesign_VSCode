import { Uri } from 'vscode';

/** Webview tabs use file-backed icons, with native light/dark variants. */
export function editorIcon(extensionUri: Uri, name: string): { light: Uri; dark: Uri } {
    return {
        light: Uri.joinPath(extensionUri, 'resources', 'hdl', 'icons', name + '-light.svg'),
        dark: Uri.joinPath(extensionUri, 'resources', 'hdl', 'icons', name + '-dark.svg'),
    };
}

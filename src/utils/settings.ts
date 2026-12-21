import * as vscode from 'vscode';

/** Settings section: fpgaedudesign.Toolchain.binPath, fpgaedudesign.ui.internalTabs… */
export const SETTINGS_SECTION = 'fpgaedudesign';

export function getSetting<T>(key: string, fallback: T): T {
    return vscode.workspace.getConfiguration(SETTINGS_SECTION).get<T>(key, fallback);
}

export function updateSetting(key: string, value: unknown, target: vscode.ConfigurationTarget): Thenable<void> {
    return vscode.workspace.getConfiguration(SETTINGS_SECTION).update(key, value, target);
}

export function affectsSetting(event: vscode.ConfigurationChangeEvent, key: string): boolean {
    return event.affectsConfiguration(SETTINGS_SECTION + '.' + key);
}

/** True when a toolchain setting (anything but ui.*) changed. */
export function affectsToolSettings(event: vscode.ConfigurationChangeEvent): boolean {
    return ['OssCadSuite', 'Toolchain', 'Build'].some(group => event.affectsConfiguration(SETTINGS_SECTION + '.' + group));
}

import * as vscode from 'vscode';

/** Current settings section: fpgaedudesign.Toolchain.binPath, fpgaedudesign.ui.internalTabs… */
export const SETTINGS_SECTION = 'fpgaedudesign';

/** Every key this extension reads; each one also existed under a legacy section. */
export const SETTING_KEYS = [
    'OssCadSuite.path', 'Toolchain.binPath', 'Build.toolchain', 'Build.cloudApiKey',
    'Build.overrideYosysPath', 'Build.overrideGhdlPath', 'Build.overrideNextpnrPath', 'Build.overrideOpenFpgaLoaderPath',
    'Build.overrideGowinPackPath', 'Build.overrideIverilogPath', 'Build.overrideVvpPath', 'ui.internalTabs'
] as const;

/** Lushay Code kept build settings under lushay.*, and v0.14 kept the UI setting under fpgaedu.*. */
export function legacySection(key: string): string {
    return key.startsWith('ui.') ? 'fpgaedu' : 'lushay';
}

type Inspected = { globalValue?: unknown; workspaceValue?: unknown; workspaceFolderValue?: unknown } | undefined;

function explicitly(config: vscode.WorkspaceConfiguration, key: string): Inspected {
    if (typeof config.inspect !== 'function') {
        const value = config.get(key);
        return value === undefined ? undefined : { globalValue: value };
    }
    return config.inspect(key);
}

function isSet(inspected: Inspected): boolean {
    return !!inspected && [inspected.globalValue, inspected.workspaceValue, inspected.workspaceFolderValue].some(value => value !== undefined);
}

/**
 * Reads fpgaedudesign.<key>. When the user never set it, a value they set under the
 * legacy section is honoured, so existing installations keep working unchanged.
 */
export function getSetting<T>(key: string, fallback: T): T {
    const current = vscode.workspace.getConfiguration(SETTINGS_SECTION);
    if (isSet(explicitly(current, key))) { return current.get<T>(key, fallback); }
    const legacy = vscode.workspace.getConfiguration(legacySection(key));
    if (isSet(explicitly(legacy, key))) { return legacy.get<T>(key, fallback); }
    return current.get<T>(key, fallback);
}

export function updateSetting(key: string, value: unknown, target: vscode.ConfigurationTarget): Thenable<void> {
    return vscode.workspace.getConfiguration(SETTINGS_SECTION).update(key, value, target);
}

/** True when the change touches the key under the current or the legacy section. */
export function affectsSetting(event: vscode.ConfigurationChangeEvent, key: string): boolean {
    return event.affectsConfiguration(SETTINGS_SECTION + '.' + key) || event.affectsConfiguration(legacySection(key) + '.' + key);
}

/** True when a toolchain setting (anything but ui.*) changed. */
export function affectsToolSettings(event: vscode.ConfigurationChangeEvent): boolean {
    return SETTING_KEYS.some(key => !key.startsWith('ui.') && affectsSetting(event, key));
}

/** Legacy values that have no counterpart yet at the same scope. */
export function pendingLegacySettings(): { key: string; target: vscode.ConfigurationTarget; value: unknown }[] {
    const pending: { key: string; target: vscode.ConfigurationTarget; value: unknown }[] = [];
    const current = vscode.workspace.getConfiguration(SETTINGS_SECTION);
    for (const key of SETTING_KEYS) {
        const old = explicitly(vscode.workspace.getConfiguration(legacySection(key)), key);
        const now = explicitly(current, key);
        if (!old) { continue; }
        const scopes: [keyof NonNullable<Inspected>, vscode.ConfigurationTarget][] = [
            ['globalValue', vscode.ConfigurationTarget.Global],
            ['workspaceValue', vscode.ConfigurationTarget.Workspace]
        ];
        for (const [scope, target] of scopes) {
            if (old[scope] !== undefined && now?.[scope] === undefined) { pending.push({ key, target, value: old[scope] }); }
        }
    }
    return pending;
}

/** Copies legacy values into fpgaedudesign.*; the old entries stay so an older version still works. */
export async function migrateLegacySettings(): Promise<number> {
    const pending = pendingLegacySettings();
    for (const { key, target, value } of pending) { await updateSetting(key, value, target); }
    return pending.length;
}

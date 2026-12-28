import * as vscode from 'vscode';
import { language } from './i18n';

/** The themes the extension contributes (package.json). They are only applied when the user picks one. */
export const themes = [
    { id: 'dark', short: 'Dark', label: 'FPGAeduDesign Dark' },
    { id: 'dim', short: 'Dim', label: 'FPGAeduDesign Dim' },
    { id: 'light', short: 'Light', label: 'FPGAeduDesign Light' }
];

const workbench = () => vscode.workspace.getConfiguration('workbench');
const write = (label: string | undefined) => workbench().update('colorTheme', label, vscode.ConfigurationTarget.Global);

/** The theme written in the user settings; undefined when they never chose one. */
export function savedTheme(): string | undefined {
    return workbench().inspect<string>('colorTheme')?.globalValue;
}

/** Which card is marked: one of ours, or «keep» for the theme the user already had. */
export function currentTheme(previous: string | undefined): string {
    const now = savedTheme();
    return (now !== previous && themes.find(theme => theme.label === now)?.id) || 'keep';
}

export async function applyTheme(id: string, previous: string | undefined): Promise<void> {
    const theme = themes.find(item => item.id === id);
    if (theme) { await write(theme.label); } else if (id === 'keep' && savedTheme() !== previous) { await write(previous); }
}

/** Command: moving through the list previews each theme; Esc gives back the one that was there. */
export async function chooseTheme(): Promise<void> {
    const before = savedTheme(), es = language() === 'es';
    // The first entry is the theme they already have, so opening the list changes nothing.
    const keep = { label: es ? 'Mantener mi tema' : 'Keep my theme', value: before };
    const items = [keep, ...themes.map(theme => ({ label: theme.label, value: theme.label as string | undefined }))];
    const picker = vscode.window.createQuickPick<typeof keep>();
    picker.title = es ? 'FPGAeduDesign · Elegir tema' : 'FPGAeduDesign · Choose theme';
    picker.placeholder = es ? 'Recorre la lista para verlos; Esc deja el que tenías' : 'Move through the list to preview; Esc keeps yours';
    picker.items = items;
    picker.activeItems = [items.find(item => item.value === before && item !== keep) || keep];
    let accepted = false, shown = before, pending: Thenable<void> = Promise.resolve();
    const preview = (value: string | undefined) => {
        if (value === shown) { return; }
        shown = value;
        pending = pending.then(() => write(value));
    };
    picker.onDidChangeActive(active => { if (active[0]) { preview(active[0].value); } });
    picker.onDidAccept(() => { accepted = true; const chosen = picker.activeItems[0]; if (chosen) { preview(chosen.value); } picker.hide(); });
    await new Promise<void>(resolve => {
        picker.onDidHide(() => { if (!accepted) { preview(before); } picker.dispose(); resolve(); });
        picker.show();
    });
    await pending;
}

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { getSetting } from './utils/settings';

export type Language = 'es' | 'en';
const root = path.join(__dirname, '..', 'resources');
const { createTranslator } = require(path.join(root, 'hdl', 'i18n.js'));
let english: { dictionary: Record<string, string>; translate: (text: string) => string } | undefined;

function load() {
    if (!english) {
        const dictionary = JSON.parse(fs.readFileSync(path.join(root, 'i18n', 'en.json'), 'utf8'));
        english = { dictionary, translate: createTranslator(dictionary) };
    }
    return english;
}

/** The language chosen by the user; until then, the one VS Code is shown in. */
export function language(): Language {
    let chosen = '';
    try { chosen = getSetting<string>('language', ''); } catch { /* no configuration (tests) */ }
    if (chosen === 'es' || chosen === 'en') { return chosen; }
    const display = (vscode as any).env?.language;
    return !display || /^es/i.test(display) ? 'es' : 'en';
}

/** Translate a text written in Spanish into the chosen language. */
export function tr<T>(text: T): T {
    return typeof text === 'string' && language() === 'en' ? load().translate(text) as unknown as T : text;
}

/** The Output channel is always in English, whatever the interface language. Text after the first line is tool output. */
export function toEnglish(text: string): string {
    const end = text.indexOf('\n'), line = end < 0 ? text : text.slice(0, end);
    const prefix = /^(?:\w*Error: )?/.exec(line)![0];
    return prefix + load().translate(line.slice(prefix.length)) + (end < 0 ? '' : text.slice(end));
}

/** Scripts that translate a webview page; empty in Spanish. */
export function webviewTranslation(nonce: string | undefined, scriptUri: string): string {
    if (language() !== 'en') { return ''; }
    const attribute = nonce ? ` nonce="${nonce}"` : '';
    const dictionary = JSON.stringify(load().dictionary).replace(/</g, '\\u003c');
    return `<script${attribute} src="${scriptUri}"></script><script${attribute}>FpgaeduI18n.start(${dictionary});</script>`;
}

const translatedOptions = (options: any): any => {
    if (!options) { return options; }
    const result = { ...options };
    for (const key of ['title', 'prompt', 'placeHolder', 'detail', 'openLabel', 'saveLabel']) { if (result[key]) { result[key] = tr(result[key]); } }
    if (result.filters) { result.filters = Object.fromEntries(Object.entries(result.filters).map(([name, value]) => [tr(name), value])); }
    const validate = result.validateInput;
    if (validate) { result.validateInput = (value: string) => { const answer = validate(value); return typeof (answer as any)?.then === 'function' ? (answer as any).then(tr) : tr(answer); }; }
    return result;
};

/** A message with buttons: they are shown translated and the caller gets back the one it wrote. */
async function message(kind: 'showInformationMessage' | 'showWarningMessage' | 'showErrorMessage', text: string, rest: any[]): Promise<any> {
    const show = (vscode.window as any)[kind].bind(vscode.window);
    if (language() !== 'en') { return show(text, ...rest); }
    const options = typeof rest[0] === 'object' ? [translatedOptions(rest[0])] : [];
    const buttons: string[] = rest.slice(options.length);
    const shown = buttons.map(button => tr(button));
    const answer = await show(tr(text), ...options, ...shown);
    const index = shown.indexOf(answer);
    return index < 0 ? answer : buttons[index];
}

/** vscode.window dialogs in the chosen language. Picked items are the caller's own objects. */
type Dialogs = Pick<typeof vscode.window, 'showInformationMessage' | 'showWarningMessage' | 'showErrorMessage' | 'showQuickPick' | 'showInputBox' | 'showOpenDialog' | 'showSaveDialog'>;
const dialogs = {
    showInformationMessage: (text: string, ...rest: any[]): Promise<any> => message('showInformationMessage', text, rest),
    showWarningMessage: (text: string, ...rest: any[]): Promise<any> => message('showWarningMessage', text, rest),
    showErrorMessage: (text: string, ...rest: any[]): Promise<any> => message('showErrorMessage', text, rest),
    async showQuickPick(items: any, options?: any): Promise<any> {
        if (language() !== 'en') { return vscode.window.showQuickPick(items, options); }
        const originals: any[] = await items;
        const shown = originals.map(item => typeof item === 'string' ? tr(item) : { ...item, label: tr(item.label), description: tr(item.description), detail: tr(item.detail) });
        const answer: any = await vscode.window.showQuickPick(shown as any[], translatedOptions(options));
        const back = (value: any) => originals[shown.indexOf(value)] ?? value;
        return Array.isArray(answer) ? answer.map(back) : answer === undefined ? undefined : back(answer);
    },
    showInputBox: (options?: vscode.InputBoxOptions) => vscode.window.showInputBox(language() === 'en' ? translatedOptions(options) : options),
    showOpenDialog: (options?: vscode.OpenDialogOptions) => vscode.window.showOpenDialog(language() === 'en' ? translatedOptions(options) : options),
    showSaveDialog: (options?: vscode.SaveDialogOptions) => vscode.window.showSaveDialog(language() === 'en' ? translatedOptions(options) : options)
};
export const ui = dialogs as unknown as Dialogs;

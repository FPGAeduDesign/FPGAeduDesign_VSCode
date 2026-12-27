/** The flow in the status bar: one button per step, from the sources to the board. */
import * as vscode from 'vscode';
import { tr } from '../i18n';
import { duration, Flow, FlowStep, shortLabels, stepLabels } from './flow';

export class FlowStatus implements vscode.Disposable {
    private items: vscode.StatusBarItem[] = [];

    /** Before the first run only a small "Flujo" button is shown, so the bar is not filled for nothing. */
    public render(flow: Flow, hasProject: boolean): void {
        if (typeof vscode.window.createStatusBarItem !== 'function') { return; }
        const ran = flow.steps.some(step => step.state !== 'pending');
        const steps: (FlowStep | undefined)[] = !hasProject ? [] : ran ? flow.steps : [undefined];
        for (let index = 0; index < Math.max(steps.length, this.items.length); index++) {
            if (index >= steps.length) { this.items[index].hide(); continue; }
            // Consecutive priorities keep the steps together and in order.
            const item = this.items[index] ??= vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 38 - index / 10);
            this.paint(item, flow, steps[index]);
            item.show();
        }
    }

    private paint(item: vscode.StatusBarItem, flow: Flow, step?: FlowStep): void {
        const menu = { command: 'fpgaedu.hdl.flowMenu', title: '' };
        item.color = undefined; item.backgroundColor = undefined;
        if (!step) {
            item.text = '$(circuit-board) ' + tr('Flujo');
            item.tooltip = tr('Generar el bitstream o programar la FPGA');
            item.command = menu;
            return;
        }
        const state = step.stale ? 'stale' : step.state;
        const icon = { pending: 'circle-large-outline', running: 'sync~spin', done: 'pass-filled', failed: 'error', cancelled: 'circle-slash', stale: 'history' }[state];
        item.text = `$(${icon}) ${tr(shortLabels[step.id])}` + (step.percent === undefined ? '' : ' ' + step.percent + ' %');
        if (state === 'done') { item.color = new vscode.ThemeColor('testing.iconPassed'); }
        if (state === 'failed') { item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground'); }
        const ms = flow.elapsed(step);
        const detail = [
            step.state === 'failed' ? tr('falló') : step.state === 'cancelled' ? tr('cancelado') : '',
            step.result ? tr(step.result) : '',
            ms === undefined ? '' : duration(ms),
            step.stale ? tr('desactualizado') : ''
        ].filter(Boolean).join(' · ');
        // The last step is also where SRAM or Flash is chosen; the others open their output.
        const program = step.id === 'program';
        const hint = program ? tr('Clic para programar en SRAM o Flash') : step.log ? tr('Clic para ver la salida') : '';
        item.tooltip = [tr(stepLabels[step.id]), detail, hint].filter(Boolean).join('\n');
        item.command = program ? { ...menu, arguments: [step.log] }
            : step.log ? { command: 'fpgaedu.hdl.flowLog', title: '', arguments: [step.log] } : menu;
    }

    public dispose(): void { for (const item of this.items) { item.dispose(); } this.items = []; }
}

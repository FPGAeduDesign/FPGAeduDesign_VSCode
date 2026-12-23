import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import * as vscode from 'vscode';
import { Language, language } from './i18n';
import { getSetting, updateSetting, affectsSetting } from './utils/settings';

const links: Record<string, string> = {
    youtube: 'https://www.youtube.com/@FPGAeduDesign',
    tiktok: 'https://www.tiktok.com/@FPGAeduDesign',
    instagram: 'https://www.instagram.com/fpgaedudesign',
    facebook: 'https://www.facebook.com/FPGAeduDesign/',
    linkedin: 'https://www.linkedin.com/in/rsgb24/',
    github: 'https://github.com/FPGAeduDesign',
    whatsapp: 'https://chat.whatsapp.com/IIigqKF1jvv48SNSFCM1Sm',
    telegram: 'https://t.me/FPGAeduDesign',
    web: 'https://www.fpgaedudesign.com',
    paypal: 'https://paypal.me/fpgaedudesign',
    star: 'https://github.com/FPGAeduDesign/FPGAeduDesign_VSCode',
    issues: 'https://github.com/FPGAeduDesign/FPGAeduDesign_VSCode/issues'
};
/** Video showing how to use the extension. The button appears once there is an address here. */
const tutorial = '';
/** Buttons of the page that run a command of the extension. */
const actions: Record<string, string> = {
    install: 'fpgaedu.hdl.installTools', verify: 'fpgaedu.hdl.verifyTools', create: 'fpgaedu.hdl.createProject', panel: 'fpgaedu.projects.focus'
};

const texts: Record<Language, Record<string, string>> = {
    es: {
        title: 'Bienvenida', subtitle: 'Diseña, simula y programa tu FPGA desde VS Code.',
        start: 'Tu primer circuito en 4 pasos',
        install: 'Instala las herramientas', installText: 'Yosys, GHDL, nextpnr y openFPGALoader, entre otras.', installButton: 'Instalar',
        verify: 'Comprueba que todo responde', verifyText: 'Te dice qué falta y dónde está cada una.', verifyButton: 'Verificar',
        create: 'Crea tu primer proyecto', createText: 'Barrido de LEDs con FSM para Tang Nano 9K.', createButton: 'Crear ejemplo',
        panel: 'Simula, genera y programa', panelText: 'Desde la barra lateral de FPGAeduDesign.', panelButton: 'Abrir panel',
        tutorial: 'Ver el tutorial en YouTube',
        community: 'Comunidad', whatsapp: 'Comunidad de WhatsApp', telegram: 'Telegram', chat: 'Dudas y soporte', issues: 'Reportar un error',
        support: 'Apoya el proyecto', supportText: 'La extensión es libre y completa. Si te sirve, ayúdanos a que siga creciendo.',
        free: 'Gratis', freeText: 'Deja una estrella y compártela con tu clase.', star: 'Dar una estrella',
        coffee: 'Invítame un café', coffeeText: 'Yape (Perú) o PayPal, el monto que quieras.', donate: 'Ver cómo donar',
        work: 'Talleres y empresas', workText: 'Cursos de FPGA y auspicios.', web: 'Contactar',
        scan: 'Escanea con Yape (Perú)', paypal: 'Donar con PayPal', close: 'Cerrar', thanks: '¡Gracias por apoyar el proyecto!',
        credit: 'FPGAeduDesign HDL Workbench parte del proyecto de código abierto Lushay Code.'
    },
    en: {
        title: 'Welcome', subtitle: 'Design, simulate and program your FPGA from VS Code.',
        start: 'Your first circuit in 4 steps',
        install: 'Install the tools', installText: 'Yosys, GHDL, nextpnr and openFPGALoader, among others.', installButton: 'Install',
        verify: 'Check that everything responds', verifyText: 'It tells you what is missing and where each one is.', verifyButton: 'Check',
        create: 'Create your first project', createText: 'LED sweep with an FSM for Tang Nano 9K.', createButton: 'Create example',
        panel: 'Simulate, generate and program', panelText: 'From the FPGAeduDesign side bar.', panelButton: 'Open panel',
        tutorial: 'Watch the tutorial on YouTube',
        community: 'Community', whatsapp: 'WhatsApp community', telegram: 'Telegram', chat: 'Questions and support', issues: 'Report a bug',
        support: 'Support the project', supportText: 'The extension is free, open source and complete. If it helps you, help it keep growing.',
        free: 'Free', freeText: 'Star it and share it with your class.', star: 'Give a star',
        coffee: 'Buy me a coffee', coffeeText: 'Yape (Peru) or PayPal, any amount.', donate: 'How to donate',
        work: 'Workshops and companies', workText: 'FPGA courses and sponsorships.', web: 'Contact',
        scan: 'Scan with Yape (Peru)', paypal: 'Donate with PayPal', close: 'Close', thanks: 'Thank you for supporting the project!',
        credit: 'FPGAeduDesign HDL Workbench is based on the open source Lushay Code project.'
    }
};

let panel: vscode.WebviewPanel | undefined;

export function welcomeHtml(lang: Language, extensionPath: string, nonce: string, logo: string, askLanguage = false): string {
    const t = texts[lang], folder = path.join(extensionPath, 'resources', 'welcome');
    const icon = (name: string) => name === 'linkedin'
        ? '<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="3"/><text x="12" y="17" text-anchor="middle" font-size="13" font-weight="700">in</text></svg>'
        : fs.readFileSync(path.join(folder, name + '.svg'), 'utf8').replace(/<title>[^<]*<\/title>/, '');
    const link = (id: string, label: string) => `<button data-link="${id}">${label}</button>`;
    const step = (id: string, number: number) => `<div class="step"><em>${number}</em><div><b>${t[id]}</b><span>${t[id + 'Text']}</span></div><button${number === 1 ? ' class="main"' : ''} data-action="${id}">${t[id + 'Button']}</button></div>`;
    const chat = (id: string) => `<button class="tile ${id}" data-link="${id}">${icon(id)}<div><b>${t[id]}</b><span>${t.chat}</span></div></button>`;
    const round = ([id, label]: [string, string]) => `<button class="round ${id}" data-link="${id}" title="${label}" aria-label="${label}">${icon(id)}</button>`;
    const socials: [string, string][] = [['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn · Roly S. Gutierrez Benito'], ['github', 'GitHub']];
    const choice = (value: Language, label: string) => `<button data-language="${value}"${lang === value ? ' class="main"' : ''}>${label}</button>`;
    const head = `<!doctype html><html lang="${lang}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: vscode-resource: https://*.vscode-cdn.net; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);max-width:760px;margin:0 auto;padding:24px}
header{display:flex;gap:16px;align-items:center}header img{width:64px;height:64px}header div{flex:1}h1{margin:0;font-size:24px}p{opacity:.85}
section{margin-top:20px;padding:16px;border:1px solid var(--vscode-widget-border,#8884);border-radius:8px}h2{margin:0 0 12px;font-size:15px}
.row{display:flex;flex-wrap:wrap;gap:8px}button{display:flex;gap:8px;align-items:center;cursor:pointer;padding:8px 14px;border-radius:6px;border:1px solid var(--vscode-widget-border,#8886);background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}
button.main{background:var(--vscode-button-background);color:var(--vscode-button-foreground)}svg{width:18px;height:18px;fill:currentColor}
.step{display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--vscode-widget-border,#8884)}.step em{width:26px;height:26px;border-radius:50%;background:#7ee08a;color:#111;font-style:normal;font-weight:700;display:flex;align-items:center;justify-content:center;flex:none}
.step div,.tile div{flex:1;display:flex;flex-direction:column;gap:2px;text-align:left}.step span,.tile span{opacity:.7;font-size:12px}.step button{min-width:120px;justify-content:center}
.chats{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.tile{background:none;color:var(--vscode-foreground)}.tile svg{width:28px;height:28px;flex:none}.tile.whatsapp{border-color:#25d366}.tile.telegram{border-color:#26a5e4}
.center{justify-content:center;margin-top:12px}.socials{gap:14px}.round{width:44px;height:44px;padding:0;border-radius:50%;justify-content:center}.round svg{width:22px;height:22px}.round:hover,.tile:hover{filter:brightness(1.3)}
.youtube svg{fill:#ff0000}.instagram svg{fill:#e4405f}.facebook svg{fill:#0866ff}.linkedin rect{fill:#0a66c2}.linkedin text{fill:#fff}.whatsapp svg{fill:#25d366}.telegram svg{fill:#26a5e4}
/* TikTok and GitHub are black or white by brand: they follow the text colour of the theme. */
.tiktok svg,.github svg{fill:var(--vscode-foreground)}
section p{margin-top:0}.tiers{display:flex;flex-wrap:wrap;gap:10px}.card{flex:1;min-width:170px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:14px;border:1px solid var(--vscode-widget-border,#8884);border-radius:8px}.card button{margin-top:auto}.ico{font-size:28px}
dialog{background:var(--vscode-editor-background);color:var(--vscode-foreground);border:1px solid var(--vscode-widget-border,#8886);border-radius:10px;padding:20px 28px;max-width:320px;text-align:center}dialog::backdrop{background:#000a}
dialog[open]{display:flex;flex-direction:column;align-items:center;gap:10px}dialog h2{margin:0}dialog img{width:220px;border-radius:8px;background:#fff}button.paypal{background:#0070ba;color:#fff}
footer{margin-top:20px;font-size:11px;opacity:.6}
.first{display:flex;flex-direction:column;align-items:center;gap:16px;margin-top:12vh;text-align:center}.first img{width:96px;height:96px}.first button{font-size:15px;padding:12px 28px}
</style></head><body>`;
    const tail = `<script nonce="${nonce}">const api=acquireVsCodeApi();document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.open)document.getElementById(d.open).showModal();else if(d.close)document.getElementById(d.close).close();else api.postMessage({...d})});</script>
</body></html>`;
    // First run: only the language question; a menu opened during start-up gets closed by VS Code.
    if (askLanguage) {
        return `${head}<div class="first"><img src="${logo}" alt="FPGAeduDesign"><h1>FPGAeduDesign</h1><p>Elige tu idioma · Choose your language</p><div class="row">${choice('es', 'Español')}${choice('en', 'English')}</div></div>${tail}`;
    }
    return `${head}
<header><img src="${logo}" alt="FPGAeduDesign"><div><h1>FPGAeduDesign</h1><p>${t.subtitle}</p></div>
<div class="row">${choice('es', 'Español')}${choice('en', 'English')}</div></header>
<section><h2>${t.start}</h2>${['install', 'verify', 'create', 'panel'].map((id, i) => step(id, i + 1)).join('')}
${tutorial ? `<div class="row center"><button data-link="tutorial">▶ ${t.tutorial}</button></div>` : ''}</section>
<section><h2>${t.community}</h2><div class="chats">${chat('whatsapp')}${chat('telegram')}</div>
<div class="row center socials">${socials.map(round).join('')}</div><div class="row center">${link('issues', t.issues)}</div></section>
<section><h2>${t.support}</h2><p>${t.supportText}</p><div class="tiers">
<div class="card"><span class="ico">★</span><b>${t.free}</b><span>${t.freeText}</span>${link('star', t.star)}</div>
<div class="card"><span class="ico">☕</span><b>${t.coffee}</b><span>${t.coffeeText}</span><button class="main" data-open="donate">${t.donate}</button></div>
<div class="card"><span class="ico">🎓</span><b>${t.work}</b><span>${t.workText}</span>${link('web', t.web)}</div>
</div></section>
<dialog id="donate"><h2>${t.coffee} ☕</h2><img src="${logo.replace(/logo\.png$/, 'yape-qr.png')}" alt="Yape QR"><b>${t.scan}</b><span>Roly Sandro Gutierrez Benito</span>
<button class="paypal" data-link="paypal">${t.paypal}</button><span>${t.thanks}</span><button data-close="donate">${t.close}</button></dialog>
<footer>${t.credit}</footer>
${tail}`;
}

function render(context: vscode.ExtensionContext): void {
    if (!panel) { return; }
    const lang = language();
    panel.title = 'FPGAeduDesign · ' + texts[lang].title;
    const logo = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'resources', 'welcome', 'logo.png')).toString();
    panel.webview.html = welcomeHtml(lang, context.extensionUri.fsPath, randomBytes(18).toString('base64'), logo, !getSetting<string>('language', ''));
}

export function showWelcome(context: vscode.ExtensionContext): void {
    if (panel) { panel.reveal(); return; }
    panel = vscode.window.createWebviewPanel('fpgaedu.welcome', 'FPGAeduDesign', vscode.ViewColumn.One,
        { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'resources', 'welcome')] });
    panel.onDidDispose(() => { panel = undefined; });
    panel.webview.onDidReceiveMessage(async message => {
        const address = message?.link === 'tutorial' ? tutorial : links[message?.link];
        if (address) { await vscode.env.openExternal(vscode.Uri.parse(address)); }
        else if (actions[message?.action]) { await vscode.commands.executeCommand(actions[message.action]); }
        else if (message?.language === 'es' || message?.language === 'en') { await updateSetting('language', message.language, vscode.ConfigurationTarget.Global); }
    });
    render(context);
}

export async function chooseLanguage(): Promise<void> {
    const choice = await vscode.window.showQuickPick([{ label: 'Español', value: 'es' }, { label: 'English', value: 'en' }],
        { title: 'FPGAeduDesign · Idioma / Language', placeHolder: 'Elige el idioma · Choose your language', ignoreFocusOut: true });
    if (choice) { await updateSetting('language', choice.value, vscode.ConfigurationTarget.Global); }
}

/** Language and welcome commands; both appear once, the first time the extension runs. */
export function registerWelcome(context: vscode.ExtensionContext): void {
    // The language the window was loaded with: only a different one needs a reload.
    const loaded = language();
    context.subscriptions.push(
        vscode.commands.registerCommand('fpgaedu.welcome', () => showWelcome(context)),
        vscode.commands.registerCommand('fpgaedu.language', chooseLanguage),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (!affectsSetting(event, 'language')) { return; }
            render(context);
            if (language() === loaded) { return; }
            const [text, button] = language() === 'en'
                ? ['Reload the window to apply the language to the panels and the side bar.', 'Reload window']
                : ['Recarga la ventana para aplicar el idioma a los paneles y la barra lateral.', 'Recargar ventana'];
            void vscode.window.showInformationMessage(text, button).then(answer => { if (answer) { void vscode.commands.executeCommand('workbench.action.reloadWindow'); } });
        })
    );
    if (context.extensionMode === vscode.ExtensionMode.Test || context.globalState.get('fpgaedu.welcomed')) { return; }
    void (async () => {
        await context.globalState.update('fpgaedu.welcomed', true);
        showWelcome(context);
    })();
}

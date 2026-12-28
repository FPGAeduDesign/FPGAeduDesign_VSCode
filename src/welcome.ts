import * as fs from 'fs';
import * as os from 'os';
import { execFileSync } from 'child_process';
import * as path from 'path';
import { randomBytes } from 'crypto';
import * as vscode from 'vscode';
import { cuscoScene, cuscoStyle } from './cusco';
import { Language, language } from './i18n';
import { getSetting, updateSetting, affectsSetting } from './utils/settings';
import { applyTheme, chooseTheme, currentTheme, savedTheme, themes } from './themes';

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
        title: 'Bienvenida', meaning: 'FPGA Educación &amp; Diseño', subtitle: 'Diseña, simula y programa tu FPGA desde VS Code.',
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
        madeIn: 'Hecho en <b>Cusco - Perú</b> para el mundo',
        credit: 'FPGAeduDesign HDL Workbench parte del proyecto de código abierto Lushay Code.'
    },
    en: {
        title: 'Welcome', meaning: 'FPGA Education &amp; Design', subtitle: 'Design, simulate and program your FPGA from VS Code.',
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
        madeIn: 'Made in <b>Cusco - Peru</b> for the world',
        credit: 'FPGAeduDesign HDL Workbench is based on the open source Lushay Code project.'
    }
};

let panel: vscode.WebviewPanel | undefined;
/** First run, between the language question and the page: ask the name, then greet with the simulation. */
let intro: '' | 'name' | 'theme' | 'hello' = '';
/** The theme the user had before the first run, to give it back with «Mantener mi tema». */
let previousTheme: string | undefined;

/** «ask» the language; in it, ask the «name», offer a «theme» and say «hello»; then the welcome «page». */
export type Screen = 'ask' | 'name' | 'theme' | 'hello' | 'page';

/** First name from Git or from the computer account, to say hello. It never leaves the machine. */
export function friendlyName(gitName: string, account: string): string {
    const first = (gitName.trim() || account.trim()).split(/[\s._\\]+/)[0] || '';
    if (first.length < 2 || /^(user|usuario|admin|administrador|administrator|root|pc|owner|estudiante|student|alumno|lab)\d*$/i.test(first)) { return ''; }
    return first.charAt(0).toUpperCase() + first.slice(1);
}

function userName(): string {
    let git = '', account = '';
    try { git = execFileSync('git', ['config', '--global', 'user.name'], { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* no git */ }
    try { account = os.userInfo().username; } catch { /* no account name */ }
    return friendlyName(git, account);
}

export function welcomeHtml(lang: Language, extensionPath: string, nonce: string, logo: string, screen: Screen = 'page', name = '', theme = ''): string {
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
footer{margin-top:20px;font-size:11px;opacity:.6;text-align:center}
.origin{margin-top:28px;text-align:center;font-size:13px}.origin p{margin:8px 0 0}
${cuscoStyle}
.first{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:2vh;text-align:center}.first img{width:72px;height:72px}.first h1,.first p{margin-top:0;margin-bottom:0}.first button{font-size:15px;padding:12px 28px}.meaning{margin:2px 0;color:#4fb862;letter-spacing:2px;font-size:12px;text-transform:uppercase}.brand{font-size:22px;font-weight:700;text-align:center}
.first small{display:block;font-size:.65em;font-weight:400;opacity:.6}.then{margin-top:18px;animation:motto .9s .3s both}
.first input{font:inherit;font-size:18px;text-align:center;width:min(300px,80vw);padding:10px;border-radius:8px;color:var(--vscode-input-foreground);background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,#8886)}.first input:focus{outline:1px solid #7ee08a}
.first .begin{margin-top:14px;gap:14px;padding:6px 6px 6px 26px;border-radius:999px;border-color:transparent;font-weight:600;animation:motto 1s 1.5s both;transition:box-shadow .25s,filter .25s}
.begin i{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:#7ee08a;color:#10240f}
.begin svg{fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;animation:nudge 1.6s ease-in-out infinite}@keyframes nudge{50%{transform:translateX(3px)}}
.begin:hover{filter:brightness(1.1);box-shadow:0 3px 12px #0005}.begin:focus-visible{outline:1px solid #7ee08a;outline-offset:3px}@media (prefers-reduced-motion:reduce){.begin svg{animation:none}}
.themes{justify-content:center;gap:12px;margin-top:10px}.first .theme{flex-direction:column;gap:8px;padding:10px;width:132px;font-size:13px;border:2px solid var(--vscode-widget-border,#8886);background:none;color:var(--vscode-foreground)}
.first .theme[aria-pressed="true"]{border-color:#4fb862}.swatch{display:flex;flex-direction:column;justify-content:center;gap:5px;width:108px;height:64px;padding:0 12px;box-sizing:border-box;border-radius:5px;border:1px solid #8886}.swatch i{height:5px;border-radius:3px}
.dark{background:#0e1120}.dim{background:#22263a}.light{background:#fff}.keep{background:var(--vscode-editor-background)}.keep i{background:var(--vscode-editor-foreground);opacity:.5}
.dark i:nth-child(1),.dim i:nth-child(1){background:#4ade80}.dark i:nth-child(2),.dim i:nth-child(2){background:#8b8ef8}.dark i:nth-child(3),.dim i:nth-child(3){background:#fbbf24}.light i:nth-child(1){background:#15803d}.light i:nth-child(2){background:#4f46e5}.light i:nth-child(3){background:#a16207}
.swatch i:nth-child(2){width:65%}.swatch i:nth-child(3){width:80%}
</style></head><body>`;
    const tail = `<script nonce="${nonce}">const api=acquireVsCodeApi();document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='name')document.querySelector('[data-save]').click()});document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.open)document.getElementById(d.open).showModal();else if(d.close)document.getElementById(d.close).close();else if(d.save)api.postMessage({name:document.getElementById('name').value});else api.postMessage({...d})});</script>
</body></html>`;
    // First run: the language question, then the greeting; a menu opened during start-up gets closed by VS Code.
    const who = name.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const mark = `<img src="${logo}" alt="FPGAeduDesign">`;
    const next = (label: string, data: string) => `<button class="main begin" ${data}><span>${label}</span><i><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i></button>`;
    if (screen === 'ask') {
        // Spanish first and highlighted: most of the students are in Latin America.
        return `${head}<div class="first">${mark}<div class="brand">FPGAeduDesign<small>${texts.es.meaning} · ${texts.en.meaning}</small></div><div class="row then"><button class="main" data-language="es">Español</button><button data-language="en">English</button></div></div>${tail}`;
    }
    if (screen === 'name') {
        const es = lang === 'es';
        return `${head}<div class="first">${mark}<h1>${es ? '¿Cómo te llamas?' : 'What is your name?'}</h1><input id="name" maxlength="40" value="${who}" placeholder="${es ? 'Tu nombre (opcional)' : 'Your name (optional)'}" aria-label="${es ? 'Tu nombre' : 'Your name'}" autofocus><p><small>${es ? 'Solo se guarda en tu equipo.' : 'It is only saved on your computer.'}</small></p>${next(es ? 'Continuar' : 'Continue', 'data-save="name"')}</div>${tail}`;
    }
    if (screen === 'theme') {
        const es = lang === 'es';
        const card = (id: string, label: string, kind: string) => `<button class="theme" data-theme="${id}" aria-pressed="${theme === id}"><span class="swatch ${kind}"><i></i><i></i><i></i></span>${label}</button>`;
        return `${head}<div class="first">${mark}<h1>${es ? 'Elige cómo se ve' : 'Choose how it looks'}</h1><p><small>${es ? 'Son opcionales. Puedes cambiarlo cuando quieras.' : 'They are optional. You can change it any time.'}</small></p><div class="row themes">${card('keep', es ? 'Mantener mi tema' : 'Keep my theme', 'keep')}${themes.map(x => card(x.id, x.short, x.id)).join('')}</div>${next(es ? 'Continuar' : 'Continue', 'data-start="hello"')}</div>${tail}`;
    }
    if (screen === 'hello') {
        const hi = lang === 'es' ? `¡Hola${who ? ', ' + who : ''}! Bienvenido a FPGAeduDesign` : `Hi${who ? ', ' + who : ''}! Welcome to FPGAeduDesign`;
        return `${head}<div class="first">${mark}<h1>${hi}</h1><p class="meaning">${t.meaning}</p>${cuscoScene(lang)}<p class="motto">${t.madeIn}</p>${next(lang === 'es' ? 'Empezar' : 'Get started', 'data-start="page"')}</div>${tail}`;
    }
    return `${head}
<header><img src="${logo}" alt="FPGAeduDesign"><div><h1>FPGAeduDesign</h1><p class="meaning">${t.meaning}</p><p>${t.subtitle}</p></div>
<div class="row">${choice('es', 'Español')}${choice('en', 'English')}<button data-themes="pick">${lang === 'es' ? 'Tema' : 'Theme'}</button></div></header>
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
<div class="origin"><span class="flag"><i></i><i></i><i></i></span><p>${t.madeIn}</p></div>
<footer>${t.credit}</footer>
${tail}`;
}

function render(context: vscode.ExtensionContext): void {
    if (!panel) { return; }
    const lang = language();
    panel.title = 'FPGAeduDesign · ' + texts[lang].title;
    const logo = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'resources', 'welcome', 'logo.png')).toString();
    panel.webview.html = welcomeHtml(lang, context.extensionUri.fsPath, randomBytes(18).toString('base64'), logo,
        !getSetting<string>('language', '') ? 'ask' : intro || 'page', context.globalState.get<string>('fpgaedu.name') ?? userName(), currentTheme(previousTheme));
}

export function showWelcome(context: vscode.ExtensionContext, onStart?: () => void): void {
    if (panel) { panel.reveal(); return; }
    panel = vscode.window.createWebviewPanel('fpgaedu.welcome', 'FPGAeduDesign', vscode.ViewColumn.One,
        { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'resources', 'welcome')] });
    panel.onDidDispose(() => { panel = undefined; intro = ''; previousTheme = undefined; });
    panel.webview.onDidReceiveMessage(async message => {
        const address = message?.link === 'tutorial' ? tutorial : links[message?.link];
        if (address) { await vscode.env.openExternal(vscode.Uri.parse(address)); }
        else if (actions[message?.action]) { await vscode.commands.executeCommand(actions[message.action]); }
        else if (typeof message?.name === 'string') {
            await context.globalState.update('fpgaedu.name', message.name.trim().slice(0, 40));
            intro = 'theme';
            previousTheme = savedTheme();
            render(context);
        }
        else if (typeof message?.theme === 'string') { await applyTheme(message.theme, previousTheme); render(context); }
        else if (message?.themes) { await chooseTheme(); }
        else if (message?.start === 'hello') { intro = 'hello'; render(context); }
        else if (message?.start === 'page') { intro = ''; render(context); onStart?.(); }
        else if (message?.language === 'es' || message?.language === 'en') {
            if (!getSetting<string>('language', '')) { intro = 'name'; }
            await updateSetting('language', message.language, vscode.ConfigurationTarget.Global);
        }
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
    const offerReload = () => {
        if (language() === loaded) { return; }
        const [text, button] = language() === 'en'
            ? ['Reload the window to apply the language to the panels and the side bar.', 'Reload window']
            : ['Recarga la ventana para aplicar el idioma a los paneles y la barra lateral.', 'Recargar ventana'];
        void vscode.window.showInformationMessage(text, button).then(async answer => {
            if (!answer) { return; }
            // The welcome page does not survive a reload: open it again afterwards.
            await context.globalState.update('fpgaedu.reopen', Boolean(panel));
            await vscode.commands.executeCommand('workbench.action.reloadWindow');
        });
    };
    const open = () => showWelcome(context, offerReload);
    context.subscriptions.push(
        vscode.commands.registerCommand('fpgaedu.welcome', open),
        vscode.commands.registerCommand('fpgaedu.language', chooseLanguage),
        vscode.commands.registerCommand('fpgaedu.theme', chooseTheme),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (!affectsSetting(event, 'language')) { return; }
            render(context);
            // During the first run the notice waits for «Empezar».
            if (!intro) { offerReload(); }
        })
    );
    if (context.extensionMode === vscode.ExtensionMode.Test) { return; }
    if (context.globalState.get('fpgaedu.welcomed') && !context.globalState.get('fpgaedu.reopen')) { return; }
    void (async () => {
        await context.globalState.update('fpgaedu.welcomed', true);
        await context.globalState.update('fpgaedu.reopen', false);
        open();
    })();
}

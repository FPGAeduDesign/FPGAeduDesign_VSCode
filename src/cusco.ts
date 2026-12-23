/** «Made in Cusco», drawn as a simulation: a cursor reveals a clock, Machu Picchu, the flag as a bus and its values. */
const ridge = 'M30 190H130V176H165V162H200V148H235L270 128C310 100 322 62 340 36Q348 24 356 38Q366 52 376 44Q384 38 392 54C410 100 436 128 470 148H482V126L498 110L514 126V148H526V132L540 118L554 132V148H565L610 190H690';
const clock = 'M110 48' + Array.from({ length: 20 }, (_, i) => `V24H${125 + i * 30}V48H${140 + i * 30}`).join('');

function segment(x: number, y: number, kind: string, label = ''): string {
    const shape = `<path class="${kind}" d="M${x} ${y + 13}l8 -13h184l8 13l-8 13h-184z"/>`;
    return label ? shape + `<text class="val" x="${x + 100}" y="${y + 18}">${label}</text>` : shape;
}

export function cuscoScene(lang: 'es' | 'en'): string {
    const [flag, origin, peru, world] = lang === 'es' ? ['bandera', 'origen', 'PERÚ', 'AL MUNDO'] : ['flag', 'origin', 'PERU', 'TO THE WORLD'];
    const grid = [110, 210, 310, 410, 510, 610, 710].map(x => `<path class="grid" d="M${x} 14V248"/>`).join('');
    const names = [['clk', 41], ['machu_picchu', 122], [flag, 196], [origin, 234]].map(([name, y]) => `<text class="name" x="10" y="${y}">${name}</text>`).join('');
    const waves = `<path class="wave" d="${clock}"/><path class="wave ridge" vector-effect="non-scaling-stroke" transform="translate(82.7,48) scale(.909,.6)" d="${ridge}"/>`
        + segment(110, 178, 'red') + segment(310, 178, 'white') + segment(510, 178, 'red')
        + segment(110, 216, 'bus', 'CUSCO') + segment(310, 216, 'bus', peru) + segment(510, 216, 'bus', world);
    return `<svg class="cusco" viewBox="0 0 720 256" role="img" aria-label="Cusco, Perú">${grid}${names}<g class="reveal">${waves}</g><g class="cursor"><path d="M110 14V248"/><rect x="102" y="2" width="16" height="14" rx="3"/><text x="110" y="13">A</text></g></svg>`;
}

export const cuscoStyle = `svg.cusco{display:block;width:min(720px,88vw);height:calc(min(720px,88vw) * .3556);align-self:center;flex:none}.cusco text{font-family:var(--vscode-editor-font-family,monospace);font-size:13px;fill:var(--vscode-descriptionForeground,#8b948d)}.cusco .val{text-anchor:middle;fill:var(--vscode-foreground);letter-spacing:2px}
.cusco .grid{stroke:var(--vscode-widget-border,#8883);fill:none}.cusco .wave{fill:none;stroke:#4fb862;stroke-width:1.8;stroke-linejoin:round}.cusco .ridge{stroke-width:2.4;filter:drop-shadow(0 0 4px #7ee08a88)}
.cusco .red{fill:#d9102340;stroke:#ff3b4e;stroke-width:1.8}.cusco .white{fill:#ffffff38;stroke:var(--vscode-foreground);stroke-width:1.8}.cusco .bus{fill:none;stroke:#4f9fc4;stroke-width:1.5}
.cusco .reveal{animation:reveal 4.2s linear .4s both}@keyframes reveal{from{clip-path:inset(-20px 620px -20px 0)}to{clip-path:inset(-20px 0 -20px 0)}}
.cusco .cursor{animation:cursor 4.2s linear .4s both}@keyframes cursor{to{transform:translateX(600px)}}.cusco .cursor path{stroke:#d9a23f;stroke-width:1.4;fill:none}.cusco .cursor rect{fill:none;stroke:#d9a23f}.cusco .cursor text{fill:#d9a23f;text-anchor:middle;font-size:11px}
.motto{margin:4px 0 0;letter-spacing:4px;text-transform:uppercase;font-weight:300;animation:motto 1.2s 4.6s both}.motto b{color:#4fb862}@keyframes motto{from{opacity:0;letter-spacing:10px}}
.flag{display:inline-flex;width:54px;height:6px;border-radius:3px;overflow:hidden;border:1px solid #8886}.flag i{flex:1;background:#d91023}.flag i+i{background:#fff}.flag i+i+i{background:#d91023}
@media (prefers-reduced-motion:reduce){.cusco .reveal,.cusco .cursor,.motto{animation-duration:1ms;animation-delay:0s}}`;

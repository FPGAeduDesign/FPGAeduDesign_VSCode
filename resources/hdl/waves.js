(() => {
    'use strict';
    const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
    const el = (tag, text, parent) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; parent?.append(n); return n; };
    const svgEl = (tag, attrs, text, parent) => { const n = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value); if (text !== undefined) n.textContent = text; parent?.append(n); return n; };
    const scopeOf = signal => signal.scope ?? signal.name.slice(0, Math.max(0, signal.name.lastIndexOf('.')));
    const leafOf = signal => signal.reference ?? signal.name.slice(signal.name.lastIndexOf('.') + 1);
    /** Row labels: a repeated leaf name gets the shortest scope suffix that tells it apart (clk, dut · clk). */
    const rowLabels = rows => {
        const labels = new Map(), groups = new Map();
        for (const s of rows) { if (s.parent) { continue; } const leaf = leafOf(s); groups.set(leaf, [...(groups.get(leaf) || []), s]); }
        for (const [leaf, same] of groups) {
            if (same.length < 2) { continue; }
            const depth = s => scopeOf(s) ? scopeOf(s).split('.').length : 0, shallow = Math.min(...same.map(depth));
            const bare = same.filter(s => depth(s) === shallow).length === 1;
            for (const s of same) {
                if (bare && depth(s) === shallow) { continue; }
                const parts = scopeOf(s).split('.').filter(Boolean);
                let n = 1;
                while (n < parts.length && same.some(o => o !== s && scopeOf(o).split('.').slice(-n).join('.') === parts.slice(-n).join('.'))) { n++; }
                if (parts.length) { labels.set(s.name, parts.slice(-n).join('.') + ' · ' + leaf); }
            }
        }
        return labels;
    };
    const factor = trace => { const m = trace?.timescale?.match(/^(\d+(?:\.\d+)?)\s*(fs|ps|ns|us|ms|s)$/); return m ? Number(m[1]) * ({fs:1e-6,ps:1e-3,ns:1,us:1e3,ms:1e6,s:1e9})[m[2]] : 1; };
    function afterTime(changes, time) {
        let start = 0, end = changes.length;
        while (start < end) {
            const middle = (start + end) >>> 1;
            if (changes[middle][0] <= time) { start = middle + 1; }
            else { end = middle; }
        }
        return start;
    }
    const at = (signal, ns, trace) => {
        const index = afterTime(signal.changes, ns / factor(trace) + 1e-8);
        return index ? signal.changes[index - 1][1] : 'x'.repeat(signal.width);
    };
    // A "nice" step (1, 10, 100… in ns) no finer than one pixel of the visible span.
    const pixelStep = nsPerPixel => Number.isFinite(nsPerPixel) && nsPerPixel > 0 ? 10 ** Math.floor(Math.log10(Math.max(nsPerPixel, 1e-6))) : 1e-3;
    const snapTime = (ns, nsPerPixel) => { const step = pixelStep(nsPerPixel); return Number((Math.round(ns / step) * step).toPrecision(12)); };
    // Cursor times with the decimals the zoom can resolve: 0.3 ns instead of 272.653 ps.
    const cursorText = (ns, nsPerPixel) => { const step = pixelStep(nsPerPixel), units = [['s',1e9],['ms',1e6],['µs',1e3],['ns',1],['ps',1e-3],['fs',1e-6]], unit = units.find(([,v]) => Math.max(Math.abs(ns), step * 100) >= v) || ['fs',1e-6]; const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step / unit[1]) - 1e-9))); return Number((snapTime(ns, nsPerPixel) / unit[1]).toFixed(decimals)) + ' ' + unit[0]; };
    const cursorValue = (ns, nsPerPixel) => { const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(pixelStep(nsPerPixel)) - 1e-9))); return Number(snapTime(ns, nsPerPixel).toFixed(decimals)); };
    const time = ns => { const units = [['s',1e9],['ms',1e6],['µs',1e3],['ns',1],['ps',1e-3],['fs',1e-6]], unit = units.find(([,v]) => Math.abs(ns) >= v) || ['ns',1]; return Number((ns / unit[1]).toPrecision(6)) + ' ' + unit[0]; };
    const editRadices = { bin: 2, oct: 8, dec: 10, signed: 10, hex: 16 };
    const animationFrame = callback => {
        if (globalThis.requestAnimationFrame) { return globalThis.requestAnimationFrame(callback); }
        callback();
    };
    const bitsPerPage = 32;
    function busValue(text, width, format) {
        const raw = text.trim();
        if (!raw || raw.length > 140) { return undefined; }
        let number;
        try {
            if (/^0[bBoOxX]/.test(raw)) { number = BigInt(raw); }
            else {
                if (typeof editRadices[format] !== 'number') { return undefined; }
                const pattern = { bin: /^[01]+$/, oct: /^[0-7]+$/, dec: /^\d+$/, signed: /^-?\d+$/, hex: /^[a-f0-9]+$/i }[format];
                if (!pattern.test(raw)) { return undefined; }
                number = BigInt((format === 'bin' ? '0b' : format === 'oct' ? '0o' : format === 'hex' ? '0x' : '') + raw);
            }
        } catch { return undefined; }
        const limit = 1n << BigInt(width);
        if (format === 'signed' && !/^0[bBoOxX]/.test(raw) && number >= limit / 2n) { return undefined; }
        if (number < 0n && format === 'signed' && number >= -limit / 2n) { number += limit; }
        return number >= 0n && number < limit ? number.toString(2).padStart(width, '0') : undefined;
    }
    function editValue(bits, format) {
        if (format === 'bin') { return bits; }
        const number = BigInt('0b' + bits);
        return (format === 'signed' && bits[0] === '1' ? number - (1n << BigInt(bits.length)) : number).toString(editRadices[format]).toUpperCase();
    }
    const fresh = () => ({ trace:null, watches:[], cursor:0, selected:'', scope:'', checked:new Set(), zoom:1, start:0, format:'', output:'', hasWatches:false, cursorB:0, active:'A', hiddenCursors:{ A:false, B:false }, tool:'cursor', snap:false, measured:false, defaultRadix:'auto', radices:new Map(), guides:true, edgeKind:'rise', clockName:'', expandedBus:'', bitPage:0, error:'', needsPrepare:false });
    class Waves {
        constructor(driver) {
            this.driver = driver; this.mode = 'testbench'; this.views = { testbench:fresh(), interactive:fresh() }; this.prepared = null; this.revision = 0; this.accepted = -1; this.pending = false; this.inflight = false; this.busy = false; this.brush = 'toggle'; this.timer = null; this.paint = null; this.projectData = null; this.playTimer = null;
            this.bind(); this.render();
            if (globalThis.ResizeObserver) new ResizeObserver(() => this.draw()).observe($('waveDiagram'));
            if (globalThis.MutationObserver && globalThis.requestAnimationFrame) { const refresh = () => { if (!this.fontRefresh) this.fontRefresh = requestAnimationFrame(() => { this.fontRefresh = null; this.draw(); }); }; new MutationObserver(refresh).observe(document.documentElement, { attributes:true, attributeFilter:['style','class'] }); new MutationObserver(refresh).observe(document.body, { attributes:true, attributeFilter:['class','style'] }); new MutationObserver(refresh).observe(document.head, { childList:true, subtree:true, characterData:true }); }
        }
        get view() { return this.views[this.mode]; }
        readTime(){return this.view.active==='B'?this.view.cursorB:this.view.cursor;}
        moveCursor(ns){if(!Number.isFinite(ns))return;this.view[this.view.active==='B'?'cursorB':'cursor']=Math.max(0,Math.min(this.end(),ns));}
        cursorShown(name) {
            return !this.view.hiddenCursors[name] && (!this.simple || this.view.active === name);
        }
        showCursor(name) {
            this.stop();
            this.view.hiddenCursors[name] = false;
            this.view.active = name;
            this.revealCursor();
            this.draw();
            this.persist();
        }
        hideCursor(name) {
            this.stop();
            const v = this.view, other = name === 'A' ? 'B' : 'A';
            v.hiddenCursors[name] = true;
            if (v.active === name && !v.hiddenCursors[other]) { v.active = other; }
            this.draw();
            this.persist();
        }
        cancel() { this.pending = false; clearTimeout(this.timer); this.stop(); this.updateActivity(); }
        runActive() { if (this.mode === 'interactive') { if (this.prepared) this.schedule(); else $('prepareInteractive').click(); } else this.send('simulate'); }
        send(type, extra = {}) { this.driver.send(type, extra); }
        bind() {
            $('testbenchMode').onclick = () => this.setMode('testbench'); $('interactiveMode').onclick = () => this.setMode('interactive');
            $('chooseTestbench').onclick = () => this.send('chooseTestbench'); $('openTestbench').onclick = () => this.send('testbenchSource'); $('runTestbench').onclick = () => this.send('simulate');
            $('prepareInteractive').onclick = () => { this.prepared = null; this.pending = false; this.inflight = false; this.views.interactive.error = ''; this.accepted = -1; this.render(); this.send('interactivePrepare', { target:$('debugTarget').value, stepNs:Number($('stepNs').value), steps:Number($('stepCount').value) }); };
            $('debugTarget').onchange = () => { this.prepared = null; this.views.interactive = fresh(); this.revision = 0; this.accepted = -1; this.pending = false; this.render(); };
            $('runInteractive').onclick = () => this.schedule();
            $('stepNs').onchange = () => this.resizeInputs(); $('stepCount').onchange = () => this.resizeInputs();
            for (const [id, brush] of [['brushToggle','toggle'],['brushZero',0],['brushOne',1]]) $(id).onclick = () => { this.brush = brush; this.buttons(); };
            $('makeClock').onclick = () => this.preset('clock');
            $('makePulse').onclick = () => this.preset('pulse');
            $('makeRandom').onclick = () => this.preset('random');
            $('waveBusBits').onclick = () => this.toggleBus(this.view.selected);
            $('waveBitPage').onchange = () => { this.view.bitPage = Number($('waveBitPage').value); this.draw(); };
            $('waveBusCancel').onclick = () => this.closeBusEditor();
            $('waveBusEditor').onsubmit = event => { event.preventDefault(); this.applyBusEdit(); };
            $('waveBusEditor').addEventListener('keydown', event => {
                if (event.key === 'Escape') { event.stopPropagation(); this.closeBusEditor(); }
            });
            $('waveBusRadix').onchange = () => {
                if (this.busEdit) { $('waveBusValue').value = editValue(this.busEdit.bits, $('waveBusRadix').value); $('waveBusError').textContent = ''; }
            };
            $('waveActivity').onclick = () => {
                const state = $('waveActivity').dataset.indicator;
                if (state === 'stale') { this.runActive(); }
                else if (state === 'error') { this.send('logs'); }
                else if (state === 'partial') { this.send('exportWave', { mode: this.mode }); }
            };
            $('signalFilter').oninput = () => this.catalog(); $('addSignals').onclick = () => this.add(false); $('insertSignals').onclick = () => this.add(true);
            $('removeSignal').onclick = () => { const v = this.view; v.watches = v.watches.filter(name => name !== v.selected); v.selected = v.watches[0] || ''; v.hasWatches = true; this.render(); this.persist(); };
            $('traceUp').onclick = () => this.move(-1); $('traceDown').onclick = () => this.move(1);
            $('waveRadix').onchange=()=>this.applyRadix();$('applyRadix').onclick=()=>this.applyRadix();$('waveRadixScope').onchange=()=>this.radixControls(); $('waveZoomIn').onclick = () => this.zoom(2); $('waveZoomOut').onclick = () => this.zoom(.5); $('waveFit').onclick = () => { this.view.zoom = 1; this.view.start = 0; this.draw(); };
            $('waveGuides').onclick=()=>{this.view.guides=!this.view.guides;this.draw();this.persist();};
            $('wavePan').oninput = () => this.panTo(Number($('wavePan').value), true);
            $('wavePan').onchange = () => this.persist();
            $('wavePan').onkeydown = event => {
                const g = this.geometry(), max = Math.max(0, g.end - g.span);
                const targets = { ArrowLeft: g.start - g.span / 10, ArrowRight: g.start + g.span / 10, Home: 0, End: max };
                if (targets[event.key] !== undefined) { event.preventDefault(); this.panTo(targets[event.key]); }
            };
            for (const name of ['A', 'B']) { $('cursor' + name).onclick = () => this.showCursor(name); }
            $('wavePointer').onclick=()=>{this.view.tool='cursor';this.draw();};$('waveHand').onclick=()=>{this.view.tool='hand';this.draw();};$('waveEdit').onclick=()=>{this.view.tool='edit';this.draw();};$('waveSnap').onclick=()=>{this.view.snap=!this.view.snap;this.draw();};
            $('toggleSignals').onclick=()=>{$('signalBrowser').open=!$('signalBrowser').open;};
            $('fitCursors').onclick=()=>{const v=this.view,span=Math.max(this.end()/4096,Math.abs(v.cursorB-v.cursor)*1.3);v.zoom=Math.max(1,Math.min(4096,this.end()/span));v.start=Math.max(0,Math.min(v.cursor,v.cursorB)-span*.12);this.draw();};
            for (const [id, direction] of [['panLeft', -1], ['panRight', 1]]) {
                $(id).onclick = () => this.panTo(this.view.start + direction * this.geometry().span * .3);
            }
            const plot = $('waveDiagram');
            plot.addEventListener('wheel', event => {
                if (!this.end()) { return; }
                const g = this.geometry();
                if (event.ctrlKey || event.metaKey) {
                    event.preventDefault(); event.stopPropagation();
                    const rect = plot.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left - g.label) / g.plot));
                    this.stop();
                    this.zoom(Math.max(.5, Math.min(2, Math.exp(-event.deltaY * .0015))), { ns: g.start + ratio * g.span, ratio });
                } else if (this.view.zoom > 1 && (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))) {
                    const delta = event.shiftKey ? event.deltaX || event.deltaY : event.deltaX;
                    if (!delta) { return; }
                    event.preventDefault();
                    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? g.plot : 1;
                    this.panTo(this.view.start + delta * scale / g.plot * g.span, true);
                }
            }, { passive: false });
            const plotAction = event => {
                const cursor = event.target.closest('[data-wave-cursor-flag]');
                if (cursor) {
                    const name = cursor.dataset.waveCursorFlag;
                    this.hideCursor(name);
                    if (event.type === 'keydown') { $('cursor' + name).focus({ preventScroll:true }); }
                    return;
                }
                const bus = event.target.closest('[data-wave-bus]');
                if (bus) {
                    this.toggleBus(bus.dataset.waveBus);
                    if (event.type === 'keydown') { this.busToggles.get(bus.dataset.waveBus)?.focus({ preventScroll:true }); }
                }
            };
            plot.addEventListener('click', plotAction);
            plot.addEventListener('keydown', event => {
                if (!['Enter', ' '].includes(event.key) || !event.target.closest('[data-wave-cursor-flag], [data-wave-bus]')) { return; }
                event.preventDefault();
                plotAction(event);
            });
            plot.addEventListener('dblclick', event => this.doubleClick(event));
            $('cursor').oninput = () => { this.stop(); this.moveCursor(Number($('cursor').value)); this.draw(); };
            $('next').onclick = () => this.advance(false); $('prev').onclick = () => this.advance(true); $('restart').onclick = () => { this.stop(); this.moveCursor(0); this.view.start = 0; this.draw(); };
            $('edge').onclick=()=>this.clockEdge(false);$('edgeBack').onclick=()=>this.clockEdge(true);
            $('edgeKind').onchange=()=>{this.view.edgeKind=$('edgeKind').value;this.buttons();this.persist();};
            for(const [id,kind] of [['edgeRise','rise'],['edgeFall','fall']])$(id).onclick=()=>{const v=this.view,rise=v.edgeKind==='rise'||v.edgeKind==='both',fall=v.edgeKind==='fall'||v.edgeKind==='both',nextRise=kind==='rise'?!rise:rise,nextFall=kind==='fall'?!fall:fall;v.edgeKind=nextRise&&nextFall?'both':nextRise?'rise':nextFall?'fall':'none';this.buttons();this.persist();};$('clock').onchange=()=>{this.view.clockName=$('clock').value;this.persist();};
            const seek=()=>{const value=Number($('cursorTime').value);if(!Number.isFinite(value)||$('cursorTime').value===''){this.driver.notice('Indica un tiempo válido en ns.');return;}this.stop();this.moveCursor(value);$('cursorTime').value=Number(this.readTime().toPrecision(10));this.revealCursor();this.draw();this.persist();};$('gotoCursor').onclick=seek;$('cursorTime').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();seek();}});
            $('play').onclick = () => { if (this.playTimer) this.stop(); else { if (this.readTime() >= this.end()) this.moveCursor(0); this.playTimer = setInterval(() => this.advance(false), 160); this.playLabel(true); } };
            $('exportWave').onclick = () => this.send('exportWave', { mode:this.mode });
            $('waveDiagram').addEventListener('pointerdown', event => this.pointer(event, true)); $('waveDiagram').addEventListener('pointermove', event => { if (this.paint || this.cursorDrag || this.panDrag) this.pointer(event, false); });
            $('waveDiagram').addEventListener('pointerup', () => { this.paint=null;this.cursorDrag=null;this.panDrag=null; }); $('waveDiagram').addEventListener('pointercancel', () => { this.paint=null;this.cursorDrag=null;this.panDrag=null; });
            this.bindOverview();
        }
        project(data) {
            const changed = this.projectData?.path !== data.path; this.projectData = data;
            if (changed) {
                this.draft = undefined;
                this.views = { testbench:fresh(), interactive:fresh() };
                this.mode = 'testbench';
                this.clear();
                const saved = this.driver.vscode?.getState?.();
                if (saved?.project === data.path) {
                    if (['testbench','interactive'].includes(saved.mode)) { this.mode = saved.mode; }
                    this.savedTarget = saved.target;
                    const radices = ['auto','states','hex','bin','dec','signed','oct'];
                    for (const [mode, v] of Object.entries(this.views)) {
                        const presentation = saved.presentation?.[mode];
                        if (presentation) {
                            v.guides = presentation.guides !== false;
                            if (['A','B'].includes(presentation.active)) { v.active = presentation.active; }
                            for (const name of ['A','B']) { v.hiddenCursors[name] = presentation.hiddenCursors?.[name] === true; }
                            if (['rise','fall','both','none'].includes(presentation.edgeKind)) { v.edgeKind = presentation.edgeKind; }
                            v.clockName = presentation.clockName || '';
                            v.measured = Number.isFinite(presentation.cursorB);
                            v.defaultRadix = radices.includes(presentation.defaultRadix) ? presentation.defaultRadix : 'auto';
                            v.radices = new Map(Object.entries(presentation.radices || {}).filter(([,r]) => radices.includes(r)));
                            for (const key of ['cursor','cursorB','start','zoom']) {
                                if (Number.isFinite(presentation[key])) {
                                    v[key] = Math.max(key === 'zoom' ? .125 : 0, Math.min(key === 'zoom' ? 4096 : 1e15, presentation[key]));
                                }
                            }
                        }
                        if (Array.isArray(saved[mode])) {
                            v.watches = saved[mode];
                            v.hasWatches = true;
                        }
                    }
                }
            }
            const target = this.savedTarget || $('debugTarget').value; this.savedTarget = null; $('debugTarget').replaceChildren(); for (const name of data.debugTargets || [data.top]) el('option', name, $('debugTarget')).value = name;
            $('debugTarget').value = [...$('debugTarget').options].some(o => o.value === target) ? target : data.top;
            $('testbenchFile').textContent = data.selectedTestbench?.file || data.testBenches?.[0] || 'Elige un archivo testbench'; $('testbenchTop').textContent = 'Top: ' + (data.selectedTestbench?.top || data.simulation.top);
            this.buttons();
        }
        setMode(mode) { this.closeBusEditor(); this.stop(); this.mode = mode; $('signalFilter').value = ''; this.render(); this.persist(); }
        clear(only) {
            this.stop(); this.closeBusEditor(); if (only) { const v = this.views[only]; v.trace = null; v.output = ''; v.format = ''; } else { for (const v of Object.values(this.views)) { v.trace = null; v.output = ''; v.format = ''; } this.prepared = null; this.pending = false; this.inflight = false; this.accepted = -1; }
            this.render();
        }
        invalidateInteractive(session) {
            if (session && this.prepared && this.prepared.session !== session) { return; }
            if (this.prepared) { this.draft = this.prepared; }
            this.prepared = null;
            this.accepted = -1;
            this.pending = this.inflight = false;
            clearTimeout(this.timer);
            this.closeBusEditor();
            this.views.interactive.needsPrepare = true;
            if (this.mode === 'interactive') { this.render(); }
        }
        defer(session) {
            if (!this.prepared || this.prepared.session !== session) { return; }
            this.inflight = false;
            this.pending = true;
            this.updateActivity();
        }
        busyChanged(value, action) {
            this.busy = value;
            this.operation = value ? action : '';
            if (value && action === 'simulate') { this.mode = 'testbench'; this.views.testbench.error = ''; }
            if (value && action === 'interactivePrepare') { this.views.interactive.error = ''; }
            if (!value) { this.inflight = false; if (this.pending) this.flush(); }
            this.buttons();
        }
        ready(data) {
            const v = this.views.interactive, draft = this.draft;
            if (draft?.target === data.target) {
                for (const port of data.ports.filter(port => port.direction === 'input')) {
                    const values = draft.inputs[port.name];
                    if (!values || values.some(bits => bits.length !== port.width)) { continue; }
                    for (let i = 0; i < Math.min(data.steps, values.length); i++) { data.inputs[port.name][i] = values[i]; }
                }
            }
            this.draft = undefined;
            this.prepared = data; this.revision = data.revision || 0; this.accepted = -1; this.pending = true;
            $('stepNs').value = data.stepNs; $('stepCount').value = data.steps;
            v.error = ''; v.needsPrepare = false; v.trace = null; v.format = '';
            if (!v.hasWatches) {
                v.zoom = $('waveDiagram').clientWidth < 430 ? 4 : 2;
                v.watches = data.ports.map(port => data.target + '.' + port.name);
                v.hasWatches = true;
                v.selected = v.watches.find(name => /\.a$/.test(name)) || v.watches[0] || '';
            }
            v.tool = 'edit';
            this.render();
            if (!this.busy) { this.flush(); }
        }
        simulation(data) {
            const mode = data.mode || 'testbench';
            if (mode === 'interactive' && (!this.prepared || data.target !== this.prepared.target || data.session && data.session !== this.prepared.session || data.revision !== this.revision)) { return; }
            const v = this.views[mode]; v.trace = data.trace; v.error = ''; v.format = data.format || 'VCD'; v.output = data.output || '';
            if(!v.measured){v.cursorB=(data.trace.end||0)*factor(data.trace)*.5;v.measured=true;}
            if (mode === 'interactive') this.accepted = data.revision;
            const names = data.trace.signals.map(s => s.name);
            if (!v.hasWatches) { v.watches = names.slice(0, 12); v.hasWatches = true; } else v.watches = v.watches.filter(name => names.includes(name));
            v.selected = v.watches.includes(v.selected) ? v.selected : v.watches[0] || '';
            this.stop(); this.render(); this.persist();
        }
        error(data) {
            if (!['simulate', 'interactiveRun', 'interactivePrepare'].includes(data.action)) { return false; }
            if (data.action === 'interactiveRun' && data.revision !== this.revision) { return true; }
            const view = this.views[data.action === 'simulate' ? 'testbench' : 'interactive'];
            view.error = data.text || 'Consulta FPGAeduDesign en Output.';
            if (data.action === 'interactiveRun') { this.pending = false; }
            if (data.action === 'interactivePrepare') { this.prepared = null; }
            this.buttons();
            return true;
        }
        updateActivity() {
            const v = this.view, button = $('waveActivity');
            const running = this.mode === 'interactive'
                ? this.pending || this.inflight || ['interactivePrepare','interactiveRun'].includes(this.operation)
                : this.operation === 'simulate';
            const partial = v.trace?.truncated;
            const state = running ? 'running' : v.error ? 'error' : v.needsPrepare ? 'stale' : partial ? 'partial' : 'idle';
            const message = {
                running: 'Simulación en curso',
                error: 'Error de simulación. Abrir Output. ' + v.error,
                stale: 'Fuentes actualizadas. Pulsa para preparar de nuevo el módulo.',
                partial: 'Vista parcial. Pulsa para guardar el archivo completo.',
                idle: 'Estado de simulación'
            }[state];
            const icons = { running: 'sync codicon-modifier-spin', error: 'error', stale: 'debug-restart', partial: 'warning', idle: 'check' };
            button.dataset.indicator = state;
            button.className = 'wave-activity codicon codicon-' + icons[state];
            button.disabled = state === 'idle' || state === 'running' || state === 'partial' && this.mode === 'interactive' && this.revision !== this.accepted;
            button.setAttribute('aria-label', message);
            button.title = message;
        }
        persist() {
            this.driver.changed?.();
            this.driver.vscode?.setState?.({
                ...(this.driver.vscode?.getState?.() || {}),
                project:this.projectData?.path, mode:this.mode, target:$('debugTarget').value,
                testbench:this.views.testbench.watches, interactive:this.views.interactive.watches,
                presentation:Object.fromEntries(Object.entries(this.views).map(([mode,v]) => [mode, {
                    defaultRadix:v.defaultRadix, radices:Object.fromEntries(v.radices), cursor:v.cursor, cursorB:v.cursorB,
                    start:v.start, zoom:v.zoom, guides:v.guides, active:v.active, hiddenCursors:{ ...v.hiddenCursors },
                    edgeKind:v.edgeKind, clockName:v.clockName
                }]))
            });
        }
        sidebarState(){return {path:this.projectData?.path,mode:this.mode,target:$('debugTarget').value,stepNs:Number($('stepNs').value),steps:Number($('stepCount').value),prepared:Boolean(this.prepared),selected:this.view.selected,watches:[...this.view.watches],signals:this.signals().map(signal=>({name:signal.name,width:signal.width,direction:signal.direction,scope:scopeOf(signal),port:signal.port}))};}
        control(message){
            if(message.action==='configure'){
                if(['interactive','testbench'].includes(message.mode)&&message.mode!==this.mode)this.setMode(message.mode);
                if(typeof message.target==='string'&&message.target!==$('debugTarget').value&&[...$('debugTarget').options].some(option=>option.value===message.target)){$('debugTarget').value=message.target;$('debugTarget').onchange();}
                let timing=false;
                if(Number.isInteger(message.stepNs)&&message.stepNs>=1&&message.stepNs<=1000000&&Number($('stepNs').value)!==message.stepNs){$('stepNs').value=message.stepNs;timing=true;}
                if([16,32,64,128,256,512].includes(message.steps)&&Number($('stepCount').value)!==message.steps){$('stepCount').value=message.steps;timing=true;}
                if(timing&&this.prepared)this.resizeInputs();this.render();this.persist();return;
            }
            if(message.action==='run'){this.runActive();return;}
            const signal=this.signals().find(signal=>signal.name===message.name);if(!signal)return;const v=this.view;
            if(message.action==='remove'){v.watches=v.watches.filter(name=>name!==signal.name);if(v.selected===signal.name)v.selected=v.watches[0]||'';v.hasWatches=true;}
            else if(message.action==='add'){if(!v.watches.includes(signal.name)){if(v.watches.length>=48){this.driver.notice('Añade hasta 48 señales a la vista.');return;}v.watches.push(signal.name);}v.selected=signal.name;v.hasWatches=true;}
            else if(message.action==='select'){if(v.watches.includes(signal.name))v.selected=signal.name;}
            else if(['clock','pulse'].includes(message.action)){if(!this.editable(signal)||signal.width!==1)return;v.selected=signal.name;this.preset(message.action);}
            this.render();this.persist();
        }
        signals() {
            const v = this.view;
            if (v.trace) return v.trace.signals;
            if (this.mode === 'interactive' && this.prepared) return this.prepared.ports.map(p => ({ ...p, name:this.prepared.target + '.' + p.name, reference:p.name, scope:this.prepared.target, port:p.name, changes:[] }));
            return [];
        }
        end() {
            if (this.mode === 'interactive' && this.prepared && !(this.view.trace?.partialTime && this.accepted === this.revision)) {
                return this.prepared.steps * this.prepared.stepNs;
            }
            return (this.view.trace?.end || 0) * factor(this.view.trace);
        }
        editable(signal) { return this.mode === 'interactive' && this.prepared && signal.port && signal.direction === 'input'; }
        raw(signal, ns) { if (signal.parent) return this.raw(signal.parent, ns)[signal.bit] || 'x'; if (this.editable(signal)) { const index = Math.max(0, Math.min(this.prepared.steps - 1, Math.floor(ns / this.prepared.stepNs))); return this.prepared.inputs[signal.port][index]; } return at(signal, ns, this.view.trace); }
        toggleBus(name) {
            const bus = this.signals().find(signal => signal.name === name && signal.width > 1);
            if (!bus) { return; }
            this.view.selected = name;
            this.view.expandedBus = this.view.expandedBus === name ? '' : name;
            this.view.bitPage = 0;
            this.draw();
        }
        bitNumber(signal, index) {
            const range = signal.range;
            return range ? range.left + (range.left <= range.right ? index : -index) : signal.width - 1 - index;
        }
        visibleRows(signals) {
            const v = this.view, named = new Map(signals.map(signal => [signal.name, signal]));
            const rows = [];
            for (const name of v.watches) {
                const signal = named.get(name);
                if (!signal) { continue; }
                rows.push(signal);
                if (name !== v.expandedBus || signal.width < 2) { continue; }
                const start = bitsPerPage * v.bitPage;
                const label = leafOf(signal).replace(/\s*\[.*\]$/, '');
                for (let bit = start; bit < Math.min(signal.width, start + bitsPerPage); bit++) {
                    rows.push({
                        ...signal, name: name + '::' + bit, reference: label + '[' + this.bitNumber(signal, bit) + ']',
                        parent: signal, bit, width: 1, states: undefined
                    });
                }
            }
            return rows;
        }
        updateBitControls() {
            const v = this.view, button = $('waveBusBits'), pages = $('waveBitPage');
            const signals = this.signals();
            const selectedBus = signals.some(signal => signal.name === v.selected && signal.width > 1);
            const active = selectedBus && v.expandedBus === v.selected;
            button.hidden = !selectedBus;
            button.setAttribute('aria-pressed', String(active));
            button.title = active ? 'Plegar bits del bus' : 'Desglosar bits del bus';
            button.setAttribute('aria-label', button.title);
            const bus = v.watches.includes(v.expandedBus) && signals.find(signal => signal.name === v.expandedBus);
            pages.hidden = !bus || bus.width <= bitsPerPage;
            if (!pages.hidden) {
                const key = [bus.name, bus.width, bus.range?.left, bus.range?.right].join(':');
                if (pages.dataset.bus !== key) {
                    pages.dataset.bus = key;
                    pages.replaceChildren();
                    for (let start = 0; start < bus.width; start += bitsPerPage) {
                        const end = Math.min(bus.width - 1, start + bitsPerPage - 1);
                        el('option', 'Bits ' + this.bitNumber(bus, start) + ' a ' + this.bitNumber(bus, end), pages).value = start / bitsPerPage;
                    }
                }
                pages.value = String(v.bitPage);
            }
        }
        hit(event) {
            const host = $('waveDiagram'), rect = host.getBoundingClientRect(), g = this.geo;
            if (!g) { return undefined; }
            const x = event.clientX - rect.left, y = event.clientY - rect.top + host.scrollTop;
            const index = Math.floor((y - g.top) / g.row);
            const ns = snapTime(Math.max(0, Math.min(this.end(), g.start + (x - g.label) / g.plot * g.span)), g.span / g.plot);
            return { x, y, ns, signal: this.rows?.[index], g };
        }
        doubleClick(event) {
            if (event.target?.closest?.('[data-wave-bus], [data-wave-cursor-flag]')) { return; }
            const point = this.hit(event);
            const bus = point?.signal;
            if (!bus || bus.width < 2) { return; }
            if (point.x < point.g.label) { this.toggleBus(bus.name); return; }
            if (this.simple || point.x > point.g.label + point.g.plot || !this.editable(bus)) { return; }
            event.preventDefault();
            this.paint = null;
            const index = Math.min(this.prepared.steps - 1, Math.floor(point.ns / this.prepared.stepNs));
            const values = this.prepared.inputs[bus.port];
            this.busEdit = { prepared: this.prepared, port: bus.port, width: bus.width, index, bits: values[index] };
            const radix = this.view.radices.get(bus.name) || this.view.defaultRadix;
            $('waveBusRadix').value = Object.hasOwn(editRadices, radix) ? radix : 'hex';
            $('waveBusValue').value = editValue(values[index], $('waveBusRadix').value);
            $('waveBusTitle').textContent = leafOf(bus) + ' · ' + time(index * this.prepared.stepNs);
            $('waveBusError').textContent = '';
            const editor = $('waveBusEditor');
            editor.hidden = false;
            const box = editor.getBoundingClientRect();
            editor.style.left = Math.max(8, Math.min(event.clientX, innerWidth - box.width - 8)) + 'px';
            editor.style.top = Math.max(8, Math.min(event.clientY + 8, innerHeight - box.height - 8)) + 'px';
            $('waveBusValue').focus();
            $('waveBusValue').select();
        }
        closeBusEditor() {
            this.busEdit = undefined;
            $('waveBusEditor').hidden = true;
        }
        applyBusEdit() {
            const edit = this.busEdit;
            if (!edit || this.prepared !== edit.prepared || this.mode !== 'interactive') { this.closeBusEditor(); return; }
            const bits = busValue($('waveBusValue').value, edit.width, $('waveBusRadix').value);
            if (bits === undefined) {
                $('waveBusError').textContent = 'El valor no cabe en ' + edit.width + ' bits con ese formato.';
                return;
            }
            const values = this.prepared.inputs[edit.port];
            if (values[edit.index] !== bits) {
                values[edit.index] = bits;
                this.moveCursor(edit.index * this.prepared.stepNs);
                this.schedule();
            }
            this.closeBusEditor();
        }
        applyRadix(){const v=this.view,value=$('waveRadix').value;if($('waveRadixScope').value==='all'){v.defaultRadix=value;v.radices.clear();}else if(v.selected)v.radices.set(v.selected,value);this.draw();this.persist();}
        radixControls(){const v=this.view,scope=$('waveRadixScope').value;$('applyRadix').hidden=scope!=='all';$('waveRadix').value=scope==='all'?v.defaultRadix:v.radices.get(v.selected)||v.defaultRadix;$('waveRadix').disabled=scope!=='all'&&!v.selected;$('waveRadix').title='Auto/Estados usa las etiquetas waveformStates; sin tabla, conserva el código numérico.';$('waveRadix').setAttribute('aria-label',scope==='all'?'Formato de todas las señales':'Formato de '+(v.selected||'señal seleccionada'));}
        display(bits,signal) { if (/[xz?]/i.test(bits)) return bits.length > 18 ? bits[0].toUpperCase() + ' × ' + bits.length : bits.toUpperCase(); const radix=this.view.radices.get(signal?.name)||this.view.defaultRadix;if(['auto','states'].includes(radix)&&Object.hasOwn(signal?.states||{},bits))return signal.states[bits];if (bits.length === 1) return bits; const value=BigInt('0b'+bits);return radix==='bin'?'0b'+bits:radix==='signed'?(bits[0]==='1'?value-(1n<<BigInt(bits.length)):value).toString():radix==='dec'?value.toString():radix==='oct'?'0o'+value.toString(8):'0x'+value.toString(16).toUpperCase(); }

        catalog() {
            const signals = this.signals(), v = this.view, scopes = [...new Set(signals.flatMap(s => { const bits = scopeOf(s).split('.'); return bits.map((_,i) => bits.slice(0,i+1).join('.')); }))].filter(Boolean).sort();
            $('signalScopes').replaceChildren(); const all = el('button', 'Todo el diseño', $('signalScopes')); all.setAttribute('aria-pressed', String(v.scope === '')); all.onclick = () => { v.scope = ''; this.catalog(); };
            for (const scope of scopes) { const button = el('button', scope.split('.').slice(-1)[0], $('signalScopes')); button.style.paddingInlineStart = (8 + (scope.split('.').length - 1) * 12) + 'px'; button.title = scope; button.setAttribute('aria-pressed', String(v.scope === scope)); button.onclick = () => { v.scope = scope; this.catalog(); }; }
            const filter = $('signalFilter').value.toLowerCase(), available = signals.filter(s => (!v.scope || scopeOf(s) === v.scope) && s.name.toLowerCase().includes(filter));
            const body = $('availableSignals'); body.replaceChildren();
            for (const s of available) {
                const tr = el('tr', undefined, body), td = el('td', undefined, tr), input = el('input', undefined, td); input.type = 'checkbox'; input.checked = v.checked.has(s.name); input.setAttribute('aria-label', 'Elegir ' + s.name); input.onchange = () => { input.checked ? v.checked.add(s.name) : v.checked.delete(s.name); this.catalogButtons(); };
                const name = el('td', undefined, tr), label = el('span', leafOf(s), name); label.title = s.name; if (v.watches.includes(s.name)) el('span', ' · añadida', name).className = 'muted'; el('td', s.width, tr); el('td', this.editable(s) ? 'E' : s.direction === 'output' ? 'S' : 'I', tr);
                tr.ondblclick = event => { if (event.target.tagName !== 'INPUT') { v.checked.add(s.name); this.add(false); } };
            }
            $('availableCount').textContent = available.length + ' señales disponibles'; $('watchCount').textContent = v.watches.length + ' añadidas'; this.catalogButtons();
        }
        catalogButtons() { const v = this.view, can = [...v.checked].some(name => !v.watches.includes(name)); $('addSignals').disabled = !can; $('insertSignals').disabled = !can; }
        add(insert) {
            const v = this.view, names = [...v.checked].filter(name => !v.watches.includes(name)); if (v.watches.length + names.length > 48) { this.driver.notice('Añade hasta 48 señales a la vista.'); return; }
            const index = insert && v.watches.includes(v.selected) ? v.watches.indexOf(v.selected) + 1 : v.watches.length; v.watches.splice(index, 0, ...names); if (names.length) v.selected = names.at(-1); v.hasWatches = true; v.checked.clear(); this.render(); this.persist();
        }
        move(delta) { const v = this.view, i = v.watches.indexOf(v.selected), j = i + delta; if (i >= 0 && j >= 0 && j < v.watches.length) { [v.watches[i],v.watches[j]] = [v.watches[j],v.watches[i]]; this.draw(); this.persist(); } }
        buttons() {
            const v = this.view, has = !!v.trace, prepared = !!this.prepared, selected = v.watches.includes(v.selected);
            const activeCursor = !v.hiddenCursors[v.active], bothCursors = this.cursorShown('A') && this.cursorShown('B');
            document.querySelectorAll('[data-command=simulate]').forEach(b => b.textContent = this.mode === 'interactive' ? 'Recalcular entradas' : 'Ejecutar testbench');
            $('testbenchMode').setAttribute('aria-pressed', String(this.mode === 'testbench')); $('interactiveMode').setAttribute('aria-pressed', String(this.mode === 'interactive')); $('testbenchOptions').hidden = this.mode !== 'testbench'; $('interactiveOptions').hidden = this.mode !== 'interactive';
            for (const id of ['chooseTestbench','runTestbench','openTestbench','prepareInteractive','debugTarget']) $(id).disabled = this.busy || !this.projectData;
            $('runInteractive').disabled = !prepared || this.busy;
            for (const id of ['stepNs','stepCount','makeClock','makePulse','makeRandom','clockHalfSteps','driveValue','brushToggle','brushZero','brushOne']) $(id).disabled = !prepared;
            for (const [id, brush] of [['brushToggle','toggle'],['brushZero',0],['brushOne',1]]) $(id).setAttribute('aria-pressed', String(this.brush === brush));
            $('waveEdit').hidden=this.mode!=='interactive';
            for (const id of ['wavePointer','waveHand','waveSnap']) { $(id).disabled = !this.end(); }
            for (const name of ['A','B']) {
                const button = $('cursor' + name), visible = !v.hiddenCursors[name];
                button.disabled = !this.end();
                button.hidden = this.simple && visible && v.active !== name;
                button.dataset.visible = String(visible);
                button.setAttribute('aria-pressed', String(visible && v.active === name));
                button.title = visible ? 'Seleccionar cursor ' + name : 'Mostrar cursor ' + name;
                button.setAttribute('aria-label', button.title + ' · ' + $('time' + name).textContent);
            }
            $('deltaTime').hidden = $('fitCursors').hidden = !bothCursors;
            $('fitCursors').disabled = !bothCursors || !this.end();
            for(const [id,tool] of [['wavePointer','cursor'],['waveHand','hand'],['waveEdit','edit']])$(id).setAttribute('aria-pressed',String(this.view.tool===tool));$('waveSnap').setAttribute('aria-pressed',String(this.view.snap));
            for (const id of ['prev','play','next','edgeKind','edgeRise','edgeFall','restart','clock']) $(id).disabled = !has || !activeCursor;
            for (const id of ['traceUp','traceDown','removeSignal']) $(id).disabled = !selected;
            $('waveGuides').setAttribute('aria-pressed',String(this.view.guides));
            document.querySelectorAll('[data-image-view=waves]').forEach(button=>button.disabled=!this.signals().length);
            $('edgeKind').value=this.view.edgeKind;
            $('edgeRise').setAttribute('aria-pressed',String(['rise','both'].includes(this.view.edgeKind)));$('edgeFall').setAttribute('aria-pressed',String(['fall','both'].includes(this.view.edgeKind)));
            const edgeHost=$('edgeNavigation'),cursor=$('edgeCursor'),kindLabel={rise:'subida',fall:'bajada',both:'subida y bajada',none:'ninguno'}[this.view.edgeKind];
            if(edgeHost){edgeHost.dataset.cursor=this.view.active;cursor.textContent=this.view.active;cursor.setAttribute('aria-label','Cursor activo '+this.view.active);cursor.title='Cursor '+this.view.active+' · flancos: '+kindLabel;}
            for(const [id,label] of [['edgeBack','Flanco anterior'],['edge','Siguiente flanco']]){const button=$(id);button.disabled=!has||!activeCursor||!$('clock').value||v.edgeKind==='none';button.title=v.edgeKind==='none'?'Activa subida o bajada para navegar':label+' de '+kindLabel+' · cursor '+v.active;button.setAttribute('aria-label',button.title);}
            $('cursorTime').disabled = $('gotoCursor').disabled = !this.end() || !activeCursor;
            $('exportWave').disabled = !has || this.busy || this.mode === 'interactive' && this.accepted !== this.revision;
            this.updateActivity();
            this.updateBitControls();
            this.driver.changed?.();
            $('cursor').disabled = !this.end() || !activeCursor; $('wavePan').disabled = !this.end()||this.view.zoom<=1;
            $('panLeft').disabled = $('wavePan').disabled; $('panRight').disabled = $('wavePan').disabled; const panStrip = $('wavePan').closest('.pan-strip'); if (panStrip) { panStrip.hidden = $('wavePan').disabled; } $('waveFormat').textContent = this.view.format ? 'Resultado: ' + this.view.format : this.projectData?.language === 'vhdl' ? 'Resultado: GHW' : 'Resultado: VCD';
        }
        render() {
            const currentClock = this.view.clockName||$('clock').value; $('clock').replaceChildren(); for (const s of this.signals().filter(s => s.width === 1)) el('option', leafOf(s), $('clock')).value = s.name;
            $('clock').value = [...$('clock').options].some(o => o.value === currentClock) ? currentClock : this.signals().find(s => /(?:\.|^)clk$/.test(s.name))?.name || $('clock').options[0]?.value || '';
            this.catalog(); this.draw(); this.buttons(); this.driver.changed?.();
        }
        setSimple(simple) {
            if (Boolean(this.simple) === simple) { return; }
            this.simple = simple;
            if (simple) { this.closeBusEditor(); this.stop(); this.panDrag = this.cursorDrag = this.paint = null; }
            this.draw();
        }
        geometry() {
            const host = $('waveDiagram'), width = Math.max(245, host.clientWidth || 900), font = parseFloat(getComputedStyle(host).fontSize) || 13;
            const label = Math.min(240, Math.max(this.simple ? 84 : 116, Math.round(width * (this.simple ? .28 : .32)))), row = Math.max(42, Math.ceil(font * 3)), plot = (width - label - 10)*Math.min(1,this.view.zoom), end = this.end() || 1, span = end / Math.max(1,this.view.zoom);
            this.view.start = Math.max(0, Math.min(Math.max(0, end - span), this.view.start));
            return { width, label, row, plot, span, start:this.view.start, top:56, end, font };
        }
        updateSelection() {
            const name = this.view.selected;
            $('selectedSignal').textContent = name || 'Sin señal seleccionada';
            const index = this.rows.findIndex(signal => signal.name === name);
            this.selectionRect.setAttribute('display', index < 0 ? 'none' : 'inline');
            this.selectionRect.setAttribute('y', this.geo.top + Math.max(0, index) * this.geo.row - 3);
            this.radixControls();
        }
        draw() {
            const host = $('waveDiagram'), v = this.view, all = this.signals();
            const rows = this.visibleRows(all), scroll = host.scrollTop;
            const page = document.scrollingElement, pageScroll = page?.scrollTop;
            this.rows = rows;
            $('traceHint').hidden = true;
            if (!all.length) { this.geo = undefined; $('readCursorLabel').textContent='Valores en '+v.active+' · 0 ns';$('cursorTime').value=0;host.textContent = v.trace ? 'Este resultado no contiene señales digitales para el visor integrado. Guarda las ondas GHW para explorar sus tipos VHDL en un visor compatible.' : 'Ejecuta un archivo testbench o prepara un módulo para ver sus señales.'; $('time').textContent = '0 ns'; this.buttons(); return; }
            v.cursor=Math.max(0,Math.min(v.cursor,this.end()));v.cursorB=Math.max(0,Math.min(v.cursorB,this.end()));const g = this.geometry(), height = g.top + rows.length * g.row + 5; this.geo = g;
            const svg = svgEl('svg', { width:g.width, height, viewBox:`0 0 ${g.width} ${height}`, role:'group', 'aria-label':'Diagrama de tiempos' });
            this.busToggles = new Map();
            this.selectionRect = svgEl('rect', {
                x:0, width:g.width, height:g.row, fill:'var(--selected)', opacity:.28, 'pointer-events':'none'
            }, undefined, svg);
            // 1/2/5 major intervals and subdued minor divisions keep the ruler readable at every zoom.
            const desired=g.span/Math.max(1,Math.floor(g.plot/125)),power=10**Math.floor(Math.log10(desired)),step=[1,2,5,10].find(n=>n*power>=desired)*power,minor=step/5,begin=Math.ceil(g.start/minor-1e-8),last=Math.floor((g.start+g.span)/minor+1e-8);
            svgEl('line',{x1:g.label,x2:g.label+g.plot,y1:51,y2:51,class:'wave-ruler'},undefined,svg);
            for(let index=begin;index<=last&&index<begin+200;index++){const ns=index*minor,x=g.label+(ns-g.start)/g.span*g.plot,major=index%5===0;svgEl('line',{x1:x,x2:x,y1:major?48:51,y2:56,class:'wave-ruler'},undefined,svg);if(v.guides&&major)svgEl('line',{x1:x,x2:x,y1:56,y2:height,class:'wave-grid'},undefined,svg);if(major)svgEl('text',{x,y:44,'text-anchor':x>g.label+g.plot-45?'end':x<g.label+40?'start':'middle',class:'wave-time'},time(ns),svg);}
            const pending = this.mode === 'interactive' && this.accepted !== this.revision;
            const labels = rowLabels(rows);
            rows.forEach((s,row) => {
                const source = s.parent || s;
                const y = g.top + row * g.row, editable = this.editable(source);
                const tone = ['var(--wave-a)','var(--wave-b)','var(--wave-c)','var(--wave-bus)'][Math.max(0, all.indexOf(source)) % 4];
                const left = s.parent ? 28 : s.width > 1 ? 23 : 7, short = leafOf(s);
                if (s.width > 1) {
                    const expanded = v.expandedBus === s.name, label = (expanded ? 'Plegar bits de ' : 'Desglosar bits de ') + short;
                    const toggle = svgEl('g', {
                        'data-wave-bus':s.name, 'data-ui-only':'', transform:`translate(3 ${y - 2})`, role:'button', tabindex:0,
                        'aria-label':label, 'aria-expanded':String(expanded)
                    }, undefined, svg);
                    svgEl('rect', { width:18, height:20, rx:3, fill:'transparent' }, undefined, toggle);
                    svgEl('path', { d:expanded ? 'M5 8L9 12L13 8' : 'M7 6L11 10L7 14', fill:'none', stroke:'var(--muted)', 'stroke-width':1.4 }, undefined, toggle);
                    svgEl('title', {}, label, toggle);
                    this.busToggles.set(s.name, toggle);
                }
                const max = Math.max(5, Math.floor((g.label - left - 8) / (g.font * .61)));
                const suffix = s.parent ? short.slice(short.lastIndexOf('[')) : '';
                const named = labels.get(s.name);
                const label = named && named.length <= max ? named : short.length <= max ? short : suffix.length + 1 >= max ? suffix : short.slice(0, max - suffix.length - 1) + '…' + suffix;
                const text = svgEl('text', { x:left, y:y+g.font, class:'wave-name' }, label, svg);
                const hint = s.width > 1 ? ' · Doble clic en el nombre para ver bits' + (!this.simple && editable ? ' o en la onda para editar' : '') : '';
                svgEl('title', {}, s.name + hint, text);
                const bits = this.raw(s, this.readTime()), value = this.display(bits, s);
                svgEl('text', { x:left,y:y+g.font*2.2,class:'wave-value','data-value':s.name }, (editable ? 'E · ' : s.direction === 'output' ? 'S · ' : s.direction === 'input' ? 'I · ' : '') + (pending && !editable && !v.trace ? '…' : value), svg);
                if(editable && !s.parent){ const cell=g.plot/g.span*this.prepared.stepNs, begin=Math.max(0,Math.floor(g.start/this.prepared.stepNs)), finish=Math.min(this.prepared.steps,Math.ceil((g.start+g.span)/this.prepared.stepNs)); for(let index=begin;index<finish;index++){const x=g.label+(index*this.prepared.stepNs-g.start)/g.span*g.plot;svgEl('rect',{x:Math.max(g.label,x),y:y-1,width:Math.max(.1,Math.min(g.label+g.plot,x+cell)-Math.max(g.label,x)),height:g.row-8,fill:'transparent','data-cell':s.port+':'+index},undefined,svg);}}
                const nsPerTick = factor(v.trace);
                const changes = s.changes, first = afterTime(changes, g.start / nsPerTick);
                const last = afterTime(changes, (g.start + g.span) / nsPerTick);
                if (!editable && last - first > g.plot * 3) {
                    this.drawDenseWave(svg, s, g, y, tone, pending ? .37 : 1);
                    return;
                }
                const events = editable
                    ? this.prepared.inputs[source.port].map((value, i) => [i * this.prepared.stepNs, s.parent ? value[s.bit] : value]).filter((event, i, list) => !i || event[1] !== list[i - 1][1])
                    : changes.slice(first, last).map(([t, bits]) => [t * nsPerTick, bits]);
                const stops = [g.start,...events.map(([ns])=>ns).filter(ns=>ns>g.start&&ns<g.start+g.span),g.start+g.span], clipped=[...new Set(stops)].sort((a,b)=>a-b);
                let previous=null;
                for(let i=0;i<clipped.length-1;i++){const a=clipped[i],b=clipped[i+1],bits=this.raw(s,a+1e-9),x=g.label+(a-g.start)/g.span*g.plot,x2=g.label+(b-g.start)/g.span*g.plot,unknown=/[xz]/i.test(bits),opacity=pending&&!editable?.3:1;
                    if(s.width===1){if(bits==='1'&&!pending)svgEl('rect',{x,y:y+3,width:x2-x,height:Math.max(0,g.row-18),fill:tone,class:'wave-high','pointer-events':'none'},undefined,svg);const yy=y+(unknown?g.row*.35:bits==='1'?3:g.row-15);svgEl('line',{x1:x,x2,y1:yy,y2:yy,stroke:unknown?'var(--wave-unknown)':tone,'stroke-width':1.8,opacity,'stroke-dasharray':unknown?'3 2':''},undefined,svg);if(previous!==null)svgEl('line',{x1:x,x2:x,y1:previous,y2:yy,stroke:tone,opacity},undefined,svg);previous=yy;}
                    else{const cut=Math.min(4,(x2-x)/3);svgEl('path',{d:`M${x},${y+g.row*.35} L${x+cut},${y+g.row*.35-12} H${x2-cut} L${x2},${y+g.row*.35} L${x2-cut},${y+g.row*.35+12} H${x+cut} Z`,fill:'var(--secondary)',stroke:tone,opacity},undefined,svg);if(x2-x>g.font*2){const value=this.display(bits,s),fit=Math.max(1,Math.floor((x2-x-10)/(g.font*.61))),text=svgEl('text',{x:x+6,y:y+g.row*.35+4,class:'wave-bus'},value.length>fit?value.slice(0,Math.max(0,fit-1))+'…':value,svg);svgEl('title',{},value,text);}}
                    if(editable&&!s.parent&&s.width===1&&x2-x>g.font*1.7)svgEl('text',{x:(x+x2)/2,y:y+g.row*.55,'text-anchor':'middle',class:'wave-cell-value'},bits,svg);
                }
            });
            const resolution = this.geo ? this.geo.span / this.geo.plot : this.end() / 1000, difference = cursorText(Math.abs(v.cursor - v.cursorB), resolution);
            const cursors = this.end() > 0 ? [['A',v.cursor,'--cursor-a'],['B',v.cursorB,'--cursor-b']].filter(([name]) => this.cursorShown(name)) : [];
            const times = cursors.filter(([,ns]) => ns >= g.start && ns <= g.start + g.span);
            const close = times.length === 2 && Math.abs(v.cursor - v.cursorB) / g.span * g.plot < 27;
            for (const [name, ns, color] of times) {
                const x = g.label + (ns - g.start) / g.span * g.plot, y = name === 'B' && close ? 24 : 3;
                const flagX = Math.min(g.width - 21, x - 10), label = 'Ocultar cursor ' + name;
                svgEl('line', { x1:x,x2:x,y1:y+17,y2:height,stroke:'var(--background)','stroke-width':4 }, undefined, svg);
                svgEl('line', { x1:x,x2:x,y1:y+17,y2:height,stroke:`var(${color})`,'stroke-width':1.8,'stroke-dasharray':name==='B'?'5 3':'','data-cursor':name }, undefined, svg);
                const flag = svgEl('g', { 'data-wave-cursor-flag':name, role:'button', tabindex:0, 'aria-label':label }, undefined, svg);
                svgEl('rect', { x:flagX,y,width:20,height:17,rx:2,fill:'var(--background)',stroke:`var(${color})` }, undefined, flag);
                svgEl('text', { x:flagX+10,y:y+13,'text-anchor':'middle',class:'cursor-flag' }, name, flag);
                svgEl('title', {}, label, flag);
            }
            for (const [name, ns] of cursors) { svg.setAttribute('data-wave-time-' + name.toLowerCase(), time(ns)); }
            if (cursors.length === 2) { svg.setAttribute('data-wave-delta', difference); }
            // Swap the complete diagram so the scroll container never collapses during a render.
            host.replaceChildren(svg);
            $('cursorTime').max=this.end();$('cursor').max=this.end();$('cursor').value=this.readTime();$('time').textContent=time(this.readTime());$('wavePan').max=Math.max(0,this.end()-g.span);$('wavePan').value=v.start;$('waveWindow').textContent=time(g.start)+' – '+time(g.start+g.span);
            $('readCursorLabel').textContent=v.hiddenCursors[v.active] ? 'Cursores ocultos' : 'Valores en '+v.active+' · '+cursorText(this.readTime(), resolution);if(document.activeElement!==$('cursorTime'))$('cursorTime').value=cursorValue(this.readTime(), resolution);
            $('timeA').textContent=cursorText(v.cursor, resolution);$('timeB').textContent=cursorText(v.cursorB, resolution);$('deltaTime').textContent='Δt '+difference;
            if (!this.simple) { this.overview(); }
            $('waveZoomValue').textContent=Number((v.zoom*100).toFixed(1))+' %';
            this.updateSelection();
            this.buttons();
            if (host.scrollTop !== scroll) { host.scrollTop = scroll; }
            if (page && page.scrollTop !== pageScroll) { page.scrollTop = pageScroll; }
        }
        drawDenseWave(svg, signal, g, y, tone, opacity) {
            const columns = Math.max(1, Math.round(g.plot)), tick = factor(this.view.trace);
            const low = y + g.row - 15, high = y + 3, center = (low + high) / 2;
            let stable = '', activity = '', unknown = '';
            for (let col = 0; col < columns; col++) {
                const from = g.start + col / columns * g.span, to = from + g.span / columns;
                const left = g.label + col / columns * g.plot, right = left + g.plot / columns;
                const index = afterTime(signal.changes, from / tick);
                if (afterTime(signal.changes, to / tick) > index) {
                    activity += 'M' + left + ' ' + high + 'H' + right + 'V' + low + 'H' + left + 'Z';
                } else {
                    const bits = this.raw(signal, from);
                    const level = signal.width > 1 ? center : bits === '1' ? high : bits === '0' ? low : center;
                    const line = 'M' + left + ' ' + level + 'H' + right;
                    if (/[xz]/i.test(bits)) { unknown += line; } else { stable += line; }
                }
            }
            if (stable) { svgEl('path', { d:stable, fill:'none', stroke:tone, opacity }, undefined, svg); }
            if (unknown) { svgEl('path', { d:unknown, fill:'none', stroke:'var(--wave-unknown)', opacity }, undefined, svg); }
            if (activity) {
                const path = svgEl('path', { d:activity, fill:tone, opacity:.48 * opacity, class:'wave-dense' }, undefined, svg);
                svgEl('title', {}, 'Actividad agrupada por píxel. Acerca para ver las transiciones.', path);
            }
        }
        pointer(event, down) {
            if (down && (event.button > 0 || event.target?.closest?.('[data-wave-bus], [data-wave-cursor-flag]'))) { return; }
            const point = this.hit(event);
            if (!point) { return; }
            const { x, y, ns, signal, g } = point, v = this.view, host = $('waveDiagram');
            if (down) { this.closeBusEditor(); this.stop(); }
            if (this.panDrag) {
                this.panTo(this.panDrag.start - (event.clientX - this.panDrag.x) / g.plot * g.span, true);
                return;
            }
            if (down && !event.shiftKey && (!this.simple && v.tool === 'hand' && x >= g.label || event.altKey)) {
                this.panDrag = { start:v.start, x:event.clientX };
                host.setPointerCapture?.(event.pointerId); event.preventDefault(); return;
            }
            const name = signal && (signal.parent || signal).name;
            if (x < g.label || v.hiddenCursors[v.active] && v.tool !== 'edit') {
                if (down && name && v.selected !== name) {
                    v.selected = name;
                    this.updateSelection();
                    if (!this.simple) { this.overview(); }
                    this.buttons();
                }
                return;
            }
            if (name && down) { v.selected = name; }
            if (this.simple || this.cursorDrag || v.tool !== 'edit' || event.shiftKey || !signal || signal.parent || !this.editable(signal)) {
                if (v.hiddenCursors[v.active]) { this.updateSelection(); return; }
                if (!down && !this.cursorDrag) { return; }
                if (down) {
                    const xAt = t => g.label + (t-g.start) / g.span * g.plot;
                    if (!this.simple && y < 38 && !event.shiftKey) {
                        if (this.cursorShown('A') && Math.abs(x - xAt(v.cursor)) < 12) { v.active = 'A'; }
                        else if (this.cursorShown('B') && Math.abs(x - xAt(v.cursorB)) < 12) { v.active = 'B'; }
                    }
                    if (!this.simple && event.shiftKey && this.cursorShown('B')) { v.active = 'B'; }
                    this.cursorDrag = v.active; host.setPointerCapture?.(event.pointerId);
                }
                this.placeCursor(ns, this.cursorDrag); event.preventDefault(); return;
            }
            if (!down && this.paint?.port !== signal.port) { return; }
            const index = Math.min(this.prepared.steps - 1, Math.floor(ns / this.prepared.stepNs));
            const values = this.prepared.inputs[signal.port];
            this.moveCursor(index * this.prepared.stepNs);
            if (down) {
                const next = signal.width === 1
                    ? String(this.brush === 'toggle' ? 1 - Number(values[index]) : this.brush)
                    : busValue($('driveValue').value, signal.width, 'dec');
                this.paint = { port:signal.port, bits:next, origin:index, last:index };
                host.setPointerCapture?.(event.pointerId);
            }
            if (signal.width > 1 && index === this.paint.origin && this.paint.last === index) {
                this.draw(); event.preventDefault(); return;
            }
            if (this.paint.bits === undefined) {
                this.paint = null;
                this.driver.notice('El valor de arrastre no cabe en ' + signal.width + ' bits.');
                return;
            }
            let changed = false;
            for (let i = Math.min(this.paint.last, index); i <= Math.max(this.paint.last, index); i++) {
                if (values[i] !== this.paint.bits) { values[i] = this.paint.bits; changed = true; }
            }
            this.paint.last = index;
            if (changed) { this.schedule(); } else { this.draw(); }
            event.preventDefault();
        }
        panTo(ns, defer = false) {
            if (!this.end() || this.view.zoom <= 1) { return; }
            this.view.start = ns;
            if (!defer) { this.draw(); this.persist(); return; }
            if (!this.panFrame) {
                this.panFrame = animationFrame(() => { this.panFrame = undefined; this.draw(); });
            }
        }
        placeCursor(ns,which=this.view.active){const v=this.view;if(!this.simple&&v.snap){const s=this.signals().find(s=>s.name===v.selected);if(s?.changes?.length){const f=factor(v.trace);ns=s.changes.reduce((best,[t])=>Math.abs(t*f-ns)<Math.abs(best-ns)?t*f:best,s.changes[0][0]*f);}}ns=Math.max(0,Math.min(this.end(),ns));if(which==='B')v.cursorB=ns;else v.cursor=ns;this.draw();}
        bindOverview(){let drag;const host=$('waveOverview');host.addEventListener('pointerdown',event=>{const r=host.getBoundingClientRect(),v=this.view,g=this.geometry();if(!this.end())return;const ns=(event.clientX-r.left)/r.width*this.end();drag={x:event.clientX,start:v.start,width:r.width,span:g.span,side:event.target.getAttribute('data-handle')};if(!drag.side&&(ns<v.start||ns>v.start+g.span)){v.start=Math.max(0,ns-g.span/2);drag.start=v.start;this.draw();}host.setPointerCapture?.(event.pointerId);event.preventDefault();});host.addEventListener('pointermove',event=>{if(!drag)return;const v=this.view,dt=(event.clientX-drag.x)/drag.width*this.end(),min=this.end()/4096;if(drag.side==='left'){const right=drag.start+drag.span;v.start=Math.max(0,Math.min(right-min,drag.start+dt));v.zoom=this.end()/(right-v.start);}else if(drag.side==='right'){v.start=drag.start;const span=Math.max(min,Math.min(this.end()-v.start,drag.span+dt));v.zoom=this.end()/span;}else v.start=drag.start+dt;this.draw();});host.addEventListener('pointerup',()=>drag=null);host.addEventListener('pointercancel',()=>drag=null);}
        overview() {
            const host = $('waveOverview'), end = this.end(), v = this.view;
            if (!end) { host.replaceChildren(); return; }
            const width = Math.max(230, host.clientWidth || 700);
            const svg = svgEl('svg', { width, height:34, viewBox:'0 0 ' + width + ' 34', role:'img', 'aria-label':'Ventana temporal' });
            const signal = this.signals().find(s => s.name === v.selected) || this.signals()[0];
            if (signal?.changes?.length) {
                const tick = factor(v.trace), points = Math.min(768, width);
                const changes = signal.changes.length <= points
                    ? signal.changes.map(([t,bits]) => [t * tick, bits])
                    : Array.from({ length:points + 1 }, (_, index) => {
                        const ns = index * end / points;
                        return [ns, at(signal, ns, v.trace)];
                    });
                let path = '';
                for (const [ns, bits] of changes) {
                    const x = ns / end * width, y = bits.at(-1) === '1' ? 7 : 24;
                    path += path ? ' H' + x + ' V' + y : 'M' + x + ' ' + y;
                }
                svgEl('path', { d:path + ' H' + width, fill:'none', stroke:'var(--muted)', 'stroke-width':1 }, undefined, svg);
            }
            const left = v.start / end * width, right = (v.start + this.geometry().span) / end * width;
            svgEl('rect', { x:left,y:2,width:right-left,height:30,fill:'var(--selected)','fill-opacity':.3,stroke:'var(--muted)' }, undefined, svg);
            for (const [side,x] of [['left',left],['right',right]]) {
                svgEl('rect', { x:Math.max(0,Math.min(width-6,x-3)),y:4,width:6,height:26,fill:'var(--muted)','data-handle':side }, undefined, svg);
            }
            host.replaceChildren(svg);
        }
        schedule() { if(!this.prepared)return;this.revision++;this.views.interactive.error='';this.pending=true;clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),180);this.draw(); }
        flush() { if(!this.pending||!this.prepared||this.busy||this.inflight)return;this.pending=false;this.inflight=true;this.updateActivity();this.send('interactiveRun',{target:this.prepared.target,session:this.prepared.session,steps:this.prepared.steps,stepNs:this.prepared.stepNs,inputs:this.prepared.inputs,revision:this.revision}); }
        resizeInputs() { if(!this.prepared)return;const steps=Number($('stepCount').value),stepNs=Number($('stepNs').value);if(!Number.isInteger(stepNs)||stepNs<1||stepNs>1000000){this.driver.notice('El paso debe ser un entero entre 1 y 1000000 ns.');return;}for(const values of Object.values(this.prepared.inputs)){while(values.length<steps)values.push(values.at(-1));values.length=steps;}this.prepared.steps=steps;this.prepared.stepNs=stepNs;this.schedule(); }
        preset(kind) {
            if (!this.prepared) { return; }
            const inputs = this.signals().filter(signal => this.editable(signal) && (kind === 'random' || signal.width === 1));
            const signal = inputs.find(signal => signal.name === this.view.selected)
                || (kind === 'clock' ? inputs.find(signal => /clk|clock/i.test(signal.port)) : undefined);
            if (!signal) { return; }
            const half = Math.min(this.prepared.steps, Math.max(1, Math.floor(Number($('clockHalfSteps').value) || 1)));
            this.prepared.inputs[signal.port] = this.prepared.inputs[signal.port].map((_, index) => {
                if (kind === 'random') { return Array.from({ length:signal.width }, () => Math.random() < .5 ? '0' : '1').join(''); }
                return kind === 'pulse' ? String(Number(index < 2)) : String(Math.floor(index / half) % 2);
            });
            this.schedule();
        }
        zoom(multiplier,pointer){const v=this.view,anchor=pointer?.ns??(v.active==='B'?v.cursorB:v.cursor),ratio=pointer?.ratio??.5;v.zoom=Math.max(.125,Math.min(4096,v.zoom*multiplier));const span=(this.end()||1)/Math.max(1,v.zoom);v.start=v.zoom<=1?0:Math.max(0,Math.min(this.end()-span,anchor-span*ratio));this.draw();this.persist();}
        revealCursor() { const span=(this.end()||1)/Math.max(1,this.view.zoom);const ns=this.view.active==='B'?this.view.cursorB:this.view.cursor;if(ns<this.view.start||ns>this.view.start+span)this.view.start=Math.max(0,ns-span*.3); }
        eventSeries(signal) {
            if (this.editable(signal)) {
                const changes = this.prepared.inputs[signal.port].map((bits, index) => [index * this.prepared.stepNs, bits])
                    .filter((item, index, list) => !index || item[1] !== list[index-1][1]);
                return { changes, tick:1 };
            }
            return { changes:signal.changes, tick:factor(this.view.trace) };
        }
        clockEdge(backward) {
            const kind = this.view.edgeKind;
            if (kind === 'none') { return; }
            const signal = this.signals().find(item => item.name === $('clock').value);
            if (!signal || this.mode === 'interactive' && this.accepted !== this.revision) { return; }
            this.stop();
            const { changes, tick } = this.eventSeries(signal);
            const time = this.readTime() / tick, direction = backward ? -1 : 1;
            let index = backward ? afterTime(changes, time - 1e-8) - 1 : afterTime(changes, time + 1e-8);
            if (!backward) { index = Math.max(1, index); }
            for (; index > 0 && index < changes.length; index += direction) {
                const [when, bits] = changes[index], previous = changes[index - 1][1];
                if (kind !== 'fall' && previous === '0' && bits === '1' || kind !== 'rise' && previous === '1' && bits === '0') {
                    this.moveCursor(when * tick);
                    this.revealCursor(); this.draw(); this.persist();
                    return;
                }
            }
        }
        advance(backward) {
            const cursor = this.readTime();
            let next = backward ? 0 : this.end();
            for (const signal of this.signals()) {
                const { changes, tick } = this.eventSeries(signal);
                const index = backward ? afterTime(changes, cursor / tick - 1e-8) - 1 : afterTime(changes, cursor / tick + 1e-8);
                const event = changes[index];
                if (event) { next = backward ? Math.max(next, event[0] * tick) : Math.min(next, event[0] * tick); }
            }
            if (next === cursor) { this.stop(); return; }
            this.moveCursor(next); this.revealCursor(); this.draw();
        }
        playLabel(playing){const b=$('play');b.replaceChildren();const icon=el('span',undefined,b);icon.className='codicon codicon-'+(playing?'debug-pause':'play');icon.setAttribute('aria-hidden','true');b.classList.add('icon-button');b.setAttribute('aria-label',playing?'Pausar':'Reproducir');b.title=playing?'Pausar':'Reproducir';}
        stop() { if(this.playTimer)clearInterval(this.playTimer);this.playTimer=null;this.playLabel(false); }
    }
    globalThis.FpgaeduWaves=Waves;
})();

(() => {
    'use strict';
    const vscode = acquireVsCodeApi();
    const $ = id => document.getElementById(id);
    const gateViewOption = $('rtlView').querySelector('option[value="gates"]');
    const send = (type, extra = {}) => vscode.postMessage({ type, ...extra });
    let project, analysis, busy = false;
    let waves, resultLayout, sidebarTimer, sidebarLast='';
    function changed(){if(!dedicated||dedicated!=='waves')return;clearTimeout(sidebarTimer);sidebarTimer=setTimeout(()=>{if(!globalThis.document?.documentElement||!waves?.projectData)return;resultLayout?.update(waves);const state=waves.sidebarState(),json=JSON.stringify(state);if(json!==sidebarLast){sidebarLast=json;send('waveUi',{state});}},35);}
    const views={project:'Proyecto',schematic:'RTL',fsm:'FSM',waves:'Waves',tools:'Herramientas'};
    let dedicated=views[document.body.dataset.view]?document.body.dataset.view:'';
    const workflow=globalThis.FpgaeduWorkflow?new globalThis.FpgaeduWorkflow({send}):undefined;
    function applyView(view){if(!views[view])return;dedicated=view;document.body.dataset.view=view;document.body.classList.add('dedicated-view');document.querySelector('h1').textContent=views[view];notice('');
        document.querySelectorAll('[role=tabpanel]').forEach(panel=>panel.hidden=panel.id!==view);
        $('workflowProject').hidden=view!=='project';
        $('toolDrawer').hidden=view!=='tools';$('internalViews').hidden=true;
        if(view==='schematic'&&rtlAutoFit)frame(fitSchematic);if(view==='fsm'){if(analysis&&!$('fsmDiagram').querySelector('svg'))showFsm();if(fsmAutoFit)frame(fitFsm);}
    }
    document.querySelectorAll('[data-open-view]').forEach(button=>button.onclick=()=>send('openView',{view:button.dataset.openView}));
    const graphics = new globalThis.FpgaeduGraphics({send,notice,vscode});
    let svgWidth = 1, rtlAutoFit=true, fsmAutoFit=true;
    let currentView='logic', analysisState, netSourceActive=false;
    let cells = [], currentModule = '', selectedCell = '', hierarchy = [], fsmSelection;
    const frame = globalThis.requestAnimationFrame || (fn => fn());
    const node = (tag, text, parent) => { const item = document.createElement(tag); if (text !== undefined) item.textContent = text; if (parent) parent.appendChild(item); return item; };
    const svgNode = (tag, attrs = {}, text, parent) => { const item = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, String(value)); if (text !== undefined) item.textContent = text; if (parent) parent.appendChild(item); return item; };
    function enable() {
        document.querySelectorAll('[data-project]').forEach(item => item.disabled = busy || !project);
        document.querySelectorAll('[data-analysis]').forEach(item => item.disabled = busy || !analysis);
        waves?.buttons();
        document.querySelectorAll('[data-command]:not([data-project]):not([data-analysis])').forEach(item => item.disabled = item.dataset.command === 'cancel' ? !busy : busy);
        $('modules').disabled = busy || !analysis; $('machines').disabled = !analysis?.fsms.length;
        $('cells').disabled = busy || !cells.length;
        $('cellSource').disabled = busy || !cells.find(cell => cell.name === selectedCell)?.source && !cells.find(cell=>cell.name===selectedCell)?.sourceFallback;
        $('saveTools').disabled = busy;
        $('fsmEdit').disabled=busy||!graphics.context?.layout;$('fsmReset').disabled=busy||!graphics.context||!graphics.layouts[graphics.context.key];
        const chosen=cells.find(cell=>cell.name===selectedCell);$('enterModule').disabled=busy||!(chosen?.childModule||Number.isInteger(chosen?.fsmIndex)||chosen?.canAnalyze);
        $('enterModuleText').textContent=Number.isInteger(chosen?.fsmIndex)?'Abrir FSM':currentView==='interface'?'Abrir arquitectura':'Entrar al módulo';$('enterModule').setAttribute('aria-label',$('enterModuleText').textContent);$('enterModule').title=$('enterModuleText').textContent;
        const gateView = analysis?.modules.find(module => module.name === (currentModule || analysis.top))?.gateView;
        if (gateView && !gateViewOption.isConnected) { $('rtlView').append(gateViewOption); }
        if (analysis && !gateView && gateViewOption.isConnected && currentView !== 'gates') { if ($('rtlView').value === 'gates') { $('rtlView').value = 'logic'; } gateViewOption.remove(); }
        $('rtlView').disabled=busy||!project;for(const option of $('rtlView').options)option.disabled=option.value!=='interface'&&(!analysis||analysisState?.stale);
        const available = !!analysis && !analysisState?.stale;
        $('rtlFsm').hidden = !available || !analysis.fsms.length;
        $('rtlNoFsm').hidden = !available || !!analysis.fsms.length;
        $('rtlFsm').textContent = available && analysis.fsms.length ? 'FSM · ' + analysis.fsms.length : 'FSM';
        $('rtlFsm').disabled = busy;
        const drawn=Boolean($('diagram').querySelector('svg'));for(const button of [$('fit'),$('actualSize'),document.querySelector('[data-image-view=schematic]')])button.disabled=busy||!drawn;
        $('parentModule').disabled = busy || hierarchy.length < 2;
    }
    document.querySelectorAll('[data-command]').forEach(button => button.addEventListener('click', () => { if (button.dataset.command === 'simulate') waves.runActive(); else { if (button.dataset.command === 'cancel') waves.cancel(); send(button.dataset.command); } }));
    function tab(id) { if(dedicated){if(id!==dedicated)send('openView',{view:id});return;} if (id === 'waves' && document.querySelector('[data-tab=waves]').getAttribute('aria-selected') !== 'true') document.querySelector('.project-card').open = false; document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === id))); document.querySelectorAll('[role=tabpanel]').forEach(panel => panel.hidden = panel.id !== id); if(id === 'schematic'&&rtlAutoFit) frame(fitSchematic); if(id === 'fsm'&&fsmAutoFit) frame(fitFsm); }
    document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => tab(button.dataset.tab)));
    function notice(text, error = false) {
        const line = String(text || '').split(/\r?\n/)[0].slice(0, 220);
        $('noticeText').textContent = line;
        $('notice').classList.toggle('error', error);
        $('noticeOutput').hidden = !error;
        $('notice').hidden = !line;
    }
    for (const id of ['noticeOutput', 'rtlStatusOutput', 'fsmStatusOutput']) {
        $(id).onclick = () => send('logs');
    }
    $('rtlFsm').onclick = () => tab('fsm');
    function showRtlStatus(status) {
        notice('');
        analysisState = status;
        const labels = {
            running: status?.stale ? 'Actualizando el análisis…' : 'Analizando RTL…',
            stale: 'Análisis desactualizado',
            error: status?.stale ? 'Error de análisis · mostrando el último resultado' : 'Error de análisis RTL',
            interface: 'Interfaz declarada · añade una arquitectura para analizar la lógica'
        };
        for (const prefix of ['rtlStatus', 'fsmStatus']) {
            $(prefix).hidden = !labels[status?.status];
            $(prefix + 'Text').textContent = labels[status?.status] || '';
            $(prefix + 'Output').hidden = status?.status !== 'error';
        }
        if (!analysis?.fsms.length) { showFsmAvailability(); }
        enable();
    }
    function showFsmAvailability() {
        const fsm = analysis?.fsms[Number($('machines').value) || 0];
        $('fsmDiagram').hidden = !fsm;
        document.querySelector('.fsm-table').hidden = !fsm;
        $('fsmHint').classList.toggle('empty-graph', !fsm);
        document.querySelectorAll('.fsm-toolbar > :not(#backToRtl)').forEach(item => { item.hidden = !fsm; });
        if (fsm) {
            $('machines').closest('label').hidden = analysis.fsms.length < 2;
            $('fsmHint').textContent = fsm.states.length + ' estados · ' + fsm.transitions.length + ' transiciones';
        } else {
            $('fsmHint').textContent = analysis && !analysisState?.stale
                ? 'No se detectaron FSM en el diseño de ' + (project?.top || analysis.top) + '.'
                : analysisState?.status === 'interface'
                    ? 'Define la arquitectura de ' + (project?.top || 'la entidad') + ' para buscar máquinas de estados.'
                    : 'Analiza RTL para buscar máquinas de estados.';
        }
    }
    function showProject(data) {
        const changed = project?.path !== data.path;
        if (changed || project?.top !== data.top) { notice(''); }
        waves.project(data);
        project = data;
        if (changed) { clearRoute();analysisState=undefined; graphics.context=null;graphics.setSelection(null);hierarchy=[];fsmSelection=undefined;$('hierarchyPath').replaceChildren();$('fsmSource').disabled=true;$('fsmSelectionTitle').textContent='Selecciona un estado o una transición';$('fsmSelectionCondition').textContent='';analysis = undefined; cells = []; currentModule = ''; selectedCell = ''; $('cells').replaceChildren(); $('cellType').textContent = 'Compuertas y registros del módulo seleccionado'; $('cellPorts').textContent = ''; waves.clear(); $('diagram').replaceChildren(); $('fsmDiagram').replaceChildren(); $('transitions').querySelector('tbody').replaceChildren(); $('modules').replaceChildren(); $('machines').replaceChildren(); }
        const card = $('project'); card.replaceChildren(); node('h2', data.name, card);
        const facts = node('div', undefined, card); facts.className = 'facts';
        for (const [label, value] of [['Lenguaje', data.language.toUpperCase()], ['Placa', data.board], ['Top', data.top], ['Testbench', data.simulation.top]]) { const fact = node('div', undefined, facts); fact.className = 'fact'; node('span', label, fact); node('strong', value, fact); }
        node('p', data.path, card).className = 'path';
        const sources = node('ul', undefined, card); sources.className = 'sources'; data.sources.forEach((file, index) => { const button = node('button', file, node('li', undefined, sources)); button.addEventListener('click', () => send('source', { index })); });
        if(!analysis&&data.interfacePreview&&(changed||currentView==='interface'||!$('diagram').querySelector('svg'))){hierarchy=[{module:data.interfacePreview.module,label:data.top,view:'interface'}];showSvg(data.interfacePreview.svg,data.interfacePreview);}
        if (changed) { showRtlStatus(undefined); }
        $('state').textContent = data.language.toUpperCase(); $('pinBoard').textContent=data.board; $('pinFile').textContent=data.constraintsFile || ''; enable();
    }
    function showAnalysis(data, preserveView = false) {
        notice('');
        const previousMachine = analysis?.fsms[Number($('machines').value) || 0];
        analysis = data;
        if (!preserveView) { hierarchy = [{module:data.top,label:project?.top || data.top}]; }
        $('modules').replaceChildren(); $('machines').replaceChildren();
        const machine = data.fsms.findIndex(fsm => previousMachine?.module === fsm.module && previousMachine?.cell === fsm.cell);
        for (const module of data.modules) { const option = node('option', `${module.label||module.name} · ${module.cells} celdas`, $('modules')); option.value = module.name; option.selected = module.name === data.top; }
        const machineNames=data.fsms.map((fsm,index)=>`${data.modules.find(module=>module.name===fsm.module)?.label||fsm.module.replace(/^.*\\/, '')} · ${/\\([^$\\]+)\$\d*$/.exec(fsm.cell)?.[1]||'FSM '+(index+1)}`);
        machineNames.forEach((name, index) => { const option = node('option', machineNames.indexOf(name)===machineNames.lastIndexOf(name)?name:name+' '+(index+1), $('machines')); option.value = index; });
        $('schematicHint').textContent = `${data.modules.length} módulos. Selecciona uno para explorar su esquema; Ajustar muestra el conjunto y 1:1 recupera el tamaño original.`;
        if (machine >= 0) { $('machines').value = machine; }
        fsmSelection = undefined;
        const oldFsmScale = !fsmAutoFit && preserveView && machine >= 0;
        if (!dedicated || dedicated === 'fsm') { showFsm(oldFsmScale, true); }
        enable();
    }
    // Synthesis renames specialized modules (GHDL: sweep_fsm_6, Yosys: $paramod\\sweep_fsm\\N=…): show the source name.
    function moduleLabel(module){return analysis?.modules?.find(item=>item.name===module)?.label||String(module||'').replace(/^\$paramod\$?[0-9a-f]*\\/,'').replace(/\\.*$/,'');}
    $('modules').addEventListener('change',()=>{hierarchy=[{module:$('modules').value,label:moduleLabel($('modules').value),view:'interface'}];requestRtl($('modules').value,'interface');});
    function requestRtl(module,view){if(!analysis&&view==='interface'&&project?.interfacePreview?.module===module){showSvg(project.interfacePreview.svg,project.interfacePreview);return;}send('module',{module,view});}
    $('rtlView').onchange=()=>{const view=$('rtlView').value;if(hierarchy.length)hierarchy.at(-1).view=view;requestRtl(currentModule||project?.top,view);};
    $('backToRtl').onclick=()=>tab('schematic');
    $('machines').addEventListener('change', () => showFsm());
    function showSvg(source, metadata = {}) {
        // HDL identifiers are untrusted text. Keep scripts/foreign HTML/external references out.
        const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
        const svg = parsed.documentElement;
        if (svg.localName !== 'svg' || parsed.querySelector('parsererror')) { notice('SVG no válido.', true); return; }
        notice('');
        svg.querySelectorAll('script,foreignObject,iframe,object,embed,image').forEach(item => item.remove());
        [svg, ...svg.querySelectorAll('*')].forEach(item => { for (const attr of [...item.attributes]) { if (/^on/i.test(attr.name) || (/href$/i.test(attr.name) && !attr.value.startsWith('#'))) item.removeAttribute(attr.name); } });
        svgWidth = Number.parseFloat(svg.getAttribute('width')) || 900;
        if (!svg.hasAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${svgWidth} ${Number.parseFloat(svg.getAttribute('height')) || 400}`);
        svg.style.width = `${svgWidth * Number($('zoom').value) / 100}px`; svg.style.height = 'auto';
        const scroller = $('diagram'), scroll = { left: scroller.scrollLeft, top: scroller.scrollTop };
        scroller.replaceChildren(document.importNode(svg, true));
        cells = metadata.cells || []; links = metadata.links || { instances:{}, ports:{} }; currentModule = metadata.module || $('modules').value;currentView=metadata.view||'logic';if(currentView==='gates'&&!gateViewOption.isConnected)$('rtlView').append(gateViewOption);$('rtlView').value=currentView.startsWith('block:')?'blocks':currentView;$('schematicHint').hidden=true;
        if ([...$('modules').options].some(option => option.value === currentModule)) $('modules').value = currentModule;
        const names = new Set(cells.map(cell => cell.name));
        $('diagram').querySelectorAll('g[id]').forEach(group=>{const name=group.id.slice(5),kind=group.dataset.kind,type=group.getAttribute('s:type');if(group.id.startsWith('cell_')&&!names.has(name)&&(kind==='constant'||type==='split'||type==='join'))cells.push({name,type:kind==='constant'?'Constante':'Conexión de bus',label:kind==='constant'?'Constante · '+(group.querySelector('text')?.textContent||name):'Conexión de bus',ports:[],source:false,sourceKind:'related',sourceFallback:true});});
        $('cells').replaceChildren(); node('option', 'Selecciona una compuerta', $('cells')).value = '';
        cells.forEach(cell => { node('option', cell.label||`${cell.entity||cell.type} · ${cell.name==='__fpgaedu_interface__'?'interfaz':cell.name}`, $('cells')).value = cell.name; });
        const indexed = new Map(cells.map(cell => [cell.name, cell]));
        $('diagram').querySelectorAll('g[id]').forEach(group => { const id = group.getAttribute('id'); const cell = id.startsWith('cell_') && indexed.get(id.slice(5)); if (cell) { group.dataset.cell = cell.name;
            const caption = cell.label || cell.name;
            svgNode('title', {}, caption, group);
            group.setAttribute('role','button'); group.setAttribute('aria-label',caption); group.setAttribute('tabindex','0'); } });
        if(!hierarchy.length || hierarchy.at(-1).module !== currentModule) hierarchy=[{module:currentModule,label:moduleLabel(currentModule),view:currentView}];
        hierarchy.at(-1).view=currentView;
        $('hierarchyPath').replaceChildren(); hierarchy.forEach((item,index) => { const [name,...detail]=item.label.split(' · ');const button=node('button',name,$('hierarchyPath'));button.title=item.label;if(detail.length)node('small',' · '+detail.join(' · '),button);if(index===hierarchy.length-1)button.setAttribute('aria-current','location');button.addEventListener('click',()=>{hierarchy=hierarchy.slice(0,index+1);requestRtl(item.module,item.view||'logic');}); });
        $('hierarchyPath').scrollLeft=$('hierarchyPath').scrollWidth;
        selectCell(''); enable(); describeDrawing();
        if (metadata.preserveView && !rtlAutoFit) { scroller.scrollLeft = scroll.left; scroller.scrollTop = scroll.top; }
        else { rtlAutoFit = true; frame(fitSchematic); }
        applyPendingFollow();
    }
    function zoom(value,manual=true) { if(manual)rtlAutoFit=false;value = Math.max(1, Math.min(1600, Math.round(value))); $('zoom').value = value; $('zoomValue').textContent = value + ' %'; const svg = $('diagram').querySelector('svg'); if (svg) svg.style.width = `${svgWidth * value / 100}px`; drawMap(); }
    $('zoom').addEventListener('input', () => zoom(Number($('zoom').value)));
    function fitSchematic() { const svg=$('diagram').querySelector('svg');if(!svg)return;const box=svg.viewBox?.baseVal, height=box?.height || Number.parseFloat(svg.getAttribute('height')) || 400;zoom(Math.min((($('diagram').clientWidth || 700)-30)/svgWidth,(($('diagram').clientHeight || 350)-30)/height)*100,false);$('diagram').scrollTop=0;$('diagram').scrollLeft=0; }
    $('fit').addEventListener('click',()=>{rtlAutoFit=true;fitSchematic();});
    // The legend shows only what is drawn, and the map gets its copy of the drawing.
    function describeDrawing() {
        const kinds = new Set([...$('diagram').querySelectorAll('g[data-kind]')].map(group => group.dataset.kind));
        for (const item of document.querySelectorAll('[data-legend]')) item.hidden = Boolean(kinds.size) && !kinds.has(item.dataset.legend);
        const drawing = $('diagram').querySelector('svg')?.cloneNode(true);
        if (drawing) {
            drawing.querySelectorAll('title,[data-ui-only]').forEach(item => item.remove());
            drawing.querySelectorAll('*').forEach(item => { for (const attr of ['id', 'tabindex', 'role', 'data-cell', 'data-rtl-net', 'data-rtl-bits']) item.removeAttribute(attr); });
            drawing.removeAttribute('style'); drawing.setAttribute('width', '100%'); drawing.setAttribute('height', '100%');
        }
        $('rtlMapDrawing').replaceChildren(...(drawing ? [drawing] : []));
    }
    // The map appears only while the diagram is larger than its window.
    const mapSize = { width: 190, height: 150 };
    function drawMap() {
        const host = $('diagram'), svg = host.querySelector('svg'), map = $('rtlMap');
        const big = svg && $('rtlMapDrawing').firstChild && (host.scrollWidth > host.clientWidth + 4 || host.scrollHeight > host.clientHeight + 4);
        map.hidden = !big; if (!big) return;
        const drawn = svg.getBoundingClientRect(), view = host.getBoundingClientRect(); if (!drawn.width || !drawn.height) return;
        const k = Math.min(mapSize.width / drawn.width, mapSize.height / drawn.height);
        map.style.width = drawn.width * k + 'px'; map.style.height = drawn.height * k + 'px';
        const clamp = (value, max) => Math.max(0, Math.min(max, value)), left = clamp(view.left - drawn.left, drawn.width), top = clamp(view.top - drawn.top, drawn.height);
        const frameStyle = $('rtlMapView').style;
        frameStyle.left = left * k + 'px'; frameStyle.top = top * k + 'px';
        frameStyle.width = (clamp(view.right - drawn.left, drawn.width) - left) * k + 'px'; frameStyle.height = (clamp(view.bottom - drawn.top, drawn.height) - top) * k + 'px';
    }
    $('diagram').addEventListener('scroll', drawMap);
    function mapMove(event) {
        const host = $('diagram'), map = $('rtlMap').getBoundingClientRect(), drawn = host.querySelector('svg')?.getBoundingClientRect(), view = host.getBoundingClientRect();
        if (!drawn || !map.width) return;
        rtlAutoFit = false;
        host.scrollLeft += drawn.left + (event.clientX - map.left) / map.width * drawn.width - (view.left + view.width / 2);
        host.scrollTop += drawn.top + (event.clientY - map.top) / map.height * drawn.height - (view.top + view.height / 2);
    }
    $('rtlMap').addEventListener('pointerdown', event => { event.preventDefault(); $('rtlMap').setPointerCapture?.(event.pointerId); mapMove(event); });
    $('rtlMap').addEventListener('pointermove', event => { if (event.buttons & 1) mapMove(event); });
    // Drag to move; a press that did not move is still a click.
    let drag, dragged = false;
    $('diagram').addEventListener('pointerdown', event => { dragged = false; if (event.button !== 0) return; const host = $('diagram'); drag = { x: event.clientX, y: event.clientY, left: host.scrollLeft, top: host.scrollTop }; });
    window.addEventListener('pointermove', event => {
        if (!drag) return; const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (!(event.buttons & 1)) { drag = undefined; $('diagram').classList.remove('rtl-dragging'); return; }
        if (!dragged && Math.hypot(dx, dy) < 5) return;
        dragged = true; rtlAutoFit = false; $('diagram').classList.add('rtl-dragging'); $('diagram').scrollLeft = drag.left - dx; $('diagram').scrollTop = drag.top - dy;
    });
    window.addEventListener('pointerup', () => { drag = undefined; $('diagram').classList.remove('rtl-dragging'); });
    $('diagram').addEventListener('click', event => { if (dragged) { dragged = false; event.stopImmediatePropagation(); } }, true);
    $('actualSize').addEventListener('click', () => zoom(100));
    function selectCell(name) {
        clearRoute();
        const cell = cells.find(item => item.name === name); document.body.classList.toggle('rtl-has-selection',Boolean(cell)); selectedCell = cell?.name || ''; $('cells').value = selectedCell;
        $('cellType').textContent = cell ? cell.label||`${cell.entity||cell.type} · ${cell.name==='__fpgaedu_interface__'?'interfaz':cell.name}` : 'Compuertas y registros del módulo seleccionado';
        $('cellPorts').textContent = cell ? cell.ports.join(' · ') : '';
        const approximate = cell?.sourceKind === 'module' || cell?.sourceKind === 'related';
        $('cellInspector').hidden = !approximate;
        $('cellHint').textContent = cell?.sourceKind === 'module' ? 'Origen aproximado · declaración del módulo' : approximate ? 'Origen asociado' : '';
        $('diagram').querySelectorAll('[data-selection-overlay]').forEach(item=>item.remove());
        $('diagram').querySelectorAll('[data-cell]').forEach(group => {const selected=group.dataset.cell===selectedCell;group.classList.toggle('rtl-selected',selected);if(selected)graphics.decorate(group,'rtl');});
        if (cell && (!analysisState?.stale || currentView === 'interface')) send('source', { module: currentModule, cell: selectedCell,...(currentView==='logic'?{}:{view:currentView}) });
        enable();
    }
    // Following a wire across levels: links come with every diagram (instance pins and module ports with their bits).
    let links = { instances:{}, ports:{} }, pendingFollow;
    function routeFor(bits) {
        const wanted = new Set((bits || []).map(String)); let best, score = 0;
        for (const selector of ['.rtl-net-hit[data-rtl-net]', '[data-rtl-net]']) {
            $('diagram').querySelectorAll(selector).forEach(item => { const count = item.dataset.rtlNet.split(',').filter(bit => wanted.has(bit)).length; if (count > score) { score = count; best = item; } });
            if (best) { return best; }
        }
    }
    function followOptions(route) {
        const bits = new Set(route.dataset.rtlNet.split(',')), touches = list => (list || []).some(bit => bits.has(String(bit))), options = [];
        for (const [cell, info] of Object.entries(links.instances || {})) for (const [pin, pinBits] of Object.entries(info.pins || {})) if (touches(pinBits)) options.push({ kind:'down', cell, pin, child:info.child });
        const parentIndex = hierarchy.map(item => item.module).lastIndexOf(hierarchy.findLast(item => item.module !== currentModule)?.module);
        const instance = hierarchy.findLast(item => item.module === currentModule && item.instance)?.instance;
        if (parentIndex >= 0 && instance) for (const [port, portBits] of Object.entries(links.ports || {})) if (touches(portBits)) options.push({ kind:'up', port, instance, parentIndex });
        return options;
    }
    function follow(option) {
        if (option.kind === 'down') {
            const entity = cells.find(cell => cell.name === option.cell)?.entity;
            hierarchy.push({ module:option.child, label:entity ? option.cell + ' · ' + entity : option.cell, view:'logic', instance:option.cell });
            pendingFollow = { port:option.pin }; requestRtl(option.child, 'logic');
        } else {
            hierarchy = hierarchy.slice(0, option.parentIndex + 1);
            const parent = hierarchy.at(-1); if (parent.view === 'interface') parent.view = 'logic';
            pendingFollow = { instance:option.instance, pin:option.port }; requestRtl(parent.module, parent.view || 'logic');
        }
    }
    function applyPendingFollow() {
        if (!pendingFollow) return;
        const wanted = pendingFollow; pendingFollow = undefined;
        const bits = wanted.instance ? links.instances?.[wanted.instance]?.pins?.[wanted.pin] : links.ports?.[wanted.port];
        const route = bits && routeFor(bits);
        if (route) selectRoute(route);
    }
    function clearRoute() {
        if (netSourceActive) { send('clearSource'); netSourceActive = false; }
        $('diagram').classList.remove('rtl-tracing');
        $('diagram').querySelectorAll('.rtl-route-selected,.rtl-route-endpoint,.rtl-route-pin').forEach(item => {
            item.classList.remove('rtl-route-selected', 'rtl-route-endpoint', 'rtl-route-pin');
        });
        $('rtlRoute').hidden = true;
        $('rtlRoute').textContent = '';
        $('rtlRouteBar').hidden = true; $('rtlFollow').replaceChildren();
    }
    function selectRoute(route) {
        if (selectedCell) { send('clearSource'); }
        selectCell('');
        const bits = new Set(route.dataset.rtlNet.split(','));
        const overlaps = value => value?.split(',').some(bit => bits.has(bit));
        const plot = $('diagram');
        plot.classList.add('rtl-tracing');
        plot.querySelectorAll('[data-rtl-net]').forEach(item => {
            item.classList.toggle('rtl-route-selected', Boolean(overlaps(item.dataset.rtlNet)));
        });
        plot.querySelectorAll('[data-rtl-bits]').forEach(item => {
            item.classList.toggle('rtl-route-endpoint', Boolean(overlaps(item.dataset.rtlBits)));
        });
        plot.querySelectorAll('[data-rtl-pin-bits]').forEach(item => {
            item.classList.toggle('rtl-route-pin', Boolean(overlaps(item.dataset.rtlPinBits)));
        });
        $('rtlRoute').textContent = (route.dataset.rtlLabel || 'Señal seleccionada') + (route.dataset.rtlFlow ? ' — ' + route.dataset.rtlFlow : '') + ' · Ctrl+clic: ver HDL';
        $('rtlRoute').title = 'Ctrl/Cmd+clic en el cable: ver dónde se asigna en el HDL';
        $('rtlRoute').hidden = false;
        $('rtlRouteText').textContent = (route.dataset.rtlLabel || 'Señal seleccionada') + (route.dataset.rtlFlow ? ' — ' + route.dataset.rtlFlow : '');
        $('rtlRouteText').title = 'Ctrl/Cmd+clic en el cable: ver dónde se asigna en el HDL';
        $('rtlFollow').replaceChildren();
        for (const option of followOptions(route)) {
            const text = option.kind === 'down' ? '↳ Entrar por ' + option.cell + '.' + option.pin : '↑ Subir por ' + option.instance + '.' + option.port;
            const button = node('button', text, $('rtlFollow'));
            button.title = option.kind === 'down' ? 'Abrir ' + option.cell + ' con esta señal seleccionada' : 'Volver al módulo padre con esta señal seleccionada';
            button.addEventListener('click', event => { event.stopPropagation(); follow(option); });
        }
        $('rtlRouteBar').hidden = false;
    }
    function locateRoute(route) {
        netSourceActive = true;
        send('netSource', { projectPath:project?.path, module:currentModule, view:currentView,
            bits:route.dataset.rtlNet.split(',').map(Number),
            cells:[...$('diagram').querySelectorAll('.rtl-route-endpoint[data-cell]')].map(cell => cell.dataset.cell) });
    }
    $('diagram').addEventListener('click', event => {
        const route = event.target.closest('[data-rtl-net]');
        if (route) { selectRoute(route); if (event.ctrlKey || event.metaKey) { locateRoute(route); } return; }
        const group = event.target.closest('[data-cell]');
        if (!group && selectedCell) { send('clearSource'); }
        selectCell(group?.dataset.cell || '');
    });
    $('diagram').addEventListener('keydown', event => {
        const route = event.target.closest('[data-rtl-net]');
        if (route && ['Enter',' '].includes(event.key)) {
            event.preventDefault(); selectRoute(route); if (event.ctrlKey || event.metaKey) { locateRoute(route); } return;
        }
        const group = event.target.closest('[data-cell]');
        if (!group || !['Enter',' '].includes(event.key)) { return; }
        event.preventDefault(); selectCell(group.dataset.cell);
        if (event.key === 'Enter') { enterModule(); }
    });
    $('cells').addEventListener('change', () => selectCell($('cells').value));
    $('cellSource').addEventListener('click', () => send('source', { module: currentModule, cell: selectedCell,...(currentView==='logic'?{}:{view:currentView}) }));
    function enterModule(){
        const cell=cells.find(item=>item.name===selectedCell);if(!cell)return;
        if(cell.blockView){hierarchy.push({module:currentModule,label:cell.blockName+' · '+cell.label.split(' · ')[0].toLowerCase(),view:cell.blockView,instance:hierarchy.at(-1)?.instance});requestRtl(currentModule,cell.blockView);return;}
        if(Number.isInteger(cell.fsmIndex)&&analysis?.fsms[cell.fsmIndex]){if(dedicated){send('openView',{view:'fsm',machine:cell.fsmIndex});return;}$('machines').value=cell.fsmIndex;showFsm();tab('fsm');return;}
        if(cell.definitionOnly){if(cell.canAnalyze)send('analyze',{openLogic:true});else notice('Esta caja contiene la declaración de puertos. Define su arquitectura para abrir la circuitería.');return;}
        // Entering an instance shows its box (interface) first; from the box, "Abrir arquitectura" shows the circuit.
        if(!cell.childModule)return;
        // A module is one step of the path, its box and its circuit alike; the circuit opens in the view used above it.
        if(currentView==='interface'&&hierarchy.length){
            const level=hierarchy.at(-1),above=hierarchy.at(-2)?.view||'';
            level.module=cell.childModule;level.view=above.startsWith('block')?'blocks':['compact','gates'].includes(above)?above:'logic';
            requestRtl(cell.childModule,level.view);return;
        }
        hierarchy.push({module:cell.childModule,label:cell.entity?cell.name+' · '+cell.entity:cell.name,view:'interface',instance:cell.name});requestRtl(cell.childModule,'interface');
    }
    $('enterModule').addEventListener('click',enterModule);
    $('diagram').addEventListener('dblclick',event=>{const group=event.target.closest('[data-cell]');if(group){selectedCell=group.dataset.cell;enterModule();}});
    $('parentModule').addEventListener('click',()=>{if(hierarchy.length<2)return;hierarchy.pop();requestRtl(hierarchy.at(-1).module,hierarchy.at(-1).view||'logic');});
    $('topModule').addEventListener('click',()=>{hierarchy=[{module:analysis.top,label:project?.top||analysis.top,view:'logic'}];requestRtl(analysis.top,'logic');});
    $('moduleSource').addEventListener('click', () => send('source', { module: currentModule || project?.top }));
    function drawer(open) { if(dedicated){send(open?'openView':'returnView',open?{view:'tools'}:{});return;} $('toolDrawer').hidden = !open; $('openTools').setAttribute('aria-expanded', String(open)); if (open) send('toolSettings'); }
    $('openTools').addEventListener('click', () => drawer($('toolDrawer').hidden)); $('closeTools').addEventListener('click', () => drawer(false));
    function clearFsm(){if(fsmSelection)send('clearSource');fsmSelection=undefined;$('fsmSelection').hidden=true;graphics.setSelection(null);$('fsmElement').value='';$('fsmSource').disabled=true;$('fsmSelectionTitle').textContent='Selecciona un estado o una transición';$('fsmSelectionCondition').textContent='';markFsmRow();}
    document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(event.target.closest?.('input,select,textarea'))return;if(selectedCell)send('clearSource');selectCell('');clearFsm();if(!dedicated)drawer(false);});
    $('fsmDiagram').addEventListener('click',event=>{if(!event.target.closest('[data-fsm-state],[data-fsm-edge],[data-ui-only]'))clearFsm();});
    const toolNames = [['yosys', 'Yosys'], ['ghdl', 'GHDL'], ['iverilog', 'Icarus'], ['vvp', 'vvp'], ['nextpnr', 'nextpnr'], ['gowinPack', 'Gowin pack'], ['openFPGALoader', 'Programador']];
    const toolGroups=[['Síntesis e implementación',['yosys','ghdl','nextpnr','gowinPack']],['Simulación',['iverilog','vvp']],['Programación',['openFPGALoader']]];
    const toolParents=new Map();for(const[label,tools]of toolGroups){const details=node('details',undefined,$('toolOverrides'));details.className='tool-group';details.open=true;node('summary',label,details);for(const tool of tools)toolParents.set(tool,details);}
    toolNames.forEach(([tool, label]) => { const row = node('label', undefined, toolParents.get(tool)); row.className = 'tool-row'; node('span', label, row); const input = node('input', undefined, row); input.type = 'text'; input.dataset.tool = tool; input.placeholder = 'PATH'; input.setAttribute('aria-label', 'Ruta de ' + label); });
    $('toolMode').addEventListener('change', () => $('toolBin').disabled = $('toolMode').value !== 'bin');
    $('saveTools').addEventListener('click', () => { const bin = $('toolBin').value.trim(); if ($('toolMode').value === 'bin' && !bin) { $('toolStatus').textContent = 'Indica el directorio bin.'; return; } send('saveToolSettings', { mode: $('toolMode').value, bin, overrides: Object.fromEntries([...$('toolOverrides').querySelectorAll('input')].map(input => [input.dataset.tool, input.value.trim()])) }); });
    function toolSettings(data) { $('toolMode').value = data.mode; $('toolBin').value = data.bin || ''; $('toolBin').disabled = data.mode !== 'bin'; $('toolOverrides').querySelectorAll('input').forEach(input => input.value = data.overrides?.[input.dataset.tool] || ''); }
    function fitFsm() {
        const host=$('fsmDiagram'),svg=host.querySelector('svg');if(!svg)return;
        const width=Number(svg.dataset.width),height=Number(svg.dataset.height),scale=Math.max(.02,Math.min(1,((host.clientWidth||700)-24)/width,((host.clientHeight||380)-24)/height));
        $('fsmZoomValue').textContent=Number((scale*100).toFixed(1))+' %';svg.dataset.scale=scale;svg.style.width=(width*scale)+'px';svg.style.height=(height*scale)+'px';host.scrollLeft=0;host.scrollTop=0;
    }
    $('fitFsm').addEventListener('click',()=>{fsmAutoFit=true;fitFsm();});
    function scaleFsm(value){const svg=$('fsmDiagram').querySelector('svg');if(!svg)return;fsmAutoFit=false;const scale=Math.max(.02,Math.min(16,value));$('fsmZoomValue').textContent=Number((scale*100).toFixed(1))+' %';svg.dataset.scale=scale;svg.style.width=(Number(svg.dataset.width)*scale)+'px';svg.style.height=(Number(svg.dataset.height)*scale)+'px';}
    for(const[id,factor]of [['fsmZoomIn',1.3],['fsmZoomOut',1/1.3]])$(id).onclick=()=>scaleFsm(Number($('fsmDiagram').querySelector('svg')?.dataset.scale||1)*factor);
    function diagramWheel(host,read,write){host.addEventListener('wheel',event=>{if(!event.ctrlKey&&!event.metaKey)return;const svg=host.querySelector('svg');if(!svg)return;event.preventDefault();event.stopPropagation();const before=svg.getBoundingClientRect(),rx=(event.clientX-before.left)/before.width,ry=(event.clientY-before.top)/before.height;write(read()*Math.max(.5,Math.min(2,Math.exp(-event.deltaY*.0015))));const after=svg.getBoundingClientRect();host.scrollLeft+=after.left+rx*after.width-event.clientX;host.scrollTop+=after.top+ry*after.height-event.clientY;},{passive:false});}
    diagramWheel($('diagram'),()=>Number($('zoom').value),zoom);
    diagramWheel($('fsmDiagram'),()=>Number($('fsmDiagram').querySelector('svg')?.dataset.scale||1),scaleFsm);
    function locateFsm(){if(fsmSelection)send('fsmSource',{machine:Number($('machines').value)||0,...fsmSelection});}
    $('fsmSource').addEventListener('click',locateFsm);
    function selectFsm(selection,navigate=true) {
        fsmSelection=selection;const fsm=analysis?.fsms[Number($('machines').value)||0];if(!fsm)return;
        $('fsmSelection').hidden=false;
        $('fsmSource').hidden = !analysisState?.stale;
        const label=state=>fsm.stateInfo?.[state]?.label || state;
        if(selection.state!==undefined){
            $('fsmSelectionTitle').textContent=label(selection.state)+' · '+selection.state;
            $('fsmSelectionCondition').textContent='';
        }
        else {const transitions=selection.transitions.map(i=>fsm.transitions[i]);$('fsmSelectionTitle').textContent=label(transitions[0].from)+' → '+label(transitions[0].to);$('fsmSelectionCondition').textContent=arrowCondition(fsm,selection.transitions).full;}
        $('fsmSource').disabled=!!analysisState?.stale;
        graphics.setSelection(selection);markFsmRow();
        if(navigate&&!graphics.editing&&!analysisState?.stale)locateFsm();
    }
    function roundedRoute(points){let d='M'+points[0].x+' '+points[0].y;for(let i=1;i<points.length-1;i++){const a=points[i-1],b=points[i],c=points[i+1],ab=Math.hypot(b.x-a.x,b.y-a.y),bc=Math.hypot(c.x-b.x,c.y-b.y),r=Math.min(16,ab/2,bc/2);if(!ab||!bc)continue;d+=' L'+(b.x+(a.x-b.x)*r/ab)+' '+(b.y+(a.y-b.y)*r/ab)+' Q'+b.x+' '+b.y+' '+(b.x+(c.x-b.x)*r/bc)+' '+(b.y+(c.y-b.y)*r/bc);}const last=points.at(-1);return d+' L'+last.x+' '+last.y;}
    // One row for each arrow of the diagram, in the order a student follows the machine.
    function arrowCondition(fsm, indices) {
        const route = fsm.layout?.edges.find(item => item.indices[0] === indices[0]);
        return { full: route?.full || [...new Set(indices.map(i => fsm.transitions[i].condition || 'Entradas ' + fsm.transitions[i].input))].join(' ∨ '), otherwise: route?.text === 'en otro caso' };
    }
    function fillFsmTable() {
        const body = $('transitions').querySelector('tbody');
        const fsm = analysis?.fsms[Number($('machines').value) || 0];
        if (!fsm || body.childElementCount || !document.querySelector('.fsm-table').open) { return; }
        const label = state => fsm.stateInfo?.[state]?.label || state;
        const arrows = new Map();
        fsm.transitions.slice(0, 5000).forEach((transition, index) => { const key = JSON.stringify([transition.from, transition.to]); if (!arrows.has(key)) { arrows.set(key, []); } arrows.get(key).push(index); });
        const order = state => state === fsm.reset ? -1 : fsm.states.indexOf(state);
        const rows = [...arrows.values()].map(indices => ({ indices, ...fsm.transitions[indices[0]] }))
            .sort((a, b) => order(a.from) - order(b.from) || Number(a.from === a.to) - Number(b.from === b.to) || order(a.to) - order(b.to));
        let previous;
        for (const arrow of rows) {
            const row = node('tr', undefined, body), first = arrow.from !== previous, stays = arrow.from === arrow.to; previous = arrow.from;
            row.dataset.arrow = arrow.indices[0]; row.className = (first ? 'fsm-group' : '') + (stays ? ' fsm-stays' : '');
            const origin = node('td', undefined, row), button = node('button', label(arrow.from), origin);
            if (!first) { button.classList.add('fsm-repeated'); }
            if (first && arrow.from === fsm.reset) { node('small', 'inicial', origin); }
            node('td', stays ? 'se queda' : '→ ' + label(arrow.to), row);
            const condition = arrowCondition(fsm, arrow.indices), cell = node('td', undefined, row);
            for (const [i, part] of (condition.otherwise ? ['en otro caso'] : alternatives(condition.full)).entries()) { node('div', (i ? '∨ ' : '') + part, cell); }
            if (condition.otherwise) { cell.title = condition.full; }
            row.onclick = () => selectFsm({ transitions: arrow.indices });
        }
        markFsmRow();
    }
    // Each alternative of a long condition goes on its own line.
    function alternatives(text) {
        const parts = []; let depth = 0, start = 0;
        for (let i = 0; i < text.length; i++) {
            if (text[i] === '(') { depth++; } else if (text[i] === ')') { depth--; } else if (text[i] === '∨' && !depth) { parts.push(text.slice(start, i).trim()); start = i + 1; }
        }
        return [...parts, text.slice(start).trim()];
    }
    function markFsmRow() {
        const chosen = fsmSelection?.transitions, state = fsmSelection?.state;
        const fsm = analysis?.fsms[Number($('machines').value) || 0];
        for (const row of $('transitions').querySelectorAll('tbody tr')) {
            const index = Number(row.dataset.arrow);
            row.setAttribute('aria-selected', String(Boolean(chosen?.includes(index) || state !== undefined && fsm?.transitions[index].from === state)));
        }
    }
    document.querySelector('.fsm-table').addEventListener('toggle', fillFsmTable);
    $('fsmLoops').onclick=()=>{vscode.setState?.({...vscode.getState?.(),fsmHideOtherwise:!vscode.getState?.()?.fsmHideOtherwise});showFsm(true);};
    function showFsm(preserve=false, updated=false) {
        const graph=$('fsmDiagram'),body=$('transitions').querySelector('tbody'),oldSvg=graph.querySelector('svg'),scale=Number(oldSvg?.dataset.scale||1),scroll={x:graph.scrollLeft,y:graph.scrollTop};
        graph.replaceChildren();
        if(!preserve||updated){body.replaceChildren();$('fsmSelection').hidden=true;fsmSelection=undefined;$('fsmSource').disabled=true;$('fsmSelectionTitle').textContent='Selecciona un estado o una transición';$('fsmSelectionCondition').textContent='';}
        const fsm=analysis?.fsms[Number($('machines').value)||0];
        showFsmAvailability();
        if (!fsm) { graphics.context=null; $('fsmEdit').disabled=true; $('fsmReset').disabled=true; return; }
        $('fsmAliases').textContent=Object.entries(fsm.layout?.aliases||{}).map(([name,expression])=>name+' ≡ '+expression).join(' · ');
        $('fsmAliases').hidden = !$('fsmAliases').textContent;
        const shown=fsm.states.slice(0,64),layout=graphics.layoutFor(fsm,analysis,project),columns=Math.ceil(Math.sqrt(shown.length)),width=layout?.width||Math.max(450,columns*260),height=layout?.height||Math.max(340,Math.ceil(shown.length/columns)*210+50);
        const svg=svgNode('svg',{width,height,viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':'FSM extraída. Selecciona un estado o transición para localizar su fuente.','data-width':width,'data-height':height},undefined,graph);
        const defs=svgNode('defs',{},undefined,svg),marker=svgNode('marker',{id:'fsm-arrow',markerWidth:9,markerHeight:9,markerUnits:'userSpaceOnUse',refX:8,refY:3,orient:'auto'},undefined,defs);svgNode('path',{d:'M0 0 L8 3 L0 6 Z',fill:'var(--muted)'},undefined,marker);
        const positions=new Map(),label=state=>fsm.stateInfo?.[state]?.label || state;
        shown.forEach((state,i)=>{const remaining=Math.min(columns,shown.length-Math.floor(i/columns)*columns);positions.set(state,{x:width/2+(i%columns-(remaining-1)/2)*210,y:100+Math.floor(i/columns)*160});});if(layout)for(const item of layout.nodes)positions.set(item.id,{x:item.x+item.width/2,y:item.y+item.height/2});
        const edges=new Map();fsm.transitions.forEach((t,i)=>{const key=JSON.stringify([t.from,t.to]);if(!edges.has(key))edges.set(key,[]);edges.get(key).push(i);});
        const choices=$('fsmElement');if(!preserve||updated){choices.replaceChildren();node('option','Estado o transición…',choices).value='';for(const state of shown)node('option',label(state)+' · '+state,choices).value='state:'+state;}
        const initial=positions.get(fsm.reset);
        if(initial){const angle=layout?.initialAngle??Math.PI,at=r=>(initial.x+Math.cos(angle)*r)+' '+(initial.y+Math.sin(angle)*r),mark=svgNode('g',{class:'fsm-initial'},undefined,svg);svgNode('path',{d:'M'+at(78)+' L'+at(37),stroke:'var(--fsm-border)','stroke-width':2.5,fill:'none','marker-end':'url(#fsm-arrow)'},undefined,mark);svgNode('path',{d:'M'+at(80)+' l0 .01',stroke:'var(--fsm-border)','stroke-width':8,'stroke-linecap':'round'},undefined,mark);svgNode('title',{},'Estado inicial',mark);}
        const otherwise=layout?.edges.filter(item=>item.text==='en otro caso').map(item=>item.indices[0])||[],hide=Boolean(vscode.getState?.()?.fsmHideOtherwise);
        $('fsmLoops').hidden=!otherwise.length;$('fsmLoops').setAttribute('aria-pressed',String(hide));$('fsmLoops').textContent=(hide?'Mostrar':'Ocultar')+' «en otro caso»';
        for(const [key,indices] of [...edges].slice(0,1000)){
            const [from,to]=JSON.parse(key),a=positions.get(from),b=positions.get(to);if(!a||!b||hide&&otherwise.includes(indices[0]))continue;let d,x,y;
            if(from===to){d=`M${a.x-22} ${a.y-27} C${a.x-74} ${a.y-101} ${a.x+74} ${a.y-101} ${a.x+22} ${a.y-27}`;x=a.x;y=a.y-69;}
            else{const angle=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(angle)*36,dy=Math.sin(angle)*36,cx=(a.x+b.x)/2-Math.sin(angle)*34,cy=(a.y+b.y)/2+Math.cos(angle)*34;d=`M${a.x+dx} ${a.y+dy} Q${cx} ${cy} ${b.x-dx} ${b.y-dy}`;x=cx;y=cy-7;}
            const conditions=[...new Set(indices.map(i=>fsm.transitions[i].condition||('in='+fsm.transitions[i].input)))],full=conditions.join(' ∨ '),brief=conditions.length>1?conditions[0]+' ∨ …':conditions[0],short=brief.length>23?brief.slice(0,20)+'…':brief;
            const route=layout?.edges.find(item=>item.indices[0]===indices[0]);let labelText=short;if(route&&(route.path||route.points?.length)){d=route.path||roundedRoute(route.points);x=route.label.x+route.label.width/2;y=route.label.y+16.3;labelText=route.text;}
            const group=svgNode('g',{'data-fsm-edge':indices[0],class:'fsm-edge'},undefined,svg);
            svgNode('path',{d,class:'fsm-line',stroke:'var(--muted)','stroke-width':1.5,fill:'none','marker-end':'url(#fsm-arrow)'},undefined,group);
            svgNode('path',{d,stroke:'transparent','stroke-width':18,fill:'none'},undefined,group);
            const edgeText=svgNode('text',{x,y,'data-fsm-label':indices[0],'text-anchor':'middle',fill:'var(--foreground)','font-size':12,class:'fsm-edge-label'},undefined,group);labelText.split('\n').forEach((line,i)=>svgNode('tspan',{x,dy:i?15:0},line,edgeText));
            svgNode('title',{},full,group);group.addEventListener('click',()=>{if(graphics.suppressed())return;choices.value='edge:'+indices[0];selectFsm({transitions:indices});});if(!preserve||updated)node('option',label(from)+' → '+label(to),choices).value='edge:'+indices[0];
        }
        for(const [state,point] of positions){
            const group=svgNode('g',{'data-fsm-state':state,class:'fsm-state'},undefined,svg);
            svgNode('circle',{cx:point.x,cy:point.y,r:35,class:'state-main',fill:'var(--fsm-state)',stroke:'var(--fsm-border)','stroke-width':fsm.reset===state?3:1.3},undefined,group);
            const name=label(state);svgNode('text',{x:point.x,y:point.y+(name===state?4:-2),'text-anchor':'middle',fill:'var(--fsm-text)','font-size':Math.min(12,Math.floor(108/Math.min(name.length,12))*1)},name.length>13?name.slice(0,12)+'…':name,group);if(name!==state)svgNode('text',{x:point.x,y:point.y+15,'text-anchor':'middle',fill:'var(--fsm-code)','font-size':11},state,group);
            svgNode('title',{},name+' · '+state,group);group.addEventListener('click',()=>{if(graphics.suppressed())return;choices.value='state:'+state;selectFsm({state});});
        }
        choices.onchange=()=>{if(!choices.value)return;const [kind,value]=choices.value.split(':');if(kind==='state')selectFsm({state:value});else {const t=fsm.transitions[Number(value)];selectFsm({transitions:fsm.transitions.map((item,i)=>item.from===t.from&&item.to===t.to?i:-1).filter(i=>i>=0)});}};
        fillFsmTable();
        graphics.setContext({fsm,layout,key:graphics.key(fsm,analysis,project),redraw:()=>{fsmAutoFit=false;showFsm(true);},select:s=>selectFsm(s,false)});graphics.setSelection(fsmSelection);
        if(preserve){scaleFsm(scale);graph.scrollLeft=scroll.x;graph.scrollTop=scroll.y;}else{fsmAutoFit=true;frame(fitFsm);}
    }
    waves = new globalThis.FpgaeduWaves({ send, notice, vscode, changed });
    window.addEventListener('message',event=>{const m=event.data;if(!m||typeof m.type!=='string')return;workflow?.message(m);switch(m.type){case'waveControl':waves.control(m);break;case'imageExportRequest':void graphics.export(m.view,m.format);break;case'viewContext':applyView(m.view);break;case'selectMachine':if(analysis?.fsms[m.machine]){$('machines').value=m.machine;showFsm();}break;case'waveMode':waves.setMode(m.mode);break;case'uiSettings':$('internalViews').hidden=Boolean(dedicated)||!m.internalTabs;break;case'navigate':if(m.view==='tools')drawer(true);else if(['schematic','fsm','waves','pins'].includes(m.view))tab(m.view);break;case'project':showProject(m.project);break;case'analysis':showAnalysis(m.result,m.preserveView);break;case'rtlStatus':showRtlStatus(m);break;case'schematic':showSvg(m.svg,m);break;case'toolSettings':toolSettings(m);break;case'toolsSaved':notice('');if(dedicated==='tools'){$('toolStatus').textContent='Herramientas guardadas. Puedes volver a tu vista.';}else drawer(false);break;case'simulation':waves.simulation(m);if(m.mode!=='interactive')tab('waves');break;case'interactiveReady':waves.ready(m);if(waves.mode==='interactive')tab('waves');break;case'testbenchInvalidated':waves.clear('testbench');break;case'clearTrace':waves.clear();break;case'interactiveInvalidated':waves.invalidateInteractive(m.session);break;case'interactiveDeferred':waves.defer(m.session);break;case'invalidated':case'projectReset':notice('');clearRoute();analysisState=undefined;graphics.context=null;graphics.setSelection(null);$('fsmEdit').disabled=true;$('fsmReset').disabled=true;analysis=undefined;cells=[];currentModule='';selectedCell='';hierarchy=[];fsmSelection=undefined;$('hierarchyPath').replaceChildren();$('fsmSource').disabled=true;$('fsmSelectionTitle').textContent='Analiza las fuentes actuales.';$('fsmSelectionCondition').textContent='';$('cells').replaceChildren();$('cellType').textContent='Analiza las fuentes actuales.';$('cellPorts').textContent='';$('cellHint').textContent='';$('diagram').replaceChildren();$('fsmDiagram').replaceChildren();$('modules').replaceChildren();$('machines').replaceChildren();$('transitions').querySelector('tbody').replaceChildren();waves.clear();$('schematicHint').textContent='Analiza RTL para ver la lógica.';$('schematicHint').hidden=false;$('cellInspector').hidden=true;showRtlStatus(undefined);break;case'busy':if(m.value)notice('');busy=m.value;waves.busyChanged(m.value,m.action);$('state').textContent=busy?'Ejecutando…':project?.language.toUpperCase()||'Sin proyecto';if(!busy&&!$('notice').classList.contains('error'))notice('');enable();break;case'error':if(m.projectPath&&m.projectPath!==project?.path)break;if(!waves.error(m))notice(m.text,true);break;case'notice':notice(m.text);break;}});
    if(globalThis.ResizeObserver){const resize=new ResizeObserver(()=>{if(!$('schematic').hidden){if(rtlAutoFit)fitSchematic();else drawMap();}if(!$('fsm').hidden&&fsmAutoFit)fitFsm();});resize.observe($('diagram'));resize.observe($('fsmDiagram'));}
    if(dedicated){applyView(dedicated);if(globalThis.FpgaeduResultLayout)resultLayout=new globalThis.FpgaeduResultLayout(send,dedicated,waves);changed();}enable();send('ready');
})();

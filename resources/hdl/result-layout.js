(() => {
    'use strict';
    const $=id=>document.getElementById(id);
    class ResultLayout {
        constructor(send,view,waves){this.send=send;this.view=view;this.viewer=waves;this.menus=[];if(view==='waves')this.waves();if(['schematic','fsm'].includes(view))this.diagrams();
            document.addEventListener('pointerdown',event=>{for(const menu of this.menus)if(!menu.contains(event.target))menu.open=false;});
            document.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.menus.some(menu=>menu.open)){this.menus.forEach(menu=>menu.open=false);event.preventDefault();event.stopImmediatePropagation();}},true);
        }
        icon(id,icon,label){const button=$(id);if(!button)return;button.classList.add('result-icon','codicon','codicon-'+icon);button.replaceChildren();button.setAttribute('aria-label',label);button.title=label;return button;}
        menu(host,icon,label){const details=document.createElement('details');details.className='result-menu';const summary=document.createElement('summary');summary.className='codicon codicon-'+icon;summary.title=label;summary.setAttribute('aria-label',label);summary.setAttribute('role','button');details.append(summary);const content=document.createElement('div');content.className='result-menu-content';const title=document.createElement('strong');title.textContent=label;content.append(title);details.append(content);host.append(details);this.menus.push(details);details.addEventListener('toggle',()=>{summary.setAttribute('aria-expanded',String(details.open));if(!details.open)return;for(const other of this.menus)if(other!==details)other.open=false;const r=summary.getBoundingClientRect();content.style.left=Math.max(8,Math.min(innerWidth-264,r.right-250))+'px';content.style.top=(r.bottom+5)+'px';content.style.maxHeight=Math.max(140,innerHeight-r.bottom-20)+'px';});return content;}
        waves(){
            const root=$('waves'),summary=document.createElement('div');summary.className='result-context';summary.id='resultContext';const label=document.createElement('span');label.id='resultModeLabel';label.textContent='Configuración en la barra lateral';summary.append(label);summary.append($('waveFormat'));const setup=document.createElement('button');setup.id='waveSetup';setup.className='result-icon codicon codicon-settings-gear';setup.title='Configuración de la simulación (barra lateral)';setup.setAttribute('aria-label',setup.title);setup.onclick=()=>this.send('simulationSetup');summary.append(setup);
            const bar=document.createElement('div');bar.className='result-toolbar wave-main-bar';bar.setAttribute('aria-label','Herramientas del diagrama de tiempos');root.prepend(bar);bar.append(summary);
            for (const [id, icon, label] of [
                ['toggleSignals','list-tree','Señales'], ['waveZoomIn','zoom-in','Acercar'],
                ['waveZoomOut','zoom-out','Alejar'], ['waveFit','screen-full','Ajustar al resultado']
            ]) { bar.append(this.icon(id, icon, label)); }
            root.querySelector('[data-image-view=waves]').id = 'waveImage';
            bar.append(this.icon('waveImage', 'export', 'Exportar imagen…'), $('waveBitPage'));
            const scale = document.createElement('div');
            scale.className = 'result-scale';
            scale.append($('waveZoomValue'), $('waveWindow'));
            bar.append(scale, $('waveActivity'));
            const debug = document.createElement('button');
            debug.id = 'waveDebug';
            debug.textContent = 'Depuración';
            debug.setAttribute('aria-label', 'Depuración de ondas');
            debug.title = 'Mostrar controles de medición, flancos y estímulos';
            bar.append(debug);
            const tools = document.createElement('div');
            tools.className = 'result-toolbar wave-debug-only';
            tools.setAttribute('aria-label','Herramientas de depuración');
            bar.after(tools);
            for (const [id, icon, label] of [
                ['wavePointer','arrow-up','Seleccionar y medir'], ['waveHand','move','Desplazar el tiempo'],
                ['waveEdit','edit','Dibujar entradas'], ['waveSnap','magnet','Ajustar a cambios'],
                ['prev','debug-step-back','Cambio anterior del cursor activo'], ['play','play','Reproducir o pausar'],
                ['next','debug-step-over','Siguiente cambio del cursor activo']
            ]) { tools.append(this.icon(id, icon, label)); }
            for(const[id,icon,label]of [['traceUp','arrow-up','Subir señal'],['traceDown','arrow-down','Bajar señal'],['removeSignal','close','Quitar señal del visor']])this.icon(id,icon,label);
            $('toggleSignals').onclick=()=>this.send('focusSignals');
            const edges=document.createElement('div');edges.id='edgeNavigation';edges.className='edge-navigation';edges.setAttribute('aria-label','Flancos del reloj para el cursor activo');edges.append($('clock').closest('label'));const caption=document.createElement('span');caption.className='edge-caption';caption.textContent='Flancos';const cursor=document.createElement('output');cursor.id='edgeCursor';cursor.className='edge-cursor';edges.append(caption,cursor);for(const[id,icon,label]of [['edgeRise','arrow-up','Activar flancos de subida'],['edgeFall','arrow-down','Activar flancos de bajada'],['edgeBack','chevron-left','Flanco anterior'],['edge','chevron-right','Siguiente flanco']])edges.append(this.icon(id,icon,label));tools.append(edges);edges.classList.add('wave-debug-only');
            this.icon('fitCursors','arrow-both','Ajustar la vista entre los cursores A y B');$('deltaTime').title='Diferencia de tiempo absoluta entre A y B';
            tools.append(this.icon('waveBusBits', 'symbol-array', 'Desglosar el bus seleccionado'));
            const format=this.menu(tools,'symbol-numeric','Formato de señales');format.append($('waveRadixScope').closest('label'),$('waveRadix').closest('label'));
            const draw=this.menu(tools,'pencil','Estímulos de la entrada');this.drawMenu=draw.parentElement;for(const id of ['brushToggle','brushZero','brushOne','makeClock','makePulse','makeRandom'])draw.append($(id));const bus=document.createElement('label');bus.textContent='Valor para arrastrar en un bus';$('driveValue').setAttribute('aria-label','Valor del bus a dibujar');bus.append($('driveValue'));draw.append($('clockHalfSteps').closest('label'),bus);
            const more=this.menu(tools,'ellipsis','Más opciones');more.append($('restart'),$('waveGuides'),$('exportWave'));$('exportWave').classList.remove('icon-button');$('exportWave').textContent='Guardar archivo de ondas';$('restart').classList.remove('icon-button');$('restart').textContent='Cursor activo al inicio';
            const wrap = document.createElement('div');
            wrap.className = 'wave-measure-tools';
            tools.after(wrap);
            const measured = root.querySelector('.measure-strip');
            const readout = root.querySelector('.wave-context');
            readout.classList.add('result-readout', 'wave-debug-only');
            bar.insertBefore(measured, scale);
            wrap.append(readout);
            wrap.after(root.querySelector('.pan-strip'));
            for (const item of [$('waveOverview'), root.querySelector('.trace-selection')]) {
                item?.classList.add('wave-debug-only');
            }
            $('deltaTime').classList.add('wave-debug-only');
            $('fitCursors').classList.add('wave-debug-only');
            this.debugPreference = this.viewer.driver.vscode?.getState?.()?.waveDebug !== false;
            const layout = () => this.resizeWaves(root.clientWidth || document.documentElement.clientWidth || innerWidth, innerHeight);
            debug.onclick = () => {
                if (this.short) { this.shortOverride = !this.shortOverride; layout(); return; }
                this.debugPreference = !this.debugPreference;
                const api = this.viewer.driver.vscode;
                api?.setState?.({ ...(api.getState?.() || {}), waveDebug: this.debugPreference });
                layout();
            };
            if (globalThis.ResizeObserver) { new ResizeObserver(layout).observe(root); }
            window.addEventListener('resize', layout);
            layout();
        }
        /** Low panes (e.g. the bottom editor group) start with one toolbar row; Depuración still expands it. */
        resizeWaves(width, height = Infinity) {
            const narrow = width < 540;
            this.short = height < 320;
            const full = !narrow && (this.short ? Boolean(this.shortOverride) : this.debugPreference);
            $('waveDebug').hidden = narrow;
            $('waveDebug').setAttribute('aria-pressed', String(full));
            $('waves').classList.toggle('wave-simple', !full);
            $('waves').classList.toggle('wave-narrow', narrow);
            if (!full) { this.menus.forEach(menu => { menu.open = false; }); }
            this.viewer.setSimple(!full);
        }
        menuItem(id, icon, label) {
            const glyph = document.createElement('span');
            glyph.className = 'codicon codicon-' + icon;
            glyph.setAttribute('aria-hidden', 'true');
            $(id).classList.remove('icon-button');
            $(id).replaceChildren(glyph, document.createTextNode(label));
        }
        diagrams(){
            if (this.view === 'schematic') {
                const toolbar = document.querySelector('.rtl-toolbar');
                const options = this.menu(toolbar, 'ellipsis', 'Opciones de RTL');
                options.append($('zoom').closest('label'), $('actualSize'), $('moduleSource'), $('topModule'), document.querySelector('[data-image-view=schematic]'));
                $('modules').closest('label').hidden = true;
                $('parentModule').hidden = true;
                this.menuItem('moduleSource', 'go-to-file', 'Ver fuente HDL');
                this.menuItem('actualSize', 'screen-normal', 'Tamaño original');
                this.menuItem('topModule', 'home', 'Volver al Top');
            } else {
                const menu = this.menu(document.querySelector('.fsm-toolbar'), 'ellipsis', 'Opciones de FSM');
                const selector = $('fsmElement').closest('label');
                selector.hidden = false;
                menu.append(selector, $('fsmReset'), document.querySelector('[data-image-view=fsm]'));
                menu.parentElement.hidden = !$('fsmDiagram').querySelector('svg');
            }
            const mappings=this.view==='schematic'?[['parentModule','arrow-left','Volver al nivel anterior'],['topModule','home','Top estructural'],['moduleSource','go-to-file','Ver fuente'],['fit','screen-full','Ajustar'],['actualSize','screen-normal','Tamaño original'],['enterModule','type-hierarchy-sub','Explorar el elemento'],['cellSource','go-to-file','Ver en código']]:[['backToRtl','arrow-left','Volver a RTL'],['fitFsm','screen-full','Ajustar y centrar'],['fsmEdit','edit','Editar disposición'],['fsmReset','discard','Restablecer disposición'],['fsmSource','go-to-file','Ver en código']];
            for(const [id,icon,label]of mappings){if(['enterModule','moduleSource','actualSize','topModule'].includes(id))continue;this.icon(id,icon,label);}
        }
        update(waves){if(this.view!=='waves')return;const playing=Boolean(waves.playTimer);$('play').classList.toggle('codicon-play',!playing);$('play').classList.toggle('codicon-debug-pause',playing);$('play').setAttribute('aria-label',playing?'Pausar':'Reproducir');$('play').title=playing?'Pausar':'Reproducir';const selected=waves.signals().find(signal=>signal.name===waves.view.selected),input=selected&&waves.editable(selected);$('resultModeLabel').textContent=waves.mode==='interactive'?'Interactivo · '+($('debugTarget').value||'sin módulo'):'Testbench · '+($('testbenchFile').textContent||'sin archivo');$('makeClock').disabled=!input||selected.width!==1;$('makePulse').disabled=!input||selected.width!==1;$('clockHalfSteps').disabled=!input||selected.width!==1;$('makeRandom').disabled=!input;$('driveValue').disabled=!input||selected.width<2;this.drawMenu.classList.toggle('unavailable',!input);this.drawMenu.querySelector('summary').setAttribute('aria-disabled',String(!input));if(!input)this.drawMenu.open=false;}
    }
    globalThis.FpgaeduResultLayout=ResultLayout;
})();

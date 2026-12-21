(() => {
    'use strict';
    const NS='http://www.w3.org/2000/svg',$=id=>document.getElementById(id);
    const add=(tag,attrs,parent)=>{const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));parent?.append(n);return n;};
    const copy=value=>JSON.parse(JSON.stringify(value)),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    class Graphics {
        constructor(driver){this.driver=driver;this.editing=false;this.selection=null;this.context=null;this.drag=null;this.skipClick=0;this.layouts=copy(driver.vscode?.getState?.()?.fsmLayouts||{});document.querySelectorAll('[data-image-view]').forEach(button=>button.onclick=()=>driver.send('imageFormat',{view:button.dataset.imageView}));
            $('fsmEdit').onclick=()=>{this.editing=!this.editing;$('fsmEdit').setAttribute('aria-pressed',String(this.editing));$('fsmEditHint').hidden=!this.editing;$('fsmDiagram').classList.toggle('fsm-edit',this.editing);this.context?.redraw();};
            $('fsmReset').onclick=()=>{if(!this.context)return;delete this.layouts[this.context.key];this.persist();this.context.redraw();};
            const host=$('fsmDiagram');host.addEventListener('pointerdown',e=>this.down(e));host.addEventListener('pointermove',e=>this.move(e));for(const type of['pointerup','pointercancel'])host.addEventListener(type,()=>{if(this.drag){this.skipClick=Date.now()+180;this.drag=null;this.persist();}});
        }
        persist(){const entries=Object.entries(this.layouts).slice(-20);this.layouts=Object.fromEntries(entries);const prior=this.driver.vscode?.getState?.()||{};this.driver.vscode?.setState?.({...prior,fsmLayouts:this.layouts});}
        key(fsm,analysis,project){return JSON.stringify([project?.path,analysis.sourceSignature||analysis.directory||'',fsm.module,fsm.cell]);}
        record(){if(!this.context)return null;return this.layouts[this.context.key]||(this.layouts[this.context.key]={nodes:{},controls:{},labels:{}});}
        layoutFor(fsm,analysis,project){const base=fsm.layout;if(!base)return base;const record=this.layouts[this.key(fsm,analysis,project)];if(!record)return base;const layout=copy(base),nodes=new Map(layout.nodes.map(n=>[n.id,n])),oldNodes=new Map(base.nodes.map(n=>[n.id,n]));
            for(const[id,p]of Object.entries(record.nodes||{})){const n=nodes.get(id);if(n&&Number.isFinite(p.x)&&Number.isFinite(p.y)){n.x=clamp(p.x,40,base.width-40)-n.width/2;n.y=clamp(p.y,40,base.height-40)-n.height/2;}}
            for(const edge of layout.edges){const id=String(edge.indices[0]),t=fsm.transitions[edge.indices[0]],a=nodes.get(t.from),b=nodes.get(t.to),oa=oldNodes.get(t.from),ob=oldNodes.get(t.to);if(!a||!b||!oa||!ob)continue;const dx=((a.x-oa.x)+(b.x-ob.x))/2,dy=((a.y-oa.y)+(b.y-ob.y))/2,c0=this.controlFor(base.edges.find(e=>String(e.indices[0])===id),oa,ob),stored=record.controls?.[id],c={x:(stored?.x??c0.x)+dx,y:(stored?.y??c0.y)+dy};edge.control=c;
                if(record.nodes?.[t.from]||record.nodes?.[t.to]||stored){edge.path=this.curvedPath(a,b,c,t.from===t.to);edge.points=[];edge.label.x+=dx+(c.x-c0.x-dx)*(t.from===t.to?.75:.5);edge.label.y+=dy+(c.y-c0.y-dy)*(t.from===t.to?.75:.5);}
                const label=record.labels?.[id];if(label&&Number.isFinite(label.x)&&Number.isFinite(label.y)){edge.label.x=label.x-edge.label.width/2;edge.label.y=label.y-edge.label.height/2;}
            }return layout;
        }
        controlFor(edge,a,b){if(edge?.control)return{...edge.control};if(edge?.points?.length){const p=edge.points[Math.floor(edge.points.length/2)];return{x:p.x,y:p.y};}return{x:(a.x+a.width/2+b.x+b.width/2)/2,y:(a.y+a.height/2+b.y+b.height/2)/2-60};}
        curvedPath(a,b,c,loop){const ax=a.x+a.width/2,ay=a.y+a.height/2,bx=b.x+b.width/2,by=b.y+b.height/2;if(loop){let dx=c.x-ax,dy=c.y-ay,len=Math.hypot(dx,dy);if(len<60){if(!len){dx=0;dy=-1;len=1;}c={x:ax+dx/len*60,y:ay+dy/len*60};dx=c.x-ax;dy=c.y-ay;len=60;}const rx=dx/len,ry=dy/len,tx=-ry,ty=rx;return`M${ax+rx*28+tx*22} ${ay+ry*28+ty*22} C${c.x+tx*60} ${c.y+ty*60} ${c.x-tx*60} ${c.y-ty*60} ${ax+rx*28-tx*22} ${ay+ry*28-ty*22}`;}const da=Math.hypot(c.x-ax,c.y-ay)||1,db=Math.hypot(bx-c.x,by-c.y)||1;return`M${ax+(c.x-ax)/da*37} ${ay+(c.y-ay)/da*37} Q${c.x} ${c.y} ${bx-(bx-c.x)/db*37} ${by-(by-c.y)/db*37}`;}
        setContext(context){this.context=context;$('fsmEdit').disabled=!context.layout;$('fsmReset').disabled=!this.layouts[context.key];this.highlightFsm();}
        setSelection(selection){this.selection=selection;this.highlightFsm();}
        suppressed(){return Date.now()<this.skipClick;}
        point(event){const svg=$('fsmDiagram').querySelector('svg');if(svg?.createSVGPoint&&svg.getScreenCTM()){const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}const r=svg?.getBoundingClientRect();return{x:(event.clientX-(r?.left||0))/((r?.width||this.context.layout.width)/this.context.layout.width),y:(event.clientY-(r?.top||0))/((r?.height||this.context.layout.height)/this.context.layout.height)};}
        down(event){if(!this.editing||!this.context?.layout)return;const target=event.target,handle=target.closest('[data-fsm-control]'),label=target.closest('[data-fsm-label]'),state=target.closest('[data-fsm-state]');let type,id,position;if(handle){type='controls';id=handle.dataset.fsmControl;}else if(label){type='labels';id=label.dataset.fsmLabel;}else if(state){type='nodes';id=state.dataset.fsmState;}else return;
            const layout=this.context.layout,record=this.record();if(type==='nodes'){const n=layout.nodes.find(n=>n.id===id);position={x:n.x+n.width/2,y:n.y+n.height/2};this.context.select({state:id});}else{const edge=layout.edges.find(e=>String(e.indices[0])===id);if(!edge)return;const t=this.context.fsm.transitions[edge.indices[0]],a=layout.nodes.find(n=>n.id===t.from),b=layout.nodes.find(n=>n.id===t.to);position=type==='labels'?{x:edge.label.x+edge.label.width/2,y:edge.label.y+edge.label.height/2}:this.controlFor(edge,a,b);this.context.select({transitions:edge.indices});}
            const p=this.point(event);this.drag={type,id,start:p,position,stored:type==='controls'?record.controls[id]||null:null};$('fsmDiagram').setPointerCapture?.(event.pointerId);event.preventDefault();event.stopPropagation();
        }
        move(event){if(!this.drag||!this.context)return;const p=this.point(event),d=this.drag,record=this.record(),layout=this.context.layout,newPosition={x:clamp(d.position.x+p.x-d.start.x,20,layout.width-20),y:clamp(d.position.y+p.y-d.start.y,20,layout.height-20)};if(d.type==='controls'){const edge=layout.edges.find(e=>String(e.indices[0])===d.id),t=this.context.fsm.transitions[edge.indices[0]],base=this.context.fsm.layout,oldA=base.nodes.find(n=>n.id===t.from),oldB=base.nodes.find(n=>n.id===t.to),a=layout.nodes.find(n=>n.id===t.from),b=layout.nodes.find(n=>n.id===t.to);newPosition.x-=((a.x-oldA.x)+(b.x-oldB.x))/2;newPosition.y-=((a.y-oldA.y)+(b.y-oldB.y))/2;}record[d.type][d.id]=newPosition;if(!this.pending){this.pending=requestAnimationFrame(()=>{this.pending=null;this.context?.redraw();});}event.preventDefault();}
        decorate(group,kind){if(group)group.querySelectorAll('[data-selection-overlay]').forEach(n=>n.remove());}
        highlightFsm(){const host=$('fsmDiagram');host.querySelectorAll('[data-selection-overlay],[data-ui-only]').forEach(n=>n.remove());host.querySelectorAll('[data-fsm-state]').forEach(g=>{const yes=g.dataset.fsmState===this.selection?.state;g.classList.toggle('fsm-selected',yes);if(yes)this.decorate(g,'state');});host.querySelectorAll('[data-fsm-edge]').forEach(g=>{const yes=Boolean(this.selection?.transitions?.includes(Number(g.dataset.fsmEdge)));g.classList.toggle('fsm-selected',yes);if(yes)this.decorate(g,'edge');});if(!this.editing||!this.context?.layout||!this.selection?.transitions)return;const svg=host.querySelector('svg'),layout=this.context.layout,edge=layout.edges.find(e=>this.selection.transitions.includes(e.indices[0]));if(!svg||!edge)return;const t=this.context.fsm.transitions[edge.indices[0]],a=layout.nodes.find(n=>n.id===t.from),b=layout.nodes.find(n=>n.id===t.to),c=this.controlFor(edge,a,b),g=add('g',{'data-ui-only':''},svg);add('path',{d:`M${a.x+a.width/2} ${a.y+a.height/2} L${c.x} ${c.y} L${b.x+b.width/2} ${b.y+b.height/2}`,class:'fsm-control-guide'},g);add('circle',{cx:c.x,cy:c.y,r:14,fill:'transparent','data-fsm-control':edge.indices[0]},g);add('circle',{cx:c.x,cy:c.y,r:7,class:'fsm-control','data-fsm-control':edge.indices[0]},g);}
        static snapshot(svg){if(!svg)throw Error('No hay un diagrama para exportar.');const clone=svg.cloneNode(true),original=[svg,...svg.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')],properties=['fill','fill-opacity','stroke','stroke-width','stroke-opacity','stroke-dasharray','stroke-linecap','stroke-linejoin','opacity','font-family','font-size','font-weight','font-style','text-anchor','dominant-baseline','paint-order','filter','visibility','color','marker-start','marker-end','vector-effect'];
            original.forEach((n,i)=>{const c=copies[i];if(!c.style)return;const computed=getComputedStyle(n);for(const prop of properties){let value=computed.getPropertyValue(prop);if(value)value=value.replace(/url\(["']?[^#)]*#([^"')]+)["']?\)/g,'url(#$1)');if(value)c.style.setProperty(prop,value);}for(const attr of[...c.attributes]){if(/^on/i.test(attr.name)||/var\(/.test(attr.value)&&attr.name!=='style')c.removeAttribute(attr.name);}c.style.setProperty('animation','none');});
            clone.querySelectorAll('style,script,foreignObject,iframe,object,embed,[data-ui-only]').forEach(n=>n.remove());
            clone.querySelectorAll('*').forEach(n=>{if(n.namespaceURI!==NS)n.remove();});
            for (const flag of clone.querySelectorAll('[data-wave-cursor-flag]')) {
                for (const attr of ['tabindex','role','aria-label','data-wave-cursor-flag']) { flag.removeAttribute(attr); }
                flag.querySelector('title')?.remove();
            }
            let box;
            try { box = svg.getBBox(); } catch {}
            const view = svg.viewBox?.baseVal;
            const scene = box?.width && box?.height ? box : {
                x:view?.x || 0, y:view?.y || 0, width:view?.width || Number(svg.getAttribute('width')) || 800,
                height:view?.height || Number(svg.getAttribute('height')) || 500
            };
            const pad = 12, width = Math.ceil(scene.width + pad * 2);
            const height = Math.ceil(scene.height + pad * 2 + Graphics.waveMeasurements(svg, clone, scene));
            clone.setAttribute('viewBox',`${scene.x-pad} ${scene.y-pad} ${width} ${height}`);
            clone.setAttribute('width',width);
            clone.setAttribute('height',height);
            clone.style.width = width + 'px';
            clone.style.height = height + 'px';
            const background = add('rect', {
                x:scene.x-pad, y:scene.y-pad, width, height, stroke:'none', fill:getComputedStyle(document.body).backgroundColor
            });
            clone.prepend(background);
            return { svg:new XMLSerializer().serializeToString(clone), width, height };
        }
        static waveMeasurements(svg, clone, scene) {
            const { waveTimeA, waveTimeB, waveDelta } = svg.dataset;
            const measures = [['A',waveTimeA,'--cursor-a'],['B',waveTimeB,'--cursor-b'],['Δt',waveDelta,'--muted']].filter(([,value]) => value);
            if (!measures.length) { return 0; }
            const theme = getComputedStyle(svg), font = getComputedStyle(svg.querySelector('.wave-time') || svg).fontFamily || 'monospace';
            const foreground = theme.getPropertyValue('--foreground').trim() || '#303033';
            const muted = theme.getPropertyValue('--muted').trim() || foreground;
            const top = scene.y + scene.height + 7, left = scene.x + 4, right = scene.x + scene.width - 4, fontSize = 11;
            const footer = add('g', { 'data-wave-measurements':'', 'font-family':font, 'font-size':fontSize }, clone);
            add('line', { x1:left,x2:right,y1:top,y2:top,stroke:muted,'stroke-opacity':.28 }, footer);
            let x = left, y = top + 16;
            for (const [label, value, color] of measures) {
                const width = (label.length + 1 + value.length) * fontSize * .68;
                if (x !== left && x + width > right) { x = left; y += 16; }
                const text = add('text', { x,y,fill:foreground }, footer);
                add('tspan', { fill:theme.getPropertyValue(color).trim() || muted, 'font-weight':600 }, text).textContent = label;
                text.append(document.createTextNode(' ' + value));
                x += width + 20;
            }
            return y + 2 - scene.y - scene.height;
        }
        async export(view,format){try{if(view==='active'){const panel=[...document.querySelectorAll('main>[role=tabpanel]')].find(n=>!n.hidden);view=panel?.id==='schematic'?'schematic':panel?.id;}const selector={schematic:'#diagram svg',fsm:'#fsmDiagram svg',waves:'#waveDiagram svg'}[view];if(!selector)throw Error('Abre RTL, FSM u Ondas para exportar su imagen.');const shot=Graphics.snapshot(document.querySelector(selector));let data=shot.svg;if(format==='png'){const scale=Math.min(2,8192/shot.width,8192/shot.height,Math.sqrt(16000000/(shot.width*shot.height))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(shot.width*scale));canvas.height=Math.max(1,Math.floor(shot.height*scale));const url=URL.createObjectURL(new Blob([shot.svg],{type:'image/svg+xml'}));try{const image=new Image();await new Promise((ok,fail)=>{image.onload=ok;image.onerror=()=>fail(Error('No se pudo convertir la imagen a PNG. Prueba SVG.'));image.src=url;});canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/png');}finally{URL.revokeObjectURL(url);}}else if(format!=='svg')throw Error('Formato no admitido.');this.driver.send('exportImage',{view,format,data});}catch(error){this.driver.notice(String(error),true);}}
    }
    globalThis.FpgaeduGraphics=Graphics;
})();

const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {JSDOM}=require('jsdom');const {createProject}=require('../out/hdl/templates'),{loadProject}=require('../out/hdl/model'),{editProjectFiles,setProjectTop}=require('../out/hdl/project-edit');
function setup(){const root=path.resolve(__dirname,'../resources/hdl'),dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8').replace('__VIEW__','waves'),{runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,messages=[];w.requestAnimationFrame=fn=>fn();w.MutationObserver=class{observe(){}disconnect(){}};w.acquireVsCodeApi=()=>({postMessage:m=>messages.push(m),getState:()=>({}),setState(){}});for(const file of ['graphics.js','waves.js','workflow.js','result-layout.js','workbench.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));return{dom,w,d:w.document,messages,send:data=>w.dispatchEvent(new w.MessageEvent('message',{data}))};}
const project={name:'gate',path:'/demo/demo.fpgaedudesign.json',language:'vhdl',board:'Tang Nano 9K',top:'gate',sources:['gate.vhd'],simulation:{top:'tb'},debugTargets:['gate','other']};
test('virtual project membership preserves files, compile order and custom options, and enforces one source language',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-members-'));try{const file=createProject(dir,'demo','vhdl','tangnano9k');let project=loadProject(file);const extra=path.join(project.basePath,'extra.vhd'),foreign=path.join(project.basePath,'wrong.v');fs.writeFileSync(extra,'entity extra is end;');fs.writeFileSync(foreign,'module wrong; endmodule');const raw=JSON.parse(fs.readFileSync(file));raw.customTeachingMetadata={lesson:4};fs.writeFileSync(file,JSON.stringify(raw));editProjectFiles(project,'sources','add',[extra,extra]);project=loadProject(file);assert.equal(project.includedFilePaths.filter(name=>name===extra).length,1);editProjectFiles(project,'sources','up',[extra]);project=loadProject(file);assert.equal(project.includedFilePaths[1],extra);editProjectFiles(project,'sources','remove',[extra]);assert.equal(fs.existsSync(extra),true);assert.equal(loadProject(file).includedFilePaths.includes(extra),false);assert.deepEqual(JSON.parse(fs.readFileSync(file)).customTeachingMetadata,{lesson:4});assert.throws(()=>editProjectFiles(loadProject(file),'sources','add',[foreign]),/lenguaje/);setProjectTop(loadProject(file),'controller');assert.equal(loadProject(file).top,'controller');editProjectFiles(loadProject(file),'sources','remove',loadProject(file).includedFilePaths);assert.equal(loadProject(file).includedFilePaths.length,0);assert.equal(loadProject(file).top,'');editProjectFiles(loadProject(file),'tests','remove',loadProject(file).testBenches);assert.equal(loadProject(file).testBenches.length,0)}finally{fs.rmSync(dir,{recursive:true,force:true})}});
test('native commands have concise titles and icons, including the project creation action',()=>{const spanish=require('../package.nls.es.json');const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../package.json'),'utf8').replace(/%(fpgaedu\.\d+)%/g,(_,key)=>spanish[key]));const create=manifest.contributes.commands.find(command=>command.command==='fpgaedu.hdl.createProject');assert.equal(create.title,'Añadir proyecto HDL');assert.equal(create.icon,'$(new-folder)');assert.ok(manifest.contributes.views['fpgaedu-explorer'].some(view=>view.id==='fpgaedu.signals'));for(const command of manifest.contributes.commands.filter(command=>command.command.startsWith('fpgaedu.hdl.')))assert.ok(!command.title.includes('FPGAedu:'))});
test('sidebar chooses preparation parameters and signal membership without altering waveform cursors or requesting a new simulation',()=>{const x=setup();try{x.send({type:'project',project});x.send({type:'waveControl',action:'configure',mode:'interactive',target:'gate',stepNs:10,steps:64});assert.equal(x.d.querySelector('#stepNs').value,'10');assert.equal(x.d.querySelector('#stepCount').value,'64');x.send({type:'interactiveReady',target:'gate',ports:[{name:'a',width:1,direction:'input'},{name:'q',width:1,direction:'output'}],stepNs:10,steps:64,revision:0,inputs:{a:Array(64).fill('0')}});x.send({type:'simulation',mode:'interactive',target:'gate',revision:0,format:'GHW',trace:{timescale:'1 ns',end:640,signals:[{name:'gate.a',width:1,port:'a',direction:'input',changes:[[0,'0']]},{name:'gate.q',width:1,port:'q',direction:'output',changes:[[0,'0']]}]}});x.d.querySelector('#cursorB').click();x.d.querySelector('#cursorTime').value='25';x.d.querySelector('#gotoCursor').click();x.d.querySelector('#waveZoomIn').click();const time=x.d.querySelector('#timeB').textContent,zoom=x.d.querySelector('#waveZoomValue').textContent,simulations=x.messages.filter(m=>m.type==='interactiveRun').length;x.send({type:'waveControl',action:'remove',name:'gate.q'});assert.equal(x.d.querySelector('[data-signal="gate.q"]'),null);x.send({type:'waveControl',action:'add',name:'gate.q'});assert.equal(x.d.querySelector('#timeB').textContent,time);assert.equal(x.d.querySelector('#waveZoomValue').textContent,zoom);assert.equal(x.messages.filter(m=>m.type==='interactiveRun').length,simulations);x.d.querySelector('#toggleSignals').click();assert.equal(x.messages.at(-1).type,'focusSignals');assert.equal(x.d.querySelector('#signalBrowser').open,false);assert.ok(x.d.querySelector('.result-toolbar #waveZoomIn'));assert.ok(x.d.querySelector('.edge-navigation #clock'));assert.ok(x.d.querySelector('.result-menu #waveRadix'));assert.ok([...x.d.querySelectorAll('.result-toolbar > button')].every(button=>button.hasAttribute('aria-label')))}finally{x.dom.window.close()}});
test('initial native timing generates a full clock at 64 intervals, preserving the default at 32',()=>{const {defaultStimuli}=require('../out/hdl/interactive'),session={ports:[{name:'clk',width:1,direction:'input'},{name:'reset',width:1,direction:'input'}]};const stimuli=defaultStimuli(session,64,10);assert.equal(stimuli.steps,64);assert.equal(stimuli.stepNs,10);assert.equal(stimuli.inputs.clk.length,64);assert.deepEqual(stimuli.inputs.clk.slice(-4),['0','1','0','1']);assert.equal(defaultStimuli(session).steps,32);assert.throws(()=>defaultStimuli(session,1024,10),/Duración/)});

test('direct edge toggles navigate only selected polarities for cursor B, preserve A and disable navigation when neither is active',()=>{const x=setup(),d=x.d;try{x.send({type:'project',project});x.send({type:'simulation',mode:'testbench',format:'VCD',trace:{timescale:'1 ns',end:40,signals:[{name:'gate.clk',width:1,changes:[[0,'0'],[5,'1'],[10,'0'],[15,'1'],[20,'0'],[25,'1'],[30,'0'],[35,'1'],[40,'0']]}]}});d.querySelector('#edge').click();assert.equal(d.querySelector('#timeA').textContent,'5 ns');d.querySelector('#cursorB').click();assert.equal(d.querySelector('#edgeCursor').textContent,'B');d.querySelector('#cursorTime').value='0';d.querySelector('#gotoCursor').click();d.querySelector('#edgeFall').click();assert.equal(d.querySelector('#edgeKind').value,'both');d.querySelector('#edge').click();assert.equal(d.querySelector('#timeB').textContent,'5 ns');d.querySelector('#edgeRise').click();d.querySelector('#edge').click();assert.equal(d.querySelector('#timeB').textContent,'10 ns');d.querySelector('#edge').click();assert.equal(d.querySelector('#timeB').textContent,'20 ns');d.querySelector('#edgeBack').click();assert.equal(d.querySelector('#timeB').textContent,'10 ns');d.querySelector('#edgeRise').click();d.querySelector('#edgeFall').click();d.querySelector('#edge').click();assert.equal(d.querySelector('#timeB').textContent,'15 ns');assert.equal(d.querySelector('#timeA').textContent,'5 ns');assert.match(d.querySelector('#edge').title,/subida.*cursor B/);d.querySelector('#edgeRise').click();assert.equal(d.querySelector('#edgeKind').value,'none');assert.equal(d.querySelector('#edge').disabled,true);assert.equal(d.querySelector('#edgeBack').disabled,true);assert.equal(d.querySelector('#edgeNavigation').closest('.result-menu'),null);assert.equal(d.querySelector('#edgeFall').getAttribute('aria-pressed'),'false')}finally{x.dom.window.close()}});
test('project overview contains configuration and compile order without duplicating sidebar execution controls',()=>{const x=setup();try{x.send({type:'viewContext',view:'project'});x.send({type:'project',project:{...project,sources:['package.vhd','gate.vhd'],selectedTestbench:{file:'tb.vhd',top:'tb'},constraintsFile:'pins.cst'}});const overview=x.d.querySelector('#workflowProject');assert.equal(x.d.querySelector('#projectOverview').hidden,false);assert.deepEqual([...x.d.querySelectorAll('#projectCompileOrder li')].map(n=>n.textContent),['package.vhd','gate.vhd']);assert.match(x.d.querySelector('#projectTestbench').textContent,/tb.vhd/);assert.equal(overview.querySelectorAll('[data-open-view],[data-command="analyze"],[data-command="build"],[data-command="create"],[data-command="choose"]').length,0);x.d.querySelector('[data-command="projectConfig"]').click();assert.equal(x.messages.at(-1).type,'projectConfig');x.send({type:'projectReset'});assert.equal(x.d.querySelector('#projectOverview').hidden,true)}finally{x.dom.window.close()}});

test('state labels render in Auto, numeric formats remain available and only known highs receive fill',()=>{const x=setup(),d=x.d;try{x.send({type:'project',project});const trace={timescale:'1 ns',end:100,signals:[{name:'tb.state_view',width:2,states:{'00':'uno','01':'dos'},changes:[[0,'00'],[40,'01'],[80,'xx']]},{name:'tb.clk',width:1,changes:[[0,'0'],[20,'1'],[30,'x'],[40,'z'],[50,'0']]}]};const original=JSON.stringify(trace);x.send({type:'simulation',mode:'testbench',format:'VCD',trace});assert.match(d.querySelector('#waveDiagram').textContent,/uno/);assert.match(d.querySelector('#waveDiagram').textContent,/dos/);assert.equal(d.querySelectorAll('.wave-high').length,1);assert.equal(d.querySelectorAll('.wave-row-guide,.wave-minor-grid').length,0);d.querySelector('#waveRadix').value='hex';d.querySelector('#waveRadix').dispatchEvent(new x.w.Event('change'));assert.match(d.querySelector('#waveDiagram').textContent,/0x0/);assert.equal(JSON.stringify(trace),original);assert.equal(x.messages.some(m=>m.type==='interactiveRun'),false);d.querySelector('#waveRadix').value='states';d.querySelector('#waveRadix').dispatchEvent(new x.w.Event('change'));assert.match(d.querySelector('#waveDiagram').textContent,/uno/)}finally{x.dom.window.close()}});

test('Waves shows one cursor in a narrow editor and restores the debug layout without resetting measurements', () => {
    const x = setup(), { w, d } = x;
    try {
        x.send({ type: 'project', project });
        x.send({ type: 'simulation', mode: 'testbench', format: 'VCD', trace: {
            timescale: '1 ns', end: 40, signals: [{ name: 'gate.clk', width: 1, changes: [[0,'0'],[10,'1'],[20,'0']] }]
        } });
        d.querySelector('#cursorB').click();
        d.querySelector('#cursorTime').value = '10';
        d.querySelector('#gotoCursor').click();
        const before = d.querySelector('#timeB').textContent;
        w.innerWidth = 430;
        w.dispatchEvent(new w.Event('resize'));
        assert.equal(d.querySelector('#waveDebug').hidden, true);
        assert.ok(d.querySelector('#waves').classList.contains('wave-simple'));
        assert.deepEqual([...d.querySelectorAll('#waveDiagram [data-cursor]')].map(node => node.dataset.cursor), ['B']);
        assert.ok(d.querySelector('#edgeNavigation').classList.contains('wave-debug-only'));
        w.innerWidth = 800;
        w.dispatchEvent(new w.Event('resize'));
        assert.equal(d.querySelector('#waveDebug').hidden, false);
        assert.equal(d.querySelector('#waves').classList.contains('wave-simple'), false);
        assert.equal(d.querySelectorAll('#waveDiagram [data-cursor]').length, 2);
        assert.equal(d.querySelector('#timeB').textContent, before);
        d.querySelector('#waveDebug').click();
        assert.equal(d.querySelector('#waveDiagram [data-cursor=A]'), null);
    } finally { x.dom.window.close(); }
});

test('compact Waves pans over a millisecond trace without showing debug controls', () => {
    const x = setup(), { w, d } = x;
    try {
        w.innerWidth = 420;
        w.dispatchEvent(new w.Event('resize'));
        x.send({type:'project', project});
        x.send({type:'simulation', mode:'testbench', trace:{ timescale:'1 ns', end:4000000, signals:[{name:'gate.clk',width:1,changes:[[0,'0'],[1000000,'1'],[3500000,'0']]}] }});
        d.querySelector('#waveZoomIn').click();
        const bar = d.querySelector('#wavePan');
        assert.equal(bar.closest('.wave-debug-only'), null);
        assert.equal(bar.disabled, false);
        bar.value = '2000000';
        bar.dispatchEvent(new w.Event('input'));
        assert.match(d.querySelector('#waveWindow').textContent, /2 ms.*4 ms/);
        assert.ok(d.querySelector('#waves').classList.contains('wave-simple'));
    } finally { x.dom.window.close(); }
});

test('testbench bus labels stay mounted on selection and expand real bit indices in compact Waves', () => {
    const { parseVcd } = require('../out/hdl/vcd');
    const x = setup(), { w, d } = x;
    try {
        w.innerWidth = 420;
        w.dispatchEvent(new w.Event('resize'));
        x.send({ type:'project', project });
        const trace = parseVcd(`$timescale 1 ns $end
$scope module tb $end
$var wire 1 ! clk $end
$var wire 37 % word [4:40] $end
$upscope $end
$enddefinitions $end
#0
0!
b1${'0'.repeat(36)} %
#10
1!
b10 %
#20`);
        x.send({ type:'simulation', trace });
        const host = d.querySelector('#waveDiagram'), svg = host.firstElementChild;
        const label = [...svg.querySelectorAll('.wave-name')].find(node => node.textContent.startsWith('word'));
        Object.defineProperty(host, 'scrollTop', { value:42, writable:true });
        const mouse = { clientX:32, clientY:Number(label.getAttribute('y')) - host.scrollTop, bubbles:true };
        for (let count = 0; count < 2; count++) {
            label.dispatchEvent(new w.MouseEvent('pointerdown', mouse));
            label.dispatchEvent(new w.MouseEvent('pointerup', mouse));
            assert.equal(host.firstElementChild, svg);
        }
        assert.equal(d.querySelector('#selectedSignal').textContent, 'tb.word [4:40]');
        assert.equal(host.scrollTop, 42);
        label.dispatchEvent(new w.MouseEvent('dblclick', mouse));
        assert.equal(host.querySelector('[data-value="tb.word [4:40]::0"]').textContent, '1');
        assert.equal(host.querySelectorAll('[data-value^="tb.word [4:40]::"]').length, 32);
        const page = d.querySelector('#waveBitPage');
        assert.equal(page.hidden, false);
        assert.equal(page.closest('.wave-debug-only'), null);
        assert.deepEqual([...page.options].map(option => option.textContent), ['Bits 4 a 35', 'Bits 36 a 40']);
        page.value = '1';
        page.dispatchEvent(new w.Event('change'));
        assert.equal(host.querySelectorAll('[data-value^="tb.word [4:40]::"]').length, 5);
        assert.match(host.textContent, /\[40\]/);
        host.querySelector('[data-wave-bus]').dispatchEvent(new w.MouseEvent('click', { bubbles:true }));
        assert.equal(host.querySelectorAll('[data-value^="tb.word [4:40]::"]').length, 0);
        assert.equal(d.querySelector('#waveBusEditor').hidden, true);
        assert.ok(x.messages.every(message => message.type !== 'interactiveRun'));
    } finally { x.dom.window.close(); }
});

test('cursor flags hide independently and exports show the displayed measurements', () => {
    const { decodeDiagramImage } = require('../out/hdl/image-export');
    const x = setup(), { w, d } = x;
    try {
        x.send({ type:'project', project });
        x.send({ type:'simulation', trace:{ timescale:'1 ns', end:100, signals:[{ name:'tb.q', width:4, changes:[[0,'0000'],[36,'0110']] }] } });
        const host = d.querySelector('#waveDiagram');
        const seek = (name, ns) => {
            d.querySelector('#cursor' + name).click();
            d.querySelector('#cursorTime').value = String(ns);
            d.querySelector('#gotoCursor').click();
        };
        const snapshot = () => {
            const shot = w.FpgaeduGraphics.snapshot(host.firstElementChild);
            const decoded = decodeDiagramImage('svg', shot.svg).toString();
            return new w.DOMParser().parseFromString(decoded, 'image/svg+xml');
        };
        const measures = () => [...snapshot().querySelectorAll('[data-wave-measurements] text')].map(node => node.textContent);
        seek('A', 12);
        seek('B', 36);
        assert.equal(host.querySelector('[data-wave-measurements]'), null);
        assert.deepEqual(measures(), ['A 12 ns', 'B 36 ns', 'Δt 24 ns']);
        assert.equal(snapshot().querySelector('[data-wave-bus]'), null);
        assert.equal(d.querySelector('#waveImage').closest('.wave-debug-only'), null);
        host.querySelector('[data-wave-cursor-flag=B] text').dispatchEvent(new w.MouseEvent('click', { bubbles:true }));
        assert.equal(d.querySelector('#cursorB').dataset.visible, 'false');
        assert.equal(d.querySelector('#deltaTime').hidden, true);
        assert.equal(host.querySelector('[data-cursor=B]'), null);
        assert.deepEqual(measures(), ['A 12 ns']);
        host.querySelector('[data-wave-cursor-flag=A]').dispatchEvent(new w.KeyboardEvent('keydown', { key:'Enter', bubbles:true }));
        assert.equal(d.querySelector('#edge').disabled, true);
        assert.deepEqual(measures(), []);
        d.querySelector('#cursorB').click();
        assert.equal(d.querySelector('#timeB').textContent, '36 ns');
        assert.deepEqual(measures(), ['B 36 ns']);
        d.querySelector('#cursorA').click();
        assert.deepEqual(measures(), ['A 12 ns', 'B 36 ns', 'Δt 24 ns']);
        w.innerWidth = 400;
        w.dispatchEvent(new w.Event('resize'));
        assert.deepEqual(measures(), ['A 12 ns']);
    } finally { x.dom.window.close(); }
});

test('interactive bus intervals use the selected radix, expand real indices and keep the status in the toolbar', () => {
    const x = setup(), { w, d } = x;
    try {
        x.send({type:'project',project});
        x.send({type:'waveControl',action:'configure',mode:'interactive',target:'gate',stepNs:100000,steps:32});
        x.send({type:'interactiveReady',target:'gate',session:'test-session',stepNs:100000,steps:32,revision:0,
            ports:[{name:'data',direction:'input',width:4,range:{left:4,right:7}},{name:'clk',direction:'input',width:1}],
            inputs:{data:Array(32).fill('0000'),clk:Array(32).fill('0')}});
        d.querySelector('#waveRadix').value='bin';
        d.querySelector('#waveRadix').dispatchEvent(new w.Event('change'));
        const plot = d.querySelector('#waveDiagram'), sample = plot.querySelector('[data-cell="data:1"]');
        assert.ok(sample);
        plot.dispatchEvent(new w.MouseEvent('dblclick',{clientX:Number(sample.getAttribute('x'))+2,clientY:Number(sample.getAttribute('y'))+3,bubbles:true}));
        assert.equal(d.querySelector('#waveBusEditor').hidden,false);
        assert.equal(d.querySelector('#waveBusRadix').value,'bin');
        d.querySelector('#waveBusValue').value='10000';
        d.querySelector('#waveBusEditor').dispatchEvent(new w.Event('submit',{cancelable:true}));
        assert.match(d.querySelector('#waveBusError').textContent,/4 bits/);
        d.querySelector('#waveBusValue').value='101';
        d.querySelector('#waveBusEditor').dispatchEvent(new w.Event('submit',{cancelable:true}));
        assert.equal(d.querySelector('#waveBusEditor').hidden,true);
        d.querySelector('#waveBusBits').click();
        assert.match(plot.textContent,/data\[4\]/);
        assert.match(plot.textContent,/data\[7\]/);
        x.send({type:'busy',value:true,action:'interactiveRun'});
        assert.equal(d.querySelector('#waveActivity').dataset.indicator,'running');
        assert.equal(d.querySelector('#notice').hidden,true);
        x.send({type:'busy',value:false,action:'interactiveRun'});
        const request = [...x.messages].reverse().find(message=>message.type==='interactiveRun');
        assert.equal(request.session,'test-session');
        assert.equal(request.inputs.data[1],'0101');
    } finally { x.dom.window.close(); }
});

test('the interactive presets only replace the selected input and respect the clock half-period', () => {
    const x = setup(), { w, d } = x;
    try {
        x.send({type:'project',project});
        x.send({type:'waveControl',action:'configure',mode:'interactive',target:'gate',stepNs:1000,steps:16});
        const inputs = {data:Array(16).fill('0000'),clk:Array(16).fill('0')};
        x.send({type:'interactiveReady',target:'gate',session:'presets',stepNs:1000,steps:16,revision:0,
            ports:[{name:'data',direction:'input',width:4},{name:'clk',direction:'input',width:1},{name:'q',direction:'output',width:4}],inputs});
        w.Math.random = () => .75;
        d.querySelector('#makeRandom').click();
        assert.ok(inputs.data.every(value=>value==='1111'));
        assert.ok(inputs.clk.every(value=>value==='0'));
        x.send({type:'waveControl',action:'select',name:'gate.clk'});
        d.querySelector('#clockHalfSteps').value='2';
        d.querySelector('#makeClock').click();
        assert.deepEqual(inputs.clk.slice(0,8),['0','0','1','1','0','0','1','1']);
        assert.ok(inputs.data.every(value=>value==='1111'));
        assert.equal(inputs.q,undefined);
    } finally { x.dom.window.close(); }
});

test('a low Waves pane starts with one toolbar row; Depuración expands it and the edges share the debug row', () => {
    const x = setup(), { w, d } = x;
    try {
        assert.ok(d.querySelector('.wave-main-bar #resultContext'), 'context lives inside the main bar');
        assert.ok(d.querySelector('.wave-main-bar .measure-strip #cursorA'), 'cursor chips live inside the main bar');
        assert.ok(d.querySelector('.wave-debug-only #edgeNavigation') || d.querySelector('.result-toolbar #edgeNavigation'), 'edges share the debug row');
        w.innerWidth = 900; w.innerHeight = 260;
        w.dispatchEvent(new w.Event('resize'));
        assert.ok(d.querySelector('#waves').classList.contains('wave-simple'));
        assert.equal(d.querySelector('#waveDebug').hidden, false);
        d.querySelector('#waveDebug').click();
        assert.equal(d.querySelector('#waves').classList.contains('wave-simple'), false);
        x.send({ type: 'simulation', mode: 'testbench', trace: { timescale: '1 ns', end: 40, signals: [{ name: 'tb.clk', width: 1, changes: [[0,'0'],[10,'1']] }] } });
        assert.equal(d.querySelector('.pan-strip').hidden, true, 'nothing to pan at 100 %');
        d.querySelector('#waveZoomIn').click();
        assert.equal(d.querySelector('.pan-strip').hidden, false, 'zooming in shows the pan strip');
        w.innerHeight = 700;
        w.dispatchEvent(new w.Event('resize'));
        assert.equal(d.querySelector('#waves').classList.contains('wave-simple'), false);
    } finally { x.dom.window.close(); }
});

test('repeated signal names show the scope that tells them apart', () => {
    const x = setup(), { d } = x;
    try {
        x.send({ type: 'simulation', mode: 'testbench', trace: { timescale: '1 ns', end: 40, signals: [
            { name: 'tb.clk', width: 1, changes: [[0,'0']] }, { name: 'tb.dut.clk', width: 1, changes: [[0,'0']] },
            { name: 'tb.dut.led', width: 1, changes: [[0,'0']] }
        ] } });
        const names = [...d.querySelectorAll('#waveDiagram .wave-name')].map(node => node.firstChild.textContent);
        assert.ok(names.includes('clk'), names.join());
        assert.ok(names.includes('dut · clk'), names.join());
        assert.ok(names.includes('led'), names.join());
    } finally { x.dom.window.close(); }
});

test('a testbench trace (no directions) shows only the value; known ports keep I/S', () => {
    const x = setup(), { d } = x;
    try {
        x.send({ type: 'simulation', mode: 'testbench', trace: { timescale: '1 ns', end: 40, signals: [
            { name: 'tb.led', width: 1, changes: [[0,'1']] },
            { name: 'tb.dut.led', width: 1, direction: 'output', port: 'led', changes: [[0,'1']] },
            { name: 'tb.dut.clk', width: 1, direction: 'input', port: 'clk', changes: [[0,'0']] }
        ] } });
        const value = name => d.querySelector(`#waveDiagram [data-value="${name}"]`).textContent;
        assert.equal(value('tb.led'), '1');
        assert.equal(value('tb.dut.led'), 'S · 1');
        assert.equal(value('tb.dut.clk'), 'I · 0');
    } finally { x.dom.window.close(); }
});

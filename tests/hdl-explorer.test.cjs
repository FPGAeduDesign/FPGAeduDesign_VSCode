const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),Module=require('node:module');
const {JSDOM}=require('jsdom');
const declaredViews=require('../scripts/validate-manifest.cjs').validateManifest(require('../package.json'));
const {createProject}=require('../out/hdl/templates');
class Emitter{listeners=[];event=(fn)=>{this.listeners.push(fn);return{dispose:()=>this.listeners=this.listeners.filter(x=>x!==fn)}};fire(value){for(const fn of this.listeners)fn(value)}dispose(){this.listeners=[]}}
const disposable=()=>({dispose(){}});let env;
const uri=file=>({scheme:'file',fsPath:file,toString:()=>file});
const fake={EventEmitter:Emitter,TreeItem:class{constructor(label,collapsibleState){this.label=label;this.collapsibleState=collapsibleState}},ThemeIcon:class{constructor(id){this.id=id}},TreeItemCollapsibleState:{None:0,Collapsed:1,Expanded:2},ConfigurationTarget:{Workspace:2},ViewColumn:{One:1,Two:2,Three:3,Beside:-2},TextEditorRevealType:{InCenterIfOutsideViewport:1},Uri:{file:uri,joinPath:(root,...parts)=>uri(path.join(root.fsPath,...parts))},Position:class{constructor(line,character){this.line=line;this.character=character}isBefore(other){return this.line<other.line||this.line===other.line&&this.character<other.character}},Range:class{constructor(start,end){this.start=start;this.end=end}},Selection:class{constructor(start,end){this.start=start;this.end=end}},
workspace:{isTrusted:true,get workspaceFolders(){return env.noWorkspace?undefined:[{uri:uri(env.dir)}]},textDocuments:[],onDidChangeConfiguration:disposable,onDidSaveTextDocument:disposable,onDidChangeWorkspaceFolders:disposable,createFileSystemWatcher:()=>({dispose(){},onDidCreate:disposable,onDidDelete:disposable,onDidChange:disposable}),findFiles:async()=>[],saveAll:async()=>true,getConfiguration:()=>({get:(key,fallback)=>env.config[key]??fallback,update:async(key,value)=>env.config[key]=value}),openTextDocument:async value=>{const file=typeof value==='string'?value:value.fsPath;const lines=fs.readFileSync(file,'utf8').split('\n');return {uri:uri(file),validatePosition:p=>p,lineCount:lines.length,lineAt:n=>({range:{start:{line:n,character:0},end:{line:n,character:lines[n].length}}})}}},
commands:{registerCommand:(name,handler)=>{env.commands.set(name,handler);return disposable()},executeCommand:async(...args)=>env.executed.push(args)},
window:{visibleTextEditors:[],createOutputChannel:()=>({append(text){env.output.push(text);},clear(){env.output.length=0;},show(){env.outputVisible=true;},dispose(){}}),createTreeView:(id,options)=>{assert.ok(declaredViews.has(id),'Native view must be declared in the shipped manifest: '+id);const expand=new Emitter(),collapse=new Emitter();const tree={id,options,onDidExpandElement:expand.event,onDidCollapseElement:collapse.event,expand,collapse,dispose(){}};env.trees.push(tree);return tree},showErrorMessage:async error=>env.errors.push(error),showInputBox:async options=>{env.inputOptions=options;return env.inputs?.shift()},showQuickPick:async (items,options)=>{env.choices=items;env.quickPickTitles.push(options?.title);const selection=env.picks?env.picks.shift():env.pick;return items.find(item=>typeof item==='string'?item===selection:['label','action','language','id'].some(key=>item[key]===selection&&selection!==undefined))},showOpenDialog:async options=>{env.dialogOptions=options;return env.folders},showTextDocument:async document=>{env.openedDocuments.push(document.uri.fsPath);return{document,revealRange(){}}},createWebviewPanel:(type,title,column,options)=>{const messages=new Emitter(),state=new Emitter(),dispose=new Emitter(),panel={type,title,column,options,out:[],disposed:false,onDidDispose:dispose.event,onDidChangeViewState:state.event,reveal(){this.reveals=(this.reveals||0)+1;state.fire({webviewPanel:{active:true}})},dispose(){this.disposed=true;dispose.fire()},incoming:messages.fire.bind(messages)};panel.webview={cspSource:'self',asWebviewUri:u=>u,onDidReceiveMessage:messages.event,postMessage:async m=>panel.out.push(m),set html(value){panel.html=value;queueMicrotask(()=>messages.fire({type:'ready'}))}};env.panels.push(panel);return panel}}
};
const original=Module._load;Module._load=function(name,...args){return name==='vscode'?fake:original.call(this,name,...args)};const {HdlWorkbench}=require('../out/hdl/workbench');Module._load=original;
function setup(){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-explorer-'));env={dir,config:{},commands:new Map(),panels:[],trees:[],output:[],executed:[],errors:[],quickPickTitles:[],openedDocuments:[],folders:[uri(dir)]};const saved={};const memory={get:(key,fallback)=>saved[key]??fallback,update:async(key,value)=>saved[key]=value};const context={subscriptions:[],extensionPath:path.resolve(__dirname,'..'),extensionUri:uri(path.resolve(__dirname,'..')),workspaceState:memory,globalState:memory};const wb=new HdlWorkbench(context,()=>{});return{wb,context,saved,state:env,close(){wb.dispose();wb.explorer?.dispose();fs.rmSync(dir,{recursive:true,force:true})}}}
function ui(view){const root=path.resolve(__dirname,'../resources/hdl'),dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8').replace('__VIEW__',view),{runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,messages=[];w.requestAnimationFrame=fn=>fn();w.MutationObserver=class{observe(){}disconnect(){}};w.acquireVsCodeApi=()=>({postMessage:m=>messages.push(m),getState:()=>({}),setState:()=>{}});for(const file of ['graphics.js','waves.js','workflow.js','workbench.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));return {dom,w,d:w.document,messages,send:data=>w.dispatchEvent(new w.MessageEvent('message',{data}))}}
const project={name:'demo',path:'/demo/demo.fpgaedudesign.json',language:'vhdl',board:'Tang Nano 9K',top:'demo_top',sources:['demo_top.vhd'],simulation:{top:'demo_tb'},debugTargets:['demo_top']};
test('native trees offer Collapse All, stable IDs and saved expansion, with real projects and theme icons',async()=>{const x=setup();try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);assert.equal(env.trees.length,5);for(const tree of env.trees)assert.equal(tree.options.showCollapseAll,true);const tree=env.trees[0],rows=tree.options.treeDataProvider.getChildren();assert.equal(rows[0].label,'demo');assert.equal(rows[0].children.find(node=>node.context==='fpgaedu.sources').label,'Sources');const item=tree.options.treeDataProvider.getTreeItem(rows[0]);assert.equal(item.collapsibleState,2);tree.collapse.fire({element:rows[0]});assert.equal(tree.options.treeDataProvider.getTreeItem(rows[0]).collapsibleState,1);assert.equal(x.saved['fpgaedu.explorer.expanded'][rows[0].id],false);const tools=env.trees[3].options.treeDataProvider.getChildren();const search=tools.find(node=>node.id==='tools:search'),synthesis=tools.find(node=>node.id.startsWith('tools:synthesis')),yosys=synthesis.children[0],missing=tools.find(node=>node.id==='tools:install');assert.equal(search.label,'PATH del sistema');assert.ok(path.isAbsolute(yosys.description)||yosys.description==='No instalado · yosys',yosys.description);assert.equal(Boolean(missing),tools.flatMap(node=>node.children||[]).some(node=>node.icon==='error'),'the install row appears exactly when a tool is missing');assert.equal(tree.options.treeDataProvider.getTreeItem(rows[0]).iconPath.id,'folder-opened');}finally{x.close()}});
test('separate retained editor panels keep waves intact, route FSM independently and closing another viewer never cancels a job',async()=>{const x=setup();try{await x.wb.openView('waves');const wave=x.wb.panels.get('waves');x.wb.post({type:'simulation',mode:'testbench',trace:{end:40,signals:[]}});const count=wave.out.filter(m=>m.type==='simulation').length;await x.wb.openView('schematic');const tools=x.wb.panels.get('schematic');assert.notEqual(wave,tools);assert.match(wave.type,/\.waves$/);assert.equal(wave.options.retainContextWhenHidden,true);let cancelled=0;x.wb.cancellation={cancel(){cancelled++}};tools.dispose();assert.equal(cancelled,0);await x.wb.openView('waves');assert.equal(x.wb.panels.get('waves'),wave);assert.equal(wave.out.filter(m=>m.type==='simulation').length,count);await x.wb.navigate('fsm',{machine:0});assert.equal(wave.out.filter(m=>m.type==='selectMachine').length,0);assert.equal(x.wb.panels.get('fsm').out.at(-1).type,'selectMachine');assert.equal(cancelled,0);x.wb.dispose();assert.equal(cancelled,1)}finally{x.close()}});
test('same project re-selection preserves prepared sessions and project switching is blocked during execution',async()=>{const x=setup();try{const file=createProject(env.dir,'one','vhdl','tangnano9k'),other=createProject(env.dir,'two','vhdl','tangnano9k');await x.wb.useProject(file);const prepared={target:'controller'};x.wb.interactive=prepared;await x.wb.useProject(file);assert.equal(x.wb.interactive,prepared);x.wb.busy=true;await assert.rejects(x.wb.useProject(other),/termine la operación/);assert.equal(x.wb.projectPath,file);x.wb.busy=false;await x.wb.useProject(other);assert.equal(x.wb.interactive,undefined);assert.equal(x.wb.cached.has('simulation:testbench'),false)}finally{x.close()}});
test('Añadir proyecto uses native choices and cancels or rejects an existing name without creating a tab or overwriting',async()=>{
    const x=setup();
    try {
        const add=env.commands.get('fpgaedu.hdl.createProject');
        env.picks=['empty','vhdl','tangnano9k'];env.inputs=[];
        await add();
        assert.deepEqual(fs.readdirSync(env.dir),[]);
        assert.equal(env.dialogOptions.canSelectFolders,true);
        assert.equal(env.panels.length,0);
        assert.ok(env.inputOptions.validateInput('../escape'));
        env.picks=['empty','vhdl','tangnano9k'];env.inputs=['demo'];
        await add();
        const file=path.join(env.dir,'demo','demo.fpgaedudesign.json');
        const contents=fs.readFileSync(file,'utf8'),project=JSON.parse(contents);
        assert.deepEqual(project.includedFiles,[]);
        assert.equal(project.top,'');
        assert.equal(project.toolchain.mode,'path');
        assert.deepEqual(new Set(fs.readdirSync(path.dirname(file))),new Set(['demo.fpgaedudesign.json','pins.cst','.gitignore']));
        env.picks=['empty','vhdl','tangnano9k'];env.inputs=['demo'];
        await add();
        assert.match(env.errors.at(-1),/Ya existe/);
        assert.equal(fs.readFileSync(file,'utf8'),contents);
        assert.equal(env.panels.length,0);
        assert.equal(env.openedDocuments.length,0);
        assert.equal(env.executed.some(([command])=>command==='vscode.openFolder'),false);
    } finally { x.close(); }
});
test('programming without a current bitstream builds it first and never invokes openFPGALoader when the build fails',async()=>{const x=setup(),search=require('../out/utils/tool-search'),saved=search.extraToolDirectories;search.extraToolDirectories=()=>[];let builds=0;x.wb.requireTools=()=>{};x.wb.build=async()=>{builds++;throw new Error('fallo de síntesis simulado')};env.output.push('build anterior');try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);await x.wb.action('program',undefined,{mode:'ram'});assert.equal(builds,1);assert.match(env.output.join(''),/building it before programming/);assert.doesNotMatch(env.output.join(''),/build anterior/,'each build starts with a clean Output');assert.match(env.output.join(''),/fallo de síntesis simulado/);assert.equal(env.outputVisible,true);assert.equal(x.wb.panels.has('program'),false);assert.equal(x.wb.loader().file,'openFPGALoader');assert.deepEqual(x.wb.loader().env,{...process.env});}finally{search.extraToolDirectories=saved;x.close()}});
test('tools and waveform frontends stay independent; saving tools preserves the retained cursor and zoom',()=>{const wave=ui('waves'),tools=ui('tools');try{wave.send({type:'project',project});wave.send({type:'simulation',mode:'testbench',trace:{timescale:'1 ns',end:100,signals:[{name:'tb.clk',width:1,changes:[[0,'0'],[5,'1'],[10,'0']]}]}});wave.d.querySelector('#cursorB').click();wave.d.querySelector('#cursorTime').value='25';wave.d.querySelector('#gotoCursor').click();wave.d.querySelector('#waveZoomIn').click();const before=[wave.d.querySelector('#timeA').textContent,wave.d.querySelector('#timeB').textContent,wave.d.querySelector('#waveZoomValue').textContent];tools.send({type:'toolsSaved'});assert.equal(tools.d.querySelector('#toolDrawer').hidden,false);tools.d.querySelector('#closeTools').click();assert.equal(tools.messages.at(-1).type,'returnView');assert.deepEqual([wave.d.querySelector('#timeA').textContent,wave.d.querySelector('#timeB').textContent,wave.d.querySelector('#waveZoomValue').textContent],before);assert.equal(wave.d.querySelector('#waves').hidden,false);assert.equal(wave.d.querySelector('#schematic').hidden,true);assert.equal(tools.d.querySelectorAll('#toolOverrides details').length,3)}finally{wave.dom.window.close();tools.dom.window.close()}});
test('selected RTL and FSM pulse their own geometry, create no frames, and Escape/background clear selection',()=>{const x=ui('schematic');try{x.send({type:'project',project});x.send({type:'schematic',module:'demo_top',cells:[{name:'a',ports:[],source:false}],svg:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><g id="cell_a"><rect width="50" height="50"/></g></svg>'});x.d.querySelector('#diagram rect').dispatchEvent(new x.w.MouseEvent('click',{bubbles:true}));assert.equal(x.d.querySelectorAll('.rtl-selected').length,1);assert.equal(x.d.querySelectorAll('[data-selection-overlay]').length,0);x.d.dispatchEvent(new x.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(x.d.querySelectorAll('.rtl-selected').length,0);x.send({type:'analysis',result:{top:'demo_top',modules:[],fsms:[{module:'demo_top',cell:'state',states:['00'],transitions:[{from:'00',to:'00',input:'0',output:'0'}]}]}});x.send({type:'viewContext',view:'fsm'});x.d.querySelector('[data-fsm-state] circle').dispatchEvent(new x.w.MouseEvent('click',{bubbles:true}));assert.equal(x.d.querySelectorAll('.fsm-selected').length,1);x.d.querySelector('#fsmDiagram svg').dispatchEvent(new x.w.MouseEvent('click',{bubbles:true}));assert.equal(x.d.querySelectorAll('.fsm-selected').length,0)}finally{x.dom.window.close()}});
test('programmer receives the verified build, board and explicit RAM/Flash choice; changed pins or bitstream stop before execution',async()=>{const x=setup(),processTool=require('../out/hdl/process'),originalExecute=processTool.execute,calls=[];processTool.execute=async(file,args)=>{calls.push({file,args});return{stdout:'done',stderr:''}};let builds=0;x.wb.requireTools=()=>{};x.wb.buildBitstream=async()=>{builds++;throw new Error('build simulado')};try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);const project=require('../out/hdl/model').loadProject(file),bitstream=path.join(project.basePath,'demo.fs');fs.writeFileSync(bitstream,'validated-build');const digest=()=>require('node:crypto').createHash('sha256').update(fs.readFileSync(bitstream)).digest('hex');x.wb.built={signature:x.wb.buildFingerprint(project),files:[{file:bitstream,digest:digest()}]};await x.wb.action('program',undefined,{mode:'ram'});assert.equal(calls.length,1);assert.deepEqual(calls[0].args,['-b','tangnano9k',bitstream],'no -v unless programmer.verbose');await x.wb.action('program',undefined,{mode:'flash'});assert.equal(calls.length,2);assert.equal(calls[1].args.at(-1),'-f');fs.appendFileSync(project.constraintsFile,'\n// pin revision');await x.wb.action('program',undefined,{mode:'ram'});assert.equal(calls.length,2);assert.equal(builds,1);x.wb.built={signature:x.wb.buildFingerprint(project),files:[{file:bitstream,digest:digest()}]};fs.writeFileSync(bitstream,'changed');await x.wb.action('program',undefined,{mode:'ram'});assert.equal(calls.length,2);assert.equal(builds,2);await x.wb.action('detect');assert.equal(calls.length,3);assert.deepEqual(calls[2].args,['-b','tangnano9k','--detect'])}finally{processTool.execute=originalExecute;x.close()}});
test('Gowin implementation discovers nextpnr-himbaechel from PATH without requiring an OSS CAD bin directory',()=>{const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-path-')),savedPath=process.env.PATH,search=require('../out/utils/tool-search'),savedSearch=search.extraToolDirectories;search.extraToolDirectories=()=>[];try{const {ToolchainStage}=require('../out/stages/stage'),{NextPnrGowinStage}=require('../out/stages/nextpnr');fs.writeFileSync(path.join(directory,process.platform==='win32'?'nextpnr-himbaechel.exe':'nextpnr-himbaechel'),'');process.env.PATH=directory;ToolchainStage.initialize('',{logToBoth(){},logToRaw(){},logToSummary(){},writeToBoth(){}},'',{});assert.equal(new NextPnrGowinStage({}).getExectuable(),'nextpnr-himbaechel');fs.rmSync(path.join(directory,process.platform==='win32'?'nextpnr-himbaechel.exe':'nextpnr-himbaechel'));assert.equal(new NextPnrGowinStage({}).getExectuable(),'nextpnr-gowin')}finally{process.env.PATH=savedPath;search.extraToolDirectories=savedSearch;fs.rmSync(directory,{recursive:true,force:true})}});
test('native signal trees reflect the active trace and only input bits offer generators',async()=>{const x=setup();try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);x.wb.receiveWaveUi({state:{path:file,mode:'interactive',target:'controller',stepNs:10,steps:64,prepared:true,selected:'controller.a',watches:['controller.a'],signals:[{name:'controller.a',width:1,scope:'controller',direction:'input',port:'a'},{name:'controller.q',width:1,scope:'controller',direction:'output',port:'q'}]}});const tree=env.trees.find(tree=>tree.id==='fpgaedu.signals'),nodes=tree.options.treeDataProvider.getChildren();assert.equal(nodes[0].label,'En el visor');assert.equal(nodes[0].children.length,1);assert.equal(nodes[0].children[0].context,'fpgaedu.signal.visible.input');assert.equal(nodes[1].children[0].children[1].context,'fpgaedu.signal.available');assert.equal(x.saved['fpgaedu.simulation.'+file].stepNs,10);const preparation=env.trees.find(tree=>tree.id==='fpgaedu.simulation').options.treeDataProvider.getChildren()[0];assert.equal(preparation.children.find(node=>node.id==='sim:step').description,'10 ns');x.wb.receiveWaveUi({state:{...x.wb.simulationUi,path:'/stale-project'}});assert.equal(x.wb.simulationUi.path,file)}finally{x.close()}});
test('preparing an interactive module honors sidebar timing before the first simulator run',async()=>{const x=setup(),interactive=require('../out/hdl/interactive'),originalPrepare=interactive.prepareInteractive;interactive.prepareInteractive=async()=>({target:'demo_top',ports:[{name:'clk',width:1,direction:'input'},{name:'led',width:1,direction:'output'}]});try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);await x.wb.openView('waves');await x.wb.action('interactivePrepare',undefined,{target:'demo_top',steps:64,stepNs:10});const ready=x.wb.panels.get('waves').out.find(message=>message.type==='interactiveReady');assert.equal(ready.steps,64);assert.equal(ready.stepNs,10);assert.equal(ready.inputs.clk.length,64);assert.deepEqual(ready.inputs.clk.slice(-2),['0','1'])}finally{interactive.prepareInteractive=originalPrepare;x.close()}});

test('every independent editor has the matching light/dark icon and project configuration opens the owning JSON',async()=>{const x=setup();try{const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);const expected={schematic:'circuit-board',fsm:'type-hierarchy',waves:'pulse'};for(const [view,icon] of Object.entries(expected)){await x.wb.openView(view);const panel=x.wb.panels.get(view);for(const theme of ['light','dark']){assert.equal(path.basename(panel.iconPath[theme].fsPath),icon+'-'+theme+'.svg');assert.ok(fs.existsSync(panel.iconPath[theme].fsPath));}}assert.equal(x.wb.panels.get('waves').title,'FPGAeduDesign · Waves');await x.wb.message({type:'focusProjects'},'project');assert.equal(env.executed.at(-1)[0],'fpgaedu.projects.focus');await x.wb.message({type:'projectConfig'},'project');assert.deepEqual(env.errors,[])}finally{x.close()}});

test('native project menu creates and opens projects outside the workspace, leaving the editor in place',async()=>{
    const x=setup(),binDir=path.join(env.dir,'tools-bin');
    try {
        const add=env.commands.get('fpgaedu.hdl.createProject');
        env.noWorkspace=true;
        env.config['Toolchain.binPath']=binDir;
        env.picks=['example','systemverilog','tangnano9k'];env.inputs=['sample'];
        await add();
        const sample=path.join(env.dir,'sample','sample.fpgaedudesign.json');
        assert.equal(x.wb.projectPath,sample);
        assert.ok(fs.existsSync(path.join(env.dir,'sample','led_sweep_top.sv')),'the Tang Nano 9K example is the LED sweep');
        assert.equal(x.wb.tools().iverilog,path.join(binDir,'iverilog'));
        assert.equal(x.wb.loader().file,path.join(binDir,'openFPGALoader'));
        const other=createProject(env.dir,'other','vhdl','tangnano9k','empty');
        env.picks=['open'];env.folders=[uri(other)];
        await add();
        assert.equal(x.wb.projectPath,other);
        const projects=env.trees[0].options.treeDataProvider.getChildren();
        assert.deepEqual(projects.map(project=>project.label),['other','sample']);
        assert.equal(projects[1].command.command,'fpgaedu.hdl.activateProject');
        await env.commands.get(projects[1].command.command)(...projects[1].command.arguments);
        assert.equal(x.wb.projectPath,sample);
        assert.equal(env.panels.length,0);
        assert.equal(env.openedDocuments.length,0);
        assert.ok(env.executed.some(([command])=>command==='fpgaedu.projects.focus'));
        assert.equal(env.executed.some(([command])=>command==='vscode.openFolder'),false);
    } finally { x.close(); }
});

test('removing a project updates selection, persists dismissal of discovered projects and allows reopening its files', async () => {
    const x = setup(), originalFind = fake.workspace.findFiles;
    try {
        const one = createProject(env.dir, 'one', 'vhdl', 'tangnano9k');
        const two = createProject(env.dir, 'two', 'vhdl', 'tangnano9k');
        const original = fs.readFileSync(one, 'utf8');
        fake.workspace.findFiles = async () => [uri(one), uri(two)];
        await x.wb.explorer.discover();
        await x.wb.useProject(one, false);
        await x.wb.useProject(two, false);
        await x.wb.openView('waves');
        const tree = env.trees.find(tree => tree.id === 'fpgaedu.projects').options.treeDataProvider;
        const remove = env.commands.get('fpgaedu.hdl.removeProject');
        await remove(tree.getChildren().find(node => node.projectPath === two));
        assert.equal(x.wb.projectPath, one);
        assert.equal(env.openedDocuments.length, 0);
        assert.deepEqual(tree.getChildren().map(node => node.label), ['one']);
        await x.wb.useProject(two, false);
        const session = { target:'controller' };
        x.wb.interactive = session;
        x.wb.busy = true;
        await remove(tree.getChildren().find(node => node.projectPath === one));
        assert.match(env.errors.at(-1), /termine la operación/);
        assert.equal(tree.getChildren().length, 2);
        x.wb.busy = false;
        await remove(tree.getChildren().find(node => node.projectPath === one));
        assert.equal(x.wb.projectPath, two);
        assert.equal(x.wb.interactive, session);
        await x.wb.explorer.discover();
        assert.deepEqual(tree.getChildren().map(node => node.label), ['two']);
        await remove(tree.getChildren()[0]);
        assert.equal(x.wb.projectPath, undefined);
        assert.equal(x.saved['fpgaedu.project'], undefined);
        assert.equal(tree.getChildren().length, 0);
        assert.equal(x.wb.analysis, undefined);
        assert.equal(x.wb.interactive, undefined);
        assert.equal(x.wb.panels.size, 0);
        assert.ok(env.executed.some(([name, key, value]) => name === 'setContext' && key === 'fpgaedu.canSimulate' && value === false));
        assert.equal(fs.readFileSync(one, 'utf8'), original);
        assert.ok(fs.existsSync(path.join(path.dirname(one), 'demo_top.vhd')));
        assert.ok(fs.existsSync(two));
        await x.wb.ensureProject();
        assert.equal(x.wb.projectPath, undefined);
        const PreviousExplorer = x.wb.explorer.constructor;
        x.wb.explorer.dispose();
        x.wb.explorer = new PreviousExplorer(x.context, () => x.wb.explorerSnapshot());
        await x.wb.explorer.discover();
        assert.deepEqual(x.wb.explorer.projectPaths(), []);
        await x.wb.useProject(one, false);
        assert.equal(x.wb.projectPath, one);
        assert.deepEqual(x.wb.explorer.projectPaths(), [one]);
        assert.equal(x.saved['fpgaedu.projects.hidden'].includes(one), false);
        const menu = require('../package.json').contributes.menus['view/item/context'].find(item => item.command === 'fpgaedu.hdl.removeProject');
        assert.equal(menu.group, 'inline@1');
        assert.equal(menu.when, 'view == fpgaedu.projects && viewItem == fpgaedu.project');
    } finally { fake.workspace.findFiles = originalFind; x.close(); }
});

test('Design starts at the source Top and nests declared instances in all three HDL languages', async () => {
    for (const language of ['vhdl','verilog','systemverilog']) {
        const x = setup();
        try {
            const file = createProject(env.dir, 'example', language, 'tangnano9k');
            await x.wb.useProject(file, false);
            const tree = env.trees.find(tree => tree.id === 'fpgaedu.design').options.treeDataProvider;
            const [top] = tree.getChildren();
            assert.equal(top.label, 'demo_top');
            assert.equal(top.description, 'Top');
            assert.equal(tree.getTreeItem(top).collapsibleState, 2);
            const children = tree.getChildren(top);
            assert.deepEqual(children.map(node => [node.label,node.description]), [['controller','u_controller']]);
            assert.equal(children[0].command.arguments[1].representation, 'interface');
            assert.deepEqual(tree.getChildren(children[0]), []);
        } finally { x.close(); }
    }
});

test('the elaborated hierarchy keeps separate instance IDs, nested FSMs and source Top choices for parameterized modules', async () => {
    const x = setup();
    try {
        const file = createProject(env.dir, 'example', 'vhdl', 'tangnano9k');
        await x.wb.useProject(file, false);
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        const spare = path.join(path.dirname(file), 'spare.vhd');
        fs.writeFileSync(spare, 'entity spare is end; architecture rtl of spare is begin end;');
        raw.includedFiles.push('spare.vhd');
        fs.writeFileSync(file, JSON.stringify(raw));
        x.wb.analysis = {
            top:'demo_top', fsms:[{ module:'controller_2', states:['00','01','10'] }],
            modules:[{ name:'controller_2',label:'controller' }, { name:'demo_top' }],
            netlist:{ modules:{
                demo_top:{ cells:{
                    u_left:{ type:'controller_2' }, u_right:{ type:'controller_2' }, logic:{ type:'$not' }
                } },
                controller_2:{ attributes:{ hdlname:'controller' }, cells:{} }
            } }
        };
        const tree = env.trees.find(tree => tree.id === 'fpgaedu.design').options.treeDataProvider;
        const roots = tree.getChildren(), top = roots[0], instances = tree.getChildren(top);
        assert.equal(top.label, 'demo_top');
        assert.deepEqual(instances.map(node => [node.label,node.description]), [['controller','u_left'],['controller','u_right']]);
        assert.notEqual(instances[0].id, instances[1].id);
        assert.equal(instances[0].unit, 'controller');
        assert.equal(instances[0].context, 'fpgaedu.unit');
        assert.equal(instances[0].command.arguments[1].module, 'controller_2');
        assert.equal(instances[0].command.arguments[1].representation, 'interface', 'a submodule opens as its box first');
        const leftMachine = tree.getChildren(instances[0])[0], rightMachine = tree.getChildren(instances[1])[0];
        assert.equal(leftMachine.description, '3 estados');
        assert.notEqual(leftMachine.id, rightMachine.id);
        assert.deepEqual(leftMachine.command.arguments, ['fsm',{ machine:0 }]);
        assert.equal(roots[1].label, 'Otros diseños');
        assert.deepEqual(tree.getChildren(roots[1]).map(node => node.label), ['spare']);
        const ids = instances.map(node => node.id);
        assert.deepEqual(tree.getChildren(tree.getChildren()[0]).map(node => node.id), ids);
        x.wb.analysis.netlist.modules.controller_2.cells.loop = { type:'demo_top' };
        const cycleTop = tree.getChildren(tree.getChildren(tree.getChildren()[0])[0])[0];
        assert.equal(cycleTop.label, 'demo_top');
        assert.deepEqual(tree.getChildren(cycleTop), []);
    } finally { x.close(); }
});

test('native tree creates files only in their group, marks the owning Top and selects another entity without losing unrelated files',async()=>{const x=setup();try{const file=createProject(env.dir,'empty','vhdl','tangnano9k','empty');await x.wb.useProject(file);env.inputs=['and_gate.vhd'];await env.commands.get('fpgaedu.hdl.createSource')({projectPath:file,kind:'sources'});assert.equal(require('../out/hdl/model').loadProject(file).top,'and_gate');env.inputs=['another.vhd'];await env.commands.get('fpgaedu.hdl.createSource')({projectPath:file,kind:'sources'});await env.commands.get('fpgaedu.hdl.chooseTop')({projectPath:file,file:path.join(env.dir,'empty/another.vhd'),kind:'sources'});assert.equal(require('../out/hdl/model').loadProject(file).top,'another');const rows=env.trees[0].options.treeDataProvider.getChildren()[0].children;assert.equal(rows.find(n=>n.context==='fpgaedu.top').description,'another');const sources=rows.find(n=>n.context==='fpgaedu.sources');assert.equal(sources.children.find(n=>n.label==='another.vhd').description,'Top');assert.ok(fs.existsSync(path.join(env.dir,'empty/and_gate.vhd')));env.inputs=['another_tb.vhd'];await env.commands.get('fpgaedu.hdl.createTestbench')({projectPath:file,kind:'tests'});assert.equal(x.wb.chosenTestbench.top,'another_tb');assert.equal(require('../out/hdl/model').loadProject(file).simulation.top,'another_tb');const menus=require('../package.json').contributes.menus['view/item/context'].filter(item=>item.command==='fpgaedu.hdl.createSource'||item.command==='fpgaedu.hdl.createTestbench');assert.ok(menus.every(item=>item.when.includes('fpgaedu.projects')));assert.ok(menus.every(item=>!item.when.includes('fpgaedu.signals')))}finally{x.close()}});
test('stale demo_top is repaired to the only declared entity before invoking RTL analysis',async()=>{const x=setup(),engine=require('../out/hdl/engine'),old=engine.analyze;let seen;engine.analyze=async project=>{seen=project.top;return{top:project.top,modules:[{name:project.top,ports:[],cells:0}],fsms:[],netlist:{modules:{[project.top]:{ports:{}}}}}};try{const file=createProject(env.dir,'only','vhdl','tangnano9k','empty');const edit=require('../out/hdl/project-edit');edit.createHdlFile(require('../out/hdl/model').loadProject(file),'sources','and_gate.vhd');const raw=JSON.parse(fs.readFileSync(file));raw.top='demo_top';fs.writeFileSync(file,JSON.stringify(raw));await x.wb.useProject(file);await x.wb.openView('schematic');await x.wb.action('analyze');assert.equal(seen,'and_gate');assert.equal(require('../out/hdl/model').loadProject(file).top,'and_gate');assert.equal(x.wb.panels.get('schematic').out.some(m=>m.type==='error'),false)}finally{engine.analyze=old;x.close()}});


test('native simulation setup persists without showing Waves, and execution opens a single viewer with the chosen settings',async()=>{
    const x=setup();
    try {
        const file=createProject(env.dir,'demo','vhdl','tangnano9k');
        await x.wb.useProject(file,false);
        const configure=env.commands.get('fpgaedu.hdl.simulationSetting');
        env.picks=['Estímulos interactivos','controller','64'];env.inputs=['10'];
        assert.equal(await configure('mode'),true);
        assert.equal(await configure('target'),true);
        assert.equal(await configure('stepNs'),true);
        assert.equal(await configure('steps'),true);
        const simulation=env.trees.find(tree=>tree.id==='fpgaedu.simulation').options.treeDataProvider.getChildren();
        assert.deepEqual(simulation[0].children.map(node=>node.description),['Interactivo','controller','10 ns','64 · 640 ns']);
        assert.equal(env.panels.length,0);
        assert.deepEqual(x.saved['fpgaedu.simulation.'+file],{mode:'interactive',target:'controller',stepNs:10,steps:64});
        await env.commands.get('fpgaedu.hdl.runSimulation')();
        assert.equal(env.panels.length,1);
        const wave=env.panels[0],control=wave.out.filter(message=>message.type==='waveControl');
        assert.deepEqual(control.slice(-2).map(message=>message.action),['configure','run']);
        assert.equal(control.at(-2).steps,64);
        const reveals=wave.reveals;
        const project=require('../out/hdl/model').loadProject(file);
        await env.commands.get('fpgaedu.hdl.useTestbench')({projectPath:file,file:project.testBenches[0]});
        assert.equal(wave.reveals,reveals);
        assert.equal(wave.out.filter(message=>message.type==='waveControl').at(-1).mode,'testbench');
    } finally { x.close(); }
});

test('analyze waits for a valid selection and opens the RTL result once analysis succeeds',async()=>{
    const x=setup(),engine=require('../out/hdl/engine');
    const originalAnalyze=engine.analyze,originalSchematic=engine.schematic;
    let analysisCalls=0;
    engine.analyze=async project=>{
        assert.equal(env.panels.length,0);
        analysisCalls++;
        return {top:project.top,modules:[{name:project.top,ports:[],cells:0}],fsms:[],
            netlist:{modules:{[project.top]:{ports:{},cells:{},netnames:{}}}}};
    };
    engine.schematic=async()=>'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>';
    try {
        const file=createProject(env.dir,'demo','vhdl','tangnano9k');
        const raw=JSON.parse(fs.readFileSync(file,'utf8'));raw.top='';
        fs.writeFileSync(file,JSON.stringify(raw));
        await x.wb.useProject(file,false);
        const analyze=env.commands.get('fpgaedu.hdl.analyze');
        env.picks=[];
        await analyze();
        assert.equal(analysisCalls,0);
        assert.equal(env.panels.length,0);
        env.picks=['demo_top'];
        await analyze();
        assert.equal(analysisCalls,1);
        assert.equal(env.panels.length,1);
        assert.equal(env.panels[0].type,'fpgaedu.hdl.schematic');
        assert.ok(env.panels[0].out.some(message=>message.type==='schematic'&&message.view==='logic'));
        assert.equal(env.errors.length,0);
    } finally { engine.analyze=originalAnalyze;engine.schematic=originalSchematic;x.close(); }
});

test('the FSM view names the Top after a successful analysis with no machines', () => {
    const x = ui('fsm');
    try {
        x.send({ type: 'project', project });
        assert.match(x.d.querySelector('#fsmHint').textContent, /Analiza RTL/);
        x.send({ type:'analysis', result:{ top:project.top, modules:[{name:project.top,cells:2}], fsms:[] } });
        x.send({ type:'rtlStatus', status:'fresh', stale:false });
        assert.match(x.d.querySelector('#fsmHint').textContent, /No se detectaron FSM.*demo_top/);
        assert.equal(x.d.querySelector('#fsmDiagram').hidden, true);
        x.send({ type:'rtlStatus', status:'error', stale:true });
        assert.equal(x.d.querySelector('#fsmStatusOutput').hidden, false);
        assert.match(x.d.querySelector('#fsmHint').textContent, /Analiza RTL/);
    } finally { x.dom.window.close(); }
});

test('source saves coalesce, keep the last valid RTL after a failed revision, and leave editors alone', async () => {
    const x = setup(), engine = require('../out/hdl/engine'), originalAnalyze = engine.analyze;
    const { loadProject } = require('../out/hdl/model');
    let analyses = 0, shouldFail = false;
    const tick = async () => {
        assert.ok(x.wb.autoTimer);
        clearTimeout(x.wb.autoTimer);
        x.wb.autoTimer = undefined;
        x.wb.startAutomatic();
        await x.wb.automatic?.done;
    };
    engine.analyze = async (project, _tools, _log, _cancel, directory) => {
        analyses++;
        if (shouldFail) { throw new Error('HDL error'); }
        return { top:project.top, directory, fsms:[], modules:[{name:project.top,cells:0}], netlist:{modules:{[project.top]:{ports:{},cells:{}}}} };
    };
    try {
        const file = createProject(env.dir, 'save', 'vhdl', 'tangnano9k');
        await x.wb.useProject(file, false);
        const design = loadProject(file), source = design.includedFilePaths[0];
        x.wb.documentSaved(design.testBenches[0]);
        assert.equal(x.wb.autoTimer, undefined);
        fs.appendFileSync(source, '\n-- primer cambio\n');
        x.wb.documentSaved(source);
        fs.appendFileSync(source, '\n-- segundo cambio\n');
        x.wb.documentSaved(source);
        assert.equal(analyses, 0);
        await tick();
        assert.equal(analyses, 1);
        const valid = x.wb.analysis;
        assert.equal(x.wb.cached.get('rtlStatus').status, 'fresh');
        fs.appendFileSync(source, '\n-- siguiente revisión\n');
        shouldFail = true;
        x.wb.documentSaved(source);
        await tick();
        assert.equal(x.wb.analysis, valid);
        assert.equal(x.wb.cached.get('rtlStatus').stale, true);
        assert.equal(x.wb.cached.get('rtlStatus').status, 'error');
        assert.equal(env.panels.length, 0);
        assert.equal(env.outputVisible, undefined);
    } finally { engine.analyze = originalAnalyze; x.close(); }
});

test('RTL notices clear after a new context or successful result, while current errors retain their Output access', () => {
    const x=ui('schematic');
    try {
        x.send({type:'project',project});
        x.send({type:'error',text:'Fallo actual',projectPath:project.path});
        assert.equal(x.d.querySelector('#notice').hidden,false);
        assert.equal(x.d.querySelector('#noticeOutput').hidden,false);
        x.send({type:'busy',value:false});
        assert.equal(x.d.querySelector('#notice').hidden,false);
        x.send({type:'busy',value:true,action:'analyze'});
        assert.equal(x.d.querySelector('#notice').hidden,true);
        x.send({type:'busy',value:false});
        x.send({type:'error',text:'Origen anterior'});
        x.send({type:'schematic',module:'demo_top',view:'logic',cells:[],svg:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>'});
        assert.equal(x.d.querySelector('#notice').hidden,true);
        x.send({type:'error',text:'Otro origen anterior'});
        x.send({type:'project',project:{...project,path:'/another.json',top:'another'}});
        assert.equal(x.d.querySelector('#notice').hidden,true);
        x.send({type:'error',text:'Respuesta tardía',projectPath:project.path});
        assert.equal(x.d.querySelector('#notice').hidden,true);
        x.send({type:'error',text:'Diagnóstico previo'});
        x.send({type:'rtlStatus',status:'error',stale:false});
        assert.equal(x.d.querySelector('#notice').hidden,true);
        assert.equal(x.d.querySelector('#rtlStatus').hidden,false);
        assert.equal(x.d.querySelector('#rtlStatusOutput').hidden,false);
    } finally {x.dom.window.close();}
});

test('the RTL selector offers the mapped circuit only for a distinct module representation', () => {
    const x=ui('schematic');
    try {
        x.send({type:'project',project});
        x.send({type:'analysis',result:{top:'demo_top',modules:[{name:'demo_top',gateView:false},{name:'child',gateView:true}],fsms:[]}});
        assert.equal(x.d.querySelector('#rtlView option[value=gates]'),null);
        const svg='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>';
        x.send({type:'schematic',module:'child',view:'logic',cells:[],svg});
        assert.ok(x.d.querySelector('#rtlView option[value=gates]'));
        x.send({type:'schematic',module:'demo_top',view:'compact',cells:[],svg});
        assert.equal(x.d.querySelector('#rtlView option[value=gates]'),null);
        assert.equal(x.d.querySelector('#rtlView').value,'compact');
    } finally {x.dom.window.close();}
});

test('source inspection remains available during operations and concurrent actions do not become persistent errors', async () => {
    const x=setup();
    try {
        const file=createProject(env.dir,'navigation','vhdl','tangnano9k');
        await x.wb.useProject(file);
        await x.wb.openView('schematic');
        const calls=[];
        x.wb.openSource=async message=>calls.push(message.type);
        x.wb.openFsmSource=async message=>calls.push(message.type);
        x.wb.openNetSource=async message=>calls.push(message.type);
        x.wb.busy=true;
        for(const type of ['source','fsmSource','netSource','analyze']) await x.wb.message({type},'schematic');
        assert.deepEqual(calls,['source','fsmSource','netSource']);
        assert.equal(x.wb.panels.get('schematic').out.some(message=>message.type==='error'),false);
        x.wb.busy=false;
        const status=[];x.wb.showOperation=text=>status.push(text);
        x.wb.openSource=async()=>{throw new Error('Guarda las fuentes.\nDetalle del diagnóstico');};
        x.wb.panels.get('schematic').incoming({type:'source'});
        await new Promise(resolve=>setImmediate(resolve));
        assert.deepEqual(status,['$(info) Guarda las fuentes.']);
        assert.equal(x.wb.panels.get('schematic').out.some(message=>message.type==='error'),false);
        assert.ok(env.output.some(text=>text.includes('Detalle del diagnóstico')));
    } finally {x.close();}
});

test('wire references open the actual HDL driver while busy and reject a changed source revision', async () => {
    const x=setup();
    try {
        const file=createProject(env.dir,'net-reference','verilog','tangnano9k');
        const dir=path.dirname(file),source=path.join(dir,'wire_source.v');
        fs.writeFileSync(source,'module top(input a,b,output y);\nassign y=a&b;\nendmodule\n');
        const raw=JSON.parse(fs.readFileSync(file));raw.includedFiles=['wire_source.v'];raw.top='top';raw.testBenches=[];
        fs.writeFileSync(file,JSON.stringify(raw));
        await x.wb.useProject(file);
        const projectData=require('../out/hdl/model').loadProject(file);
        x.wb.analysis={
            directory:dir,top:'top',modules:[{name:'top'}],fsms:[],
            netlist:{modules:{top:{
                ports:{a:{direction:'input',bits:[2]},b:{direction:'input',bits:[3]},y:{direction:'output',bits:[4]}},
                cells:{gate:{type:'$and',attributes:{src:'wire_source.v:2.1-2.14'},connections:{A:[2],B:[3],Y:[4]},port_directions:{A:'input',B:'input',Y:'output'}}}
            }}}
        };
        x.wb.signature=x.wb.fingerprint(projectData);
        assert.equal((await x.wb.makeDiagram(projectData,x.wb.analysis,'top','gates')).view,'logic');
        x.wb.busy=true;
        await x.wb.message({type:'netSource',projectPath:file,module:'top',view:'compact',bits:[4]},'schematic');
        assert.equal(env.openedDocuments.at(-1),source);
        assert.equal(env.quickPickTitles.includes('Origen HDL de la ruta'),false);
        const count=env.openedDocuments.length;
        await x.wb.message({type:'netSource',projectPath:'/stale.json',module:'top',bits:[4]},'schematic');
        assert.equal(env.openedDocuments.length,count);
        fs.appendFileSync(source,'// updated');
        await assert.rejects(x.wb.message({type:'netSource',projectPath:file,module:'top',bits:[4]},'schematic'),/Analiza las fuentes actuales/);
    } finally {x.close();}
});

test('openFPGALoader percentages survive split and colored chunks, and ignore erase lines', () => {
    const { programmingProgress } = require('../out/hdl/process');
    const values = [], progress = programmingProgress(value => values.push(value));
    progress('Erasing FLASH 95%\rLoad SRAM [xx   ] 1');
    progress('5.80%\r\x1b[32mLoad SRAM [xxxxx] 100%\x1b[0m\r');
    assert.deepEqual(values, [15,100]);
});
test('waves open in a full-width bottom group, viewers top-right, and an existing grid is respected',async()=>{
    const x=setup();
    try {
        const layouts=()=>env.executed.filter(([command])=>command==='vscode.setEditorLayout');
        await x.wb.openView('schematic');
        assert.equal(x.wb.panels.get('schematic').column.viewColumn,2);
        assert.equal(layouts().length,0);
        await x.wb.openView('waves');
        assert.equal(x.wb.panels.get('waves').column.viewColumn,3);
        assert.equal(layouts().length,1);
        assert.equal(layouts()[0][1].orientation,1);
        x.wb.panels.get('waves').dispose();
        fake.window.tabGroups={all:[{},{},{}]};
        await x.wb.openView('waves');
        assert.equal(layouts().length,1);
        await env.commands.get('fpgaedu.hdl.layoutDesign')();
        assert.equal(layouts().at(-1)[1].orientation,0);
    } finally { delete fake.window.tabGroups; x.close(); }
});
test('Proyecto and Herramientas use the sidebar and native pickers instead of editor tabs',async()=>{
    const x=setup();
    try {
        const file=createProject(env.dir,'demo','vhdl','tangnano9k');await x.wb.useProject(file);
        await x.wb.openView('project');
        assert.equal(env.executed.at(-1)[0],'fpgaedu.projects.focus');
        assert.ok(!x.wb.panels.has('project'));
        const bin=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-bin-'));
        env.picks=['bin'];env.folders=[uri(bin)];
        await env.commands.get('fpgaedu.hdl.tools')();
        assert.ok(!x.wb.panels.has('tools'));
        let saved=JSON.parse(fs.readFileSync(file,'utf8')).toolchain;
        assert.equal(saved.mode,'bin');assert.equal(saved.bin,bin);
        env.picks=['tool','yosys'];env.inputs=['/opt/custom/yosys'];
        await env.commands.get('fpgaedu.hdl.tools')();
        saved=JSON.parse(fs.readFileSync(file,'utf8')).toolchain;
        assert.equal(saved.overrides.yosys,'/opt/custom/yosys');assert.equal(saved.bin,bin);
        env.picks=['path'];
        await env.commands.get('fpgaedu.hdl.tools')();
        assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).toolchain.mode,'path');
        fs.rmSync(bin,{recursive:true,force:true});
    } finally { x.close(); }
});
test('installing missing tools asks first, runs the bundled installer as a task and checks again when it ends',async()=>{const x=setup(),saved={...fake.window},savedTasks=fake.tasks,ended=new Emitter(),runs=[],prompts=[];
Object.assign(fake,{ThemeColor:class{constructor(id){this.id=id}},TaskScope:{Global:1},TaskRevealKind:{Always:1},TaskPanelKind:{Dedicated:3},StatusBarAlignment:{Left:1},
ProcessExecution:class{constructor(process,args,options){Object.assign(this,{process,args,options})}},Task:class{constructor(definition,scope,name,source,execution){Object.assign(this,{definition,scope,name,source,execution})}}});
fake.tasks={executeTask:async task=>{const execution={task};runs.push(task);setTimeout(()=>ended.fire({execution,exitCode:0}),5);return execution},onDidEndTaskProcess:ended.event};
let installed=false;x.wb.toolChecklist=()=>[{key:'yosys',executable:'yosys',purpose:'síntesis',found:'/x/yosys'},{key:'gowinPack',executable:'gowin_pack',purpose:'bitstream',found:installed?'/x/gowin_pack':undefined}];
fake.window.showWarningMessage=async(message,options,...buttons)=>{prompts.push({message,options,buttons});return 'Instalar'};
fake.window.showInformationMessage=async message=>{env.info=message};
fake.window.createStatusBarItem=()=>({show(){},hide(){},dispose(){}});
try{const pending=x.wb.installTools();await new Promise(r=>setTimeout(r,1));installed=true;await pending;
assert.equal(prompts.length,1);assert.match(prompts[0].message,/gowin_pack/);assert.equal(prompts[0].options.modal,true);
assert.equal(runs.length,1);const run=runs[0].execution;
if(process.platform==='win32'){assert.equal(run.process,'powershell.exe');assert.ok(run.args.some(arg=>arg.endsWith('install-tools.ps1')));assert.ok(run.args.includes('-NoSettings'))}
else{assert.equal(run.process,'bash');assert.ok(run.args[0].endsWith(path.join('scripts','install-tools.sh')));assert.ok(fs.existsSync(run.args[0]),'the installer ships with the extension')}
assert.match(env.info,/siete responden/);
installed=true;prompts.length=0;await x.wb.installTools();assert.equal(prompts.length,0,'nothing missing: no prompt');assert.equal(runs.length,1);
}finally{Object.assign(fake.window,saved);fake.tasks=savedTasks;x.close()}});
test('HDL opened from a view never lands in the group of that view, so revealing the view again cannot cover it',async()=>{const x=setup(),saved=fake.window.showTextDocument,columns=[];
fake.window.showTextDocument=async(document,options)=>{columns.push(options.viewColumn);return{document,setDecorations(){},revealRange(){},selection:undefined}};
try{const file=createProject(env.dir,'source-column','vhdl','tangnano9k');const source=path.join(path.dirname(file),'demo_top.vhd'),location={file:source,line:0,column:0,endLine:0,endColumn:0};
let revealed=0;x.wb.panel={viewColumn:1,reveal(){revealed++}};
fake.window.tabGroups={all:[{viewColumn:1,tabs:[{input:{viewType:'mainThreadWebview-fpgaedu.hdl.schematic'}}]}]};
const splits=[],execute=fake.commands.executeCommand;fake.commands.executeCommand=async(id,...rest)=>{if(id==='workbench.action.newGroupLeft'){splits.push(id);return}return execute(id,...rest)};
try{await Promise.all([x.wb.revealSource(location),x.wb.revealSource(location)])}finally{fake.commands.executeCommand=execute}
assert.equal(columns.at(-1),1,'RTL alone in group 1: the source opens on its left');assert.equal(splits.length,1,'two quick clicks make a single group');revealed=1;
fake.window.tabGroups={all:[{viewColumn:1,tabs:[{input:{viewType:'mainThreadWebview-fpgaedu.hdl.schematic'}}]},{viewColumn:2,tabs:[{input:{uri:uri(source)}}]}]};
await x.wb.revealSource(location);assert.equal(columns.at(-1),2,'code lives in group 2: the source opens there');assert.equal(splits.length,1);
x.wb.panel={viewColumn:2,reveal(){revealed++}};fake.window.tabGroups={all:[{viewColumn:1,tabs:[{input:{uri:uri(source)}}]},{viewColumn:2,tabs:[{input:{viewType:'x'}}]}]};
await x.wb.revealSource(location);assert.equal(columns.at(-1),1,'usual layout: code on the left');assert.equal(revealed,3);
}finally{fake.window.showTextDocument=saved;delete fake.window.tabGroups;x.close()}});

test('navigating into a parameterized submodule shows its box first and the source name, never the synthesis alias',()=>{
    const x=ui('schematic');
    try {
        const paramod="$paramod\\sweep_fsm\\N=s32'00000000000000000000000000000110";
        x.send({type:'project',project});
        x.send({type:'analysis',result:{top:'led_sweep_top',modules:[{name:'led_sweep_top',label:'led_sweep_top',gateView:false},{name:paramod,label:'sweep_fsm',gateView:false},{name:'led_pattern_6_bf8b4530d8d246dd74ac53a13471bba17941dff7',label:'led_pattern',gateView:false}],fsms:[]}});
        const svg=cell=>`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><g id="cell_${cell}"><rect width="50" height="50"/></g></svg>`;
        x.send({type:'schematic',module:'led_sweep_top',view:'logic',svg:svg('u_fsm'),cells:[{name:'u_fsm',label:'u_fsm · sweep_fsm',entity:'sweep_fsm',childModule:paramod,kind:'instance'}]});
        x.d.querySelector('[data-cell="u_fsm"]').dispatchEvent(new x.w.MouseEvent('dblclick',{bubbles:true}));
        const request=x.messages.filter(m=>m.type==='module').at(-1);
        assert.equal(request.module,paramod); assert.equal(request.view,'interface','entering an instance opens its box');
        x.send({type:'schematic',module:'led_pattern_6_bf8b4530d8d246dd74ac53a13471bba17941dff7',view:'interface',svg:svg('__fpgaedu_interface__'),cells:[]});
        const path=[...x.d.querySelectorAll('#hierarchyPath button')].map(button=>button.textContent).join(' / ');
        assert.equal(path,'led_pattern'); assert.doesNotMatch(x.d.querySelector('#hierarchyPath').innerHTML,/bf8b|paramod|_6\b/);
    } finally {x.dom.window.close();}
});

test('openFPGALoader: a short summary by default, one automatic retry when Windows refuses the USB adapter, and clear advice when it keeps failing',async()=>{
    const out=require('../out/hdl/loader-output');
    const windowsLog=['found 1 devices','index 0:','    idcode 0x100481b','    manufacturer Gowin','    family GW1N','    model  GW1N(R)-9C','Erase SRAM ','Load SRAM: [==================================================] 100.00%','Done','CRC check: Success'].join('\n');
    assert.deepEqual(out.summarizeLoaderOutput(windowsLog),['FPGA found: Gowin GW1N(R)-9C (idcode 0x100481b)','SRAM erased','SRAM written: 100 %','CRC OK']);
    assert.ok(out.usbOpenFailure('unable to open ftdi device: -4 (usb_open() failed)\nJTAG init failed with: unable to open ftdi device'));
    assert.match(out.programmerUsbAdvice('win32'),/Zadig/); assert.match(out.programmerUsbAdvice('linux'),/udev/);
    const x=setup(),processTool=require('../out/hdl/process'),originalExecute=processTool.execute,calls=[];let failures=1;
    processTool.execute=async(file,args,cwd,env,log)=>{calls.push(args);if(failures-->0){log('unable to open ftdi device: -4 (usb_open() failed)');throw new Error('openFPGALoader termino con 1.')}for(const line of windowsLog.split('\n'))log(line);return{stdout:'',stderr:''}};
    x.wb.requireTools=()=>{};
    try{
        const file=createProject(env.dir,'retry','vhdl','tangnano9k');await x.wb.useProject(file);
        const project=require('../out/hdl/model').loadProject(file),bitstream=path.join(project.basePath,'retry.fs');fs.writeFileSync(bitstream,'ok');
        const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(bitstream)).digest('hex');
        x.wb.built={signature:x.wb.buildFingerprint(project),files:[{file:bitstream,digest}]};
        env.output.length=0;await x.wb.action('program',undefined,{mode:'ram'});
        const text=env.output.join('');
        assert.equal(calls.length,2,'one automatic retry');assert.match(text,/retrying/);assert.match(text,/CRC OK/);assert.match(text,/Programmed to SRAM/);
        assert.doesNotMatch(text,/Load SRAM: \[=+/,'the progress bars are summarized');
        failures=2;calls.length=0;env.output.length=0;await x.wb.action('program',undefined,{mode:'ram'});
        assert.equal(calls.length,2,'never more than one retry');assert.match(env.output.join(''),/programmer could not be opened|No se pudo abrir el programador USB/);assert.match(env.output.join(''),/usb_open\(\) failed/,'the raw output is kept when it fails');
    }finally{processTool.execute=originalExecute;x.close()}
});

test('cursor times show the decimals the zoom resolves, never float noise such as 272.653 ps',()=>{
    const x=ui('waves'),saved=Object.getOwnPropertyDescriptor(x.w.HTMLElement.prototype,'clientWidth');
    Object.defineProperty(x.w.HTMLElement.prototype,'clientWidth',{configurable:true,get(){return 1300}});
    try{
        x.send({type:'project',project});
        x.send({type:'simulation',mode:'testbench',trace:{timescale:'1 ps',end:322640,signals:[{name:'tb.clk',width:1,changes:[[0,'0'],[5000,'1']]}]}});
        const d=x.d;d.querySelector('#cursorTime').value='0.272652690';d.querySelector('#gotoCursor').click();
        d.querySelector('#cursorB').click();d.querySelector('#cursorTime').value='253.0001';d.querySelector('#gotoCursor').click();
        assert.equal(d.querySelector('#timeA').textContent,'0.3 ns');assert.equal(d.querySelector('#timeB').textContent,'253 ns');
        assert.equal(d.querySelector('#deltaTime').textContent,'Δt 252.7 ns');
    }finally{if(saved)Object.defineProperty(x.w.HTMLElement.prototype,'clientWidth',saved);x.dom.window.close()}
});

test('the source box surrounds the exact expression: Yosys ranges as given, GHDL operators with their operands',()=>{
    const {focusColumns,CELL_TYPE_LABELS,isInternalNet}=require('../out/hdl/presentation');
    const vhdl='            if (phase = "01" and i >= N - lit) or (phase = "10" and i < lit) then pattern(i) <= \'1\'; end if;';
    const box=(line,start,end)=>{const r=focusColumns(line,start,end);return r&&line.slice(r[0],r[1]);};
    assert.equal(box(vhdl,22,vhdl.length-1),'phase = "01"');assert.equal(box(vhdl,70,vhdl.length-1),'i < lit');
    const verilog='            if ((phase == 2\'b01 && i >= N - lit) || (phase == 2\'b10 && i < lit)) pattern[i] = 1\'b1;';
    assert.equal(box(verilog,35,47),'i >= N - lit');
    assert.equal(box('    count <= 1;',4,15),undefined,'a whole statement needs no box');
    for(const type of ['$ge','$lt','$logic_or','$reduce_or','$shl','$adffe','$dlatch'])assert.ok(CELL_TYPE_LABELS[type],type);
    assert.ok(isInternalNet('n52_o'));assert.ok(isInternalNet('$auto$opt.cc:1'));assert.ok(!isInternalNet('count'));
});

test('simulating never fails when VS Code has not registered the bottom-panel waves view: the waves open in the editor',async()=>{
    const x=setup(),savedRegister=fake.window.registerWebviewViewProvider,savedExecute=fake.commands.executeCommand,savedInfo=fake.window.showInformationMessage;
    fake.window.registerWebviewViewProvider=()=>({dispose(){}});
    fake.commands.executeCommand=async(command,...args)=>{if(/^fpgaedu\.waves\.focus$|^workbench\.view\.extension\.fpgaedu-waves$/.test(command))throw new Error("command '"+command+"' not found");env.executed.push([command,...args]);};
    const notes=[];fake.window.showInformationMessage=async text=>{notes.push(text);};
    try{
        const file=createProject(env.dir,'waves-fallback','vhdl','tangnano9k');await x.wb.useProject(file);
        await x.wb.openView('waves');
        assert.ok(x.wb.panels.get('waves')?.viewColumn!==undefined||env.panels.some(panel=>panel.type==='fpgaedu.hdl.waves'),'the waves open as an editor tab');
        assert.match(env.output.join(''),/Run Developer: Reload Window/);assert.ok(notes.some(text=>/recarga la ventana/i.test(text)));
    }finally{fake.window.registerWebviewViewProvider=savedRegister;fake.commands.executeCommand=savedExecute;fake.window.showInformationMessage=savedInfo;x.close()}
});

test('a wire can be followed into a submodule and back up, arriving with the matching wire selected',()=>{
    const x=ui('schematic');
    try{
        x.send({type:'project',project});
        x.send({type:'analysis',result:{top:'top',modules:[{name:'top',label:'top'},{name:'fsm6',label:'sweep_fsm'}],fsms:[]}});
        const net=(bits,label)=>`<g class="rtl-net-hit" data-rtl-net="${bits}" data-rtl-label="${label}" data-rtl-flow="u_fsm.lit → u_leds.lit"><line x1="0" y1="0" x2="10" y2="0"/></g>`;
        const top=`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><g id="cell_u_fsm"><rect width="20" height="20"/></g>${net('5,6','lit · 2 bits')}${net('2','clk · 1 bit')}</svg>`;
        const topLinks={instances:{u_fsm:{child:'fsm6',pins:{clk:[2],lit:[5,6]}}},ports:{clk:[2]}};
        x.send({type:'schematic',module:'top',view:'logic',svg:top,cells:[{name:'u_fsm',label:'u_fsm · sweep_fsm',entity:'sweep_fsm',childModule:'fsm6',kind:'instance'}],links:topLinks});
        x.d.querySelector('[data-rtl-net="5,6"]').dispatchEvent(new x.w.MouseEvent('click',{bubbles:true}));
        assert.equal(x.d.querySelector('#rtlRouteBar').hidden,false,'the route bar is visible');
        assert.match(x.d.querySelector('#rtlRouteText').textContent,/lit · 2 bits — u_fsm\.lit → u_leds\.lit/);
        const down=[...x.d.querySelectorAll('#rtlFollow button')].find(button=>/Entrar por u_fsm\.lit/.test(button.textContent));
        assert.ok(down,'offers to follow lit into u_fsm');down.click();
        assert.deepEqual(JSON.parse(JSON.stringify(x.messages.filter(m=>m.type==='module').at(-1))),{type:'module',module:'fsm6',view:'logic'});
        const child=`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">${net('40,41','count · 2 bits')}${net('9','tick · 1 bit')}</svg>`;
        x.send({type:'schematic',module:'fsm6',view:'logic',svg:child,cells:[],links:{instances:{},ports:{lit:[40,41],tick:[9]}}});
        assert.ok(x.d.querySelector('[data-rtl-net="40,41"]').classList.contains('rtl-route-selected'),'arrives with the port wire selected');
        assert.match([...x.d.querySelectorAll('#hierarchyPath button')].map(b=>b.textContent).join('/'),/u_fsm · sweep_fsm/);
        const up=[...x.d.querySelectorAll('#rtlFollow button')].find(button=>/Subir por u_fsm\.lit/.test(button.textContent));
        assert.ok(up,'offers to go back up through u_fsm.lit');up.click();
        assert.deepEqual(JSON.parse(JSON.stringify(x.messages.filter(m=>m.type==='module').at(-1))),{type:'module',module:'top',view:'logic'});
        x.send({type:'schematic',module:'top',view:'logic',svg:top,cells:[{name:'u_fsm',label:'u_fsm · sweep_fsm',entity:'sweep_fsm',childModule:'fsm6',kind:'instance'}],links:topLinks});
        assert.ok(x.d.querySelector('[data-rtl-net="5,6"]').classList.contains('rtl-route-selected'),'back in the parent, lit is selected');
    }finally{x.dom.window.close()}
});

test('a reopened schematic keeps its gate view even when the drawing arrives before the analysis',()=>{const x=ui('schematic');try{x.send({type:'project',project});x.send({type:'schematic',module:'demo_top',view:'gates',cells:[],svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'});assert.strictEqual(x.d.getElementById('rtlView').value,'gates');x.send({type:'analysis',result:{top:'demo_top',modules:[{name:'demo_top',cells:0,gateView:true}],fsms:[],warnings:[]}});assert.strictEqual(x.d.getElementById('rtlView').value,'gates');}finally{x.w.close();}});

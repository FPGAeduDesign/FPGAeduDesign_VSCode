const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),Module=require('module');
const {JSDOM}=require('jsdom'),{enrichFsm}=require('../out/hdl/fsm-presentation'),{sourceLocation}=require('../out/hdl/presentation'),{layoutFsm}=require('../out/hdl/fsm-layout');
function setup(){const root=path.join(__dirname,'../resources/hdl'),dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only'}),w=dom.window,d=w.document,messages=[];w.eval(fs.readFileSync(path.join(root,'waves.js'),'utf8'));const waves=new w.FpgaeduWaves({send:(type,data)=>messages.push({type,...data}),notice:()=>{}});waves.project({path:'/project.json',language:'vhdl',top:'gate',sources:[],simulation:{top:'tb'}});return{dom,w,d,waves,messages};}
const trace={timescale:'1 ns',end:100,signals:[{name:'tb.a',width:4,changes:[[0,'1111'],[50,'0101']]},{name:'tb.b',width:4,changes:[[0,'1111'],[50,'0011']]}]};
test('format applies to the selected signal or all signals and never changes the trace or runs simulation',()=>{const x=setup(),{d,w,waves,messages}=x;try{waves.simulation({trace});d.querySelector('#waveRadix').value='signed';d.querySelector('#waveRadix').dispatchEvent(new w.Event('change'));assert.equal(waves.display('1111',trace.signals[0]),'-1');assert.equal(waves.display('1111',trace.signals[1]),'0xF');waves.view.selected='tb.b';waves.draw();assert.equal(d.querySelector('#waveRadix').value,'auto');d.querySelector('#waveRadixScope').value='all';d.querySelector('#waveRadix').value='bin';d.querySelector('#waveRadix').dispatchEvent(new w.Event('change'));assert.equal(waves.display('1111',trace.signals[0]),'0b1111');assert.equal(waves.display('1111',trace.signals[1]),'0b1111');assert.equal(waves.display('10x1',trace.signals[0]),'10X1');assert.equal(messages.length,0);assert.equal(trace.signals[0].changes[0][1],'1111');}finally{x.dom.window.close();}});
test('wave zoom can move below fit and beyond 64x without extending simulated time',()=>{const x=setup(),{waves}=x;try{waves.simulation({trace});waves.zoom(.5);assert.equal(waves.view.zoom,.5);assert.equal(waves.geo.span,100);assert.ok(waves.geo.plot<(waves.geo.width-waves.geo.label-10));for(let i=0;i<10;i++)waves.zoom(2);assert.ok(waves.view.zoom>64);assert.equal(waves.end(),100);}finally{x.dom.window.close();}});
test('source positions support native GHDL columns and Yosys ranges, but reject external files',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-position-'));try{const file=path.join(dir,'x.vhd');fs.writeFileSync(file,'entity x is\nend;');const p={basePath:dir,includedFilePaths:[file]};assert.equal(sourceLocation(p,'x.vhd:2:1').line,1);assert.equal(sourceLocation(p,'x.vhd:2').line,1);assert.equal(sourceLocation(p,'/etc/passwd:2:1'),undefined);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('FSM source references survive removed comparators, parenthesized generated statements, and reset declaration attributes',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-fsm-origin-'));try{const file=path.join(dir,'ctrl.vhd');fs.writeFileSync(file,"entity ctrl is\nend entity;\narchitecture rtl of ctrl is\nbegin\nprocess(all) begin\nif reset = '1' then\nnull;\nend if;\ncase state is\nwhen IDLE => next_state <= RUN;\nwhen RUN => next_state <= IDLE;\nend case;\nend process;\nend;");const project={basePath:dir,includedFilePaths:[file],language:'vhdl'};const fsm={module:'ctrl',cell:'machine',states:['00','01'],transitions:[{from:'00',to:'01',input:'1',output:'0'}]};const module={attributes:{src:'ctrl.vhd:1:1'},netnames:{'$fsm$oldstate\\q':{bits:[2,3]},state:{bits:[2,3]},reset:{bits:[4],attributes:{src:'ctrl.vhd:1:1'}},pred:{bits:[5]}},cells:{machine:{type:'$fsm',parameters:{NAME:'\\q'},connections:{CTRL_IN:[4]}}}};const original={netnames:{q:{bits:[22,23]}},cells:{cmp:{type:'$eq',connections:{A:[22,23],B:['1','0'],Y:[30]},attributes:{src:'ctrl.vhd:11:1'}}}};enrichFsm(project,fsm,module,{file:'/converted.v',text:'module ctrl;\n/* ctrl.vhd:10:1 */\nassign pred = (state == 2\'b00);\nendmodule'},original);assert.equal(fsm.stateInfo['00'].label,'IDLE');assert.equal(fsm.stateInfo['00'].source.line,9);assert.equal(fsm.stateInfo['01'].label,'RUN');assert.equal(fsm.stateInfo['01'].source.line,10);assert.equal(fsm.transitions[0].sources[0].line,9,'the transition opens the assignment in its branch');assert.ok(fsm.transitions[0].sources.some(item=>item.line===5),'and keeps the guard that holds');}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('small FSM reserves separate label boxes and retains the full condition in metadata',async()=>{const f={states:['00','01','10'],inputNames:['reset','count = TICK_CYCLES - 1'],transitions:[]};for(const from of f.states)for(const to of f.states)f.transitions.push({from,to,input:'00',output:'0',condition:from===to?'¬(reset) ∧ ¬(count = TICK_CYCLES - 1)':'¬(reset) ∧ count = TICK_CYCLES - 1'});const result=await layoutFsm(f);assert.equal(result.aliases.tick,'count = TICK_CYCLES - 1');for(let i=0;i<result.edges.length;i++){const a=result.edges[i].label;for(let j=0;j<i;j++){const b=result.edges[j].label;assert.ok(!(a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y),'label collision');}}assert.match(f.transitions[0].condition,/TICK_CYCLES/);});
test('larger FSM uses routed edges with finite label positions and stable transition indexes',async()=>{const f={states:Array.from({length:11},(_,i)=>String(i)),transitions:[]};for(let i=0;i<11;i++){f.transitions.push({from:String(i),to:String((i+1)%11),input:'1',output:'0',condition:'enable'});f.transitions.push({from:String(i),to:String(i),input:'0',output:'0',condition:'¬enable'});}const result=await layoutFsm(f);assert.equal(result.nodes.length,11);assert.equal(result.edges.length,22);for(const edge of result.edges){assert.ok(edge.points.length>=2);assert.ok(Number.isFinite(edge.label.x)&&Number.isFinite(edge.label.y));assert.equal(edge.indices.length,1);assert.ok(f.transitions[edge.indices[0]]);}assert.ok(result.width>0&&result.height>0);});

test('initialized VHDL FSM recovery targets the aliased enum register inside its specialized module', () => {
    const {initializedFsmCandidates} = require('../out/hdl/fsm-candidates');
    const root = fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-init-fsm-'));
    try {
        const file = path.join(root,'sequence.vhd');
        const content = `entity sequence_unit is end entity;
architecture rtl of sequence_unit is
  type mode_t is (A, B, C);
  signal mode : mode_t := A;
begin
  process
  begin
    case mode is
      when A => mode <= B;
      when B => mode <= C;
      when C => mode <= A;
    end case;
  end process;
end architecture;`;
        fs.writeFileSync(file,content);
        const project = {language:'vhdl',includedFilePaths:[file]};
        const state = {bits:[4,5]}, alias = {bits:[4,5],attributes:{init:'00'}};
        const module = {ports:{},netnames:{mode:state,n7_q:alias},cells:{reg:{type:'$dff',connections:{Q:[4,5]}}}};
        const netlist = {modules:{sequence_unit_3:module}};
        assert.deepEqual(initializedFsmCandidates(project,netlist),['sequence_unit_3/mode']);
        alias.attributes.fsm_encoding='none';
        assert.deepEqual(initializedFsmCandidates(project,netlist),[]);
    } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {JSDOM}=require('jsdom'),onml=require('onml');
const {compactModule,compactSkin}=require('../out/hdl/rtl-compact');
const {createSignalNamer}=require('../out/hdl/rtl-names');
const {muxSelection}=require('../out/hdl/rtl-mux');
const {schematic}=require('../out/hdl/engine');
const {describeCells}=require('../out/hdl/presentation');
const skin=fs.readFileSync(path.resolve(__dirname,'../resources/hdl/classic.svg'),'utf8');
const port=(direction,bits,extra={})=>({direction,bits,...extra});
const gate=(type,a,b,y)=>({type,attributes:{},parameters:{},connections:{A:a,B:b,Y:y},port_directions:{A:'input',B:'input',Y:'output'}});
const mux=(a,b,s,y)=>({...gate('$mux',a,b,y),connections:{A:a,B:b,S:[s],Y:y},port_directions:{A:'input',B:'input',S:'input',Y:'output'}});
const pins=symbol=>symbol.filter(node=>Array.isArray(node)&&node[1]?.['s:pid']);
const patterns=choices=>choices.map(choice=>choice.when.map(value=>value.select+'='+value.value).join(','));

test('a mixed expression preserves two-input gates, registers and instances while compacting only its private AND chain',()=>{
 const module={ports:{f:port('output',[10])},netnames:{},cells:{
  first:gate('$and',[2],[3],[7]),second:gate('$and',[7],[4],[8]),or:gate('$or',[8],[5],[9]),last:gate('$and',[9],[6],[10]),
  reg:{type:'$dff',connections:{D:[9],CLK:[6],Q:[20]},port_directions:{D:'input',CLK:'input',Q:'output'}},
  child:{type:'child',connections:{a:[9],y:[21]},port_directions:{a:'input',y:'output'}}
 }};
 const before=JSON.stringify(module),result=compactModule(module);
 assert.equal(Object.keys(result.cells).length,5);
 assert.deepEqual(result.cells.second.connections,{A0:[2],A1:[3],A2:[4],Y:[8]});
 for(const name of ['or','last','reg','child'])assert.equal(result.cells[name],module.cells[name]);
 assert.equal(JSON.stringify(module),before);
 // The OR boundary matters: d=e=1 makes the result high even with a=b=c=0.
 for(let code=0;code<32;code++){
  const [a,b,c,d,e]=Array.from({length:5},(_,i)=>(code>>i)&1);
  const values=new Map([[2,a],[3,b],[4,c],[5,d],[6,e]]);
  const and=result.cells.second.connections;
  values.set(8,['A0','A1','A2'].reduce((v,pin)=>v&values.get(and[pin][0]),1));
  values.set(9,values.get(8)|d);values.set(10,values.get(9)&e);
  assert.equal(values.get(10),((a&b&c)|d)&e);
 }
});

test('multi-input gates distribute pins within a proportional body without resizing the ordinary symbols',()=>{
 for(const family of ['and','or','xor','nand','nor','xnor'])for(const n of [3,4,8,16,32]){
  const base={and:'and',or:'or',xor:'xor',nand:'and',nor:'or',xnor:'xor'}[family];
  const module={ports:{y:port('output',[100+n-2])},netnames:{},cells:{}};
  for(let i=0;i<n;i++)module.ports['a'+i]=port('input',[2+i]);
  for(let i=0;i<n-1;i++)module.cells['g'+i]=gate('$'+(i===n-2?family:base),i?[99+i]:[2],[3+i],[100+i]);
  const compact=compactModule(module),before=JSON.stringify(compact);
  assert.equal(Object.keys(compact.cells).length,1);
  const tree=onml.parse(compactSkin(skin,compact)),symbol=tree.find(node=>Array.isArray(node)&&node[1]?.['s:type']==='compact_'+family);
  const all=pins(symbol),input=all.filter(pin=>pin[1]['s:pid']!=='Y'),output=all.find(pin=>pin[1]['s:pid']==='Y');
  assert.equal(input.length,n);assert.equal(output[1]['s:x'],symbol[1]['s:width']);
  const height=Number(symbol[1]['s:height']),width=Number(symbol[1]['s:width']);
  assert.equal(height,(n-1)*10+15);
  assert.equal(width,height*1.2+(['xor','xnor'].includes(family)?5:0)+(['nand','nor','xnor'].includes(family)?6:0));
  input.forEach((pin,index)=>{
   assert.ok(pin[1]['s:y']>0&&pin[1]['s:y']<height);
   if(index)assert.equal(pin[1]['s:y']-input[index-1][1]['s:y'],10);
  });
  assert.equal(JSON.stringify(compact),before);
 }
});

test('signal labels respect actual bus direction, offsets, constants and generated aliases',()=>{
 const module={ports:{data:port('input',[2,3,4,5],{offset:4}),ascending:port('input',[8,9,10,11],{offset:1,upto:1})},netnames:{'$tmp':{bits:[40]},hidden:{bits:[41],hide_name:1},generated:{bits:[42],attributes:{fpgaedu_generated:1}}}};
 const name=createSignalNamer(module);
 assert.equal(name([2,3,4,5]),'data');assert.equal(name([3]),'data[5]');assert.equal(name([3,4]),'data[6:5]');
 assert.equal(name([8]),'ascending[4]');assert.equal(name([8,9]),'ascending[3:4]');
 assert.equal(name([2,4]),undefined);assert.equal(name([2,8]),undefined);
 for(const bit of [40,41,42])assert.equal(name([bit]),undefined);
 assert.equal(name(['0']),'0');assert.equal(name(['1','0','1','0']),'0x5');
});

test('mux labels distinguish complete binary selection, priority, parallel one-hot and conditional trees',()=>{
 const choice=(port,when)=>({port,when:when.map(([select,value])=>({select,value}))});
 const priority=[choice('A0',[['S0',0],['S1',0]]),choice('A1',[['S0',0],['S1',1]]),choice('A2',[['S0',1]])];
 assert.equal(muxSelection(priority,['S0','S1'],false),'priority');
 const binary=[];for(const a of [0,1])for(const b of [0,1])binary.push(choice('A'+binary.length,[['S0',a],['S1',b]]));
 assert.equal(muxSelection(binary,['S0','S1'],false),'binary');
 assert.equal(muxSelection(binary,['S0','S1'],true),'one-hot');
 const conditional=[choice('A0',[['S0',0],['S1',0]]),choice('A1',[['S0',0],['S1',1]]),choice('A2',[['S0',1],['S2',0]]),choice('A3',[['S0',1],['S2',1]])];
 assert.equal(muxSelection(conditional,['S0','S1','S2'],false),'conditional');
 const module={ports:{sel:port('input',[8,9])},netnames:{},cells:{inner:mux([2],[3],8,[10]),outer:mux([10],[4],9,[11])}};
 const compact=compactModule(module),before=patterns(compact.cells.outer.fpgaeduView.choices);
 assert.equal(compact.cells.outer.fpgaeduView.selection,'priority');
 compactSkin(skin,structuredClone(compact));assert.deepEqual(patterns(compact.cells.outer.fpgaeduView.choices),before);
});

test('rendered muxes expose real control names, bounded text, one mark per channel and exact terminal identities',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedudesign-mux-layout-'));
 const range=(n,start)=>Array.from({length:n},(_,i)=>start+i);
 const module={ports:{a:port('input',range(8,2)),b:port('input',range(8,10)),c:port('input',range(8,18)),sel:port('input',[26,27]),q:port('output',range(8,30))},netnames:{},cells:{inner:mux(range(8,2),range(8,10),26,range(8,40)),outer:mux(range(8,40),range(8,18),27,range(8,30))}};
 const analysis={directory,top:'top',modules:[{name:'top'}],fsms:[],netlist:{modules:{top:module}}};
 const dom=new JSDOM(fs.readFileSync(path.resolve(__dirname,'../resources/hdl/index.html'),'utf8').replace('__VIEW__','schematic'),{runScripts:'outside-only'});
 const w=dom.window,d=w.document,messages=[];
 w.acquireVsCodeApi=()=>({postMessage:message=>messages.push(message)});
 const style=d.createElement('style');style.textContent=fs.readFileSync(path.resolve(__dirname,'../resources/hdl/workbench.css'),'utf8');d.head.append(style);
 for(const file of ['graphics.js','waves.js','workbench.js'])w.eval(fs.readFileSync(path.resolve(__dirname,'../resources/hdl',file),'utf8'));
 const send=data=>w.dispatchEvent(new w.MessageEvent('message',{data}));
 try{
  const original=JSON.stringify(analysis.netlist),svg=await schematic(analysis,'top','compact');
  send({type:'project',project:{path:'/mux.json',name:'mux',top:'top',language:'verilog',board:'Tang Nano 9K',sources:[],simulation:{top:''}}});
  send({type:'analysis',result:{top:'top',modules:analysis.modules,fsms:[]}});
  send({type:'schematic',module:'top',view:'compact',svg,cells:describeCells({basePath:directory,includedFilePaths:[],language:'verilog'},analysis,'top','compact')});
  const cell=d.querySelector('#cell_outer'),select=[...cell.querySelectorAll('.compact-mux-select')].map(el=>el.textContent);
  assert.deepEqual(select,['sel[1]','sel[0]']);
  assert.match(cell.querySelector('.compact-mux-title').textContent,/Prioridad/);
  assert.ok([...cell.querySelectorAll('title')].some(el=>el.textContent.includes('sel[1]=0 ∧ sel[0]=1')));
  assert.equal(cell.querySelectorAll('.compact-bus-slash').length,4);
  assert.equal(d.querySelectorAll('.rtl-bus-mark[data-width="8"]').length,0);
  const inputs=[...cell.children].filter(el=>el.getAttribute('s:pid')?.startsWith('A'));
  assert.equal(inputs.length,3);assert.equal(inputs[1].dataset.rtlPinBits,'10,11,12,13,14,15,16,17');
  inputs[1].querySelector('.compact-mux-data').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  assert.ok(inputs[1].classList.contains('rtl-route-pin'));
  assert.ok(!inputs[0].classList.contains('rtl-route-pin'));
  assert.equal(w.getComputedStyle(inputs[1].querySelector('.rtl-terminal-dot')).opacity,'1');
  inputs[1].querySelector('.compact-mux-data').dispatchEvent(new w.MouseEvent('click',{bubbles:true,ctrlKey:true}));
  assert.equal(messages.at(-1).type,'netSource');assert.deepEqual(Array.from(messages.at(-1).bits),range(8,10));
  const exported=w.FpgaeduGraphics.snapshot(d.querySelector('#diagram svg')).svg;
  assert.ok(!exported.includes('rtl-pin-hit'));assert.ok(!exported.includes('rtl-net-hit'));
  d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(d.querySelectorAll('.rtl-route-pin').length,0);
  assert.equal(JSON.stringify(analysis.netlist),original);
 }finally{w.close();fs.rmSync(directory,{recursive:true,force:true});}
});

test('long mux conditions stay in tooltips and an eight-way operator has bounded dimensions',()=>{
 const module={ports:{},netnames:{},cells:{}};
 for(let i=0;i<8;i++)module.ports['very_long_input_name_for_data_channel_'+i]=port('input',[2+i]);
 let output=[2];
 for(let i=0;i<7;i++){
  module.ports['very_long_control_name_for_channel_'+i]=port('input',[20+i]);
  module.cells['m'+i]=mux(output,[3+i],20+i,[40+i]);output=[40+i];
 }
 module.ports.y=port('output',output);
 const compact=compactModule(module),tree=onml.parse(compactSkin(skin,compact)),symbol=tree.find(node=>Array.isArray(node)&&node[1]?.['s:type']==='compact_mux');
 assert.ok(symbol[1]['s:width']<=376);assert.ok(symbol[1]['s:height']<=288);
 const titles=[],labels=[];onml.traverse(symbol,{enter(node){if(node.name==='title')titles.push(node.full[2]);if(node.attr.class==='compact-mux-condition')labels.push(node.full[2]);}});
 assert.ok(labels.some(label=>label.endsWith('…')));
 assert.ok(labels.every(label=>label.length<=26));
 assert.ok(titles.some(title=>title.includes('very_long_control_name_for_channel_0=0')));
});

test('unconnected pins are drawn loose: neither unused outputs nor open inputs are wired together',async()=>{
 const child=(a,y)=>({type:'child',attributes:{},parameters:{},connections:{a,open:[],y,spare:[],bus:[]},port_directions:{a:'input',open:'input',y:'output',spare:'output',bus:'output'}});
 const top={ports:{a:port('input',[2]),b:port('input',[3]),y:port('output',[4]),z:port('output',[5])},netnames:{},cells:{u1:child([2],[4]),u2:child([3],[5])}};
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-loose-'));
 try{
  const netlist={modules:{top}},before=JSON.stringify(netlist);
  const svg=await schematic({directory,top:'top',modules:[{name:'top',ports:[],cells:['u1','u2']}],fsms:[],netlist,diagramNetlist:netlist},'top');
  const nets=new Set([...svg.matchAll(/class="(net_[^"]*)"/g)].map(match=>match[1]));
  assert.deepEqual([...nets].sort(),['net_2','net_3','net_4','net_5']);
  for(const pin of ['spare','bus','open'])assert.equal(svg.split('>'+pin+'<').length-1,2,pin+' keeps its label on both instances');
  assert.equal(JSON.stringify(netlist),before);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

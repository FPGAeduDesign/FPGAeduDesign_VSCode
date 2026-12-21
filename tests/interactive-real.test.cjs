const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createProject}=require('../out/hdl/templates'),{loadProject}=require('../out/hdl/model');
const {prepareInteractive,defaultStimuli,runInteractive,validateStimuli}=require('../out/hdl/interactive');
const {simulate}=require('../out/hdl/engine'),{valueAt}=require('../out/hdl/vcd');
const bin=process.env.HDL_INTERACTIVE_BIN;
test('GHDL/Icarus: real interactive inputs, buses, registers, GHW and file testbenches',{skip:!bin,timeout:180000},async t=>{
 if(process.env.HDL_ARTIFACT_DIR)fs.mkdirSync(process.env.HDL_ARTIFACT_DIR,{recursive:true});
 const dir=fs.mkdtempSync(path.join(process.env.HDL_ARTIFACT_DIR||os.tmpdir(),'fpgaedu-interactive-'));const tools={...Object.fromEntries(['ghdl','yosys','iverilog','vvp'].map(tool=>[tool,path.join(bin,tool)])),env:{...process.env}};const log=s=>fs.appendFileSync(path.join(dir,'tools.log'),s+'\n');
 for(const language of ['vhdl','verilog','systemverilog'])await t.test(language,async()=>{
  const exampleRoot=path.join(__dirname,'../examples/interactive/demo-'+language),copy=path.join(dir,'example-'+language);fs.cpSync(exampleRoot,copy,{recursive:true,filter:p=>!p.includes('.fpgaedu_hdl')});const example=loadProject(path.join(copy,'demo-'+language+'.fpgaedudesign.json'));const exampleSim=await simulate(example,tools,log);assert.match(exampleSim.output,/PASS: entradas, bus y registro/);
  const file=createProject(dir,language,language,'tangnano9k'),project=loadProject(file);
  const tb=await simulate(project,tools,log);assert.match(tb.output,/PASS: 24 flancos verificados/);assert.ok(fs.statSync(tb.waveFile).size>40);assert.equal(path.extname(tb.waveFile),language==='vhdl'?'.ghw':'.vcd');
  const ext=language==='vhdl'?'vhd':language==='systemverilog'?'sv':'v';
  const design=language==='vhdl'?`library ieee;use ieee.std_logic_1164.all;entity gate_demo is port(a,b:in std_logic;bus_in:in std_logic_vector(3 downto 0);clk,reset:in std_logic;and_out:out std_logic;bus_out:out std_logic_vector(3 downto 0);q:out std_logic);end entity;architecture rtl of gate_demo is begin and_out<=a and b;bus_out<=not bus_in;process(clk)begin if rising_edge(clk)then if reset='1'then q<='0';else q<=a;end if;end if;end process;end architecture;`:`module gate_demo(input a,b,input [3:0] bus_in,input clk,reset,output and_out,output [3:0] bus_out,output reg q);assign and_out=a&b;assign bus_out=~bus_in;always @(posedge clk) if(reset) q<=0;else q<=a;endmodule`;
  fs.writeFileSync(path.join(project.basePath,'gate.'+ext),design);const cfg=JSON.parse(fs.readFileSync(file));cfg.top='gate_demo';cfg.includedFiles=['gate.'+ext];cfg.testBenches=[];fs.writeFileSync(file,JSON.stringify(cfg));const p=loadProject(file);
  const session=await prepareInteractive(p,'gate_demo',tools,log),stim=defaultStimuli(session);assert.equal(session.ports.find(p=>p.name==='bus_in').width,4);stim.inputs.a.fill('0');stim.inputs.b.fill('1');stim.inputs.bus_in.fill('0101');
  const first=await runInteractive(p,session,stim,tools,log);let out=first.trace.signals.find(s=>s.port==='and_out');assert.ok(out,JSON.stringify(first.trace.signals.map(s=>s.name)));assert.equal(valueAt(out,first.trace.end),'0');assert.equal(valueAt(first.trace.signals.find(s=>s.port==='bus_out'),first.trace.end),'1010');
  stim.inputs.a.fill('1');stim.revision++;const second=await runInteractive(p,session,stim,tools,log);assert.equal(valueAt(second.trace.signals.find(s=>s.port==='and_out'),second.trace.end),'1');assert.equal(valueAt(second.trace.signals.find(s=>s.port==='q'),second.trace.end),'1');assert.equal(second.revision,1);assert.equal(second.format,language==='vhdl'?'GHW':'VCD');assert.ok(fs.statSync(second.waveFile).size>40);
  assert.throws(()=>validateStimuli(session,{...stim,inputs:{...stim.inputs,and_out:Array(stim.steps).fill('1')}}),/Solo se pueden editar/);
  assert.throws(()=>validateStimuli(session,{...stim,inputs:{...stim.inputs,a:Array(stim.steps).fill("';evil")}}),/no válidos/);
 });
 await t.test('VHDL enum-only testbench retains GHW without inventing digital signals',async()=>{
  const file=createProject(dir,'vhdl-enums','vhdl','tangnano9k'),project=loadProject(file),bench=path.join(project.basePath,'enum_tb.vhd');fs.writeFileSync(bench,`entity enum_tb is end;architecture test of enum_tb is type state_t is(IDLE,ACTIVE);signal state:state_t:=IDLE;begin process begin wait for 10 ns;state<=ACTIVE;wait for 10 ns;std.env.stop;wait;end process;end;`);
  const result=await simulate({...project,testBenches:[bench],simulation:{top:'enum_tb',stopTime:'30ns'}},tools,log);assert.equal(result.trace.signals.length,0);assert.equal(result.format,'GHW');assert.ok(fs.statSync(result.waveFile).size>40);
 });
 fs.writeFileSync(path.join(dir,'PASS.txt'),'Tres lenguajes: testbench, entradas interactivas, buses, registros y formato principal.\n');console.log('Interactive artifacts:',dir);if(!process.env.HDL_ARTIFACT_DIR)fs.rmSync(dir,{recursive:true,force:true});
});

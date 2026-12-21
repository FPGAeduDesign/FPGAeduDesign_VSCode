const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {JSDOM}=require('jsdom');
const {sourceLocation,moduleSource,describeCells}=require('../out/hdl/presentation');
const {schematic}=require('../out/hdl/engine');

test('source positions resolve declared HDL files, including GHDL-specialized entities',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-source-'));
    try{
        const file=path.join(dir,'controller.vhd');fs.writeFileSync(file,'library ieee;\nentity controller is\nend entity;');
        const project={basePath:dir,includedFilePaths:[file],language:'vhdl'};
        assert.deepEqual(sourceLocation(project,'controller.vhd:2.1-3.12'),{file,line:1,column:0,endLine:2,endColumn:11});
        assert.equal(sourceLocation(project,'/etc/passwd:1.1-2.1'),undefined);
        assert.equal(sourceLocation(project,'controller.vhd:99999999999999999999.1'),undefined);
        assert.equal(sourceLocation(project,'controller.vhd:0.1'),undefined);
        assert.equal(moduleSource(project,'controller_6750000').line,1);
        assert.equal(moduleSource(project,'missing'),undefined);
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('classic schematic renders real netlist symbols without mutating connectivity',async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-rtl-'));
    try{
        const file=path.join(dir,'top.v');fs.writeFileSync(file,'module top(input a,b,output y); assign y=a&b; endmodule');
        const project={basePath:dir,includedFilePaths:[file],language:'verilog'};
        const netlist={modules:{top:{ports:{a:{direction:'input',bits:[2]},b:{direction:'input',bits:[3]},y:{direction:'output',bits:[4]}},cells:{and1:{type:'$and',parameters:{A_WIDTH:'1',B_WIDTH:'1',Y_WIDTH:'1'},attributes:{src:'top.v:1.32-1.44'},port_directions:{A:'input',B:'input',Y:'output'},connections:{A:[2],B:[3],Y:[4]}}},netnames:{a:{bits:[2]},b:{bits:[3]},y:{bits:[4]}}}}};
        const before=JSON.stringify(netlist),analysis={directory:dir,top:'top',modules:[{name:'top'}],netlist};
        const svg=await schematic(analysis,'top');assert.match(svg,/s:type="and"/);assert.match(svg,/data-kind="logic"/);assert.match(svg,/rtl-classic/);assert.match(svg,/--rtl-gate/);assert.equal(JSON.stringify(netlist),before);
        assert.equal(describeCells(project,analysis,'top')[0].source,true);assert.deepEqual(describeCells(project,analysis,'top')[0].ports,['A [1]','B [1]','Y [1]']);
        await assert.rejects(schematic(analysis,'missing'),/desconocido/);
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('tools drawer preserves the trace cursor and source links use the selected cell',()=>{
    const root=path.join(__dirname,'../resources/hdl');const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only'});
    const w=dom.window,d=w.document,messages=[];w.acquireVsCodeApi=()=>({postMessage:m=>messages.push(m)});w.eval(fs.readFileSync(path.join(root,'waves.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'graphics.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'workbench.js'),'utf8'));
    const send=data=>w.dispatchEvent(new w.MessageEvent('message',{data}));
    try{
        send({type:'project',project:{path:'/demo/top.fpgaedudesign.json',name:'demo',language:'verilog',board:'Tang Nano 9K',top:'top',simulation:{top:'tb'},sources:['top.v']}});
        send({type:'analysis',result:{top:'top',modules:[{name:'top',cells:1}],fsms:[],directory:'/analysis'}});
        send({type:'schematic',module:'top',cells:[{name:'and1',type:'$and',ports:['A [1]','B [1]','Y [1]'],source:true}],svg:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><g id="cell_and1"><path d="M0 0 L20 0 L20 20 Z"/></g></svg>'});
        d.querySelector('#diagram path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1))),{type:'source',module:'top',cell:'and1'});assert.equal(d.querySelector('#cellSource').disabled,false);
        send({type:'simulation',directory:'/sim',output:'PASS',trace:{timescale:'1 ns',end:20,signals:[{name:'tb.clk',width:1,changes:[[0,'0'],[5,'1'],[10,'0']]}]}});
        d.querySelector('#next').click();assert.equal(d.querySelector('#cursor').value,'5');
        d.querySelector('#openTools').click();assert.equal(d.querySelector('#toolDrawer').hidden,false);
        send({type:'toolSettings',mode:'path',bin:'',overrides:{}});d.querySelector('#toolMode').value='bin';d.querySelector('#toolMode').dispatchEvent(new w.Event('change'));d.querySelector('#toolBin').value='/usr/bin';d.querySelector('#saveTools').click();assert.equal(messages.at(-1).type,'saveToolSettings');
        send({type:'toolsSaved'});assert.equal(d.querySelector('#toolDrawer').hidden,true);assert.equal(d.querySelector('#cursor').value,'5');assert.equal(d.querySelector('#waves').hidden,false);assert.match(d.querySelector('#watchCount').textContent,/1 añadida/);
        send({type:'invalidated'});assert.equal(d.querySelector('#cellSource').disabled,true);
    }finally{w.close();}
});

test('the drawing folds private scalar gates, keeps named and shared nets, and resolves both source lines', async () => {
    const { schematicModule } = require('../out/hdl/schematic-view');
    const { cellReference } = require('../out/hdl/presentation');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fpgaedu-symbols-'));
    try {
        const file = path.join(dir, 'gates.v');
        fs.writeFileSync(file, 'module gates(input a,b, output y,z,w);\nassign y=~(a^b);\nassign z=~(a|b);\nassign w=~(a&b);\nendmodule\n');
        const project = { basePath: dir, includedFilePaths: [file], language: 'verilog' };
        function binary(type, bit, line) {
            return { type, attributes: { src: 'gates.v:' + line + '.4-'.concat(line, '.12') }, port_directions: { A: 'input', B: 'input', Y: 'output' }, connections: { A: [2], B: [3], Y: [bit] } };
        }
        function inverter(input, output, line) {
            return { type: '$not', attributes: { src: 'gates.v:' + line + '.1-'.concat(line, '.10') }, port_directions: { A: 'input', Y: 'output' }, connections: { A: [input], Y: [output] } };
        }
        const module = {
            ports: { a: { direction: 'input', bits: [2] }, b: { direction: 'input', bits: [3] }, y: { direction: 'output', bits: [10] }, z: { direction: 'output', bits: [11] }, w: { direction: 'output', bits: [12] } },
            netnames: { teaching_signal: { hide_name: 0, bits: [7] } },
            cells: { xor: binary('$xor', 4, 2), xnor: inverter(4, 10, 3), or: binary('$or', 5, 3), nor: inverter(5, 11, 3),
                and: binary('$and', 6, 4), nand: inverter(6, 12, 4), shared: binary('$and', 7, 4), inv: inverter(7, 13, 4), share: inverter(7, 14, 4) }
        };
        const netlist = { modules: { gates: module } }, baseline = JSON.stringify(netlist);
        const analysis = { directory: dir, top: 'gates', modules: [{ name: 'gates' }], netlist };
        const view = schematicModule(analysis, 'gates', 'logic');
        assert.deepEqual(Object.fromEntries(Object.entries(view.cells).map(([name, cell]) => [name, cell.type])), {
            xnor: '$xnor', nor: '$nor', nand: '$nand', shared: '$and', inv: '$not', share: '$not'
        });
        assert.deepEqual(cellReference(project, analysis, 'gates', 'xnor').alternatives.map(item => item.line), [2,1]);
        const dom = new JSDOM(await schematic(analysis, 'gates'), { contentType: 'image/svg+xml' });
        try {
            assert.ok(dom.window.document.querySelector('#cell_xnor .gate-outline'));
            assert.ok(dom.window.document.querySelector('#cell_xnor .gate-inversion'));
            assert.equal(dom.window.document.querySelectorAll('#cell_nor > path').length, 1);
        } finally { dom.window.close(); }
        assert.equal(JSON.stringify(netlist), baseline);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the declared interface and drawn external wires mark real bus widths with a slash', async () => {
    const {interfacePreview} = require('../out/hdl/schematic-view');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedu-bus-'));
    try {
        const source = path.join(dir,'gate.v');
        fs.writeFileSync(source,'module gate(input [7:4] din, output [3:0] dout); assign dout=din; endmodule');
        const project = { basePath:dir, language:'verilog', includedFilePaths:[source], top:'gate' };
        const declared = interfacePreview(project).svg;
        assert.equal([...declared.matchAll(/class="rtl-bus-mark" data-width="4"/g)].length,2);
        const ports = {din:{direction:'input',bits:[2,3,4,5]},dout:{direction:'output',bits:[2,3,4,5]}};
        const analysis = {directory:dir,modules:[{name:'gate'}],top:'gate',netlist:{modules:{gate:{ports,cells:{},netnames:{}}}}};
        const rendered = await schematic(analysis,'gate');
        assert.equal([...rendered.matchAll(/class="rtl-bus-mark" data-width="4"/g)].length,1);
        assert.match(rendered,/<title>4 bits<\/title>/);
    } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

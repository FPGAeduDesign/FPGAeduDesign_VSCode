const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { JSDOM } = require('jsdom');
const { compactModule } = require('../out/hdl/rtl-compact');
const { schematicModule, hasGateView } = require('../out/hdl/schematic-view');
const { schematic } = require('../out/hdl/engine');
const { cellReference, describeCells, netReference } = require('../out/hdl/presentation');

const binary = (type, a, b, y, line = 2) => ({
    type, parameters:{ A_WIDTH:a.length.toString(2), B_WIDTH:b.length.toString(2), Y_WIDTH:y.length.toString(2) },
    attributes:{ src:`top.v:${line}.1-${line}.18` },
    port_directions:{ A:'input',B:'input',Y:'output' }, connections:{ A:a,B:b,Y:y }
});
const mux = (a,b,s,y) => ({
    ...binary('$mux',a,b,y), parameters:{ WIDTH:a.length },
    port_directions:{ A:'input',B:'input',S:'input',Y:'output' }, connections:{ A:a,B:b,S:s,Y:y }
});
const port = (direction, bits) => ({ direction,bits });

function evaluate(module, inputs) {
    const values = new Map(inputs), drivers = new Map();
    for (const cell of Object.values(module.cells)) {
        cell.connections.Y.forEach((bit,index) => drivers.set(bit, { cell,index }));
    }
    const known = value => value === '0' || value === '1';
    const fold = (type, bits) => {
        if (type === 'and' && bits.includes('0')) return '0';
        if (type === 'or' && bits.includes('1')) return '1';
        if (!bits.every(known)) return 'x';
        if (type === 'and') return '1';
        if (type === 'or') return '0';
        return String(bits.reduce((result,bit) => result ^ Number(bit),0));
    };
    const read = bit => {
        if (typeof bit === 'string') return bit;
        if (values.has(bit)) return values.get(bit);
        const { cell,index } = drivers.get(bit), c = cell.connections, compact = cell.fpgaeduView;
        let result;
        if (compact?.kind === 'mux') {
            const active = compact.choices.filter(choice => choice.when.every(condition => {
                const value = read(c[condition.select][0]);
                return !known(value) || Number(value) === condition.value;
            }));
            const bits = active.map(choice => read(c[choice.port][index]));
            result = bits.length && bits.every(bit => bit === bits[0]) ? bits[0] : 'x';
        } else if (cell.type === '$mux') {
            const s = read(c.S[0]), a = read(c.A[index]), b = read(c.B[index]);
            result = s === '0' ? a : s === '1' ? b : a === b ? a : 'x';
        } else if (cell.type === '$pmux') {
            const selected = c.S.map(read), high = selected.indexOf('1');
            result = high < 0 ? read(c.A[index]) : read(c.B[high * c.Y.length + index]);
        } else {
            const type = compact?.kind || cell.type.slice(1);
            const inverted = ['nand','nor','xnor'].includes(type);
            const family = { nand:'and',nor:'or',xnor:'xor' }[type] || type;
            const input = Object.keys(c).filter(pin => pin.startsWith('A') || pin === 'B').map(pin => read(c[pin][index]));
            result = fold(family,input);
            if (inverted && known(result)) result = result === '1' ? '0' : '1';
        }
        values.set(bit,result);
        return result;
    };
    return Object.values(module.ports).filter(p => p.direction === 'output').flatMap(p => p.bits.map(read));
}

test('compact gates preserve truth tables, source origins and the raw architecture', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedudesign-compact-'));
    try {
        const file = path.join(directory,'top.v');
        fs.writeFileSync(file,'module top(input a,b,c, output y);\nwire private_wire = a & b;\nassign y = private_wire & c;\nendmodule\n');
        for (const type of ['and','or','xor','nand','nor','xnor']) {
            const family = { nand:'and',nor:'or',xnor:'xor' }[type] || type;
            const module = {
                ports:{ a:port('input',[2]),b:port('input',[3]),c:port('input',[4]),y:port('output',[8]) },netnames:{},
                cells:{ first:binary('$'+family,[2],[3],[7]),last:binary('$'+type,[7],[4],[8],3) }
            };
            const original = JSON.stringify(module), compact = compactModule(module);
            assert.deepEqual(Object.keys(compact.cells),['last']);
            assert.equal(compact.cells.last.type,'$fpgaedu_compact_'+type+'_3');
            for (const a of ['0','1','x']) for (const b of ['0','1','x']) for (const c of ['0','1','x']) {
                const values = [[2,a],[3,b],[4,c]];
                assert.deepEqual(evaluate(compact,values),evaluate(module,values),type+' '+[a,b,c]);
            }
            const analysis = { directory,modules:[{name:'top'}],netlist:{modules:{top:module}},fsms:[] };
            assert.equal(Object.keys(schematicModule(analysis,'top','logic').cells).length,2);
            const reference = cellReference({basePath:directory,includedFilePaths:[file],language:'verilog'},analysis,'top','last','compact');
            assert.deepEqual(reference.alternatives.map(source => source.line),[2,1]);
            assert.equal(JSON.stringify(module),original);
        }
    } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});

test('named signals, fan-out, width changes and inverted intermediate gates bound compaction', () => {
    const base = {
        ports:{a:port('input',[2]),b:port('input',[3]),c:port('input',[4]),y:port('output',[8])},netnames:{},
        cells:{first:binary('$and',[2],[3],[7]),last:binary('$and',[7],[4],[8])}
    };
    const named = structuredClone(base); named.netnames.observable = {bits:[7],hide_name:0};
    assert.equal(Object.keys(compactModule(named).cells).length,2);
    const shared = structuredClone(base); shared.cells.reader = binary('$or',[7],[4],[9]);
    assert.equal(Object.keys(compactModule(shared).cells).length,3);
    const vector = structuredClone(base); vector.cells.first.connections.A = [2,3];
    assert.equal(Object.keys(compactModule(vector).cells).length,2);
    const inverted = structuredClone(base); inverted.cells.first.type = '$nand';
    assert.equal(Object.keys(compactModule(inverted).cells).length,2);
});

test('equal-width bitwise buses compact without mixing bits, extensions or logical reductions', () => {
    for (const type of ['and','or','xor']) {
        const module = {
            ports:{a:port('input',[2,3]),b:port('input',[4,5]),c:port('input',[6,7]),y:port('output',[10,11])},netnames:{},
            cells:{first:binary('$'+type,[2,3],[4,5],[8,9]),last:binary('$'+type,[8,9],[6,7],[10,11])}
        };
        const compact = compactModule(module);
        assert.equal(Object.keys(compact.cells).length,1);
        assert.deepEqual(compact.cells.last.connections.A2,[6,7]);
        for (let data=0;data<729;data++) {
            let code=data;
            const values=Array.from({length:6},(_,index)=>{const value=['0','1','x'][code%3];code=Math.floor(code/3);return [index+2,value];});
            assert.deepEqual(evaluate(compact,values),evaluate(module,values));
        }
        const mismatch=structuredClone(module);mismatch.cells.last.connections.A=[8];
        assert.equal(Object.keys(compactModule(mismatch).cells).length,2);
        const reduction=structuredClone(module);reduction.cells.first.type='$logic_'+type;reduction.cells.last.type='$logic_'+type;
        assert.equal(Object.keys(compactModule(reduction).cells).length,2);
    }
});

test('nested multiplexers retain branch conditions and priority including unknown selectors', () => {
    const module = {
        ports:{a:port('input',[2,3]),b:port('input',[4,5]),c:port('input',[6,7]),s:port('input',[8,9]),y:port('output',[12,13])},netnames:{},
        cells:{inner:mux([2,3],[4,5],[8],[10,11]),outer:mux([10,11],[6,7],[9],[12,13])}
    };
    const original = JSON.stringify(module), compact = compactModule(module);
    assert.deepEqual(Object.keys(compact.cells),['outer']);
    assert.equal(compact.cells.outer.fpgaeduView.choices.length,3);
    for (let data=0;data<64;data++) for (const a of ['0','1','x','z']) for (const b of ['0','1','x','z']) {
        const values = Array.from({length:6},(_,i) => [i+2,String((data>>i)&1)]).concat([[8,a],[9,b]]);
        assert.deepEqual(evaluate(compact,values),evaluate(module,values),data+' '+a+b);
    }
    module.netnames.intermediate = {bits:[10,11],hide_name:0};
    assert.equal(Object.keys(compactModule(module).cells).length,2);
    delete module.netnames.intermediate;
    assert.equal(JSON.stringify(module),original);
});

test('parallel muxes identify one-hot selection and preserve data-slice ordering', () => {
    const module = {
        ports:{ y:port('output',[10,11]) }, netnames:{}, cells:{
            parallel:{type:'$pmux',attributes:{},port_directions:{A:'input',B:'input',S:'input',Y:'output'},connections:{A:[2,3],B:[4,5,6,7],S:[8,9],Y:[10,11]}}
        }
    };
    const compact = compactModule(module);
    assert.equal(compact.cells.parallel.fpgaeduView.oneHot,true);
    assert.deepEqual(compact.cells.parallel.connections.A2,[6,7]);
    for (let data=0;data<64;data++) for (const select of [0,1,2]) {
        const values = Array.from({length:6},(_,i) => [i+2,String((data>>i)&1)]).concat([[8,String(select&1)],[9,String(select>>1)]]);
        assert.deepEqual(evaluate(compact,values),evaluate(module,values));
    }
});

test('drawings render multi-input symbols and route identities while concurrent views retain their own skin', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedudesign-render-'));
    try {
        const module = {
            ports:{a:port('input',[2]),b:port('input',[3]),c:port('input',[4]),y:port('output',[8])},netnames:{},
            cells:{first:binary('$and',[2],[3],[7]),last:binary('$and',[7],[4],[8])}
        };
        const analysis = {directory,modules:[{name:'top'}],netlist:{modules:{top:module}},fsms:[]};
        const original = JSON.stringify(analysis.netlist);
        const [compact, raw] = await Promise.all([schematic(analysis,'top','compact'),schematic(analysis,'top','logic')]);
        const a = new JSDOM(compact,{contentType:'image/svg+xml'}), b = new JSDOM(raw,{contentType:'image/svg+xml'});
        try {
            assert.equal(a.window.document.querySelectorAll('[data-kind=logic]').length,1);
            assert.equal(a.window.document.querySelector('#cell_last').getAttribute('s:type'),'compact_and');
            assert.equal(a.window.document.querySelector('#cell_last').getAttribute('s:width'),'42');
            assert.equal(a.window.document.querySelector('#cell_last').getAttribute('s:height'),'35');
            assert.equal([...a.window.document.querySelector('#cell_last').children].find(pin=>pin.getAttribute('s:pid')==='Y').getAttribute('s:x'),'42');
            assert.ok(a.window.document.querySelector('#cell_last').getAttribute('data-rtl-bits').split(',').includes('8'));
            assert.equal(a.window.document.querySelectorAll('#cell_last > g').length,4);
            assert.equal(b.window.document.querySelectorAll('[data-kind=logic]').length,2);
            assert.equal(a.window.document.querySelector('#cell_a').getAttribute('data-rtl-bits'),'2');
            assert.equal(a.window.document.querySelector('[data-rtl-net="2"]').getAttribute('data-rtl-label'),'a · 1 bit');
            assert.ok(a.window.document.querySelector('.rtl-net-hit line'));
            assert.equal(JSON.stringify(analysis.netlist),original);
        } finally { a.window.close(); b.window.close(); }
    } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});

test('wire selection follows bus bits and endpoints, clears on background or Escape, and stays independent of source navigation', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedudesign-trace-'));
    const resources = path.resolve(__dirname,'../resources/hdl');
    const dom = new JSDOM(fs.readFileSync(path.join(resources,'index.html'),'utf8').replace('__VIEW__','schematic'),{runScripts:'outside-only'});
    const w = dom.window, d = w.document, messages = [];
    const style=d.createElement('style');style.textContent=fs.readFileSync(path.join(resources,'workbench.css'),'utf8');d.head.append(style);
    w.acquireVsCodeApi = () => ({postMessage:message => messages.push(message)});
    for (const file of ['graphics.js','waves.js','workbench.js']) w.eval(fs.readFileSync(path.join(resources,file),'utf8'));
    const send = data => w.dispatchEvent(new w.MessageEvent('message',{data}));
    try {
        const file = path.join(directory,'top.v'); fs.writeFileSync(file,'module top(input [1:0] data,input b,output y,z); assign y=data[0]&b; assign z=data[1]|b; endmodule');
        const module = {
            ports:{data:port('input',[2,3]),b:port('input',[4]),y:port('output',[5]),z:port('output',[6])},netnames:{},
            cells:{and:binary('$and',[2],[4],[5]),or:binary('$or',[3],[4],[6])}
        };
        const analysis = {directory,top:'top',modules:[{name:'top',cells:2}],netlist:{modules:{top:module}},fsms:[]};
        const project = {basePath:directory,includedFilePaths:[file],language:'verilog'};
        send({type:'project',project:{name:'top',path:'/top.json',language:'verilog',board:'Tang Nano 9K',top:'top',sources:[],simulation:{top:'tb'}}});
        send({type:'analysis',result:{top:'top',modules:analysis.modules,fsms:[]}});
        send({type:'schematic',module:'top',view:'compact',svg:await schematic(analysis,'top','compact'),cells:describeCells(project,analysis,'top','compact')});
        const host = d.querySelector('#diagram'), before = messages.length;
        host.querySelector('.rtl-net-hit[data-rtl-net="2"] line').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
        assert.ok(host.classList.contains('rtl-tracing'));
        assert.ok(host.querySelector('[data-rtl-net="2,3"]').classList.contains('rtl-route-selected'));
        assert.ok(!host.querySelector('[data-rtl-net="3"]').classList.contains('rtl-route-selected'));
        assert.ok(host.querySelector('#cell_and').classList.contains('rtl-route-endpoint'));
        assert.ok(!host.querySelector('#cell_or').classList.contains('rtl-route-endpoint'));
        assert.equal(d.querySelector('#rtlRoute').textContent,'data[0] · 1 bit — entrada data → and.A · Ctrl+clic: ver HDL');
        assert.equal(w.getComputedStyle(d.querySelector('#rtlRoute')).clipPath,'inset(50%)');
        assert.equal(messages.length,before);
        host.querySelector('.rtl-net-hit[data-rtl-net="2"] line').dispatchEvent(new w.MouseEvent('click',{bubbles:true,ctrlKey:true}));
        assert.equal(messages.at(-1).type,'netSource');
        assert.deepEqual(Array.from(messages.at(-1).bits),[2]);
        assert.equal(messages.at(-1).view,'compact');
        assert.equal(messages.at(-1).projectPath,'/top.json');
        const exported = w.FpgaeduGraphics.snapshot(host.firstElementChild).svg;
        assert.ok(!exported.includes('rtl-net-hit'));
        host.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
        assert.ok(!host.classList.contains('rtl-tracing'));
        assert.equal(messages.at(-1).type,'clearSource');
        host.querySelector('.rtl-net-hit[data-rtl-net="3"]').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        assert.equal(d.querySelector('#rtlRoute').hidden,false);
        d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        assert.equal(d.querySelector('#rtlRoute').hidden,true);
        host.querySelector('#cell_and path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
        assert.equal(messages.at(-1).view,'compact');
        assert.equal(messages.at(-1).cell,'and');
    } finally { dom.window.close(); fs.rmSync(directory,{recursive:true,force:true}); }
});

test('the mapped view appears only when the circuit differs and ignores source metadata and property order', () => {
    const module={ports:{a:port('input',[2]),y:port('output',[3])},cells:{gate:binary('$and',[2],[2],[3])}};
    const analysis={netlist:{modules:{top:module}},diagramNetlist:{modules:{top:structuredClone(module)}}};
    analysis.diagramNetlist.modules.top.cells.gate.attributes.src='a-different-file.v:99';
    assert.equal(hasGateView(analysis,'top'),false);
    const c=analysis.diagramNetlist.modules.top.cells.gate.connections;
    analysis.diagramNetlist.modules.top.cells.gate.connections={Y:c.Y,B:c.B,A:c.A};
    assert.equal(hasGateView(analysis,'top'),false);
    analysis.diagramNetlist.modules.top.cells.gate.type='$fsm';
    assert.equal(hasGateView(analysis,'top'),true);
    assert.equal(hasGateView({...analysis,diagramNetlist:undefined},'top'),false);
});

test('net origins distinguish declarations, per-bit drivers, multiple origins and synthetic constants', () => {
    const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fpgaedudesign-net-source-'));
    try {
        const file=path.join(directory,'top.v');
        fs.writeFileSync(file,'module top(input [1:0] a,output [1:0] y);\nassign y[0]=~a[0];\nassign y[1]=a[1]&1\'b0;\nendmodule\n');
        const module={ports:{a:port('input',[2,3]),y:port('output',[4,5])},netnames:{},cells:{
            low:{type:'$not',attributes:{src:'top.v:2.1-2.18'},port_directions:{A:'input',Y:'output'},connections:{A:[2],Y:[4]}},
            high:binary('$and',[3],['0'],[5],3)
        }};
        const analysis={modules:[{name:'top'}],netlist:{modules:{top:module}},fsms:[]};
        const project={basePath:directory,includedFilePaths:[file],language:'verilog'};
        assert.equal(netReference(project,analysis,'top',[2]).kind,'declaration');
        assert.equal(netReference(project,analysis,'top',[2]).location.line,0);
        assert.equal(netReference(project,analysis,'top',[4]).location.line,1);
        assert.equal(netReference(project,analysis,'top',[5]).location.line,2);
        assert.deepEqual(netReference(project,analysis,'top',[4,5]).alternatives.map(position=>position.line),[1,2]);
        assert.equal(netReference(project,analysis,'top',[99],'logic',['0']).location.line,2);
        assert.equal(netReference(project,analysis,'top',[99]).kind,'none');
        module.cells.low.attributes.src='/etc/passwd:1.1';
        assert.equal(netReference(project,analysis,'top',[4]).kind,'declaration');
        assert.equal(netReference(project,analysis,'top',[4]).location.file,file);
    } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});

test('a wire says where it comes from and where it goes, under the name the student wrote (never u_fsm_lit or n102_q)', () => {
    const { signalFlow } = require('../out/hdl/rtl-nets');
    const { createSignalNamer } = require('../out/hdl/rtl-names');
    const top = {
        ports: { clk: { direction: 'input', bits: [2] }, led: { direction: 'output', bits: [9] } },
        cells: {
            u_fsm: { type: 'sweep_fsm', port_directions: { clk: 'input', lit: 'output' }, connections: { clk: [2], lit: [5, 6] } },
            u_leds: { type: 'led_pattern', port_directions: { lit: 'input', led: 'output' }, connections: { lit: [5, 6], led: [9] } }
        },
        netnames: { u_fsm_lit: { bits: [5, 6] }, lit: { bits: [5, 6] }, clk: { bits: [2] }, led: { bits: [9] } }
    };
    assert.equal(createSignalNamer(top)([5, 6]), 'lit');
    assert.equal(signalFlow(top, [5, 6]), 'u_fsm.lit → u_leds.lit');
    assert.equal(signalFlow(top, [2]), 'entrada clk → u_fsm.clk');
    const fsm = { ports: { lit: { direction: 'output', bits: [7] } }, cells: { $dff: { type: '$adff', port_directions: { Q: 'output' }, connections: { Q: [7] } } }, netnames: { n102_q: { bits: [7] }, lit: { bits: [7] }, count: { bits: [7] } } };
    assert.equal(createSignalNamer(fsm)([7]), 'count');
    assert.equal(signalFlow(fsm, [7]), 'Registro → salida lit');
});

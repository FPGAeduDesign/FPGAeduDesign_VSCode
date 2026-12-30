// Comprueba, en todas las máquinas de estados de los ejemplos, que las condiciones que se muestran equivalen a las
// extraídas del diseño, que ningún caso queda sin flecha y que no hay dos flechas a la vez.
const fs = require('fs');
const { EXT, ejemplos, analizar, temporal } = require('./comun.cjs');
const { splitTop, layoutFsm } = require(EXT + '/out/hdl/fsm-layout');
function parse(text){text=text.trim();if(text==='siempre')return{t:1};
 const o=splitTop(text,'∨');if(o.length>1)return{or:o.map(parse)};const a=splitTop(text,'∧');if(a.length>1)return{and:a.map(parse)};
 if(text[0]==='¬'){const r=text.slice(1);return{not:parse(r[0]==='('?r.slice(1,-1):r)}}
 if(text[0]==='('&&text.endsWith(')'))return parse(text.slice(1,-1));
 const m=/^(.+?) (=|≠|>|<|≥|≤) (.+)$/.exec(text);if(!m)return{b:text};
 if(!/^\d+$/.test(m[3])){const eq=m[2]==='='||m[2]==='≠';const atom={b:m[1]+' = '+m[3],sym:m[1],val:m[3]};if(eq)return m[2]==='='?atom:{not:atom};return{b:text}}
 return{v:m[1],op:m[2],n:+m[3]};}
const walk=(e,f)=>{f(e);(e.or||e.and||(e.not?[e.not]:[])).forEach(x=>walk(x,f))};
const ev=(e,env)=>e.t?true:e.or?e.or.some(x=>ev(x,env)):e.and?e.and.every(x=>ev(x,env)):e.not?!ev(e.not,env):e.sym?env['s:'+e.sym]===e.val:e.b?env['b:'+e.b]:({'=':(a,b)=>a===b,'≠':(a,b)=>a!==b,'>':(a,b)=>a>b,'<':(a,b)=>a<b,'≥':(a,b)=>a>=b,'≤':(a,b)=>a<=b})[e.op](env['v:'+e.v],e.n);
function same(x,y){const vars=new Map();for(const e of[x,y])walk(e,n=>{if(n.v){const s=vars.get('v:'+n.v)||new Set([0]);[n.n-1,n.n,n.n+1].forEach(k=>k>=0&&s.add(k));vars.set('v:'+n.v,s)}else if(n.sym){const s=vars.get('s:'+n.sym)||new Set(['?']);s.add(n.val);vars.set('s:'+n.sym,s)}else if(n.b)vars.set('b:'+n.b,new Set([false,true]))});
 const list=[...vars];let total=list.reduce((p,[,s])=>p*s.size,1);if(total>2e6)return 'grande';
 const env={};const go=i=>{if(i===list.length)return ev(x,env)===ev(y,env);for(const v of list[i][1]){env[list[i][0]]=v;if(!go(i+1))return false}return true};return go(0);}
(async()=>{const work=temporal('fsm');let ex=0,machines=0,arrows=0,shorter=0,big=0;const bad=[],gaps=[],examples=[],out=[];
for(const ejemplo of ejemplos()){const tag=ejemplo.tag;const {result:r}=await analizar(ejemplo,work);ex++;
   for(const f of r.fsms){machines++;const layout=f.layout||await layoutFsm(f);if(!layout){bad.push(tag+' sin disposición');continue;}
    const pairs=new Map();f.transitions.forEach((t,i)=>{const k=t.from+'>'+t.to;(pairs.get(k)||pairs.set(k,[]).get(k)).push(i)});
    if(layout.edges.length!==pairs.size)bad.push(tag+' faltan flechas '+layout.edges.length+'/'+pairs.size);
    for(const edge of layout.edges){arrows++;let raw=edge.indices.map(i=>f.transitions[i].condition||'in='+f.transitions[i].input);
     for(const [a,e] of Object.entries(layout.aliases||{}))raw=raw.map(t=>t.split(e).join(a));
     let full=edge.full;for(const [a,e] of Object.entries(layout.aliases||{}))full=full.split(e).join(a);
     const eq=same(parse(raw.map(t=>'('+t+')').join(' ∨ ')),parse(full));if(eq==='grande')big++;else if(!eq)bad.push(tag+' NO equivale: '+raw.join(' | ')+'  =>  '+full);
     if(full.length<raw.join(' ∨ ').length)shorter++;out.push(tag+' '+(f.stateInfo?.[f.transitions[edge.indices[0]].from]?.label)+'>'+(f.stateInfo?.[f.transitions[edge.indices[0]].to]?.label)+': '+full);}
    for(const state of f.states){const arrowsOut=layout.edges.filter(e=>f.transitions[e.indices[0]].from===state);if(!arrowsOut.length)continue;
     const exprs=arrowsOut.map(e=>parse(e.indices.map(i=>'('+(f.transitions[i].condition)+')').join(' ∨ ')));
     const any={or:exprs};const c1=same(any,{t:1});if(c1===false)gaps.push(tag+' '+f.stateInfo?.[state]?.label+': hay casos sin flecha');
     for(let i=0;i<exprs.length;i++)for(let j=i+1;j<exprs.length;j++)if(same({and:[exprs[i],exprs[j]]},{not:{t:1}})===false)gaps.push(tag+' '+f.stateInfo?.[state]?.label+': dos flechas a la vez');}
    }
}
fs.rmSync(work,{recursive:true,force:true});
console.log('ejemplos',ex,'máquinas',machines,'flechas',arrows,'no equivalentes',bad.length,'huecos o solapes',gaps.length,'sin comprobar por tamaño',big);
if(bad.length||gaps.length||big){console.log([...bad,...new Set(gaps)].slice(0,30).join('\n'));process.exitCode=1;}})();

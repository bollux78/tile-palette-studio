// The instrument of the YM2413 for a sound of the YM2612, chosen by ear: both chips play the note (tool/chips, the ones of Nuke.YKT)
// and the page compares what comes out: the spectrum when it starts and later, the envelope and the loudness. MDMusic, GPL-3.0-or-later.
let CHIPS=null
async function loadChips(){
 if(CHIPS)return CHIPS
 try{
  const none=new Proxy({},{get:()=>()=>0}),{instance:{exports:e}}=await WebAssembly.instantiate(await loadAsset('chips.bin'),{wasi_snapshot_preview1:none,env:none});e._initialize?.()
  CHIPS={e,heard:new Map(),fixed:new Map()}
 }catch(x){console.info('Chips de comparação indisponíveis · '+x.message)}
 return CHIPS
}
let smHold=50 // of 10 ms: how long the note is down, as in the song: 5, 10, 20 or 50
const SM_TAIL=10 // and after it
function chipNote(opll,writes,off){
 const {e}=CHIPS,b=new Uint8Array(e.memory.buffer,e.input(),4096);let n=0;const put=(p,r,v)=>{b[3*n]=p;b[3*n+1]=r;b[3*n+2]=v;n++}
 for(const w of writes)put(...w);put(254,0,smHold);for(const w of off)put(...w);put(254,0,SM_TAIL)
 const c=e.play(opll?1:0,n),rate=(opll?3579545/72:7670454/144)/2;return {x:new Float32Array(e.memory.buffer,e.output(),c),rate}
}
// Power in 27 bands from 80 to 9000 Hz of 2048 points.
const SM_WIN=Float64Array.from({length:2048},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/2048))
function bandsOf(x,at,rate){
 const N=2048,re=new Float64Array(N),im=new Float64Array(N);let m=0;for(let i=0;i<N;i++)m+=(x[at+i]||0)/N
 for(let i=0;i<N;i++){let j=0;for(let k=0;k<11;k++)j|=(i>>k&1)<<10-k;re[j]=((x[at+i]||0)-m)*SM_WIN[i]}
 for(let s=2;s<=N;s*=2){const h=s/2,a=-2*Math.PI/s;for(let k=0;k<h;k++){const c=Math.cos(a*k),d=Math.sin(a*k);for(let i=k;i<N;i+=s){const u=re[i+h]*c-im[i+h]*d,v=re[i+h]*d+im[i+h]*c;re[i+h]=re[i]-u;im[i+h]=im[i]-v;re[i]+=u;im[i]+=v}}}
 const o=new Float64Array(27);for(let i=2;i<N/2;i++){const k=Math.floor(Math.log(i*rate/N/80)/Math.log(112.5)*27);if(k>=0&&k<27)o[k]+=re[i]**2+im[i]**2}return o
}
const SM_EAR=Array.from({length:27},(_,k)=>{const f=80*112.5**((k+.5)/27);return (f*f/(f*f+250*250))**2}) // low sounds are heard less
function soundOf({x,rate}){
 const at=t=>Math.floor(t*rate),H=smHold/100,S=[0,Math.max(.02,Math.min(.28,H-.08))].map(t=>[...bandsOf(x,at(t),rate)]),E=[]
 for(const t of [0,.04,.1,.2,.3,.5,.9].map(x=>x*H).concat(H+.03)){let m=0,p=0;const a=at(t),n=at(.03);for(let i=0;i<n;i++)m+=(x[a+i]||0)/n;for(let i=0;i<n;i++)p+=((x[a+i]||0)-m)**2/n;E.push(10*Math.log10(p+30))}
 const shape=b=>{const d=b.map(v=>10*Math.log10(v+1e3)),t=Math.max(...d);return d.map(v=>Math.max(-40,v-t))},top=Math.max(...E)
 return {S:S.map(shape),E:E.map(v=>Math.max(-35,v-top)),loud:10*Math.log10(Math.max(...S.map(b=>b.reduce((q,v,k)=>q+v*SM_EAR[k],0)))+1)}
}
// How much of the sound is above 4.4 kHz. A voice with strong feedback may be close in everything else and still hiss.
const hissOf=s=>Math.max(...s.S.map(b=>{let t=0,h=0;b.forEach((v,k)=>{const e=10**(v/10);t+=e;if(k>=23)h+=e});return h/t}))
let smHiss=false // count that as distance
// a: the original. b: what would play in its place.
function soundsApart(a,b){
 let d=0;for(let q=0;q<2;q++){let n=0,w=0;for(let k=0;k<27;k++){const u=10**(Math.max(a.S[q][k],b.S[q][k])/20);n+=u*Math.abs(a.S[q][k]-b.S[q][k]);w+=u}d+=n/w/2}
 for(let k=0;k<8;k++)d+=Math.abs(a.E[k]-b.E[k])/8
 return smHiss?d+1.5*Math.max(0,10*Math.log10((b.hiss??=hissOf(b))/Math.max(.06,a.hiss??=hissOf(a)))-3):d
}
// regs: the instrument of the programmable voice, or a number from 1 to 15.
function opllNote(regs,hz){
 let fn=hz*2**19/49716,bl=0;while(fn>=511.5&&bl<7){fn/=2;bl++}fn=Math.max(1,Math.min(511,Math.round(fn)))
 const fixed=typeof regs==='number',id=fixed?regs+':'+bl+':'+(fn>>3)+':'+smHold:'';if(fixed&&CHIPS.fixed.has(id))return CHIPS.fixed.get(id)
 const s=soundOf(chipNote(true,[...(fixed?[]:regs.map((v,i)=>[0,i,v])),[0,0x30,fixed?regs<<4:0],[0,0x10,fn&255],[0,0x20,16|bl<<1|fn>>8]],[[0,0x20,bl<<1|fn>>8]]))
 if(fixed)CHIPS.fixed.set(id,s);return s
}
// The programmable voice has two operators and the YM2612 four: which two, and how, is found by listening. It starts from each pair that the
// original has, then turns one knob at a time and keeps what sounds closer.
const SM_KNOBS=[[2,0,63,[4,-4,10,-10]],[3,0,7,[1,-1,3,-3]],[0,0,15,[1,-1,2]],[5,0,15,[1,-1,3,-3]],[4,0,15,[2,-2,5]],[7,4,15,[2,-2]],[5,4,15,[1,-1]],[3,3,1,[1,-1]],[3,4,1,[1,-1]],[7,0,15,[1,-1,3]],[6,4,15,[3,-3]],[4,4,15,[2,-2]]] // register, first bit, top, steps
function tuneVoice(real,p,v,hz,tries=28){
 let best=null;const hear=(r,o)=>{const s=opllNote(r,hz*2**o),d=soundsApart(real,s);tries--;if(!best||d<best.d-.05){best={d,r,o,s};return true}return false},base=p.own.o+Math.log2(p.heard)
 hear(p.own.r,base);const seen=new Set([p.own.r.join()]);if(best.d<4)return best
 const mods={0:{3:[2,1]},1:{3:[2,1]},2:{3:[2,0]},3:{3:[2,1]},4:{3:[2],1:[0]},5:{1:[0],2:[0],3:[0]},6:{1:[0],2:[],3:[]},7:{}}[v.alg]
 for(const main of v.carriers)if(v.op[main].tl<=v.op[v.main].tl+16)for(const mod of [...mods[main]||[],undefined]){const q=opnPatch({...v,main,mod});if(!seen.has(q.own.r.join())){seen.add(q.own.r.join());hear(q.own.r,q.own.o+Math.log2(q.heard))}}
 for(let again=true,round=0;again&&round<3&&tries>0;round++){again=false
  for(const [g,b,top,steps] of SM_KNOBS)for(const x of steps){
   if(tries<=0||best.d<3)return best
   const was=best.r[g]>>b&top,now=Math.max(0,Math.min(top,was+x));if(now===was||(g===5&&b===4&&!now))continue
   const r=best.r.slice();r[g]=r[g]&~(top<<b)|now<<b;const id=r.join();if(seen.has(id))continue;seen.add(id);if(hear(r,best.o)){again=true;break}
  }}
 return best
}
// p: what opnPatch says. st, c: the registers of the channel. Level: steps of 3 dB to take from the YM2413 so that it is as loud as the YM2612.
// hz: the pitch of the notes at multiple 1; long: how many seconds they last.
function matchPatch(p,v,st,c,hz0,long=.5){
 if(!CHIPS)return p
 smHold=long<.075?5:long<.15?10:long<.33?20:50
 const w=[];for(let r=0x30;r<0xa0;r+=4)w.push([0,r,st[r+c]]);const id=w.map(x=>x[2]).join()+','+st[0xb0+c]
 // At the nearest of four pitches in each octave: the fixed instruments are then heard once for the whole playlist.
 const y=st[0xa4+c]<<8|st[0xa0+c],near=Math.round(4*Math.log2(Math.max(20,hz0||(y&2047)*2**(y>>11&7)*7670454/144/2**21)/440)),hz=440*2**(near/4),key=id+','+near+','+p.heard+','+smHold
 if(CHIPS.heard.has(key))return CHIPS.heard.get(key)
 let fn=hz*2**21*144/7670454,bl=0;while(fn>=1300&&bl<7){fn/=2;bl++}fn=Math.min(2047,Math.round(fn))
 const tl=v.op[v.main].tl,out=v.carriers
 // At full volume, as the volume of the notes goes on its own.
 for(const x of w)for(const o of out)if(x[1]===0x40+[0,8,4,12][o])x[2]=Math.max(0,(x[2]&127)-tl)
 const real=soundOf(chipNote(false,[...w,[0,0xb0,st[0xb0+c]&63],[0,0xb4,0xc0],[0,0xa4,bl<<3|fn>>8],[0,0xa0,fn&255],[0,0x28,0xf0]],[[0,0x28,0]]))
 const base=hz*p.heard;let tuned=tuneVoice(real,p,v,hz)
 if(hissOf(tuned.s)>.18&&hissOf(tuned.s)>4*hissOf(real)){smHiss=true;const x=tuneVoice(real,p,v,hz);smHiss=false;if(hissOf(x.s)<hissOf(tuned.s)/2)tuned={...x,d:soundsApart(real,x.s)}}
 const dOwn=tuned.d,up=Math.log2(v.op[v.main].mul/p.heard);let best=null
 for(let i=1;i<16;i++)for(const o of up>0&&Number.isInteger(up)?[0,up]:[0]){const s=opllNote(i,base*2**o),d=soundsApart(real,s);if(!best||d<best.d)best={d,i,o,s}}
 const level=s=>(s.loud-real.loud)/3
 const q={...p,own:{r:tuned.r,o:tuned.o-Math.log2(p.heard),v:level(tuned.s)},fixed:best.i,fixedLevel:level(best.s),fixedOct:best.o,gain:Math.max(0,Math.min(3,(best.d-dOwn)/8)),d:[dOwn,best.d],real,hz,hold:smHold};CHIPS.heard.set(key,q);return q
}
// The programmable voice is one. While another instrument (b) has it, this one may borrow it as it is, if that is closer than any fixed one.
const SM_LENT=new Map()
function lentVoice(a,b){
 if(!CHIPS||!a?.real||!b?.real)return null
 let m=SM_LENT.get(a);if(!m)SM_LENT.set(a,m=new Map());if(m.has(b))return m.get(b)
 smHold=a.hold;const o=b.own.o+Math.log2(b.heard/a.heard);let best=null
 for(const x of new Set([o,o-1,o+1,a.own.o])){const s=opllNote(b.own.r,a.hz*a.heard*2**x),d=soundsApart(a.real,s);if(!best||d<best.d)best={d,x,s}}
 const q=best.d<a.d[1]-2.5?{...a,own:{r:b.own.r,o:best.x,v:(best.s.loud-a.real.loud)/3},lent:true}:null;m.set(b,q);return q
}

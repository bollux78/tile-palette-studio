// Songs of the Sega Saturn (SSF, miniSSF with its ssflib) as notes and samples, the way of the modules. MDMusic, GPL-3.0-or-later.
// rg-rip.js, of Chiptune Studio by Luc Niemann, plays the file with Highly Theoretical (Neill Corlett, GPL-3.0) and gives what the sound
// program writes in the SCSP; RGVGM reads that. The effects of its DSP (echo, chorus) are not converted. 2 MB, fetched only for such a song.
const saturnName=n=>/\.(ssf|minissf)$/i.test(n),saturnLib=n=>/\.ssflib$/i.test(n),SATURN_SCRIPT='rg-rip.js?v=1',SATURN_MOST=300 // seconds
let saturnCore=null
const saturnText=(b,at)=>new TextDecoder().decode(b.subarray(at))
function saturnTags(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);if(b.length<16||String.fromCharCode(b[0],b[1],b[2])!=='PSF'||b[3]!==0x11)throw Error('SSF inválido')
 const at=16+v.getUint32(4,true)+v.getUint32(8,true),o={};if(at+5<b.length&&saturnText(b.subarray(0,at+5),at)==='[TAG]')for(const l of saturnText(b,at+5).split(/\r?\n/)){const m=/^\s*([^=]+?)\s*=\s*(.*?)\s*$/.exec(l);if(m)o[m[1].toLowerCase()]??=m[2]}
 return o
}
// The libraries that a song asks for, and the ones that they ask for. find(name): its bytes, or nothing.
async function saturnFiles(bytes,find){
 const out={},walk=async(b,depth)=>{if(depth>9)return;for(const [k,name] of Object.entries(saturnTags(b)))if(/^_lib\d*$/.test(k)){const id=name.toLowerCase();if(out[id])continue;const lib=await find(id);if(!lib)throw Error('falta o arquivo '+name+' do mesmo jogo');out[id]=lib;await walk(lib,depth+1)}}
 await walk(bytes,0);return out
}
// Two slots often play the same note, for stereo or a chorus. Here there is one speaker and eight voices: one note, louder.
function saturnTwins(notes){
 const last=new Map(),out=[]
 for(const n of notes.sort((a,b)=>a.t-b.t)){
  const l=(last.get(n.key)||[]).filter(m=>n.t-m.t<.03),twin=l.find(m=>!m.twin&&Math.abs(m.rate[0][1]/n.rate[0][1]-1)<.012&&Math.abs(Math.min(m.off,1e6)-Math.min(n.off,1e6))<.15)
  if(twin){const a=Math.max(...twin.vol.map(v=>v[1]),1e-9),b=Math.max(...n.vol.map(v=>v[1])),[x,y]=a>=b?[twin,b/a]:[n,a/Math.max(b,1e-9)],g=Math.sqrt(1+y*y);const keep=x===n?{...n,t:twin.t}:twin;keep.vol=x.vol.map(([t,v])=>[t,v*g]);keep.vol[0][0]=twin.t;keep.rate=x.rate.map(q=>[...q]);keep.rate[0][0]=twin.t;Object.assign(twin,keep,{twin:true});continue}
  l.push(n);last.set(n.key,l);out.push(n)
 }
 for(const n of out)delete n.twin;return out
}
// A sound file has no loop mark: the song plays twice and fades. The distance at which its notes come again, all of them, is the loop.
function saturnLoop(s){
 const at=new Map(),id=n=>n.key+'/'+Math.round(24*Math.log2(n.rate[0][1])),near=n=>{const k=Math.round(24*Math.log2(n.rate[0][1]));return [k-1,k,k+1].flatMap(q=>at.get(n.key+'/'+q)||[])}
 const N=s.notes;if(N.length<60)return null;for(const n of N){const k=id(n);if(!at.has(k))at.set(k,[]);at.get(k).push(n.t)}
 const far=new Map();for(const l of at.values())for(let i=0;i<Math.min(l.length,600);i+=3)for(let j=i+1;j<l.length;j++){const d=l[j]-l[i];if(d>15){const k=Math.round(d*50);far.set(k,(far.get(k)||0)+1)}}
 const sum=k=>(far.get(k-1)||0)+(far.get(k)||0)+(far.get(k+1)||0),tries=[...far.keys()].map(k=>[sum(k),k]).sort((a,b)=>b[0]-a[0]).slice(0,60).map(x=>x[1]/50).sort((a,b)=>a-b)
 let best=null // the one that leaves the least before everything comes again: a part that is played twice in a row ends later
 for(const guess of tries){
  // Last note first: from where on does everything come again?
  const list=N.filter(n=>n.t<s.end-guess-.2),W=[];let good=0,all=0,start=-1,miss=0,shift=0
  if(list.length<40)continue
  for(let i=list.length;i--;){const n=list[i],d=near(n).map(t=>t-n.t-guess).filter(d=>Math.abs(d)<.03);all++;if(d.length){good++;shift+=d.reduce((a,x)=>Math.abs(x)<Math.abs(a)?x:a)}else miss++;if(miss>Math.max(2,all*.02)){break}start=n.t}
  if(good<60||s.end-guess-start<12||best&&start+guess>best.end-.5)continue
  const L=guess+shift/good
  // The jump goes where a note starts, a little after the point where the loop begins.
  const a=start<.5?Math.max(0,start):start,b=N.find(n=>n.t>=a);if(!b||b.t+L>s.end)continue
  best={loop:Math.max(0,b.t-.004),end:b.t-.004+L}
 }
 return best
}
// The envelope of a slot, its output level and its pan: what the hardware does by itself after the key, and what the reader leaves as registers.
// Without them each note would play flat, end at once, and slots that only move the pitch of others (FM) or feed the DSP would be heard.
const SAT_DR=[1e5,1e5,118200,101300,88600,70900,59100,50700,44300,35500,29600,25300,22200,17700,14800,12700,11100,8900,7400,6300,5500,4400,3700,3200,2800,2200,1800,1600,1400,1100,920,790,690,550,460,390,340,270,230,200,170,140,110,98,85,68,57,49,43,34,28,25,22,18,14,12,11,8.5,7.1,6.1,5.4,4.3,3.6,3.1] // ms for 96 dB
const SAT_AR=[1e5,1e5,8100,6900,6000,4800,4000,3400,3000,2400,2000,1700,1500,1200,1000,860,760,600,500,430,380,300,250,220,190,150,130,110,95,76,63,55,47,38,31,27,24,19,15,13,12,9.4,7.9,6.8,6,4.7,3.8,3.4,3,2.4,2,1.8,1.6,1.3,1.1,.93,.85,.65,.53,.44,.4,.35,0,0]
const SAT_TICK=1/60,SAT_TAIL=26 // as a tracker: the levels move on a tick that all the voices share; a tail ends this many dB under its note
const SAT_WET=.5 // how much of what goes only to the DSP is played dry
// A slot whose place in its wave is moved by the output of another one, or by its own: the FM of the SCSP, two operators as in the YM2612.
// The tone is worked out once for each patch, 128 points a turn, with the modulator as it opens and closes, and goes on as a loop: from
// there it is a sample like any other, and the FM of the Mega Drive finds it easy to follow. -> {key, by: points now for each one before}
function saturnFM(s,slots,v,k,rateOf,made){
 const r=k.r,depth=r[7]>>12;if(depth<5)return null
 const turnOf=n=>{const x=n&&s.pcm.get(n.key);return x&&x.loop>=0&&x.end-x.loop<=1024?{d:x.data,a:x.loop,n:x.end-x.loop}:null},wave=turnOf(k.n);if(!wave)return null
 // Who moves it: X and Y, the slots before this one in the ring of 64 outputs. Its own: feedback.
 const from=[r[7]>>6&63,r[7]&63].map(x=>v+x&31),find=u=>{const l=slots[u].on;let y=null;for(const o of l)if(o.t<=k.t+.003)y=o;else break;return y&&y.off>k.t?y:null}
 const ops=[];for(const u of new Set(from))if(u!==v){const o=find(u),w=o&&turnOf(o.n);if(w)ops.push({o,w,u,part:from.filter(x=>x===u).length/2})}
 const own=from.filter(x=>x===v).length/2;if(!ops.length&&!own)return null
 const F=q=>rateOf(q.r)/turnOf(q.n).n,f0=F(k),tl=q=>q.r[6]&255,id=[k.n.key,depth,own,...ops.flatMap(({o,part})=>[o.n.key,part,Math.round(F(o)/f0*200),o.r[4],o.r[5],Math.round(tl(o)/6),o.r[7]>>12])].join('/')
 const P=128,by=P/wave.n;let m=made.get(id)
 if(m===undefined){
  const at=(w,p)=>{p=(p-Math.floor(p))*w.n;const i=p|0,t=p-i;return w.d[w.a+i]*(1-t)+w.d[w.a+(i+1)%w.n]*t},rate=P*f0
  // The loop: the fewest turns after which the modulators are back too.
  const ratio=ops.map(({o})=>F(o)/f0);let N=1,off=9;for(let n=1;n<=24;n++){const e=Math.max(0,...ratio.map(x=>Math.abs(x*n-Math.round(x*n))/n))+n*2e-4;if(e<off-1e-6){off=e;N=n}}
  const exact=ratio.map(x=>Math.max(1,Math.round(x*N))/N)
  const state=ops.map(({o,w,part},i)=>{const K=o.r[5]>>10&15,oct=(o.r[8]>>11&15)-(o.r[8]>>14&1?16:0),b=K===15?0:oct+2*K+(o.r[8]>>9&1),dr=v=>{const m=v?SAT_DR[Math.max(0,Math.min(63,b+2*v))]:1e5;return m>=1e5?0:96e3/m};return {w,part,f:exact[i],g:10**(-.375*tl(o)/20),d1:dr(o.r[4]>>6&31),sl:(o.r[5]>>5&31)*3,d2:dr(o.r[4]>>11),fb:o.r[7]>>12,p:0,y:[0,0],env:0,two:false,self:(o.r[7]>>12)>=5&&[o.r[7]>>6&63,o.r[7]&63].some(x=>(x&31)===0)}})
  const move=(d,n)=>2**(d-1)/n // turns for an output of 1
  let secs=.05;for(const q of state){const a=q.d1?q.sl/q.d1:0,rest=Math.min(48,96)-q.sl;secs=Math.max(secs,Math.min(1.5,q.d1&&q.sl>=48?48/q.d1:a+(q.d2&&rest>0?rest/q.d2:0)))}
  const head=Math.ceil(secs*f0)*P,size=head+N*P,out=new Float32Array(size),y=[0,0];let top=0
  // The feedback comes one and two outputs later, of the 44100 of each second.
  const lag=Math.max(1,Math.round(rate/44100)),over=Math.max(1,Math.ceil(44100/rate)),mine=[]
  for(let i=0;i<size;i++)for(let z=0;z<over;z++){
   const tt=(i+z/over)/P;let mod=0
   for(const q of state){
    if(i<head){if(!q.two){q.env+=q.d1/rate/over;if(q.env>=q.sl)q.two=true}else q.env+=q.d2/rate/over}
    const e=q.env>=90?0:q.g*10**(-q.env/20),v=at(q.w,tt*q.f+(q.self?(q.y[0]+q.y[1])/2*move(q.fb,q.w.n):0))*e;q.y=[v,q.y[0]];mod+=v*q.part}
   const x=at(wave,tt+(mod+(own?(y[0]+y[1])/2*own:0))*move(depth,wave.n));y[1]=y[0];y[0]=x;if(!z)out[i]=x
  }
  m={key:'fm/'+id};made.set(id,m);s.pcm.set(m.key,{data:out,loop:head,end:size})
 }
 return {key:m.key,by}
}
function saturnShape(s,log){
 // Every slot: its notes, and what is written in its registers.
 const slots=Array.from({length:32},()=>({on:[],w:[]})),turns=new Map(),made=new Map(),R=new Uint16Array(0x800)
 for(let i=0;i<log.length/4;i++){
  const t=log[i*4],c=log[i*4+1],a=log[i*4+2],d=log[i*4+3]
  if(c===42){i++;continue}
  if(c===40){R[(a&0xffe)>>1]=d;if(a<0x400&&[8,10,12,14,20,22].includes(a&30))slots[a>>5].w.push([t,a&30,d])}
  else if(c===41&&a<32)slots[a].on.push({t,smp:d,r:R.slice(a*16,a*16+16),off:Infinity})
  else if(c===44&&a<32){const n=slots[a].on.at(-1);if(n&&n.off===Infinity)n.off=t}
 }
 const lines=new Map();for(const n of s.notes){if(!lines.has(n.j))lines.set(n.j,[]);lines.get(n.j).push(n)}
 const rateOf=r=>{const o=r[8]>>11&15;return 44100*2**(o&8?o-16:o)*(1024+(r[8]&1023))/1024},free=new Set(slots.keys()),notes=[]
 for(const list of [...lines.values()].sort((a,b)=>b.length-a.length)){
  let best=[-1,-1,null];for(const v of free){const on=slots[v].on;let k=0,hit=0;const pair=new Map();for(const n of list){while(k<on.length&&on[k].t<n.t-.002)k++;for(let q=k;q<on.length&&on[q].t<n.t+.002;q++)if(Math.abs(rateOf(on[q].r)/n.rate[0][1]-1)<.003){hit++;pair.set(n,q);break}}if(hit>best[0])best=[hit,v,pair]}
  const [,v,pair]=best;if(v<0)continue;free.delete(v);for(const [n,q] of pair){slots[v].on[q].n=n;turns.set(n,[v,q])}
 }
 for(const list of lines.values()){
  const v=turns.get(list.find(n=>turns.has(n)))?.[0];if(v===undefined)continue;const {on,w}=slots[v];let wi=0
  for(const n of list){
   const q=turns.get(n)?.[1];if(q===undefined)continue
   const k=on[q],r=k.r.slice(),next=Math.min(on[q+1]?.t??Infinity,s.end),x=s.pcm.get(n.key),oct=(r[8]>>11&15)-(r[8]>>14&1?16:0)
   while(wi<w.length&&w[wi][0]<=k.t)wi++;let p=wi
   const base=()=>{const K=r[5]>>10&15;return K===15?0:oct+2*K+(r[8]>>9&1)},dr=v=>{if(!v)return 0;const m=SAT_DR[Math.max(0,Math.min(63,base()+2*v))];return m>=1e5?0:96e3/m},ar=()=>{const v=r[4]&31;return v?SAT_AR[Math.max(0,Math.min(63,base()+2*v))]/1e3:100}
   const gain=()=>{const D=r[11]>>13,pan=r[11]>>8&15,wet=r[10]&7,side=pan===15?0:10**(-pan*3/20),direct=D?2**(D-7)*(1+side)/2:0;return Math.hypot(direct,wet?2**(wet-7)*SAT_WET:0)*(r[6]>>8&1?1:10**(-.375*(r[6]&255)/20))}
   // In steps of 4 ms; a point where the level moved by more than 1 dB.
   const att=ar(),H=.004,vol=[];let env=0,stage=1,last=-1,t=k.t,stop=null,tick=Math.floor(k.t/SAT_TICK+1.2),most=0
   const rise=att>.006,hold=r[4]>>5&1
   if(rise&&!hold){env=96;stage=0}
   for(;t<next;t+=H){
    while(p<w.length&&w[p][0]<=t){r[w[p][1]>>1]=w[p][2];p++}
    if(stage<3&&t>=k.off)stage=3
    if(stage===0){env-=96*H/att;if(env<=0){env=0;stage=1}}
    else if(stage===1){env+=dr(r[4]>>6&31)*H;if(env>=(r[5]>>5&31)*3)stage=2}
    else if(stage===2)env+=dr(r[4]>>11)*H
    else env+=dr(r[5]&31)*H
    const g=env>=60?0:gain()*10**(-(stage?env:env*.45)/20)
    if(last<0){vol.push([t,g]);last=g}
    else if(t>=tick*SAT_TICK){const T=tick*SAT_TICK;while(tick*SAT_TICK<=t)tick++;if((g===0)!==(last===0)||g>0&&Math.abs(Math.log2(g/last))>.22){vol.push([T,g]);last=g}}
    most=Math.max(most,g);if(stage>1&&g<most*10**(-SAT_TAIL/20)&&(stage===3||r[4]>>11)||env>=60&&stage){stop=t;break}
   }
   if(!vol.some(q=>q[1]>0))continue
   const end=stop??next,long=x.loop>=0?Infinity:0;vol[0][0]=n.t
   const fm=saturnFM(s,slots,v,on[q],rateOf,made)
   notes.push({...n,...(fm?{key:fm.key,from:0}:{}),vol,off:end<s.end-.001||stop!==null?end:Infinity,rate:n.rate.filter((q,i)=>!i||q[0]<end).map(q=>[q[0],q[1]*(fm?.by||1)])})
  }
 }
 s.notes=notes.sort((a,b)=>a.t-b.t);return s
}
// An instrument of the Saturn is often two or three slots that always start together. Here each note has one voice: the layers become
// one sample, with the pitch, the level and the envelope that each has beside the other.
function saturnLayers(s){
 const RATE=22050,volAt=(n,t)=>{let v=0;for(const q of n.vol)if(q[0]<=t+1e-4)v=q[1];else break;return v},mid=a=>a.sort((x,y)=>x-y)[a.length>>1]
 for(let turn=0;turn<12;turn++){
  const by=new Map();for(const n of s.notes){if(!by.has(n.key))by.set(n.key,[]);by.get(n.key).push(n)}
  const power=new Map();for(const k of by.keys()){const x=s.pcm.get(k);let e=0;for(let i=0;i<x.end;i+=3)e+=x.data[i]**2;power.set(k,Math.sqrt(e/(x.end/3)))}
  let best=null;const keys=[...by.keys()].filter(k=>by.get(k).length>=6)
  for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   let [A,B]=[keys[i],keys[j]];const la=by.get(A),lb=by.get(B);if(Math.min(la.length,lb.length)<Math.max(la.length,lb.length)*.6)continue
   // The pairs, by time; the ratio of their pitches must be one.
   const cand=[],hist=new Map();let q=0;for(const b of lb){while(q<la.length&&la[q].t<b.t-.004)q++;for(let z=q;z<la.length&&la[z].t<=b.t+.004;z++){const c=1200*Math.log2(b.rate[0][1]/la[z].rate[0][1]);cand.push([la[z],b,c]);const h=Math.round(c/12);hist.set(h,(hist.get(h)||0)+1)}}
   if(!cand.length)continue;const h=[...hist].map(([k,v])=>[k,v+(hist.get(k-1)||0)+(hist.get(k+1)||0)]).sort((a,b)=>b[1]-a[1])[0]
   const usedA=new Set(),usedB=new Set(),pairs=[];for(const [a,b,c] of cand)if(Math.abs(c-h[0]*12)<=20&&!usedA.has(a)&&!usedB.has(b)){usedA.add(a);usedB.add(b);pairs.push([a,b,c])}
   if(pairs.length<Math.min(la.length,lb.length)*.85)continue
   // One level beside the other: if it changes from note to note they are two instruments.
   const rel=pairs.map(([a,b])=>20*Math.log2(Math.max(...b.vol.map(v=>v[1]))/Math.max(1e-9,...a.vol.map(v=>v[1])))/Math.log2(10)),m=mid([...rel]);if(rel.filter(x=>Math.abs(x-m)<5).length<rel.length*.85)continue
   const w=pairs.length;if(!best||w>best.w)best={w,A,B,pairs}
  }
  if(!best)break
  let {A,B,pairs}=best;const heard=l=>mid(l.map(n=>Math.max(...n.vol.map(v=>v[1]))))
  if(heard(pairs.map(p=>p[1]))*power.get(B)>heard(pairs.map(p=>p[0]))*power.get(A)){[A,B]=[B,A];pairs=pairs.map(([a,b,c])=>[b,a,-c])}
  const a0=s.pcm.get(A),b0=s.pcm.get(B),ra=mid(pairs.map(p=>p[0].rate[0][1])),rb=ra*2**(mid(pairs.map(p=>p[2]))/1200)
  // How the second moves beside the first, from the longest pair.
  const len=([a,b])=>Math.min(a.off,b.off,s.end)-a.t,long=pairs.reduce((x,p)=>len(p)>len(x)?p:x),span=Math.max(.02,len(long)),most=Math.max(...long[0].vol.map(v=>v[1])),rel=[];for(let t=0;t<Math.min(span,1.5);t+=.01){const v=volAt(long[0],long[0].t+t);if(v<most*.15){if(rel.length)break;continue}rel.push(Math.min(8,volAt(long[1],long[1].t+t)/v))}if(!rel.length)rel.push(1)
  const lsA=a0.loop>=0?a0.loop/ra:a0.end/ra,lsB=b0.loop>=0?b0.loop/rb:b0.end/rb,loops=a0.loop>=0||b0.loop>=0
  let settle=0;for(let i=1;i<rel.length;i++)if(Math.abs(rel[i]-rel.at(-1))>.12*Math.max(.3,rel.at(-1)))settle=i*.01
  const head=loops?Math.min(1.5,Math.max(lsA,lsB,settle,.06)):Math.max(lsA,lsB)
  let turnS=0;if(loops){const T=a0.loop>=0?(a0.end-a0.loop)/ra:(b0.end-b0.loop)/rb,U=a0.loop>=0&&b0.loop>=0?(b0.end-b0.loop)/rb:T;let off=9;for(let n=Math.max(1,Math.ceil(.12/T));n*T<=Math.max(.45,T);n++){const f=n*T/U,e=Math.abs(f-Math.round(f))+n*T*.05;if(e<off-1e-6){off=e;turnS=n*T}}if(!turnS)turnS=T}
  const H=Math.ceil(head*RATE),L=Math.round(turnS*RATE),size=Math.max(4,H+L),x=sampleRead(a0,ra/RATE,size),y=sampleRead(b0,rb/RATE,size),out=new Float32Array(size),relAt=i=>{const p=i/RATE/.01,k=Math.min(rel.length-1,p|0),f=Math.min(1,p-k);return rel[k]+((rel[k+1]??rel[k])-rel[k])*(k<rel.length-1?f:0)}
  let top=1e-6;for(let i=0;i<size;i++)out[i]=x[i]+y[i]*relAt(i)
  if(loops){const F=Math.min(H,L>>1,Math.round(.04*RATE));for(let i=0;i<F;i++){const f=(i+1)/F;out[size-F+i]=out[size-F+i]*(1-f)+out[H-F+i]*f}}
  for(const v of out)top=Math.max(top,Math.abs(v));for(let i=0;i<size;i++)out[i]/=top
  const key='layers/'+turn+'/'+A+'+'+B;s.pcm.set(key,{data:out,loop:loops?H:-1,end:size})
  const gone=new Set(pairs.map(p=>p[1]));for(const [a] of pairs){a.key=key;a.from=0;a.rate=a.rate.map(q=>[q[0],q[1]/ra*RATE]);a.vol=a.vol.map(q=>[q[0],q[1]*top])}
  s.notes=s.notes.filter(n=>!gone.has(n))
 }
 const use=new Set(s.notes.map(n=>n.key));for(const k of [...s.pcm.keys()])if(!use.has(k))s.pcm.delete(k)
 return s
}
async function saturnTrack(name,bytes,files){
 await loadSampleReader()
 if(typeof RGRIP==='undefined'){if(typeof importScripts==='function')importScripts(SATURN_SCRIPT);else await new Promise((ok,no)=>{const s=document.createElement('script');s.src=SATURN_SCRIPT;s.onload=ok;s.onerror=()=>no(Error('o leitor de Saturn não carregou'));document.head.append(s)})}
 const M=await(saturnCore??=RGRIP({print(){},printErr(){}})),inflate=async x=>new Uint8Array(await new Response(new Blob([x]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
 const d=await RGVGM.fmt.psfLoad(bytes,n=>Promise.resolve(files[n.toLowerCase()]),inflate)
 const play=secs=>{
  M._ssf_begin();for(const x of d.sections){const p=M._malloc(x.length);M.HEAPU8.set(x,p);M._ssf_section(p,x.length);M._free(p)}
  const n=M._ssf_run(secs),log=new Float64Array(M.HEAPF64.buffer,M._rip_log(),n*4).slice(),blob=M.HEAPU8.slice(M._rip_blob(),M._rip_blob()+M._rip_blob_size())
  const o=sampleScore(RGVGM.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{rip:{kind:'ssf',log,blob,info:{song:d.tags.title||name}},events:true,pcm:true,name}));if(o)o.log=log;return o
 }
 // The length in the file is two turns and a fade. The emulator is slow: one turn and a part of the next are enough to find the loop.
 const long=Math.min(SATURN_MOST,RGVGM.fmt.psfSecs(d.tags)||180),half=(long-10)/2+40;let s=play(half<long?half:long),back=s&&saturnLoop(s);if(!back&&half<long){s=play(long);back=s&&saturnLoop(s)}
 if(!s)throw Error('sem notas do Saturn')
 const log=s.log;delete s.log;saturnShape(s,log)
 if(back){s.loop=back.loop;s.end=back.end;s.notes=s.notes.filter(x=>x.t<s.end-.001);for(const x of s.notes){x.vol=x.vol.filter((q,i)=>!i||q[0]<s.end);x.rate=x.rate.filter((q,i)=>!i||q[0]<s.end)}}
 s.notes=saturnTwins(s.notes);saturnLayers(s);s.module=true;s.lines=true;s.strict=3.2;s.room=400
 return scoreTrack(name,bytes,s,'SCSP',{saturn:true,tags:{title:d.tags.title||'',game:d.tags.game||'',author:d.tags.artist||''}})
}
const saturnJob=(name,bytes,files)=>inWorker({task:'saturn',args:[name,bytes,files]},()=>saturnTrack(name,bytes,files))

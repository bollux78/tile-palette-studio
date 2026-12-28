// Samples on the SN76489 of the Master System: trackers and chips that play samples become notes again, never one long recording.
// MDMusic, GPL-3.0-or-later. The notes and samples come from RGVGM, of Chiptune Studio by Luc Niemann (GPL-3.0-or-later,
// https://github.com/LucNiemann/registro-gamer). The converter of the player (tool/sms) follows SnoozeTracker, by Erik Thomasson Forsberg.
const SMP_CPU=3579545,SMP_BANK=16384
// The mixers of the player (tool/sms/mixer.py), by number of voices: cycles from one output to the next, outputs in a turn,
// writes of the YM2413 in a command. Every path takes the same time: 7.5 kHz with four voices, 8.6 kHz with three.
const SMP_MIX={4:{slot:480,n:5,fm:2},3:{slot:416,n:4,fm:1}}
// The reader is large: only when a song needs it.
let sampleReader=null
const loadSampleReader=()=>sampleReader??=(async()=>{for(const f of ['rg-formats.js?v=1','rg-timbres.js?v=1'])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=f;s.onload=ok;s.onerror=()=>no(Error('sem leitor de amostras'));document.head.append(s)})})().catch(e=>{sampleReader=null;throw e})
// Songs of samples, and the ones with samples beside FM.
const hasSamples=t=>!!t.raw&&typeof RGVGM!=='undefined'
// Volume of the YM2413 beside the samples, 3 dB a step from 15: 12, and 13 for its drums. By ear, against Silpheed (28/12).
// The listener can change it in the ROM.
const SMP_FM={down:3,drums:1}
// {psg, fm}, or null when there is nothing for the converter: then the song goes the way of the others.
// own: the notes of the FM part of the song, as notesOfSong gives them, or null.
async function sampleVersions(t,own,wantFM){
 const b=t.raw,score=sampleScore(RGVGM.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),{events:true,pcm:true,name:t.name}))
 if(!score||!score.notes.length)return null
 const full=()=>samplesSN7(score)
 if(!wantFM)return {psg:own?null:full(),fm:null}
 const {hits,rest}=splitDrums(score);if(!rest.length)return own?null:{psg:full(),fm:null}
 let part=null,shift=0
 if(own){
  part=arrangeOPLL(own,t.voices)
  // The arrangement counts its time from its own first step: the notes that both have say how far apart they are.
  const on=new Float64Array(Math.ceil(score.end*60)+200);for(const e of score.other)if(e*60<on.length-1)on[Math.round(e*60)]++
  const hit=[],was=new Uint8Array(16);part.frames.forEach((f,i)=>{for(const x of f?.order||[])if(x.kind==='fm')for(let k=0;k<x.bytes.length;k+=2)if((x.bytes[k]&0xf0)===0x20){const c=x.bytes[k]&15,d=x.bytes[k+1]&16;if(d&&!was[c])hit.push(i);was[c]=d}})
  let best=-1;for(let s=-30;s<=30;s++){let n=0;for(const i of hit){const p=i-s;if(p>0)n+=on[p]+.5*(on[p-1]+(on[p+1]||0))}if(n>best){best=n;shift=s}}
 }
 const end=own?own.end:Math.max(60,Math.round(score.end*60)),loop=own?own.loop:score.loop>=0?Math.min(end-1,Math.round(score.loop*60)):-1
 const drums=hits.map(h=>({c:9,k:h.k,v:127,a:Math.round(h.t*60)+shift,p:0,V:[[0,h.v]],B:[[0,0]],s:0})).filter(h=>h.a>=0&&h.a<end).map(h=>({...h,z:h.a+2}))
 if(drums.length)part=arrangeOPLL({...(own||{raw:true,marked:true}),notes:[...(own?.notes||[]),...drums],end,loop},t.voices)
 if(!part)return {psg:full(),fm:null}
 // Three voices have a better sound than four: enough when hardly a note is lost.
 const tones={...score,notes:rest},v3=samplesSN7(tones,{voices:3}),v4=v3.info.lost>rest.length*.02?samplesSN7(tones):null,best=v4&&v4.info.lost<v3.info.lost-rest.length*.03?v4:v3
 const fm=samplesSN7(tones,{voices:best.voices,fm:{...part,shift}})
 Object.assign(fm.info,{voices:best.voices,drums:drums.length})
 return {psg:own?null:full(),fm}
}
// Which samples are pieces of a drum kit: those go to the drums of the YM2413. The same judge as for the RF5C164 (master-any.js).
function sampleDrums(score){
 const rate=22050,insts=new Map(),notes=[]
 for(const [k,x] of score.pcm){const w=a=>Int8Array.from(a,v=>Math.max(-127,Math.min(127,Math.round(v*127))));insts.set(k,{wave:w(x.data.subarray(0,x.loop>=0?x.loop:x.end)),loop:x.loop>=0?w(x.data.subarray(x.loop,x.end)):new Int8Array(0)})}
 for(const n of score.notes){
  const x=score.pcm.get(n.key),stop=x.loop>=0?Infinity:n.t+(x.end-n.from)/n.rate[0][1]
  notes.push({j:0,i:n.key,t:n.t*44100,z:Math.min(n.off,stop,score.end)*44100,ev:[[0,n.vol[0][1],n.rate[0][1]/rate]],src:n})
 }
 const kinds=kindsOfScore({insts,notes,rate},score.end),keys=new Map()
 for(const [i,kind] of kinds){
  if(!kind?.drum)continue
  const x=score.pcm.get(i),{info,drum}=kind,long=(x.end)/(rate*info.ratio),noisy=info.hi>=.08||info.cent>1200
  if(info.tones>5||x.loop<0&&long>1.2&&drum!=='crash'||info.n<3)continue // it has a melody, or it is a voice, an effect
  if(drum==='crash'&&info.lo>.2)continue
  if(drum===38&&info.lo>.55&&info.cent<950){keys.set(i,36);continue}
  if(drum===38&&!noisy)continue // a hit, a chord
  keys.set(i,drum)
 }
 return {keys,kinds}
}
// The drums as notes of General MIDI, and what stays a sample.
function splitDrums(score){
 const {keys,kinds}=sampleDrums(score),hits=[],rest=[],power=new Map()
 const loud=k=>{if(!power.has(k)){const x=score.pcm.get(k);let top=0;for(let i=0;i<x.end;i+=3)top=Math.max(top,Math.abs(x.data[i]));power.set(k,top)}return power.get(k)}
 for(const n of score.notes){
  const x=score.pcm.get(n.key),p=loud(n.key),r=n.rate[0][1],long=Math.min(n.off-n.t,x.loop>=0?9:(x.end-n.from)/r)
  let k=keys.get(n.key);if(k===undefined){rest.push(n);continue}
  if(k==='hat')k=long>.3?46:42;else if(k==='crash')k=long<.12?42:49
  else if(k==='tom'){const s=12*Math.log2(r/22050/kinds.get(n.key).info.ratio);k=s>2?48:s<-2?41:45}
  if(n.vol[0][1]>0)hits.push({t:n.t,k,v:n.vol[0][1]*p})
 }
 const top=hits.reduce((m,h)=>Math.max(m,h.v),1e-6);for(const h of hits)h.v=10**(-Math.min(18,20*Math.log10(top/Math.max(1e-6,h.v)))*.5/26)
 return {hits,rest}
}
// The song as notes of samples: {end, loop, notes: [{t, off, key, base, vol: [[t, v]], tone: [[t, n]]}], pcm: Map}. In seconds. Null when it has none.
function sampleScore(r){
 const live=new Map(),notes=[],other=[],pcm=new Map()
 for(const e of r.midi.events){
  const t=e.t/44100,id=e.c+'/'+(e.sub??''),was=live.get(id)
  if(e.k==='on'||e.k==='swap'){
   if(was){was.off=Math.min(was.off,t);live.delete(id)}
   const b=e.tb;if(!b||b.type!=='pcm'){if(e.k==='on')other.push(t);continue}if(e.mute)continue
   const data=RGVGM.pcmData(b.pcmId);if(!data||data.length<4)continue
   if(!pcm.has(b.pcmId))pcm.set(b.pcmId,{data,loop:b.loop>=0&&b.loop<b.len-1?b.loop:-1,end:Math.min(b.len||data.length,data.length)})
   // The rate it plays at: recorded rate, moved by the distance to its own note. Drums have only the distance (dn).
   const drum=b.base==null||e.noise,rate=n=>b.rate*2**((drum?n:n-b.base)/12)
   const x={t,off:Infinity,key:b.pcmId,from:e.ofs||0,drum:!!drum,rate:[[t,rate(drum?e.dn||0:e.n)]],vol:[[t,e.v]],of:rate,isDrum:drum};notes.push(x);live.set(id,x)
  }else if(!was)continue
  else if(e.k==='off'){was.off=t;live.delete(id)}
  else if(e.k==='vol')was.vol.push([t,e.v])
  else if(e.k==='pitch')was.rate.push([t,was.of(was.isDrum?(e.dn??0):e.n)])
 }
 if(!notes.length)return null
 const end=r.totalSamples?r.totalSamples/44100:r.seconds,loop=r.loopSamples>0?end-r.loopSamples/44100:-1
 return {end,loop,notes,other,pcm}
}
// Band-limited reading of a sample at any step, with its loop.
function sampleRead(x,step,n,from=0){
 const d=x.data,L=x.loop,E=x.end,w=8,c=Math.min(1,1/step)*.88,o=new Float32Array(n),W=Math.ceil(w/c)
 const at=i=>i<0?0:i<E?d[i]:L<0?0:d[L+(i-L)%(E-L)]
 for(let i=0;i<n;i++){const p=from+i*step,a=Math.floor(p);let s=0,k=0;for(let j=a-W+1;j<=a+W;j++){const u=(p-j)*c,h=Math.abs(u)<w?(u?Math.sin(Math.PI*u)/(Math.PI*u):1)*(.5+.5*Math.cos(Math.PI*u/w)):0;s+=at(j)*h;k+=h}o[i]=k?s/k:0}
 return o
}
// Score, and the frames of a YM2413 arrangement to play beside it -> song for buildMaster: {samples, end, loop, place(first bank)}.
// The mixer never looks for the end of a sample: every jump is written here, so this follows each voice step by step.
function samplesSN7(score,{fm=null,voices=4,level=1}={}){
 const {slot,n:OUT,fm:PAIRS}=SMP_MIX[voices],TURN=slot*OUT,RATE=SMP_CPU/slot
 const {notes,pcm}=score,CPU=SMP_CPU,end=score.end*CPU,loop=score.loop>=0?Math.min(score.end-.05,score.loop)*CPU:-1
 const last=(l,t)=>{let v=l[0][1];for(const [a,b] of l)if(a<=t+.002)v=b;else break;return v}
 const use=new Map();for(const n of notes){if(!use.has(n.key))use.set(n.key,[]);use.get(n.key).push(n)}
 const waves=new Map()
 for(const [key,list] of use){
  const x=pcm.get(key),r=list.flatMap(n=>n.rate.map(q=>q[1])).sort((a,b)=>a-b),mid=r[Math.floor(r.length*.75)]/RATE,top=r.at(-1)/RATE
  // One copy, at the speed that most of its notes ask for: a step of about 1 costs least and sounds cleanest.
  let f=Math.max(.25,mid),len=x.end
  if(x.loop<0){let far=0;for(const n of list)far=Math.max(far,n.from+(Math.min(n.off,score.end)-n.t+.02)*Math.max(...n.rate.map(q=>q[1])));len=Math.min(len,Math.ceil(far)+8)}
  let ls=0,ll=0,turn=0
  if(x.loop>=0){const n=x.end-x.loop;ll=Math.max(2,Math.round(n/f));f=n/ll;ls=Math.ceil(x.loop/f);turn=ll*Math.ceil(2400/ll)}
  const over=Math.ceil(top/f*OUT*12)+8,size=ll?ls+turn+over:Math.ceil(len/f)+over,wave=sampleRead(x,f,size)
  let peak=0;for(const v of wave)peak=Math.max(peak,Math.abs(v));if(peak<.004)continue
  const by=new Uint8Array(size);for(let i=0;i<size;i++)by[i]=Math.max(1,Math.min(255,Math.round(128+wave[i]*127/peak)))
  const pieces=[],one=15000;for(let a=0;;a+=one-over){pieces.push({at:a,data:by.slice(a,a+one)});if(a+one>=size)break}
  waves.set(key,{f,peak,ls,turn,size,pieces,over})
 }
 let top=0;for(const n of notes){const w=waves.get(n.key);if(w)for(const q of n.vol)top=Math.max(top,q[1]*w.peak)}
 const sorted=notes.filter(n=>waves.has(n.key)&&n.t*CPU<end).sort((a,b)=>a.t-b.t)
 // Everything that happens, in cycles.
 const marks=[];for(const n of sorted){marks.push([n.t*CPU,0,n]);if(n.off<score.end)marks.push([n.off*CPU,1,n]);for(const q of n.vol.slice(1))marks.push([q[0]*CPU,2,n]);for(const q of n.rate.slice(1))marks.push([q[0]*CPU,2,n])}
 if(fm)for(let i=0;i<fm.frames.length;i++)for(const x of fm.frames[i]?.order||[])if(x.kind==='fm')marks.push([Math.max(0,(i-(fm.shift||0))*CPU/60),3,x.bytes])
 marks.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const cut=new Map(),LEV=10
 const turns=Math.max(2,Math.round(end/TURN)),loopTurn=loop>=0?Math.max(0,Math.min(turns-2,Math.round(loop/TURN))):-1
 function pass(gain,out){
  let q=0,lost=0,pending=[],rhythm=false;const V=Array.from({length:voices},()=>({n:null,step:0,vol:0,pos:0,p:null,todo:0})),sums=[]
  const dB=(n,t)=>{const l=last(n.vol,t)*waves.get(n.key).peak/top;return l<=.002?0:Math.max(1,15+LEV*Math.log10(l*gain)-(cut.get(n)||0))}
  const page=(n,t)=>Math.max(0,Math.min(15,Math.round(dB(n,t))))
  const step=(n,t)=>Math.max(1,Math.min(0xfff,Math.round(last(n.rate,t)/RATE/waves.get(n.key).f*256)))
  let from=0;const close=f=>{if(f>from)sums.push([from,f-from,V.map(v=>v.on?[...v.play,v.was,v.step,v.vol]:null)]);from=f;for(const v of V)v.was=v.pos}
  for(let f=0;f<turns;f++){
   const c=f*TURN,t=c/CPU
   if(f===loopTurn){out?.push({mark:true,f});for(const v of V)v.todo=v.n?3:4}
   for(;q<marks.length&&marks[q][0]<=c+TURN/2;q++){
    const [,kind,n]=marks[q]
    if(kind===3){for(let i=0;i<n.length;i+=2)pending.push([n[i],n[i+1]]);continue}
    const now=marks[q][0]/CPU,k=V.findIndex(v=>v.n===n)
    if(kind===1){if(k>=0){V[k].n=null;V[k].todo=4}continue}
    if(kind===2){if(k>=0)V[k].todo|=8;continue}
    // A free voice, or the weakest one: what has sounded for long gives way first.
    const mine=dB(n,now);if(last(n.vol,now)*waves.get(n.key).peak/top*gain<.02){lost++;continue}
    const force=v=>v.n?dB(v.n,now)+(now-v.n.t<.06?4:now-v.n.t<.25?0:-5):-99
    const twin=V.findIndex(v=>v.n&&v.n.key===n.key&&now-v.n.t<.004);if(twin>=0&&dB(V[twin].n,now)>=mine){lost++;continue}
    const i=twin>=0?twin:V.map((v,i)=>[force(v),i]).sort((a,b)=>a[0]-b[0])[0][1],v=V[i];if(v.n&&force(v)>mine+2){lost++;continue}
    v.n=n;v.todo=3;v.want=n.from/waves.get(n.key).f;v.p=null
   }
   // One command for each turn: a voice about to run out, a new note (its step, then its place), silence, the YM2413, the rest.
   let op=null
   const left=v=>v.on&&v.p?((v.p.at+v.p.data.length)*256-v.pos)/(OUT*Math.max(1,v.step)):1e9
   const jump=v=>{const w=waves.get(v.n.key);let to=v.pos;if(w.turn)while(to>=(w.ls+w.turn)*256)to-=w.turn*256;const p=w.pieces.findLast(p=>to>=p.at*256&&to<(p.at+p.data.length-w.over*.5)*256)||null;return p&&(p!==v.p||to!==v.pos)?{p,to}:null}
   const place=(v,i,p,to)=>{v.pos=v.was=to&~255|v.pos&255;v.p=p;v.play=[v.n,p];v.vol=page(v.n,t);v.on=true;v.todo&=~9;op={k:3+3*i,at:[p,(to>>8)-p.at],vol:v.vol}}
   for(const u of [voices+2,1e9]){ // first the ones that cannot wait
    for(let i=0;i<voices&&!op;i++){const v=V[i];if(!v.on||!v.n||v.todo&1)continue
     const l=left(v),w=waves.get(v.n.key);if(l<=Math.min(u,voices+3)||w.turn&&u===1e9&&v.pos>=(w.ls+w.turn)*256&&l<8){const j=jump(v);if(j){close(f);place(v,i,j.p,j.to)}else if(l<=2){close(f);v.n=null;v.on=false;v.step=0;op={k:4+3*i,step:0};v.todo=4}}}
    if(op)break
    // Without a place the old wave goes on under the new note: silence and place count more than the YM2413, which waits its turn.
    const old=V.map((v,i)=>[v,i]).filter(([v])=>v.todo);let best=null
    for(const [v,i] of old){const r=v.todo&3?0:v.todo&4?1:3;if(!best||r<best[0])best=[r,v,i]}
    if(best&&(best[0]<2||!pending.length||f&1)){
     const [,v,i]=best
     if(v.todo&2){const s=step(v.n,t);v.todo&=~2;if(s!==v.step||f===loopTurn||loopTurn>=0&&f-loopTurn<40&&f>=loopTurn){close(f);if(v.on&&v.todo&1)v.old=true;v.step=s;op={k:4+3*i,step:s};if(!(v.todo&1)&&v.on===false)v.todo=0;break}}
     if(v.todo&1){close(f);const w=waves.get(v.n.key);if(v.want===undefined)v.want=v.pos/256;let to=Math.floor(v.want)*256;const p=w.pieces.findLast(p=>to>=p.at*256&&to<(p.at+p.data.length-w.over*.5)*256)||w.pieces[0];place(v,i,p,Math.max(p.at*256,to));v.want=undefined;break}
     if(v.todo&4){close(f);v.on=false;v.vol=0;v.todo=0;op={k:5+3*i,vol:0};break}
     if(v.todo&8){v.todo=0;if(v.n){const l=page(v.n,t),s=step(v.n,t);if(l!==v.vol){close(f);v.vol=l;op={k:5+3*i,vol:l};if(s!==v.step)v.todo=8;break}if(s!==v.step){close(f);v.step=s;op={k:4+3*i,step:s};break}}}
    }
    if(pending.length){ // volumes and the drum register one by one: the player remembers them and applies the volume of the listener
     const kind=w=>w[0]===14||w[0]===0?0:w[0]>=0x30&&w[0]<=0x38?w[0]>0x35&&rhythm?2:1:-1,j=kind(pending[0])
     if(j>=0){const w=pending.shift();if(w[0]===14)rhythm=!!(w[1]&32);op={k:3+3*voices+j,fm:[w]}}
     else{const w=[pending.shift()];if(PAIRS>1&&pending.length&&kind(pending[0])<0)w.push(pending.shift());op={k:w.length,fm:w}}
    }
    break
   }
   if(op){op.f=f;out?.push(op)}
   for(const v of V)v.pos+=OUT*Math.max(0,v.step)
  }
  close(turns);return {sums,lost}
 }
 // The loudest moment must fit in 8 bits: a sum that goes over turns inside out. Rare peaks take their own notes down.
 const G=Array.from({length:16},(_,v)=>v?10**((v-15)*2/20):0)
 // The sum as the mixer makes it: each voice comes one output after the one before.
 const mix=sums=>{const o=new Int16Array(turns*OUT+voices);for(const [f,n,vs] of sums)vs.forEach((v,k)=>{if(!v||!(v[4]>0))return;const [,p,pos,st,vol]=v,d=p.data,g=tables[vol];let x=pos-p.at*256;for(let i=f*OUT+k,e=i+n*OUT;i<e;i++,x+=st)o[i]+=g[d[x>>8]??128]});return o}
 const tables=G.map(g=>Int16Array.from({length:256},(_,a)=>Math.round((a-128)*g)))
 const peaks=sums=>{const m=mix(sums);return sums.map(([f,n])=>{let t=0;for(let i=f*OUT,e=i+n*OUT;i<e;i++)t=Math.max(t,m[i]<0?-m[i]-1:m[i]);return t})}
 let gain=1,r=pass(gain),p=peaks(r.sums);{const s=p.filter(x=>x>2).sort((a,b)=>a-b);gain=Math.min(1,122/(s[Math.floor(s.length*.93)]||1))*level}
 let cuts=0;for(let k=0;k<60;k++){
  r=pass(gain);p=peaks(r.sums);let bad=0
  p.forEach((m,i)=>{if(m<=127)return;bad++;const vs=[...r.sums[i][2],...(i?r.sums[i-1][2]:[])].filter(Boolean).sort((a,b)=>b[4]-a[4]);for(const v of vs.slice(0,k>12?5:2)){if(!cut.has(v[0])||cut.get(v[0])<=k*.5+1)cut.set(v[0],(cut.get(v[0])||0)+(m>170?1:.5))}})
  cuts=cut.size;if(!bad)break;if(k>30)gain*=.93
 }
 const seq=[];r=pass(gain,seq)
 const info={notes:sorted.length,lost:r.lost,gain:+(20*Math.log10(gain)).toFixed(1),cut:cuts,over:peaks(r.sums).filter(m=>m>127).length,peak:Math.max(...p),bytes:[...waves.values()].reduce((a,w)=>a+w.pieces.reduce((x,p)=>x+p.data.length,0),0)}
 // What the console should sound like: signed 8 bits at .rate.
 const wave=()=>Int8Array.from(mix(pass(gain).sums))
 const place=bank=>{
  const banks=[],where=new Map(),all=[...waves.values()].flatMap(w=>w.pieces).sort((a,b)=>b.data.length-a.data.length)
  for(const p of all){let i=banks.findIndex(b=>b.n+p.data.length<=SMP_BANK);if(i<0){i=banks.length;banks.push({n:0,data:new Uint8Array(SMP_BANK).fill(128)})}const b=banks[i];b.data.set(p.data,b.n);where.set(p,[bank+i,0x8000+b.n]);b.n+=p.data.length}
  const first=banks.length,song=[[]];let lp=[0,0],now=0
  const NEXT=2*(6+3*voices),END=NEXT+2;let count=-1 // where the last count is
  // The jump to the next bank takes a turn: it comes out of a wait, so near the end of the bank the first wait takes it.
  const room=n=>{const s=song.at(-1),left=SMP_BANK-s.length-n-2;if(left<0||left<600&&count>=0&&s[count]>1){if(count>=0&&s[count]>1)s[count]--;s.push(NEXT);song.push([]);count=-1}}
  // Each command says how many turns pass until the next one. The first is read in the first turn.
  const list=seq.filter(o=>!o.mark),mark=seq.find(o=>o.mark),wait=n=>{while(n>0){const k=Math.min(255,n);room(2);count=song.at(-1).length+1;song.at(-1).push(0,k);n-=k}}
  let started=false
  const emit=(o,next)=>{
   let gap=Math.max(1,next-o.f),k=Math.min(255,gap);const b=[2*o.k,k]
   if(o.fm)b.push(...o.fm.flat())
   if(o.at){const [bk,a]=where.get(o.at[0]),p=a+o.at[1];b.push(bk,p&255,p>>8,0x20+o.vol)}else if(o.vol!==undefined)b.push(0x20+o.vol)
   if(o.step!==undefined)b.push(o.step&255,o.step>>8)
   room(b.length);if(o.first)lp=[bank+first+song.length-1,0x8000+song.at(-1).length];count=song.at(-1).length+1;song.at(-1).push(...b);wait(gap-k)
  }
  // A stop at the first turn and another at the loop, so that both are the start of a command.
  if(!list.length||list[0].f>0)list.unshift({k:0,f:0})
  if(mark){let i=list.findIndex(o=>o.f>=mark.f);if(i<0)i=list.length;if(list[i]?.f!==mark.f)list.splice(i,0,{k:0,f:mark.f});list[i]={...list[i],first:true}}
  list.forEach((o,i)=>emit(o,i+1<list.length?list[i+1].f:turns))
  song.at(-1).push(END);info.score=song.reduce((a,s)=>a+s.length,0)
  return {banks:[...banks.map(b=>b.data),...song],start:[bank+first,0x8000],loop:lp}
 }
 return {samples:true,fm:!!fm,down:fm?SMP_FM.down:0,drums:SMP_FM.drums,psg:true,end:Math.round(score.end*60),loop:score.loop>=0?1:-1,frames:[],place,wave,rate:RATE,voices,info}
}
if(typeof module!=='undefined')module.exports={sampleScore,samplesSN7}

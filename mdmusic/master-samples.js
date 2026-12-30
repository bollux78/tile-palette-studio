// Samples on the SN76489 of the Master System: trackers and chips that play samples become notes again, never one long recording.
// MDMusic, GPL-3.0-or-later. The notes and samples come from RGVGM, of Chiptune Studio by Luc Niemann (GPL-3.0-or-later,
// https://github.com/LucNiemann/registro-gamer). The converter of the player (tool/sms) follows SnoozeTracker, by Erik Thomasson Forsberg.
const SMP_CPU=3579545,SMP_BANK=16384
// The mixers of the player (tool/sms/mixer.py), by number of voices: cycles from one output to the next, outputs in a turn,
// writes of the YM2413 in a command. Every path takes the same time: 7.5 kHz with four voices, 8.6 kHz with three.
const SMP_MIX={4:{slot:480,n:5,fm:2},3:{slot:416,n:4,fm:1}}
// The reader is large: only when a song needs it.
let sampleReader=null
const RG_SCRIPTS=['rg-formats.js?v=1','rg-timbres.js?v=1']
const loadSampleReader=()=>sampleReader??=typeof RGVGM!=='undefined'?Promise.resolve():(async()=>{for(const f of RG_SCRIPTS)for(let k=0;;k++)try{await new Promise((ok,no)=>{const s=document.createElement('script');s.src=f+(k?'&t='+k:'');s.onload=ok;s.onerror=()=>no(Object.assign(Error('sem leitor de amostras'),{final:true}));document.head.append(s)});break}catch(e){if(k>4)throw e;await new Promise(r=>setTimeout(r,400*2**k))}})().catch(e=>{sampleReader=null;throw e})
// Unreal keeps its music in a package (.umx): the module is inside, whole.
function moduleInside(b){
 const at=(p,s)=>{for(let i=0;i<s.length;i++)if(b[p+i]!==s.charCodeAt(i))return false;return true}
 if(!(b[0]===0xc1&&b[1]===0x83&&b[2]===0x2a&&b[3]===0x9e))return b
 for(let p=4;p<Math.min(b.length-1084,65536);p++)if(at(p,'IMPM')||at(p,'Extended Module: ')||at(p+44,'SCRM')&&b[p+28]===26||at(p+1080,'M.K.'))return b.slice(p)
 throw Error('UMX sem música dentro')
}
// XM, S3M, IT and MOD of other sizes. bytes: the song for the Mega Drive (module-md.js). raw: the file, for the Master System.
async function moduleTrack(name,file){
 const bytes=moduleInside(file);await loadSampleReader()
 let r;try{r=RGVGM.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{events:true,pcm:true,name})}catch(e){throw Error('módulo ilegível: '+e.message)}
 const s=sampleScore(r);if(!s)throw Error('módulo sem notas');s.module=true
 const id=String.fromCharCode(...bytes.slice(0,4)),kind=id==='IMPM'?'IT':id==='Exte'?'XM':String.fromCharCode(...bytes.slice(44,48))==='SCRM'?'S3M':'MOD'
 return scoreTrack(name,bytes,s,(/umx$/i.test(name)?kind+' · ':'')+r.midi.chans.length+' CH')
}
// A song of samples as a track of the playlist: on the Mega Drive the FM, then the PSG, and samples for the rest.
function scoreTrack(name,raw,s,chip,more={}){
 const mega=moduleMega(s,true)
 return {...more,name,bytes:mega.bytes,mega:mega.info,kind:7,rate:0,chip,alts:[],raw,smp:s,duration:{ms:Math.round(s.end*1000),loop:s.loop>=0}}
}
// Songs of samples, and the ones with samples beside FM.
const hasSamples=t=>!!t.raw&&typeof RGVGM!=='undefined'
// Volume of the YM2413 beside the samples, 3 dB a step from 15: 12, and 13 for its drums. By ear, against Silpheed (28/12).
// The listener can change it in the ROM.
const SMP_FM={down:3,drums:1}
// {psg, fm}, or null when there is nothing for the converter: then the song goes the way of the others.
// own: the notes of the FM part of the song, as notesOfSong gives them, or null.
async function sampleVersions(t,own,wantFM){
 const b=t.raw,score=t.smp??=sampleScore(RGVGM.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),{events:true,pcm:true,name:t.name.replace(/umx$/i,'')})) // kept: a second ROM does not read the file again
 if(!score||!score.notes.length)return null
 const full=()=>samplesSN7(score)
 // Without the YM2413: the same notes in the three tones and the noise of the SN76489. A version all of samples would be little
 // more than a recording, and the largest thing in the ROM (choice of the user, 28/12).
 const plain=(split,end,loop,hits)=>{
  if(score.sn7)return full() // made for the four channels of this chip: there is nothing to arrange
  const part={...split.full,notes:split.full.notes.filter(n=>split.kinds.get(n.i)?.root!==undefined&&!split.drum(n.src))},notes=part.notes.length?sharedNotes(part,split.kinds,end,split.full):[]
  const made=notes.length?arrangeSN7({notes:[...notes,...hits],end,loop,raw:true,marked:true,noise:null}):null
  // Long sounds, too low for the SN76489 or with no note of their own, would leave silence: then the samples play them, on a console
  // without the YM2413 too.
  if(score.module){
   const on=new Uint8Array(end);for(const n of score.notes){const x=score.pcm.get(n.key);if(n.vol[0][1]>.1)on.fill(1,Math.floor(n.t*60),Math.ceil(Math.min(n.off,n.t+(x.loop>=0?1e9:x.end/n.rate[0][1]))*60))}
   const att=[15,15,15,15];let a=0,b=0;for(let f=0;f<end;f++){for(const o of made?.frames[f]?.order||[])if(o.kind==='psg')for(const v of o.bytes)if((v&0x90)===0x90)att[v>>5&3]=v&15;if(on[f]){a++;if(Math.min(...att)>12)b++}}
   if(b>a*.1)return full()
  }
  return made
 }
 if(!wantFM)return {psg:own?null:full(),fm:null}
 const split=splitDrums(score);let {rest,hits}=split
 // A few hits in a whole song are not worth three of the nine voices of the YM2413: they stay samples.
 const calm=score.module&&score.notes.length<score.end*4 // long sounds, few notes: what the ear follows is their color
 if(score.module&&hits.length<score.end*.1){hits=[];rest=score.notes}
 if(!rest.length)return own?null:{psg:full(),fm:null}
 let part=null,shift=0
 if(own){
  part=arrangeOPLL({...own,fmToms:true},t.voices) // the SN76489 is busy with the samples
  // The arrangement counts its time from its own first step: the notes that both have say how far apart they are.
  const on=new Float64Array(Math.ceil(score.end*60)+200);for(const e of score.other)if(e*60<on.length-1)on[Math.round(e*60)]++
  const hit=[],was=new Uint8Array(16);part.frames.forEach((f,i)=>{for(const x of f?.order||[])if(x.kind==='fm')for(let k=0;k<x.bytes.length;k+=2)if((x.bytes[k]&0xf0)===0x20){const c=x.bytes[k]&15,d=x.bytes[k+1]&16;if(d&&!was[c])hit.push(i);was[c]=d}})
  let best=-1;for(let s=-30;s<=30;s++){let n=0;for(const i of hit){const p=i-s;if(p>0)n+=on[p]+.5*(on[p-1]+(on[p+1]||0))}if(n>best){best=n;shift=s}}
 }
 const end=own?own.end:Math.max(60,Math.round(score.end*60)),loop=own?own.loop:score.loop>=0?Math.min(end-1,Math.round(score.loop*60)):-1
 const drums=hits.map(h=>({c:9,k:h.k,v:127,a:Math.round(h.t*60)+shift,p:0,V:[[0,h.v]],B:[[0,0]],s:0})).filter(h=>h.a>=0&&h.a<end).map(h=>({...h,z:h.a+2}))
 // With the YM2413 free, it takes the instruments that suit it when the samples do not fit.
 let shared=own?null:shareVoices(score,{...split,rest})
 if(shared&&calm&&shared.info.missing[0]-shared.info.missing[1]<8&&smpLean===0)shared=null // little to gain, and the samples sound closer
 else if(shared&&!shared.info.moved&&!drums.length)shared=shareVoices(score,{...split,rest},.35) // or nothing would be left for the YM2413
 const extra=shared?.info.moved?sharedNotes(shared.fm,split.kinds,end,split.full):[]
 if(extra.length)rest=shared.keep
 if(drums.length||extra.length)part=arrangeOPLL({...(own||{raw:true,marked:true}),fmToms:true,notes:[...(own?.notes||extra),...drums],end,loop},t.voices)
 if(extra.length&&shared.soft){let rhythm=false;for(const f of part.frames)for(const o of f?.order||[])if(o.kind==='fm')for(let i=0;i<o.bytes.length;i+=2){const r=o.bytes[i],v=o.bytes[i+1];if(r===14)rhythm=!!(v&32);if(r>=0x30&&r<(rhythm?0x36:0x39))o.bytes[i+1]=v&0xf0|Math.min(15,(v&15)+shared.soft)}}
 if(!part)return {psg:full(),fm:null}
 if(!rest.length)return {psg:plain(split,end,loop,drums),fm:part} // everything went to the YM2413
 // Three voices have a better sound than four: enough when hardly a note is lost.
 const tones={...score,notes:rest,all:score.notes,made:score.made||=new Map()},v3=samplesSN7(tones,{voices:3}),v4=v3.info.lost>rest.length*.02?samplesSN7(tones):null,best=v4&&(calm||v4.info.lost<v3.info.lost-rest.length*.06)?v4:v3
 const fm=samplesSN7(tones,{voices:best.voices,fm:{...part,shift}})
 Object.assign(fm.info,{voices:best.voices,drums:drums.length,shared:shared&&{...shared.info,notes:extra.length,soft:shared.soft,lost:part.info.lost}})
 return {psg:own?null:plain(split,end,loop,drums),fm}
}
// Which samples are pieces of a drum kit: those go to the drums of the YM2413. The same judge as for the RF5C164 (master-any.js).
function sampleDrums(score){
 const rate=22050,insts=new Map(),notes=[]
 for(const [k,x] of score.pcm){const w=a=>Int8Array.from(a,v=>Math.max(-127,Math.min(127,Math.round(v*127))));if(x.loop<0){insts.set(k,{wave:w(x.data.subarray(0,x.end)),loop:new Int8Array(0)});continue}
  // The one period of a chip sound is too short to be judged: written out several times.
  const n=x.end-x.loop,m=Math.max(1,Math.ceil(256/n)),turn=new Float32Array(n*m),head=x.loop<2048?Math.ceil((2048-x.loop)/(n*m)):0;for(let i=0;i<m;i++)turn.set(x.data.subarray(x.loop,x.end),i*n)
  const all=new Float32Array(x.loop+head*n*m);all.set(x.data.subarray(0,x.loop));for(let i=0;i<head;i++)all.set(turn,x.loop+i*n*m)
  insts.set(k,{wave:w(all),loop:w(turn),turn:n})
 }
 for(const n of score.notes){
  const x=score.pcm.get(n.key),stop=x.loop>=0?Infinity:n.t+(x.end-n.from)/n.rate[0][1]
  // Every change of volume and of pitch, in samples of 44100 Hz from the start of the note.
  const ev=[],v=n.vol,r=n.rate;let a=0,b=0;for(const t of [...new Set([...v,...r].map(q=>q[0]))].sort((x,y)=>x-y)){while(a+1<v.length&&v[a+1][0]<=t)a++;while(b+1<r.length&&r[b+1][0]<=t)b++;ev.push([Math.max(0,(t-n.t)*44100),v[a][1],r[b][1]/rate])}
  notes.push({j:n.j,i:n.key,t:n.t*44100,z:Math.min(n.off,stop,score.end)*44100,ev,src:n})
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
 return {keys,kinds,score:{insts,notes,rate}}
}
// The drums as notes of General MIDI, and what stays a sample.
function splitDrums(score){
 const {keys,kinds,score:full}=sampleDrums(score),hits=[],rest=[],power=new Map()
 const loud=k=>{if(!power.has(k)){const x=score.pcm.get(k);let top=0;for(let i=0;i<x.end;i+=3)top=Math.max(top,Math.abs(x.data[i]));power.set(k,top)}return power.get(k)}
 for(const n of score.notes){
  const x=score.pcm.get(n.key),p=loud(n.key),r=n.rate[0][1],long=Math.min(n.off-n.t,x.loop>=0?9:(x.end-n.from)/r)
  let k=keys.get(n.key);if(k===undefined){rest.push(n);continue}
  if(k==='hat')k=long>.3?46:42;else if(k==='crash')k=long<.12?42:49
  else if(k==='tom'){const s=12*Math.log2(r/22050/kinds.get(n.key).info.ratio);k=s>2?48:s<-2?41:45}
  if(n.vol[0][1]>0)hits.push({t:n.t,k,v:n.vol[0][1]*p})
 }
 const top=hits.reduce((m,h)=>Math.max(m,h.v),1e-6);for(const h of hits)h.v=10**(-Math.min(18,20*Math.log10(top/Math.max(1e-6,h.v)))*.5/26)
 // Modules: the pitch of each instrument to a few cents, and how much of it is a note at all (module-fm.js listens for both).
 if(score.module&&!score.pitched){
  score.pitched=new Map();for(const [k,x] of kinds){
   if(x?.root===undefined||keys.has(k))continue
   const l=full.notes.filter(n=>n.i===k),mid=a=>a.sort((p,q)=>p-q)[a.length>>1],c=440*2**((x.root-69)/12)/full.rate,h=l.length?mfListen(score.pcm.get(k),c,mid(l.map(n=>n.src.rate[0][1])),mid(l.map(n=>(n.z-n.t)/44100))):null
   if(h)score.pitched.set(k,{clean:h.clean,alive:h.alive,pure:h.pure,by:12*Math.log2(h.cycles/c)})
  }
 }
 if(score.pitched)for(const [k,q] of score.pitched){const x=kinds.get(k);x.clean=q.clean;x.alive=q.alive;x.pure=q.pure;if(q.clean>=.72&&Math.abs(q.by)<=.5&&!x.sure){x.root+=q.by;x.sure=true}}
 return {hits,rest,kinds,full,drum:n=>keys.has(n.key)}
}
// A song only of samples leaves six voices of the YM2413 free, and often has more voices than the mixer. Which parts
// (an instrument in a channel) go there: each one costs what it loses with an FM instrument, and saves the notes that would not fit beside the others.
// Everything is weighed by how loud it is at each moment (30 times a second).
// lean: how much an instrument that FM imitates well is wanted there even when there is room for it among the samples.
let smpLean=0 // 0: the YM2413 takes only what does not fit. .35: melody, bass and chords go there (choice of the page)
function shareVoices(score,{rest,kinds,full},lean=smpLean,room=4,fmRoom=5){
 const HZ=30,N=Math.ceil(score.end*HZ)+1,at=Array.from({length:N},()=>[]),unit=n=>n.key+'/'+n.j,keys=[...new Set(rest.map(unit))],id=new Map(keys.map((k,i)=>[k,i])),total=new Float64Array(keys.length)
 const env=new Map([...new Set(rest.map(n=>n.key))].map(k=>{const x=score.pcm.get(k),B=512,e=new Float32Array(Math.ceil(x.end/B));for(let i=0;i<e.length;i++){let s=0,n=0;for(let j=i*B;j<Math.min(x.end,i*B+B);j++,n++)s+=x.data[j]**2;e[i]=Math.sqrt(s/n)}return [k,e]}))
 for(const n of rest){
  const x=score.pcm.get(n.key),e=env.get(n.key),i=id.get(unit(n));let pos=n.from,v=0,r=0
  for(let f=Math.round(n.t*HZ);f<Math.min(N,n.off*HZ);f++){
   const t=f/HZ;while(v+1<n.vol.length&&n.vol[v+1][0]<=t)v++;while(r+1<n.rate.length&&n.rate[r+1][0]<=t)r++
   if(pos>=x.end){if(x.loop<0)break;pos=x.loop+(pos-x.loop)%(x.end-x.loop)}
   const w=n.vol[v][1]*e[pos/512|0];if(w>0){at[f].push([w,i]);total[i]+=w}pos+=n.rate[r][1]/HZ
  }
 }
 // Below 30 dB under the loudest of its moment a voice is not missed.
 const slices=at.filter(l=>l.length>1).map(l=>{l.sort((a,b)=>b[0]-a[0]);return l.filter(x=>x[0]>l[0][0]*.03)}),all=total.reduce((a,b)=>a+b,0)||1
 // The long low sounds of a module live by their upper harmonics, which no instrument of the YM2413 has: better to keep them.
 const low=i=>{const l=rest.filter(n=>id.get(unit(n))===i),d=kinds.get(l[0].key),mid=a=>a.sort((x,y)=>x-y)[a.length>>1],k=mid(l.map(n=>d.root+12*Math.log2(n.rate[0][1]/full.rate))),long=mid(l.map(n=>Math.min(n.off,score.end)-n.t));return k<46&&long>1.2||long>=2.5&&(d.alive>=3||d.pure<.72)?.5:0} // or a sound that moves while it is held
 const loss=keys.map((k,i)=>{const d=kinds.get(k.slice(0,k.lastIndexOf('/')));return d?.root===undefined||d.clean<.6?Infinity:total[i]*(.08+Math.min(.45,(d.patch?.far??200)/400)+(d.steady?0:.4)+(score.module?low(i):0)-lean)})
 const moved=new Uint8Array(keys.length),price=()=>{let out=0;for(const l of slices){let a=0,b=0;for(const [w,i] of l)if(moved[i]){if(b++>=fmRoom)out+=w}else if(a++>=room)out+=w}return out+loss.reduce((s,x,i)=>s+(moved[i]?x:0),0)}
 const start=price();let now=start
 for(;;){let best=null;keys.forEach((k,i)=>{if(loss[i]===Infinity)return;moved[i]^=1;const p=price();moved[i]^=1;if(!best||p<best[0])best=[p,i]});if(!best||best[0]>=now-all*.002)break;moved[best[1]]^=1;now=best[0]}
 const fm=new Set(keys.filter((k,i)=>moved[i])),loud=(on,f)=>f.length?f[f.length>>1]:0,top=q=>{const o=[];for(const l of at){let m=0;for(const [w,i] of l)if(!!moved[i]===q)m=Math.max(m,w);if(m)o.push(m)}return o.sort((a,b)=>a-b)}
 const a=loud(1,top(true)),b=loud(0,top(false))
 return {keep:rest.filter(n=>!fm.has(unit(n))),fm:{...full,notes:full.notes.filter(n=>fm.has(unit(n.src))&&kinds.get(n.i)?.root!==undefined)},soft:a&&b?Math.max(0,Math.min(4,Math.round(20*Math.log10(b/a)/3))):0,info:{parts:keys.length,moved:fm.size,missing:[start,now].map(x=>Math.round(100*x/all))}}
}
// Modules are often tuned away from A = 440 Hz, all of their instruments together, and the samples keep that tuning. The
// YM2413 has to play in it too. A loop holds whole periods, so it says the pitch exactly; the other instruments are brought
// to the tuning that the exact ones, or most of them, have.
function tuneKinds({insts,notes,rate},judged){
 const kinds=new Map([...judged].map(([k,x])=>[k,x&&{...x}])),exact=new Set(),by=new Map(),sum=[0,0]
 for(const n of notes){if(!by.has(n.i))by.set(n.i,[]);by.get(n.i).push(n)}
 for(const [k,x] of kinds){
  if(x?.root===undefined||!by.has(k))continue
  if(x.sure){exact.add(k);continue}
  const L=insts.get(k).turn;if(!L)continue
  // Periods of the pitch found in one turn of the loop: less than one is an octave too low.
  let p=L*440*2**((x.root-69)/12)/rate;while(p<.75){p*=2;x.root+=12}
  const whole=Math.round(p);if(whole<=64&&Math.abs(12*Math.log2(p/whole))<.45){x.root+=12*Math.log2(whole/p);if(L/whole>8)exact.add(k)}
 }
 const add=(k,w)=>{for(const n of by.get(k)){const a=2*Math.PI*(kinds.get(k).root+12*Math.log2(n.ev[0][2]));sum[0]+=w*Math.cos(a);sum[1]+=w*Math.sin(a)}}
 for(const [k,x] of kinds)if(x?.root!==undefined&&by.has(k)&&x.steady)add(k,exact.has(k)?1:.15)
 if(!sum[0]&&!sum[1])return kinds
 const tuning=Math.atan2(sum[1],sum[0])/(2*Math.PI)
 for(const [k,x] of kinds){
  if(x?.root===undefined||!by.has(k)||exact.has(k))continue
  let a=0,b=0;for(const n of by.get(k)){const q=2*Math.PI*(x.root+12*Math.log2(n.ev[0][2])-tuning);a+=Math.cos(q);b+=Math.sin(q)}
  x.root-=Math.atan2(b,a)/(2*Math.PI)
 }
 return kinds
}
// Those notes for the arrangement of the YM2413.
function sharedNotes(part,judged,end,whole){
 const kinds=tuneKinds(whole,judged)
 let top=1e-9;for(const n of part.notes){const x=part.insts.get(n.i);let m=0;for(let i=0;i<Math.min(8192,x.wave.length);i+=4)m=Math.max(m,Math.abs(x.wave[i]));for(const e of n.ev)top=Math.max(top,e[1]*m)}
 const scale=75/.59/top // notesOfScore takes the levels of the RF5C164: the loudest becomes 0 dB
 // The parts whose pitch is certain say the key of the song, for the ones that leave a doubt.
 const sure=whole.notes.filter(n=>kinds.get(n.i)?.steady),copy=()=>new Map([...kinds].map(([k,x])=>[k,x&&{...x}])),scale12=sure.length?scaleOf(notesOfScore({...whole,notes:sure},end,null,copy()).notes.map(n=>({...n,c:0}))):null
 return notesOfScore({...part,notes:part.notes.map(n=>({...n,ev:n.ev.map(e=>[e[0],e[1]*scale,e[2]])}))},end,scale12,copy()).notes.map(n=>({...n,a:Math.max(0,n.a-3),z:Math.max(1,n.z-3),V:n.V.map(v=>[Math.max(0,v[0]-3),v[1]]),B:n.B.map(v=>[Math.max(0,v[0]-3),v[1]])}))
}
// The song as notes of samples: {end, loop, notes: [{t, off, key, base, vol: [[t, v]], tone: [[t, n]]}], pcm: Map}. In seconds. Null when it has none.
function sampleScore(r){
 const live=new Map(),lines=new Map(),notes=[],other=[],pcm=new Map()
 for(const e of r.midi.events){
  const t=e.t/44100,id=e.c+'/'+(e.sub??''),was=live.get(id)
  if(e.k==='on'||e.k==='swap'){
   if(was){was.off=Math.min(was.off,t);live.delete(id)}
   const b=e.tb;if(!b||b.type!=='pcm'){if(e.k==='on')other.push(t);continue}if(e.mute)continue
   const data=RGVGM.pcmData(b.pcmId);if(!data||data.length<4)continue
   if(!pcm.has(b.pcmId))pcm.set(b.pcmId,{data,loop:b.loop>=0&&b.loop<b.len-1?b.loop:-1,end:Math.min(b.len||data.length,data.length)})
   // The rate it plays at: recorded rate, moved by the distance to its own note. Drums have only the distance (dn).
   const drum=b.base==null||e.noise,rate=n=>b.rate*2**((drum?n:n-b.base)/12)
   if(!lines.has(id))lines.set(id,lines.size)
   const x={t,off:Infinity,j:lines.get(id),key:b.pcmId,from:e.ofs||0,drum:!!drum,rate:[[t,rate(drum?e.dn||0:e.n)]],vol:[[t,e.v]],of:rate,isDrum:drum};notes.push(x);live.set(id,x)
  }else if(!was)continue
  else if(e.k==='off'){was.off=t;live.delete(id)}
  else if(e.k==='vol')was.vol.push([t,e.v])
  else if(e.k==='pitch')was.rate.push([t,was.of(was.isDrum?(e.dn??0):e.n)])
 }
 if(!notes.length)return null
 for(const n of notes){delete n.of;delete n.isDrum} // only data stays: a score goes from worker to page
 const end=r.totalSamples?r.totalSamples/44100:r.seconds,loop=r.loopSamples>0?end-r.loopSamples/44100:-1
 return {end,loop,notes,other,pcm}
}
// Band-limited reading of a sample at any step, with its loop.
function sampleRead(x,step,n,from=0,heard=step){ // heard: the step at which it will be played, for the filter
 const d=x.data,L=x.loop,E=x.end,w=8,c=Math.min(1,1/heard)*.88,o=new Float32Array(n),W=Math.ceil(w/c)
 // The window of a sinc: the sine and the cosine of each point come from those of the first one, by the sum of the angles.
 const at=i=>i<0?0:i<E?d[i]:L<0?0:d[L+(i-L)%(E-L)],K=2*W,A=Math.PI*c,B=A/w,sa=new Float64Array(K),ca=new Float64Array(K),sb=new Float64Array(K),cb=new Float64Array(K)
 for(let j=0;j<K;j++){sa[j]=Math.sin(A*j);ca[j]=Math.cos(A*j);sb[j]=Math.sin(B*j);cb[j]=Math.cos(B*j)}
 for(let i=0;i<n;i++){
  const p=from+i*step,a=Math.floor(p)-W+1,u0=(p-a)*c,s1=Math.sin(Math.PI*u0),c1=Math.cos(Math.PI*u0),s2=Math.sin(Math.PI*u0/w),c2=Math.cos(Math.PI*u0/w),inside=a>=0&&a+K<=E;let s=0,k=0
  for(let j=0;j<K;j++){
   const u=u0-j*c;if(u>=w||u<=-w)continue
   const h=(u>1e-9||u<-1e-9?(s1*ca[j]-c1*sa[j])/(Math.PI*u):1)*(.5+.5*(c2*cb[j]+s2*sb[j]));s+=(inside?d[a+j]:at(a+j))*h;k+=h
  }
  o[i]=k?s/k:0
 }
 return o
}
// The mixer reads the nearest point of a copy, and that is by far its loudest noise (10 to 15 dB under the music; its 8 bits are 32 to 40 dB
// under). Points twice as close take 6 dB off it and twice the ROM. So: how many times finer the one copy of each sample is. The
// samples whose noise is heard most for each byte come first, until the noise is SMP_CLEAN dB under the music or the samples take
// SMP_MORE times the bytes that they would. plans: Map of key -> {f, heard, top, len, list}.
let SMP_CLEAN=28,SMP_MORE=1.5
function smpFine(plans,pcm,end,REF){
 const items=[];let signal=0,noise=0,bytes=0
 for(const [key,{f,heard,top,len,list}] of plans){
  const x=pcm.get(key),n=Math.min(6000,Math.ceil(len/f)),w=sampleRead(x,f,n,0,heard);let p=0,d=0;for(let i=1;i<n;i++){p+=w[i]**2;d+=(w[i]-w[i-1])**2}p/=n;d/=n
  // Seconds of sound, by the square of the volume; whole steps make no noise.
  let all=0,part=0;for(const q of list){
   const r=q.rate[0][1],long=Math.min(q.off,end)-q.t,s=Math.max(0,x.loop>=0?long:Math.min(long,(x.end-q.from)/r)),e=s*q.vol[0][1]**2,st=Math.round(r/REF/f*256)
   all+=e;if(st&255||q.rate.length>1)part+=e
  }
  const size=Math.ceil(len/f);signal+=p*all;const it={key,k:1,size,noise:d/12*part,most:Math.min(8,15/(top/f))};noise+=it.noise;bytes+=size;items.push(it)
 }
 const room=bytes*SMP_MORE,goal=signal*10**(-SMP_CLEAN/10),out=new Map(items.map(q=>[q.key,1]))
 while(noise>goal){
  let best=null;for(const q of items){if(q.k*2>q.most||bytes+q.size*q.k>room)continue;const g=q.noise*.75/(q.size*q.k);if(q.noise>noise*.002&&(!best||g>best[0]))best=[g,q]}
  if(!best)break;const q=best[1];noise-=q.noise*.75;q.noise*=.25;bytes+=q.size*q.k;q.k*=2;out.set(q.key,q.k)
 }
 return out
}
// Score, and the frames of a YM2413 arrangement to play beside it -> song for buildMaster: {samples, end, loop, place(first bank)}.
// The mixer never looks for the end of a sample: every jump is written here, so this follows each voice step by step.
function samplesSN7(score,{fm=null,voices=4,level=1}={}){
 const {slot,n:OUT,fm:PAIRS}=SMP_MIX[voices],TURN=slot*OUT,RATE=SMP_CPU/slot
 const {notes,pcm}=score,CPU=SMP_CPU,end=score.end*CPU,loop=score.loop>=0?Math.min(score.end-.05,score.loop)*CPU:-1
 const last=(l,t)=>{let v=l[0][1];for(const [a,b] of l)if(a<=t+.002)v=b;else break;return v}
 // The copies of the samples depend on the whole song (score.all), not on the notes of this version nor on its mixer: the
 // versions of a song share them in the ROM.
 const REF=SMP_CPU/SMP_MIX[4].slot,mine=new Set(notes.map(n=>n.key)),use=new Map();for(const n of score.all||notes)if(mine.has(n.key)){if(!use.has(n.key))use.set(n.key,[]);use.get(n.key).push(n)}
 const waves=new Map()
 const made=score.made||=new Map()
 const plan=(key,list)=>{
  const x=pcm.get(key),r=list.flatMap(n=>n.rate.map(q=>q[1])).sort((a,b)=>a-b),mid=r[Math.floor(r.length*.75)]/REF,top=r.at(-1)/REF
  // One copy, at the speed that most of its notes ask for: a step of about 1 costs least and sounds cleanest.
  let f=Math.max(.25,mid),len=x.end
  if(x.loop<0){let far=0;for(const n of list)far=Math.max(far,n.from+(Math.min(n.off,score.end)-n.t+.02)*Math.max(...n.rate.map(q=>q[1])));len=Math.min(len,Math.ceil(far)+8)}
  // Low notes take small steps, and a step has only 256 parts to be in tune: a short sample gets a finer copy.
  const heard=f;if(r.length>1||x.loop>=0)while(r[Math.floor(r.length*.05)]/REF/f<.6&&len/f<4000&&top/f<6)f/=2
  return {f,heard,top,len,list}
 }
 // Decided once, for the whole song: its versions share the copies.
 if(!score.fine||[...use.keys()].some(k=>!score.fine.has(k))){
  const all=new Map();for(const n of score.all||notes){if(!all.has(n.key))all.set(n.key,[]);all.get(n.key).push(n)}
  score.fine=smpFine(new Map([...all].map(([k,l])=>[k,plan(k,l)])),pcm,score.end,REF)
 }
 for(const [key,list] of use){
  if(made.has(key)){const w=made.get(key);if(w)waves.set(key,w);continue}
  made.set(key,null)
  const x=pcm.get(key),K=score.fine.get(key);let {f,heard,top,len}=plan(key,list);f/=K
  let ls=0,ll=0,turn=0
  if(x.loop>=0){const n=x.end-x.loop;ll=Math.max(2,Math.round(n/f));f=n/ll;ls=Math.ceil(x.loop/f);turn=ll*Math.ceil(2400*Math.min(K,2)/ll)}
  const over=Math.ceil(top/f*SMP_MIX[4].n*12)+8,size=ll?ls+turn+over:Math.ceil(len/f)+over,wave=sampleRead(x,f,size,0,heard)
  let peak=0;for(const v of wave)peak=Math.max(peak,Math.abs(v));if(peak<.004)continue
  const by=new Uint8Array(size);for(let i=0;i<size;i++)by[i]=Math.max(1,Math.min(255,Math.round(128+wave[i]*127/peak)))
  const pieces=[],one=15000;for(let a=0;;a+=one-over){pieces.push({at:a,data:by.slice(a,a+one)});if(a+one>=size)break}
  waves.set(key,{f,peak,ls,turn,size,pieces,over});made.set(key,waves.get(key))
 }
 let top=0;for(const n of notes){const w=waves.get(n.key);if(w)for(const q of n.vol)top=Math.max(top,q[1]*w.peak)}
 const sorted=notes.filter(n=>waves.has(n.key)&&n.t*CPU<end).sort((a,b)=>a.t-b.t)
 // Everything that happens, in cycles.
 const marks=[];for(const n of sorted){marks.push([n.t*CPU,0,n]);if(n.off<score.end)marks.push([n.off*CPU,1,n]);for(const q of n.vol.slice(1))marks.push([q[0]*CPU,2,n]);for(const q of n.rate.slice(1))marks.push([q[0]*CPU,2,n])}
 if(fm)for(let i=0;i<fm.frames.length;i++)for(const x of fm.frames[i]?.order||[])if(x.kind==='fm')marks.push([Math.max(0,(i-(fm.shift||0))*CPU/60),3,x.bytes])
 marks.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const cut=new Map(),LEV=10
 const turns=Math.max(2,Math.round(end/TURN)),loopTurn=loop>=0?Math.max(0,Math.min(turns-2,Math.round(loop/TURN))):-1
 // Where a note is in its sample at a moment, or -1 after its end.
 const placeAt=(n,t)=>{const x=pcm.get(n.key);let p=n.from;n.rate.forEach(([a,r],i)=>{const z=Math.min(t,n.rate[i+1]?.[0]??1/0);if(z>a)p+=(z-a)*r});return p<x.end-64?p:x.loop<0?-1:p<x.end?p:x.loop+(p-x.loop)%(x.end-x.loop)}
 function pass(gain,out){
  let q=0,pending=[],rhythm=false;const wait=new Set(),heard=new Set();const V=Array.from({length:voices},()=>({n:null,step:0,vol:0,pos:0,p:null,todo:0})),sums=[]
  const dB=(n,t)=>{const l=last(n.vol,t)*waves.get(n.key).peak/top;return l<=.002?0:Math.max(1,15+LEV*Math.log10(l*gain)-(cut.get(n)||0))}
  const page=(n,t)=>Math.max(0,Math.min(15,Math.round(dB(n,t))))
  const step=(n,t)=>Math.max(1,Math.min(0xfff,Math.round(last(n.rate,t)/RATE/waves.get(n.key).f*256)))
  let from=0;const close=f=>{if(f>from)sums.push([from,f-from,V.map(v=>v.on?[...v.play,v.was,v.step,v.vol]:null)]);from=f;for(const v of V)v.was=v.pos}
  for(let f=0;f<turns;f++){
   const c=f*TURN,t=c/CPU
   if(f===loopTurn){out?.push({mark:true,f});for(const v of V)v.todo=v.n?3:4}
   const grown=[];for(;q<marks.length&&marks[q][0]<=c+TURN/2;q++){
    const [,kind,n]=marks[q]
    if(kind===3){for(let i=0;i<n.length;i+=2)pending.push([n[i],n[i+1]]);continue}
    const now=marks[q][0]/CPU,k=V.findIndex(v=>v.n===n);if(kind===1)wait.delete(n)
    if(kind===1){if(k>=0){V[k].n=null;V[k].todo=4}continue}
    if(kind===2){if(k>=0)V[k].todo|=8;else if(wait.has(n))grown.push(n);continue}
    // A free voice, or the weakest one: what has sounded for long gives way first.
    const mine=dB(n,now);if(last(n.vol,now)*waves.get(n.key).peak/top*gain<.02){wait.add(n);continue}
    const force=v=>v.n?dB(v.n,now)+(now-v.n.t<.06?4:now-v.n.t<.25?0:-5):-99
    const twin=V.findIndex(v=>v.n&&v.n.key===n.key&&now-v.n.t<.004);if(twin>=0&&dB(V[twin].n,now)>=mine){continue}
    const i=twin>=0?twin:V.map((v,i)=>[force(v),i]).sort((a,b)=>a[0]-b[0])[0][1],v=V[i];if(v.n&&force(v)>mine+2){wait.add(n);continue}
    if(v.n)wait.add(v.n);heard.add(n);v.n=n;v.todo=3;v.want=n.from/waves.get(n.key).f;v.p=null
   }
   // Notes that wait: they began too soft to be heard (a sound that swells from nothing), or lost their voice. They enter where they
   // would be by now, when a voice is free, or when they have grown well over the weakest one.
   if(wait.size&&(grown.length||V.some(v=>!v.n))){
    const enter=(v,n)=>{const p=placeAt(n,t);wait.delete(n);if(p<0)return false;if(v.n)wait.add(v.n);heard.add(n);v.n=n;v.todo=3;v.want=p/waves.get(n.key).f;v.p=null;return true},level=n=>last(n.vol,t)*waves.get(n.key).peak/top*gain
    for(const v of V)while(!v.n&&wait.size){let best=null,m=.03;for(const n of wait){const l=level(n);if(l>m){m=l;best=n}}if(!best)break;enter(v,best)}
    for(const n of grown){if(!wait.has(n)||level(n)<.03||V.some(v=>v.n&&v.n.key===n.key&&Math.abs(v.n.t-n.t)<.004))continue;const v=V.reduce((a,b)=>dB(b.n,t)<dB(a.n,t)?b:a);if(dB(n,t)>=dB(v.n,t)+3)enter(v,n)}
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
   // Nothing to say for a while: straight to the next turn where something may happen.
   let k=1;if(!op&&!pending.length&&!V.some(v=>v.todo)){
    k=q<marks.length?Math.ceil((marks[q][0]-TURN/2)/TURN)-f:turns-f;if(loopTurn>f)k=Math.min(k,loopTurn-f)
    for(const v of V)if(v.on&&v.n)k=Math.min(k,Math.floor(left(v))-9)
    k=Math.max(1,Math.min(k,turns-f))
   }
   for(const v of V)v.pos+=k*OUT*Math.max(0,v.step)
   f+=k-1
  }
  close(turns);return {sums,lost:sorted.length-heard.size}
 }
 // The loudest moment must fit in 8 bits: a sum that goes over turns inside out. Rare peaks take their own notes down.
 const G=Array.from({length:16},(_,v)=>v?10**((v-15)*2/20):0)
 // The sum as the mixer makes it: each voice comes one output after the one before.
 const mix=sums=>{const o=new Int16Array(turns*OUT+voices);for(const [f,n,vs] of sums)vs.forEach((v,k)=>{if(!v||!(v[4]>0))return;const [,p,pos,st,vol]=v,d=p.data,g=tables[vol];let x=pos-p.at*256;for(let i=f*OUT+k,e=i+n*OUT;i<e;i++,x+=st)o[i]+=g[d[x>>8]??128]});return o}
 const tables=G.map(g=>Int16Array.from({length:256},(_,a)=>Math.round((a-128)*g)))
 // The same peaks, looking again only at the stretches that are not as they were in the last pass: their voices, or those of the one before.
 const seen=new Map(),as=(a,b)=>{if(a===b)return true;for(let k=0;k<voices;k++){const x=a[k],y=b[k];if(x===y)continue;if(!x||!y||x[1]!==y[1]||x[2]!==y[2]||x[3]!==y[3]||x[4]!==y[4])return false}return true},room=new Int16Array(turns*OUT+voices)
 const again=sums=>{
  const out=new Array(sums.length);let was=null
  for(let i=0;i<sums.length;i++){
   const [f,n,vs]=sums[i],e=seen.get(f)
   if(e&&e.n===n&&as(e.vs,vs)&&(was?e.was&&e.was[1]===was[1]&&as(e.was[2],was[2]):!e.was)){out[i]=e.peak;e.vs=vs;e.was=was}
   else{
    const m=n*OUT;room.fill(0,0,m)
    if(was)for(let k=1;k<voices;k++){const v=was[2][k];if(!v||!(v[4]>0))continue;const d=v[1].data,g=tables[v[4]],st=v[3];let x=v[2]-v[1].at*256+(was[1]*OUT-k)*st;for(let j=0;j<k&&j<m;j++,x+=st)room[j]+=g[d[x>>8]??128]}
    for(let k=0;k<voices;k++){const v=vs[k];if(!v||!(v[4]>0))continue;const d=v[1].data,g=tables[v[4]],st=v[3];let x=v[2]-v[1].at*256;for(let j=k;j<m;j++,x+=st)room[j]+=g[d[x>>8]??128]}
    let t=0;for(let j=0;j<m;j++){const y=room[j];if(y>t)t=y;else if(-y-1>t)t=-y-1}
    out[i]=t;seen.set(f,{n,vs,was,peak:t})
   }
   was=sums[i]
  }
  return out
 }
 let gain=1,r=pass(gain),p=again(r.sums);{const s=p.filter(x=>x>2).sort((a,b)=>a-b);gain=Math.min(1,122/(s[Math.floor(s.length*.93)]||1))*level}
 let cuts=0;for(let k=0;k<60;k++){
  r=pass(gain);p=again(r.sums);let bad=0
  p.forEach((m,i)=>{if(m<=127)return;bad++;const vs=[...r.sums[i][2],...(i?r.sums[i-1][2]:[])].filter(Boolean).sort((a,b)=>b[4]-a[4]);for(const v of vs.slice(0,k>12?5:2)){if(!cut.has(v[0])||cut.get(v[0])<=k*.5+1)cut.set(v[0],(cut.get(v[0])||0)+(m>170?1:.5))}})
  cuts=cut.size;if(!bad)break;if(k>30)gain*=.93
 }
 const seq=[];r=pass(gain,seq)
 const info={notes:sorted.length,lost:r.lost,gain:+(20*Math.log10(gain)).toFixed(1),cut:cuts,over:again(r.sums).filter(m=>m>127).length,peak:Math.max(...p),bytes:[...waves.values()].reduce((a,w)=>a+w.pieces.reduce((x,p)=>x+p.data.length,0),0)}
 // What the console should sound like: signed 8 bits at .rate.
 const wave=()=>Int8Array.from(mix(pass(gain).sums))
 return {samples:true,fm:!!fm,down:fm?SMP_FM.down:0,drums:SMP_FM.drums,psg:true,end:Math.round(score.end*60),loop:score.loop>=0?1:-1,frames:[],wave,rate:RATE,voices,info,parts:{pieces:[...waves.values()].flatMap(w=>w.pieces),seq,turns}}
}
// The song in the banks of the ROM, from the first free one. pool: the samples that are there already.
function samplesPlace({parts:{pieces,seq,turns},voices,info}){
 return (bank,pool=new Map())=>{ // pool: samples that are in the ROM already, by content
  const banks=[],where=new Map(),all=[...pieces].sort((a,b)=>b.data.length-a.data.length)
  for(const p of all){
   let h=p.data.length;for(let i=0;i<p.data.length;i++)h=Math.imul(h^p.data[i],16777619)>>>0
   const id=h+'/'+p.data.length,old=pool.get(id);if(old&&old.data.every((v,i)=>v===p.data[i])){where.set(p,old.at);continue}
   let i=banks.findIndex(b=>b.n+p.data.length<=SMP_BANK);if(i<0){i=banks.length;banks.push({n:0,data:new Uint8Array(SMP_BANK).fill(128)})}const b=banks[i];b.data.set(p.data,b.n);where.set(p,[bank+i,0x8000+b.n]);pool.set(id,{data:p.data,at:where.get(p)});b.n+=p.data.length}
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
}
if(typeof module!=='undefined')module.exports={sampleScore,samplesSN7}

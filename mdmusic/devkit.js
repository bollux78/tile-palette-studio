// Songs as files: every one as VGM, XGC (XGM driver of SGDK) and XG2 (XGM2 driver), with resources.res,
// the PCM samples and a README, in one ZIP. MDMusic, GPL-3.0-or-later.
// Songs that already are XGM2 or XGM data go in as they are in the ROM. MIDI is played by the same engine that
// goes into the ROM, in an emulator (cpu.js), and its writes to the sound chips become the song.
const XGM_RATE=13983,XGM2_RATE=13317 // measured on the drivers: 3579545/256 and the timer A of the YM2612
const NTSC_FRAME=735 // VGM samples per frame: 60 frames per second in every file of the package

// ---- A song as register writes by frame -------------------------------------------------------------------
// {hz, end, loop (frame or -1), frames: [[0x50,v] [0x52,reg,v] [0x53,reg,v]], samples: Int8Array[], rate,
//  plays: [[frame, channel, sample number from 1 or 0 = stop, half rate]]}
function songOfXG2(b){
 const le=i=>b[i]+256*b[i+1],s=le(2)*256,fmLen=le(4)*256,packed=!!(b[1]&8),frames=[],plays=[]
 const ids=[];for(let i=0;i<124&&le(8+i*2)!==65535;i++)ids.push(le(8+i*2)*256)
 const at=t=>frames[t]??=[],full=i=>new Int8Array(b.slice(256+ids[i],256+ids[i+1]).buffer),SLOT=[8,9,10,11]
 const st=[new Uint8Array(256),new Uint8Array(256)];let used=0
 function run(x,f){let t=0,loop=-1;for(const c of x.cmds){if(c.pos===x.target)loop=t;if(c.end)break;f(t,c.data);t+=c.wait}return {end:t,loop}}
 const fm=run(xg2Unpack(b,256+s,packed,true),(t,d)=>{
  const v=d[0],hi=v>>4,x=v&15,p=v>>2&1,c=v&3,set=(q,r,y)=>{st[q][r]=y;at(t).push([0x52+q,r,y])},key=on=>at(t).push([0x52,0x28,(on?0xf0:0)|p<<2|c])
  const freq=y=>{const special=v&8,q=special?0:p,r=special?0xa8:0xa0;set(q,r+4+c,y>>8&63);set(q,r+c,y&255)}
  if(hi===1){plays.push([t,c,d[1],!!(v&4)]);used=Math.max(used,d[1])}
  else if(hi===2){for(let r=0,i=1;r<7;r++)for(let k=0;k<4;k++)set(p,0x30+16*r+4*k+c,d[i++]);set(p,0xb0+c,d[29]);set(p,0xb4+c,d[30])}
  else if(hi===3||hi===8){const y=d[1]<<8|d[2];if(!(v&8)&&y&0x4000)key(0);freq(y&0x3fff);if(!(v&8)&&y&0x8000)key(1)}
  else if(hi===4)key(v&8)
  else if(hi===5){key(v&8);key(!(v&8))}
  else if(hi===6||hi===7){const q=hi-6;set(q,0xb4+c,st[q][0xb4+c]&0x3f|v<<4&0xc0)}
  else if(hi===9)set(d[1]&1,0x40+4*(x>>2)+c,d[1]>>1)
  else if(hi===12||hi===13){const q=d[1]&1,r=0x40+4*(x>>2)+c;set(q,r,st[q][r]+((d[1]>>2)+1)*(d[1]&2?-1:1)&127)}
  else if(hi===10||hi===11){const q=v&8?0:p,r=(v&8?0xa8:0xa0)+c;freq((st[q][r+4]<<8|st[q][r])+((d[1]>>1)+1)*(d[1]&1?-1:1)&0x3fff)}
  else if(hi===14)for(let i=1;i<d.length;i+=2)set(v>>3&1,d[i],d[i+1])
  else if(v===0xf8)at(t).push([0x52,0x28,d[1]])
  else if(v===0xf9)set(0,0x22,d[1])
  else if(v===0xfa||v===0xfb)set(0,0x27,st[0][0x27]&0xbf|(v===0xfa?0x40:0))
  else if(v===0xfc||v===0xfd)set(0,0x2b,v===0xfc?0x80:0)
 })
 const tone=[0,0,0,0],env=[15,15,15,15]
 const psg=run(xg2Unpack(b,256+s+fmLen,packed,false),(t,d)=>{
  const v=d[0],hi=v>>4,x=v&15,put=y=>at(t).push([0x50,y])
  const setTone=(c,y)=>{tone[c]=y&1023;put(0x80|c<<5|y&15);if(c<3)put(y>>4&63)},setEnv=(c,y)=>{env[c]=y&15;put(0x90|c<<5|y&15)}
  if(hi===1){const c=d[1]>>5&3;tone[c]=tone[c]&0x3f0|d[1]&15;put(d[1])}
  else if(hi===2||hi===3)setTone(x>>2,(x&3)<<8|d[1])
  else if(hi>=4&&hi<8)setTone(hi-4,tone[hi-4]+((x&3)+1)*(x&4?-1:1))
  else if(hi>=8&&hi<12)setEnv(hi-8,x)
  else if(hi>=12)setEnv(hi-12,env[hi-12]+((x&3)+1)*(x&4?-1:1))
 })
 const samples=[];for(let i=0;i<Math.max(used,0);i++)samples.push(i+1<ids.length?full(i):new Int8Array(0))
 // At half rate the driver counts the output: the sound is the first half of what the table says.
 for(const id of new Set(plays.filter(p=>p[3]&&p[2]).map(p=>p[2])))samples[id-1]=samples[id-1].slice(0,samples[id-1].length/2)
 return {hz:b[1]&1?50:60,end:Math.max(fm.end,psg.end),loop:fm.loop>=0?fm.loop:psg.loop,frames,samples,plays,rate:XGM2_RATE}
}
function songOfXGC(b){
 const x=xgcParts(b);return {hz:b[255]&1?50:60,end:x.frames.length,loop:x.loop,frames:x.frames,samples:x.samples.map(s=>s||new Int8Array(0)),plays:x.plays.map(p=>[...p,false]),rate:XGM_RATE,rf:x.rf}
}

// ---- VGM --------------------------------------------------------------------------------------------------
class ByteList{
 constructor(){this.b=new Uint8Array(65536);this.n=0}
 room(k){if(this.n+k>this.b.length){const x=new Uint8Array(Math.max(this.b.length*2,this.n+k));x.set(this.b);this.b=x}}
 push(...x){this.room(x.length);for(const y of x)this.b[this.n++]=y}
 set(x){this.room(x.length);this.b.set(x,this.n);this.n+=x.length}
 done(){return this.b.slice(0,this.n)}
}
function gd3Tag({title='',game='',system='Sega Mega Drive / Genesis',author='',date='',notes=''}={}){
 const s=[title,'',game,'',system,'',author,'',date,'MDMusic Studio',notes].join('\0')+'\0',o=new Uint8Array(12+s.length*2),v=new DataView(o.buffer)
 o.set([71,100,51,32]);v.setUint32(4,0x100,true);v.setUint32(8,s.length*2,true);for(let i=0;i<s.length;i++)v.setUint16(12+2*i,s.charCodeAt(i),true)
 return o
}
// Tags of a VGM: {title, game, system, author, date}; the Japanese text stands in for a missing one.
function vgmTags(b){
 try{
  const v=new DataView(b.buffer,b.byteOffset,b.length),p=20+v.getUint32(20,true);if(p<=20||v.getUint32(p)!==0x47643320)return null
  const s=[''];for(let q=p+12,z=Math.min(b.length-1,q+v.getUint32(p+8,true));q<z;q+=2){const c=v.getUint16(q,true);if(c)s[s.length-1]+=String.fromCharCode(c);else s.push('')}
  const f=i=>(s[i]||s[i+1]||'').trim();return {title:f(0),game:f(2),system:f(4),author:f(6),date:(s[8]||'').trim(),by:(s[9]||'').trim()}
 }catch{return null}
}
// events: [[time, ...command bytes]] in order; dac: {time: Int32Array, value: Uint8Array}, in order, for the data block
// and the commands 0x8n (one byte to the DAC, then n samples of silence). Times in 1/44100 s; loop: a time or -1.
function writeVGM({events,dac,end,loop=-1,hz=60,tags,psg=3579545,ym=7670454}){
 const o=new ByteList(),D=dac?.time.length||0;let now=0,e=0,d=0,last=-1,start=-1
 if(D){const h=new Uint8Array(7);h.set([0x67,0x66,0]);new DataView(h.buffer).setUint32(3,D,true);o.set(h);o.set(dac.value)}
 const wait=t=>{
  let n=t-now;if(n<=0)return;now=t
  if(last>=0){const k=Math.min(15,n);o.b[last]=0x80|k;n-=k}
  last=-1
  for(;n>=735&&n%735===0&&n<2940;n-=735)o.push(0x62)
  for(;n>16;){const k=Math.min(65535,n);o.push(0x61,k&255,k>>8);n-=k}
  if(n)o.push(0x6f+n)
 }
 for(;;){
  const te=e<events.length?events[e][0]:Infinity,td=d<D?dac.time[d]:Infinity
  if(loop>=0&&start<0&&Math.min(te,td)>=loop){wait(loop);last=-1;start=o.n;if(D)o.push(0xe0,d&255,d>>8&255,d>>16&255,d>>>24)} // the data goes on from here on every pass
  if(Math.min(te,td)>=end)break
  if(te<=td){wait(te);last=-1;for(let i=1;i<events[e].length;i++)o.push(events[e][i]);e++}
  else{wait(td);last=o.n;o.push(0x80);d++}
 }
 wait(end);o.push(0x66)
 const g=tags?gd3Tag(tags):new Uint8Array(0),out=new Uint8Array(64+o.n+g.length),v=new DataView(out.buffer),u=(p,x)=>v.setUint32(p,x,true)
 out.set([86,103,109,32]);u(4,out.length-4);u(8,0x150);u(12,psg);u(24,end);u(36,hz);out[40]=9;out[42]=16;u(44,ym);u(52,12)
 if(g.length)u(20,64+o.n-20)
 if(start>=0){u(28,64+start-28);u(32,end-loop)}
 out.set(o.b.subarray(0,o.n),64);out.set(g,64+o.n);return out
}
// The PCM channels are mixed as the Z80 driver does: one after the other, each sum cut at 8 bits.
function songVGM(s,tags){
 const per=s.hz===50?882:NTSC_FRAME,L=s.loop,E=s.end,lap=E-L,src=g=>g<E||L<0?g:L+(g-L)%lap,byFrame=new Map()
 for(const p of s.plays){if(!byFrame.has(p[0]))byFrame.set(p[0],[]);byFrame.get(p[0]).push(p)}
 const long=(id,half)=>s.samples[id-1].length*(half?2:1),frameOf=n=>Math.ceil(n/s.rate*44100/per)
 // A sample that still sounds at the end goes on over the start of the next pass. Then the loop of the file
 // starts later, where both passes are equal, and the first notes of the loop are written twice.
 let shift=0
 if(L>=0&&s.plays.length){
  const now=[null,null,null,null],seen=[]
  for(let g=0;;g++){
   for(const [,c,id,half] of byFrame.get(src(g))||[])now[c]=id&&long(id,half)?{g,id,n:frameOf(long(id,half))}:null
   for(let c=0;c<4;c++)if(now[c]&&g-now[c].g>=now[c].n)now[c]=null
   seen.push(now.map(x=>x?x.id+'.'+(g-x.g):'').join())
   if(g>=E&&seen[g]===seen[g-lap]){shift=g-E;break}
  }
 }
 const end=E+shift,events=[],ops=g=>s.frames[src(g)]||[]
 const n=Math.ceil(end*per*s.rate/44100),clock=g=>Math.round(g*per*s.rate/44100),mix=new Int16Array(s.plays.length?n:0),on=new Uint8Array(s.plays.length?end+1:0)
 if(s.plays.length)for(let c=0;c<4;c++){
  let live=null
  const flush=z=>{if(!live)return;const x=s.samples[live.id-1],k=live.half?1:0,a=clock(live.g),m=Math.min(x.length<<k,clock(z)-a,n-a);for(let i=0;i<m;i++){const y=mix[a+i]+x[i>>k];mix[a+i]=y>127?127:y<-128?-128:y}for(let g=live.g;g<Math.min(end,live.g+frameOf(m));g++)on[g]=1}
  for(let g=0;g<end;g++)for(const [,q,id,half] of byFrame.get(src(g))||[])if(q===c){flush(g);live=id&&long(id,half)?{g,id,half}:null}
  flush(end)
 }
 // The driver turns the DAC on while a sample plays. FM6 comes back afterwards, unless the song keeps the DAC on.
 let own=0,state=-1
 for(let g=0;g<end;g++){
  const list=ops(g),t=g*per;let dacOn=null
  if(L>=0&&g===L+shift)state=-1
  for(const w of list)if(w[0]===0x52&&w[1]===0x2b)own=w[2]&128
  if(on.length||own){const y=on[g]||own?0x80:0;if(y!==state)dacOn=y;state=y}
  if(dacOn!==null)events.push([t,0x52,0x2b,dacOn])
  for(const w of list)if(!(w[0]===0x52&&w[1]===0x2b))events.push([t,...w])
 }
 let dac=null
 if(mix.length){
  const time=new Int32Array(n+1),value=new Uint8Array(n+1),again=L<0?-1:(L+shift)*per;let k=0,prev=-1,looped=L<0
  for(let i=0;i<n;i++){
   const t=Math.round(i*44100/s.rate);if(t>=end*per)break
   if(!looped&&t>=again){looped=true;prev=-1}
   const y=mix[i]+128;if(y!==prev){time[k]=t;value[k++]=y;prev=y}
  }
  dac={time:time.subarray(0,k),value:value.subarray(0,k)}
 }
 return writeVGM({events,dac,end:end*per,loop:L<0?-1:(L+shift)*per,hz:s.hz,tags})
}
// One long recording: only the DAC. pcm: unsigned 8 bits.
function pcmVGM(pcm,rate,tags){
 const time=new Int32Array(pcm.length),value=new Uint8Array(pcm.length);let k=0,prev=-1
 for(let i=0;i<pcm.length;i++)if(pcm[i]!==prev){time[k]=Math.round(i*44100/rate);value[k++]=prev=pcm[i]}
 return writeVGM({events:[[0,0x52,0x2b,0x80],[0,0x52,0xb6,0xc0],...[0x9f,0xbf,0xdf,0xff].map(x=>[0,0x50,x])],dac:{time:time.subarray(0,k),value:value.subarray(0,k)},end:Math.round(pcm.length*44100/rate),tags})
}

// ---- XGC and XG2 ------------------------------------------------------------------------------------------
// Windowed sinc; length follows the rates.
function resample(x,from,to){
 if(from===to)return Float32Array.from(x)
 const step=from/to,n=Math.floor(x.length/step),cut=Math.min(1,to/from),R=Math.ceil(10/cut),o=new Float32Array(n)
 for(let i=0;i<n;i++){
  const p=i*step,a=Math.floor(p);let s=0,w=0
  for(let j=a-R+1;j<=a+R;j++){const u=p-j,z=Math.PI*u*cut,h=(z?Math.sin(z)/z:1)*(.5+.5*Math.cos(Math.PI*u/R));if(Math.abs(u)>=R)continue;w+=h;if(j>=0&&j<x.length)s+=x[j]*h}
  o[i]=s/w
 }
 return o
}
const toPages=(x,top=127)=>{let n=x.length;while(n&&Math.abs(x[n-1])<.5)n--;const o=new Int8Array(Math.ceil(n/256)*256);for(let i=0;i<n;i++)o[i]=Math.max(-top-1,Math.min(top,Math.round(x[i])));return o}
// Samples that only ever play right after another one become one sample. Long recordings are cut in many pieces.
function joinRuns(s){
 const plays=s.plays.map((p,i)=>({p,i})),after=new Map(),before=new Map(),per=s.hz===50?882:NTSC_FRAME
 for(let c=0;c<4;c++){const l=plays.filter(x=>x.p[1]===c);l.forEach((x,i)=>{
  if(!x.p[2])return
  const y=l[i+1],len=s.samples[x.p[2]-1].length/s.rate*44100/per,near=y&&y.p[2]&&y.p[0]!==s.loop&&!(x.p[0]<s.loop&&y.p[0]>=s.loop)&&len>=y.p[0]-x.p[0]&&len<y.p[0]-x.p[0]+4&&!x.p[3]&&!y.p[3]
  const mark=(m,k,v)=>m.set(k,m.has(k)&&m.get(k)!==v?-1:v)
  mark(after,x.p[2],near?y.p[2]:-1);if(!i||!l[i-1].p[2])mark(before,x.p[2],-1);if(near)mark(before,y.p[2],x.p[2]);else if(y&&y.p[2])mark(before,y.p[2],-1)
 })}
 const gap=new Map();plays.forEach(({p})=>{const y=plays.find(q=>q.p[1]===p[1]&&q.p[0]>p[0]);if(y&&!gap.has(p[2]))gap.set(p[2],y.p[0]-p[0])})
 const next=id=>{const y=after.get(id);return y>0&&before.get(y)===id&&y!==id?y:0},drop=new Set(),samples=s.samples.slice()
 for(let id=1;id<=samples.length;id++){
  if(!after.has(id)||before.get(id)>0&&next(before.get(id))===id)continue
  const run=[id];while(next(run.at(-1))&&!run.includes(next(run.at(-1))))run.push(next(run.at(-1)))
  if(run.length<2)continue
  const marks=[0];run.slice(0,-1).forEach(x=>marks.push(marks.at(-1)+gap.get(x)));const start=marks.map(f=>Math.round(f*per/44100*s.rate)),last=samples[run.at(-1)-1],x=new Int8Array(start.at(-1)+last.length)
  run.forEach((r,i)=>x.set(s.samples[r-1].subarray(0,i+1<run.length?start[i+1]-start[i]:last.length),start[i]));samples[id-1]=x;run.slice(1).forEach(r=>drop.add(r))
 }
 return {...s,samples,plays:s.plays.filter(p=>!drop.has(p[2]))}
}
// XGC for the first XGM driver: 14 kHz, four channels and at most 63 samples.
function songXGC(s){
 const count=x=>new Set(x.plays.map(p=>p[2]+(p[3]?.5:0)).filter(Boolean)).size
 if(count(s)>63)s=joinRuns(s)
 const ids=new Map(),samples=[]
 for(const [,,id,half] of s.plays){const k=id+(half?.5:0);if(!id||ids.has(k))continue;ids.set(k,samples.length+1);samples.push(toPages(resample(s.samples[id-1],s.rate/(half?2:1),XGM_RATE)))}
 // A sample of silence alone counts too: the driver needs one page.
 samples.forEach((x,i)=>{if(!x.length)samples[i]=new Int8Array(256)})
 if(samples.length>63)throw Error('a música usa '+samples.length+' samples e o driver XGM aceita 63')
 const frames=[],seen=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)]
 s.frames.forEach((list,f)=>{
  const o=frames[f]=[];if(f===s.loop)seen.forEach(x=>x.fill(-1))
  for(const w of list){
   if(w[0]===0x50)o.push([(w[1]&0x90)===0x90?24:16,w[1]])
   else{const q=w[0]-0x52,[,r,d]=w;if(!q&&r===0x28)o.push([64,d]);else if(!q&&(r===0x2a||r>=0x24&&r<0x27))continue;else if(r>=0xa0&&r<0xb0||seen[q][r]!==d){seen[q][r]=d;o.push([q?48:32,r,d])}}
  }
 })
 const out=buildXGC(frames,s.end-1,s.loop,{limit:0xff0000,samples,plays:s.plays.map(([f,c,id,half])=>[f,c,id?ids.get(id+(half?.5:0)):0])});if(s.hz===50)out[255]|=1
 return out
}
// XG2 for the XGM2 driver, by the converter of SGDK: 13.3 kHz, or 6.65 kHz for samples marked as half rate.
async function songXG2(s){
 const events=[],notes=[];s.frames.forEach((list,f)=>{for(const w of list){if(w[0]===0x52&&w[1]===0x28&&w[2]&240)notes.push({time:f*NTSC_FRAME});events.push([f*NTSC_FRAME,...w])}})
 const g=writeVGM({events,end:s.end*NTSC_FRAME,loop:s.loop<0?-1:s.loop*NTSC_FRAME});let x
 try{x=await convertVGM(g)}catch(e){x=await convertVGM(vgmTonePairs(g))}
 if(!s.plays.length)return x
 const ids=new Map(),samples=[];for(const [,,id] of s.plays)if(id&&!ids.has(id)){ids.set(id,samples.length+1);samples.push(s.samples[id-1])}
 return xg2AddDrums(x,{hits:[],kit:{},info:{notes:notes.length?notes:[{time:0}]},moved:0,kept:0,track:{half:!!s.half,samples,plays:s.plays.map(([f,c,id])=>[f*NTSC_FRAME,id?ids.get(id):0,c])}})
}

// ---- MIDI -------------------------------------------------------------------------------------------------
// Loop of a MIDI file, in frames: from a "loopStart" marker or controller 111 to "loopEnd" or the end of the
// song. Without marks the song repeats from its beginning. Also the title and the author written in the file.
function midiLoop(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),div=v.getUint16(12),ppqn=div&32768?((256-(div>>8))*(div&255))>>1:div,ev=[],tags={},text=(p,n)=>new TextDecoder('windows-1252').decode(b.subarray(p,p+n)).replace(/\0/g,'').trim()
 let p=8+v.getUint32(4)
 for(let i=0;i<v.getUint16(10);i++){
  const end=p+8+v.getUint32(p+4);let q=p+8,tick=0,status=0
  const vl=()=>{let x=0;for(let j=0;j<4;j++){const a=b[q++];x=x*128+(a&127);if(!(a&128))break}return x}
  while(q<end){
   tick+=vl();const a=b[q]
   if(a===255){const type=b[q+1];q+=2;const n=vl()
    if(type===0x51&&n===3)ev.push({tick,i,tempo:b[q]*65536+b[q+1]*256+b[q+2]||500000})
    else if(type===6||type===1||type===7){const m=/^\W*loop[ _-]?(start|end)\W*$/i.exec(text(q,n));if(m)ev.push({tick,i,mark:m[1].toLowerCase()})}
    if(type===3&&!i&&!tags.title)tags.title=text(q,n);if(type===2&&!tags.author)tags.author=text(q,n)
    q+=n;if(type===47)break
   }else if(a===240||a===247){q++;const n=vl();q+=n;status=0}
   else{if(a&128){status=a;q++}const d=b[q++];if((status&224)!==192)q++;if(status>>4===11&&d===111)ev.push({tick,i,mark:'start'})}
  }
  p=end
 }
 ev.sort((x,y)=>x.tick-y.tick||x.i-y.i)
 // Same clock as the engine (smf.c): ticks in 24.8 for each frame of 16.688 ms.
 const total=MDMidi06.events(b).end;let pos=0,now=0,tempo=500000,loop=-1,end=total
 for(let f=0;f<total&&pos<ev.length;f++){now+=Math.max(1,Math.floor(ppqn*16688*256/tempo));while(pos<ev.length&&ev[pos].tick<=Math.floor(now/256)){const e=ev[pos++];if(e.tempo)tempo=e.tempo;if(e.mark==='start'&&loop<0)loop=f;if(e.mark==='end'&&f>(loop<0?0:loop))end=Math.min(end,f)}}
 return {loop:loop<0||loop>=end-1?0:loop,end,marked:loop>=0,tags}
}
let cpuBytes=null
async function playOnCPU(rom,ram,frames,progress){
 cpuBytes??=loadAsset('cpu.bin').catch(e=>{cpuBytes=null;throw e});const wasm=await cpuBytes
 if(typeof Worker==='undefined')return runCPU({wasm,rom,ram,frames},progress)
 return new Promise((ok,fail)=>{
  const w=new Worker('cpu-worker.js?v=01'),end=f=>x=>{w.terminate();f(x)}
  w.onmessage=({data})=>{if(data.progress!==undefined)progress(data.progress);else if(data.error)end(fail)(Error(data.error));else end(ok)(data.result)}
  w.onerror=e=>end(fail)(Error(e.message||'Erro ao carregar o emulador.'));w.postMessage({wasm,rom,ram,frames})
 })
}
// The engine alone with one song: it starts by itself. Same stub, FM bank and PCM choices as in the ROM.
async function midiImage(t,options,allowed,progress){
 const stub=await midiStub(options)
 if(options.engine===4){
  const rom=new Uint8Array(0x60000+align(t.bytes.length,2));rom.set(stub.subarray(0,0x60000));rom.set(t.bytes,0x60000);rom[0x10006]=options.fm
  new DataView(rom.buffer).setUint32(0x1a4,rom.length-1);return {rom,ram:[[0xfffa08,0x60000]]}
 }
 const sound=options.sf?MDMidi06.sf2(new Uint8Array(await options.sf.arrayBuffer())):await defaultFluid([t],allowed)
 const {rom}=await MDMidi06.fitOne(stub,[t],{fm:options.fm,mode:0,fv:100,pv:100,sfName:options.sf?.name},sound,allowed,(l,p)=>progress((p||0)*.3));rom[0x10006]=options.fm
 return {rom,ram:[],sound,chosen:n=>!!(rom[0x18008+(n>>3)]&1<<(n&7))}
}
// Drum hits of the 04G engine, from its mailbox in the memory of the Z80: four voices of {address, volume 1-16}.
function mail04(list,end){
 const m=new Uint8Array(0x30),hits=[]
 for(let i=0;i<list.length;i+=3){
  const w=list[i+2];if(w>>>24!==3)continue
  const a=(w>>>8&0xffff)-0x100;m[a]=w
  if(a!==0x2c)continue
  for(let c=0;c<4;c++){
   const b=0x10+4*c;if(!m[b+3])continue;m[b+3]=0;const at=m[b]|m[b+1]<<8,f=list[i]-1;if(at===0x8000||f<0||f>=end||m[b+2]<2||m[b+2]>17)continue
   hits.push({f,s:at,g:(m[b+2]-1)/64,lane:0})
  }
 }
 return hits
}
// The bank keeps its samples interleaved, and a stub of the user may differ: the sound of each piece is taken from the
// engine itself, one hit at a time, as it reaches the DAC. The driver writes one value every 139.612 us.
const RATE04=1e6/139.612,GAP04=84,drums04=new Map()
async function waves04(notes,options){
 const key=options.customStub||'public';if(!drums04.has(key))drums04.set(key,{asked:new Set(),waves:new Map()})
 const {asked,waves}=drums04.get(key),ask=[...new Set(notes)].filter(n=>!asked.has(n)).sort((a,b)=>a-b);if(!ask.length)return waves
 // 480 ticks a beat, 120 beats a minute: 1344 ticks = 1.4 s = 84 frames.
 const ev=[],vl=n=>n<128?[n]:[n>>7|128,n&127];ask.forEach((n,i)=>ev.push(...vl(i?1248:480),0x99,n,120,...vl(96),0x89,n,0));ev.push(...vl(1344),255,47,0)
 const b=new Uint8Array(22+ev.length),v=new DataView(b.buffer);b.set([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107]);v.setUint32(18,ev.length);b.set(ev,22)
 const image=await midiImage({bytes:b},options,options.allowed,()=>{}),end=30+GAP04*ask.length+20,{list}=await playOnCPU(image.rom,image.ram,end,()=>{}),T=[],V=[]
 for(let i=0;i<list.length;i+=3){const w=list[i+2];if(w>>>24===1&&(w>>>8&0xffff)===0x2a){T.push((list[i]*CPU_FRAME+list[i+1])/53.693175);V.push((w&255)-128)}}
 const hits=mail04(list,end),us=CPU_FRAME/53.693175
 hits.forEach((h,i)=>{
  if(waves.has(h.s))return
  let k=T.findIndex(t=>t>=(h.f+1)*us);const stop=Math.min(i+1<hits.length?(hits[i+1].f+1)*us:Infinity,(h.f+GAP04)*us),step=1e6/RATE04
  if(k<0||T[k]>=stop){waves.set(h.s,new Float32Array(0));return}
  const t0=T[k],n=Math.min(9000,Math.floor((T.findLast(t=>t<stop)-t0)/step)+1),o=new Float32Array(n)
  for(let j=0;j<n;j++){while(k+1<T.length&&T[k+1]<=t0+(j+.5)*step)k++;o[j]=V[k]/(2*h.g)} // twice: see SUM04
  let z=n;while(z&&Math.abs(o[z-1])<=2/(2*h.g))z--;waves.set(h.s,o.slice(0,z))
 })
 ask.forEach(n=>asked.add(n));return waves
}
async function hits04(t,list,end,options){
 const waves=await waves04(MDMidi06.events(t.bytes).notes.filter(n=>n[1]===9).map(n=>n[3]),options),hits=mail04(list,end),unknown=hits.find(h=>!waves.has(h.s))
 if(unknown)throw Error('som de bateria desconhecido')
 return {hits:hits.filter(h=>waves.get(h.s).length),waves,rate:RATE04}
}
// PCM notes of the 06E engine: drums in one lane, instruments in the other.
function hits06(t,image,end){
 const waves=new Map(),hits=[]
 for(const [f,c,g,n,v] of MDMidi06.events(t.bytes).notes){
  if(f>=end||c!==9&&!image.chosen(g))continue
  const p=c===9?128:g<=2?0:g,s=p*128+n;if(!waves.has(s))waves.set(s,Float32Array.from(image.sound(p,n)));hits.push({f,s,g:Math.max(1,Math.round(v/32))/4,lane:c===9?0:1,p:c===9?-1:g})
 }
 return {hits,waves,rate:13983}
}
// What the engine does to the sum of its voices: 04G doubles it and rounds the top off; 06E is a soft limit at half scale.
const SUM04=x=>{const a=Math.abs(x);return Math.sign(x)*(a<=48?2*a:Math.min(126,96+(a-48)*3/8))},SUM06=x=>50*Math.tanh(x/120)
// Hits -> samples and plays for a driver with few channels and few samples. Hits of the same instant become one
// sample, with the sum of the engine; when they do not fit: fewer volumes, then separate sounds, then shorter ones.
function fitHits({hits,waves,rate},sum,{to,channels,max,room}){
 // The drum bank of 04G has the 7 kHz sound of its driver: at 14 kHz each value is held, as the DAC does.
 const hold=to/rate>1.5,wave=new Map([...waves].map(([s,x])=>[s,hold?Float32Array.from({length:Math.floor(x.length*to/rate)},(_,i)=>x[Math.floor(i*rate/to)]):resample(x,rate,to)]))
 const loud=new Map();for(const h of hits)loud.set(h.s,Math.max(loud.get(h.s)||0,h.g))
 const steps=[[2,1,1],[3,1,1],[4,1,1],[3,0,1],[5,0,1],[8,0,1],[8,0,.7],[24,0,.7],[24,0,.45]]
 for(let level=0;level<steps.length;level++){
  const [db,join,part]=steps[level],groups=new Map()
  for(const h of hits){
   const q=Math.round(20*Math.log10(h.g/loud.get(h.s))/db),k=h.s+'v'+q,at=h.f+(join?':'+h.lane:':'+k)
   if(!groups.has(at))groups.set(at,{f:h.f,parts:new Map()});groups.get(at).parts.set(h.s,{k,s:h.s,g:loud.get(h.s)*10**(q*db/20),lane:h.lane})
  }
  const bank=new Map(),list=[...groups.values()].sort((a,b)=>a.f-b.f)
  for(const x of list){x.key=[...x.parts.values()].map(y=>y.k).sort().join('+');if(!bank.has(x.key))bank.set(x.key,x)}
  if(bank.size>max)continue
  let bytes=0;const samples=[],id=new Map(),energy=[]
  for(const [key,x] of bank){
   const P=[...x.parts.values()],n=Math.max(...P.map(y=>Math.floor(wave.get(y.s).length*part))),o=new Float32Array(n)
   for(const y of P){const w=wave.get(y.s),m=Math.floor(w.length*part),fade=part<1?Math.min(m,Math.round(to*.01)):0;for(let i=0;i<m;i++)o[i]+=w[i]*y.g*(m-i<fade?(m-i)/fade:1)}
   const s=toPages(o.map(sum));if(!s.length)continue
   samples.push(s);id.set(key,samples.length);bytes+=s.length
   const e=new Float32Array(Math.ceil(s.length/64)+1);for(let i=e.length-2;i>=0;i--){let q=0;for(let j=0;j<64;j++){const y=s[i*64+j]||0;q+=y*y}e[i]=e[i+1]+q}energy.push(e)
  }
  if(bytes>room)continue
  // The first free channel, so that channels 2 and 3 stay free for the effects of the game as often as possible.
  const lanes=Array.from({length:channels},(_,c)=>({c,id:0,f:0,parts:null})),plays=[];let cut=0
  const left=(l,f)=>{if(!l.id)return 0;const i=Math.floor((f-l.f)/60*to/64),e=energy[l.id-1];return i>=e.length?0:e[i]}
  for(const x of list){
   const n=id.get(x.key);if(!n)continue
   const same=lanes.find(l=>l.parts&&left(l,x.f)&&[...l.parts.keys()].every(s=>x.parts.has(s)))
   const l=same||lanes.find(l=>!left(l,x.f))||lanes.reduce((a,b)=>left(b,x.f)<left(a,x.f)?b:a)
   if(!same&&l.id&&left(l,x.f)>energy[l.id-1][0]*.1)cut++
   Object.assign(l,{id:n,f:x.f,parts:x.parts});plays.push([x.f,l.c,n])
  }
  const used=new Set(plays.map(p=>p[2]));if(used.size!==samples.length)throw Error('samples sem uso')
  return {samples,plays,info:{level,cut,bytes,channels:Math.max(...plays.map(p=>p[1]))+1}}
 }
 return null
}
// Least important first: these go back to FM when a song has more PCM sounds than a driver takes.
const PCM_RANK={55:0,0:1,1:1,2:1,24:1,25:1,29:1,30:1,47:2,106:3,107:3,14:4,45:4,116:4}
async function midiPackage(t,options,want,progress){
 const mark=midiLoop(t.bytes),E=mark.end,L=options.loopMidi===false?-1:mark.loop,cache=new Map(),out={end:E,loop:L,marked:mark.marked&&L>=0,tags:mark.tags,hz:60,notes:[]}
 let runs=0
 async function record(allowed){
  const key=[...allowed].sort().join();if(cache.has(key))return cache.get(key)
  const from=runs++?.6:0,image=await midiImage(t,options,allowed,p=>progress(from+p*.5)),r=await playOnCPU(image.rom,image.ram,E+4,p=>progress(from+(.3+.6*p)*(from?.5:1)))
  const x={image,list:r.list,pcm:options.engine===4?await hits04(t,r.list,E,options):hits06(t,image,E)};cache.set(key,x);return x
 }
 // Register writes by frame, and what changed after the loop point goes back to what it was there.
 function writes(list){
  const frames=Array.from({length:E},()=>[]),st=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)];let old=null
  for(let i=0;i<list.length;i+=3){
   const w=list[i+2],kind=w>>>24,f=Math.max(0,list[i]-1);if(f>=E)break
   if(old===null&&L>0&&f>=L)old=st.map(x=>x.slice())
   if(kind===2)frames[f].push([0x50,w&255])
   else if(kind===1){const q=w>>>16&1,r=w>>>8&255;if(r>=0x24&&r<=0x2b&&r!==0x28)continue;if(r!==0x28)st[q][r]=w&255;frames[f].push([0x52+q,r,w&255])}
  }
  if(L>0)frames[L].unshift(...goBack(old,st))
  for(const k of [0,1,2,4,5,6])frames[E-1].push([0x52,0x28,k]) // nothing rings over the jump
  return frames
 }
 // Registers of the loop point that changed until the end. The high part of a frequency goes before the low part.
 function goBack(old,st){
  const back=[],low=r=>(r&0xf4)===0xa0,key=r=>low(r)?r+4.5:r;if(!old)return back
  for(let q=0;q<2;q++)for(let r=0x30;r<0xb8;r++)if(old[q][r]>=0&&(old[q][r]!==st[q][r]||r>=0xa0&&r<0xb0))back.push([0x52+q,r,old[q][r]])
  if(old[0][0x22]>=0&&old[0][0x22]!==st[0][0x22])back.push([0x52,0x22,old[0][0x22]])
  return back.sort((a,b)=>a[0]-b[0]||key(a[1])-key(b[1]))
 }
 const all=await record(options.allowed)
 out.vgm=()=>{
  const {list}=all,time=f=>Math.round(f*NTSC_FRAME),events=[[0,0x52,0x2b,0x80]],T=[],V=[];let old=null;const st=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)]
  for(let i=0;i<list.length;i+=3){
   const w=list[i+2],kind=w>>>24,f=list[i]-1,at=Math.max(0,time(f+list[i+1]/CPU_FRAME));if(f>=E||at>=time(E))break
   if(kind===3)continue
   if(old===null&&L>0&&f>=L)old=st.map(x=>x.slice())
   if(kind===2)events.push([at,0x50,w&255])
   else{const q=w>>>16&1,r=w>>>8&255;if(r===0x2a&&!q){T.push(at);V.push(w&255)}else if(r!==0x2b){if(r!==0x28)st[q][r]=w&255;events.push([at,0x52+q,r,w&255])}}
  }
  if(L>0){const i=events.findIndex(e=>e[0]>=time(L));events.splice(i<0?events.length:i,0,...goBack(old,st).map(x=>[time(L),...x]))}
  for(const k of [0,1,2,4,5,6])events.push([time(E)-1,0x52,0x28,k])
  // The value of the DAC at the loop point, for the second pass.
  if(L>=0&&T.length){let i=T.findIndex(t=>t>=time(L));if(i<0)i=T.length;T.splice(i,0,time(L));V.splice(i,0,i?V[i-1]:128)}
  return writeVGM({events,dac:T.length?{time:Int32Array.from(T),value:Uint8Array.from(V)}:null,end:time(E),loop:L<0?-1:time(L),tags:options.tags?.(mark.tags)})
 }
 // For the drivers the PCM goes hit by hit. Too many sounds: the less important instruments go back to FM.
 out.song=async(half,limits)=>{
  const allowed=new Set(options.allowed);let r=all;const gone=[]
  for(;;){
   const s={hz:60,end:E,loop:L,frames:writes(r.list),samples:[],plays:[],rate:limits.to*(half?2:1),half,info:null}
   if(!r.pcm.hits.length)return s
   const x=fitHits(r.pcm,options.engine===4?SUM04:SUM06,limits)
   if(x){if(gone.length)x.info.gone=gone;return {...s,...x,plays:x.plays.map(p=>[...p,half])}}
   const g=[...new Set(r.pcm.hits.map(h=>h.p))].filter(p=>p>=0).sort((a,b)=>(PCM_RANK[a]??5)-(PCM_RANK[b]??5))[0]
   if(g===undefined)throw Error('os samples não couberam no driver');allowed.delete(g);gone.push(g);r=await record(allowed)
  }
 }
 return out
}

// ---- The package ------------------------------------------------------------------------------------------
const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i>>>1^(i&1?0xedb88320:0);return i})
function crc32Of(b){let c=-1;for(let i=0;i<b.length;i++)c=c>>>8^CRC_TABLE[(c^b[i])&255];return ~c>>>0}
// files: Map name -> bytes. Names are plain ASCII.
async function makeZip(files,progress=()=>{}){
 const parts=[],dir=[];let at=0,done=0;const d=new Date(),date=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate(),hour=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1
 for(const [name,data] of files){
  let body=data,method=0
  if(data.length>32&&typeof CompressionStream!=='undefined')try{const z=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());if(z.length<data.length){body=z;method=8}}catch{} // older browsers: stored
  const n=enc.encode(name),head=new Uint8Array(30+n.length),v=new DataView(head.buffer),c=new Uint8Array(46+n.length),w=new DataView(c.buffer),crc=crc32Of(data)
  v.setUint32(0,0x04034b50,true);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true)
  for(const [x,o] of [[v,4],[w,6]]){x.setUint16(o,20,true);x.setUint16(o+2,0x800,true);x.setUint16(o+4,method,true);x.setUint16(o+6,hour,true);x.setUint16(o+8,date,true);x.setUint32(o+10,crc,true);x.setUint32(o+14,body.length,true);x.setUint32(o+18,data.length,true);x.setUint16(o+22,n.length,true)}
  w.setUint32(42,at,true);head.set(n,30);c.set(n,46);parts.push(head,body);dir.push(c);at+=head.length+body.length;progress(++done/files.size)
 }
 const size=dir.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),v=new DataView(end.buffer)
 v.setUint32(0,0x06054b50,true);v.setUint16(8,dir.length,true);v.setUint16(10,dir.length,true);v.setUint32(12,size,true);v.setUint32(16,at,true)
 return new Blob([...parts,...dir,end],{type:'application/zip'})
}
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_+|_+$/g,'').toLowerCase()
function wavFile(pcm,rate){ // unsigned 8 bits, mono
 const o=new Uint8Array(44+align(pcm.length,2)),v=new DataView(o.buffer);o.set(enc.encode('RIFF'));v.setUint32(4,o.length-8,true);o.set(enc.encode('WAVEfmt '),8)
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate,true);v.setUint16(32,1,true);v.setUint16(34,8,true)
 o.set(enc.encode('data'),36);v.setUint32(40,pcm.length,true);o.fill(128,44);o.set(pcm,44);return o
}
// Recorded songs: the 8-bit sound that the ROM plays, out of DPCM-HQ when it is packed.
const HQ_STEPS=[[0,1,2,4,8,16,32,64,-128,-1,-2,-4,-8,-16,-32,-64],[-34,-21,-13,-8,-5,-3,-2,-1,0,1,2,3,5,8,13,21],[-20,-12,-8,-6,-4,-3,-2,-1,0,1,2,3,4,6,8,12]]
function recordedPCM(t){
 if(!t.hq)return t.bytes
 const b=t.bytes,n=b[3]*65536+b[4]*256+b[5],d=HQ_STEPS[b[8]>>4],o=new Uint8Array(n*2);let y=128
 for(let i=0;i<n*2;i++)o[i]=y=y+d[i&1?b[9+(i>>1)]&15:b[9+(i>>1)]>>4]&255
 return o
}
const PACKAGE_FORMATS=['vgm','xgc','xg2','wav','mid','fur']
// list: songs with the versions that go into the ROM. options: as in build(), and formats: {vgm,xgc,xg2,wav}, loopMidi.
// Returns {blob, files, songs, problems: [text]}. A format that fails leaves a note; the others go in.
async function buildPackage(list,options){
 const files=new Map(),songs=[],problems=[],res={xgm:[],xgm2:[]},want=options.formats,digits=list.length>99?3:2
 if(!PACKAGE_FORMATS.some(f=>want[f]))throw Error('Escolha pelo menos um formato para o pacote.')
 const step=async(i,p,name)=>{options.progress?.((i+Math.min(1,p))/list.length*.95,'Pacote · música '+(i+1)+' de '+list.length+' · '+name);await new Promise(r=>setTimeout(r,0))}
 for(let i=0;i<list.length;i++){
  const t=list[i],no=String(i+1).padStart(digits,'0'),plain=t.name.replace(/\.[^.]+$/,'').replace(/^\d{1,3}\s*[-._ ]\s*(?=\S)/,''),base=no+'_'+(slug(plain).slice(0,40).replace(/_$/,'')||'musica')
  await step(i,0,t.name)
  const tagsFor=own=>({title:own?.title||t.tags?.title||plain,game:t.tags?.game||t.album?.name||'',author:own?.author||t.tags?.author||'',date:t.tags?.date||'',system:'Sega Mega Drive / Genesis'})
  const names=versionNames(t),versions=t.kind===2||t.kind===3?[t.bytes,...t.alts||[]].map((b,k)=>({bytes:b,label:names[k]?.replace(' (A)','')||'',file:base+(k?'_'+slug(names[k].replace(' (A)','')):'')})):[{bytes:t.bytes,label:'',file:base}]
  for(let k=0;k<versions.length;k++){
   const x=versions[k];x.nice=no+' '+(plain+(k?' ('+x.label+')':'')).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,90);const info={no:i+1,name:t.name,label:x.label,file:x.file,sizes:{},notes:[]};songs.push(info)
   const inner=p=>step(i,(k+p)/versions.length,t.name),fail=(f,e)=>{const m=f+': '+e.message;info.notes.push(m);problems.push(t.name+(x.label?' · '+x.label:'')+' — '+m)}
   const put=(kind,b)=>{
    const [dir,ext]=kind==='xgc'?['xgm','xgc']:kind==='xg2'?['xgm2','xg2']:['vgm','vgm'];files.set(dir+'/'+(kind==='vgm'?x.nice:x.file)+'.'+ext,b);info.sizes[kind]=b.length
    if(kind!=='vgm')res[dir].push('BIN mus_'+x.file+' "'+x.file+'.'+ext+'" 256 256 0 NONE TRUE')
   }
   const time=(s,marked)=>{const per=1000/s.hz;Object.assign(info,{ms:s.end*per,frames:s.end,loop:s.loop,loopMs:s.loop*per,hz:s.hz,marked})}
   const samples=(s)=>{if(!want.wav||!s?.samples?.length)return;const used=new Map();for(const [,,id,half] of s.plays)if(id&&!used.has(id))used.set(id,half);let n=0
    for(const [id,half] of [...used].sort((a,b)=>a[0]-b[0])){const y=s.samples[id-1];if(!y?.length)continue;const r=s.rate===XGM_RATE?14000:half?6650:13300;files.set('wav/'+x.file+'/'+String(++n).padStart(3,'0')+'.wav',wavFile(Uint8Array.from(y,q=>q+128),r))}
    info.sizes.wav=n}
   // Furnace (fur-out.js): the song as it was written when its notes are at hand, or this version of it.
   const fur=async(s=null)=>{if(want.fur&&!t.saturn)try{const o=await songFUR(t,s,tagsFor());files.set('furnace/'+x.nice+'.fur',o.bytes);info.sizes.fur=o.bytes.length}catch(e){fail('FUR',e)}}
   const written=t.kind===7||t.kind===4||t.kind===5||t.master&&!k&&!t.slow;if(written){await fur();if(!PACKAGE_FORMATS.some(f=>f!=='fur'&&want[f]))continue}
   if(want.mid&&!k&&canMIDI(t))try{const m=trackMIDI(t,await fluidKit(),plain);files.set('mid/'+x.nice+'.mid',m);info.sizes.mid=m.length;if(canMIDI2(t))files.set('mid/'+x.nice+' (YM2413 + SN7).mid',await trackMIDI2(t,await fluidKit(),plain+' (YM2413 + SN7)'))}catch(e){fail('MIDI',e)}
   if(t.kind===2||t.kind===3){
    // What the ROM plays, note by note: the same data for its own driver, translated for the others.
    let s;try{s=t.kind===3?songOfXG2(x.bytes):songOfXGC(x.bytes);time(s)}catch(e){fail('VGM/XGC',e)}
    if(want.vgm&&s)try{put('vgm',songVGM(s,tagsFor()))}catch(e){fail('VGM',e)}
    if(want.xgc)try{if(t.kind===2)put('xgc',x.bytes);else if(s)put('xgc',songXGC(s))}catch(e){fail('XGC',e)}
    if(want.xg2)try{put('xg2',t.kind===3?x.bytes:await xgcToXG2(x.bytes))}catch(e){fail('XG2',e)}
    if(s){samples(s);if(!written)await fur(s)}
   }else if(t.kind===7){
    // Songs of samples: already mixed into one PCM channel, for games (song-files.js).
    let s;try{s=songOfSamples(t);time(s);info.mixed=s.info}catch(e){fail('VGM/XGC/XG2',e);continue}
    if(want.vgm)try{put('vgm',songVGM(s,tagsFor()))}catch(e){fail('VGM',e)}
    await inner(.5)
    if(want.xgc)try{put('xgc',songXGC(s))}catch(e){fail('XGC',e)}
    if(want.xg2)try{put('xg2',await songXG2(s))}catch(e){fail('XG2',e)}
    samples(s)
   }else if(t.kind===1){
    let m;try{m=await midiPackage(t,{...options,tags:tagsFor},want,p=>inner(p*.8))}catch(e){fail('MIDI',e);continue}
    time(m,m.marked);await inner(.8)
    if(want.vgm)try{put('vgm',m.vgm())}catch(e){fail('VGM',e)}
    const midi4=options.engine===4,make=async(kind,half,limits,write)=>{
     const y=await m.song(half,limits);put(kind,await write(y))
     if(y.info){info.pcm??={};info.pcm[kind]=y.info;if(y.info.gone)info.notes.push(kind.toUpperCase()+': '+say_(y.info.gone))}
     return y
    },say_=g=>'programas MIDI '+g.map(x=>x+1).join(', ')+' tocam em FM para caber no driver'
    let y=null
    if(want.xgc)try{y=await make('xgc',false,{to:XGM_RATE,channels:4,max:62,room:midi4?0x50000:0x100000},songXGC)}catch(e){fail('XGC',e)}
    await inner(.9)
    // The drums of 04G are 7 kHz: half rate in XGM2 keeps them, at half the size.
    if(want.xg2)try{y=await make('xg2',midi4,{to:midi4?XGM2_RATE/2:XGM2_RATE,channels:3,max:midi4?61:120,room:midi4?0x30000:0x100000},songXG2)}catch(e){fail('XG2',e)}
    if(y)samples(y.half?{...y,rate:XGM2_RATE}:y)
    if(want.fur){if(!y)try{y=await m.song(false,{to:XGM2_RATE,channels:3,max:120,room:0x100000})}catch(e){fail('FUR',e)}if(y)await fur(y.half?{...y,rate:XGM2_RATE}:y)}
   }else if(t.kind===5){
    const pcm=recordedPCM(t),rate=t.rate;Object.assign(info,{ms:pcm.length*1000/rate,loop:-1,recorded:true})
    if(want.vgm)put('vgm',pcmVGM(pcm,rate,tagsFor()))
    if(want.wav||want.xgc||want.xg2){
     // A song in one sample: the WAV resource of SGDK converts it for each driver.
     files.set('wav/'+x.file+'.wav',wavFile(pcm,rate));info.sizes.wav=1
     if(want.xgc)res.xgm.push('WAV mus_'+x.file+' "../wav/'+x.file+'.wav" XGM');if(want.xg2)res.xgm2.push('WAV mus_'+x.file+' "../wav/'+x.file+'.wav" XGM2')
    }
   }else{
    const d=trackDuration(t);Object.assign(info,{ms:d.ms,loop:-1,mod:true});files.set('mod/'+x.file+'.mod',x.bytes);info.sizes.mod=x.bytes.length
   }
  }
 }
 const head='// MDMusic Studio - https://bollux78.github.io/tile-palette-studio/mdmusic/'
 if(res.xgm.length)files.set('xgm/resources.res',enc.encode([head,'// XGM driver (SGDK): XGM_startPlay(name)',...res.xgm,''].join('\n')))
 if(res.xgm2.length)files.set('xgm2/resources.res',enc.encode([head,'// XGM2 driver (SGDK 2.00 or newer): XGM2_play(name)',...res.xgm2,''].join('\n')))
 const heard=[...files.keys()].filter(n=>n.endsWith('.vgm'));if(heard.length>1)files.set('vgm/playlist.m3u8',enc.encode('#EXTM3U\r\n'+heard.map(n=>n.slice(4)).join('\r\n')+'\r\n'))
 const all=new Map([['README.txt',enc.encode('\ufeff'+packageReadme(songs,options,res).join('\r\n'))],...files])
 options.progress?.(.95,'Compactando o pacote…')
 return {blob:await makeZip(all,p=>options.progress?.(.95+.05*p,'Compactando o pacote…')),files:all,songs,problems}
}
const packageClock=ms=>{const n=Math.round(ms/10);return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')}
function packageReadme(songs,options,res){
 const kb=n=>Math.ceil(n/1024)+' KB',first=k=>{const l=res[k].find(x=>x.startsWith('BIN'));return l?l.split(' ')[1]:'mus_01'},midi=songs.some(x=>/\.(mid|midi|smf)$/i.test(x.name)),half=songs.some(x=>x.pcm?.xg2)&&options.engine===4
 const table=(en)=>songs.flatMap(x=>{
  const o=[x.file+'  ('+x.name+(x.label?' · '+x.label:'')+')']
  if(x.ms!=null)o.push('  '+(en?'length ':'duração ')+packageClock(x.ms)+(x.frames?' = '+x.frames+(en?' frames at ':' quadros a ')+x.hz+' Hz':''))
  if(x.loop>=0)o.push('  '+(en?'loop: back to ':'loop: volta para ')+packageClock(x.loopMs)+(en?' (frame ':' (quadro ')+x.loop+')'+(x.marked?(en?', marked in the MIDI file':', marcado no MIDI'):''));else if(!x.mod)o.push('  '+(en?'no loop':'sem loop'))
  const z=x.sizes,l=[];if(z.vgm)l.push('VGM '+kb(z.vgm));if(z.xgc)l.push('XGC '+kb(z.xgc));if(z.xg2)l.push('XG2 '+kb(z.xg2));if(z.wav)l.push('WAV: '+z.wav);if(z.mid)l.push('MIDI '+kb(z.mid));if(z.fur)l.push('Furnace '+kb(z.fur));if(z.mod)l.push('MOD '+kb(z.mod))
  if(l.length)o.push('  '+l.join(' · '))
  if(x.recorded)o.push('  '+(en?'a recording: play it as a sample, not as a song':'é uma gravação: toque como sample, não como música'))
  if(x.mixed?.pieces)o.push('  '+(en?'all its samples are mixed into PCM channel 1; the others are free for the effects of the game':'todas as amostras já vão somadas no canal PCM 1; os outros ficam livres para os efeitos do jogo'))
  if(x.mod)o.push('  '+(en?'the drivers of SGDK do not play modules: the original file is in mod/':'os drivers do SGDK não tocam módulos: o arquivo original está em mod/'))
  for(const m of x.notes)o.push('  ! '+(en?packageEnglish(m):m))
  return [...o,'']
 })
 const line='='.repeat(78)
 const code=(n,play)=>['  #include <genesis.h>','  #include "resources.h"','','  int main(bool hardReset)','  {','      '+play+'('+n+');','      while (TRUE)','          SYS_doVBlankProcess();','      return 0;','  }']
 const PT=['MDMUSIC STUDIO: MÚSICAS',line,'',
 'vgm/    para ouvir no computador ou celular (VGMPlay, foobar2000, Winamp...); playlist.m3u8 abre todas. A percussão PCM já vai',
 '        misturada como no console, em dados de DAC. Não use estes VGM no rescomp: ele não acha os samples.',
 'xgm/    .xgc prontos para o driver XGM do SGDK (4 canais de PCM a 14 kHz, até 63 samples).',
 'xgm2/   .xg2 prontos para o driver XGM2 do SGDK 2.00 ou mais novo (3 canais de PCM a 13,3 ou 6,65 kHz).',
 '        É o mesmo arquivo que o xgm2tool grava com a extensão .xgc; aqui ela é .xg2 para não confundir.',
 'wav/    os samples de cada música, 8 bits mono, na frequência do driver.',
 'furnace/ .fur, para editar no Furnace: notas, instrumentos e samples. As amostras ficam num chip ES5506, à parte.','',
 'COMO USAR NO SGDK','',
 '1. Escolha um driver e copie o conteúdo da pasta (xgm2/ ou xgm/) para a pasta res/ do seu projeto.',
 '   Músicas gravadas (linhas WAV) também precisam da pasta wav/, ao lado de res/.',
 '2. O rescomp lê o resources.res e cria o resources.h. As linhas são BIN, porque os arquivos já estão',
 '   compilados. O resultado é igual ao de uma linha XGM ou XGM2.','3. Toque a música:','']
 const EN=['MDMUSIC STUDIO: SONGS',line,'',
 'vgm/    to listen on a computer or phone (VGMPlay, foobar2000, Winamp...); playlist.m3u8 opens them all. The PCM drums are already',
 '        mixed as on the console, as DAC data. Do not feed these VGMs to rescomp: it cannot find the samples.',
 'xgm/    .xgc ready for the XGM driver of SGDK (4 PCM channels at 14 kHz, up to 63 samples).',
 'xgm2/   .xg2 ready for the XGM2 driver of SGDK 2.00 or newer (3 PCM channels at 13.3 or 6.65 kHz).',
 '        It is the file that xgm2tool writes with the extension .xgc; here it is .xg2 to tell them apart.',
 'wav/    the samples of each song, 8-bit mono, at the rate of the driver.',
 'furnace/ .fur, to edit in Furnace: notes, instruments and samples. The samples are on a chip of their own, an ES5506.','',
 'HOW TO USE IT IN SGDK','',
 '1. Choose a driver and copy the contents of its folder (xgm2/ or xgm/) to the res/ folder of your project.',
 '   Recorded songs (WAV lines) also need the wav/ folder, next to res/.',
 '2. rescomp reads resources.res and writes resources.h. The lines are BIN because the files are already',
 '   compiled. The result is the same as that of an XGM or XGM2 line.','3. Play the song:','']
 const tail=en=>{
  const o=[''];if(res.xgm2.length)o.push(...code(first('xgm2'),'XGM2_play'),'');if(res.xgm.length)o.push(en?'  With the XGM driver: XGM_startPlay('+first('xgm')+');':'  Com o driver XGM: XGM_startPlay('+first('xgm')+');','')
  o.push(...(en?['Songs with a loop repeat forever. To play once: XGM2_setLoopNumber(0) or XGM_setLoopNumber(0).','Sound effects: leave PCM channel 1 to the music and use the others (XGM2_playPCM, XGM_startPlayPCM).']
   :['Músicas com loop repetem sem parar. Para tocar uma vez: XGM2_setLoopNumber(0) ou XGM_setLoopNumber(0).','Efeitos sonoros: deixe o canal PCM 1 para a música e use os outros (XGM2_playPCM, XGM_startPlayPCM).']))
  if(midi)o.push('',...(en?['MIDI: played by the '+(options.engine===4?'04G':'06E')+' engine, the one chosen for the ROM. The loop goes from a "loopStart" marker','or controller 111 to "loopEnd" or the end; without marks, the whole song repeats.',...(half?['The drums of this engine are 7 kHz; in the XG2 they play at half rate (6.65 kHz).']:[])]
   :['MIDI: tocado pela engine '+(options.engine===4?'04G':'06E')+', a mesma escolhida para a ROM. O loop vai do marcador "loopStart"','ou do controle 111 até "loopEnd" ou o fim; sem marcas, a música inteira repete.',...(half?['A bateria desta engine tem 7 kHz; no XG2 ela toca em meia velocidade (6,65 kHz).']:[])]))
  o.push('',en?'SONGS':'MÚSICAS','',...table(en));return o
 }
 return [...PT,...tail(false).slice(1),'','',...EN,...tail(true).slice(1),
  'MDMusic Studio: https://bollux78.github.io/tile-palette-studio/mdmusic/','Drivers XGM / XGM2: SGDK, Stephane Dallongeville (MIT) - https://github.com/Stephane-D/SGDK',...(songs.some(x=>x.sizes.fur)?['Furnace: baseado em / based on Chiptune Studio, Luc Niemann (GPL-3.0-or-later) - https://github.com/LucNiemann/registro-gamer']:[]),...(midi?['Bateria / drums: FluidR3 GM, Frank Wen (MIT).','Bancos FM / FM banks: DMXOPN2, Wohlstand XG, GS Papiezak (MIT).']:[]),'']
}
const packageEnglish=s=>typeof toEnglish==='function'?s.replace(/^([A-Z0-9/]+: )?(.*)$/s,(_,a,b)=>(a||'')+toEnglish(b)):s

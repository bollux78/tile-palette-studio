// Drums of the MIDI engine (FluidR3 GM, 14 kHz) for the enhanced versions of VGM songs.
// XGM and XGM2 play them on the DAC (FM6). PCM channels have no volume, so each
// loudness step used by a song is a separate sample.
const FLUID_DRUM={kick:36,snare:38,snare2:40,stick:37,hat:42,open:46,ride:51,crash:49,tom1:41,tom2:43,tom3:45,tom4:47,tom5:48,tom6:50}
const FLUID_RANK={hat:0,open:1,ride:1,crash:2,tom1:2,tom2:2,tom3:2,tom4:2,tom5:2,tom6:2,stick:3,snare:3,snare2:3,kick:4}
// Which of the six Fluid toms plays each pitch (Hz). The most common pitch gets the tom of its
// own size, so a surdo stays deep; the others go up or down from there as in the song.
function fluidToms(list){
 if(!list.length)return []
 // 200 Hz: the usual centre of FM toms, played by the third Fluid tom.
 const st=list.map(f=>12*Math.log2(Math.max(20,f)/200)),count=new Map()
 for(const x of st){const k=Math.round(x);count.set(k,(count.get(k)||0)+1)}
 const main=[...count].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0],home=Math.max(1,Math.min(6,Math.round(3+main/4)))
 // Keep the frequent pitches of a fill apart: move the whole set if some would fall outside.
 const id=st.map(x=>home+Math.round((x-main)/2.4)),often=id.filter((x,i)=>count.get(Math.round(st[i]))>=Math.max(1,list.length*.08))
 const lo=Math.min(...often),hi=Math.max(...often),k=hi>6?Math.max(1-lo,6-hi):lo<1?Math.min(6-hi,1-lo):0
 return id.map(x=>'tom'+Math.max(1,Math.min(6,x+k)))
}
let fluidKitCache=null
function fluidKit(){
 return fluidKitCache??=loadAsset('fluid/128.pcm').then(b=>{
  const v=new DataView(b.buffer,b.byteOffset,b.length),kit={}
  for(const [name,n] of Object.entries(FLUID_DRUM)){
   const wave=Float32Array.from(b.subarray(v.getUint32(n*4),v.getUint32(n*4+4)),x=>(x-128)/128)
   kit[name]={wave,rms:drumRms(wave)}
  }
  return kit
 }).catch(e=>{fluidKitCache=null;throw e})
}
// Loudness of the first 100 ms.
function drumRms(w,rate=14000){const n=Math.min(w.length,Math.round(rate/10));let s=0;for(let i=0;i<n;i++)s+=w[i]*w[i];return Math.sqrt(s/Math.round(rate/10))}
// hits: {t, kind, gain (1 = one full scale FM operator)}. Returns samples (256-byte pages) and plays [t, channel, id].
function drumBank(hits,kit,{max=63,channels=[0,1,2,3],rate=14000}={}){
 const bank=new Map()
 for(const h of hits){
  h.step=Math.max(-14,Math.min(1,Math.round(20*Math.log10(Math.max(.001,h.gain))/2)))
  h.key=h.kind+h.step;if(!bank.has(h.key))bank.set(h.key,{kind:h.kind,step:h.step,count:0});bank.get(h.key).count++
 }
 const list=[...bank.entries()].sort((a,b)=>b[1].count-a[1].count).slice(0,max),samples=[],id=new Map()
 for(const [key,x] of list){
  const src=kit[x.kind].wave,step=13983/rate,n=Math.floor((src.length-1)/step),g=127*10**(x.step/10),out=new Int8Array(Math.ceil(n/256)*256)
  for(let i=0;i<n;i++){const p=i*step,j=Math.floor(p),y=(src[j]+(src[j+1]-src[j])*(p-j))*g*Math.min(1,(n-i)/32);out[i]=Math.max(-127,Math.min(127,Math.round(y)))}
  samples.push(out);id.set(key,samples.length)
 }
 for(const [key,x] of bank)if(!id.has(key)){const near=list.map(([,y],i)=>[y.kind===x.kind?Math.abs(y.step-x.step):99,i+1]).sort((a,b)=>a[0]-b[0])[0];id.set(key,near[1])}
 const lanes=channels.map(c=>({c,end:-1,kind:''})),plays=[]
 for(const h of [...hits].sort((a,b)=>a.t-b.t||FLUID_RANK[b.kind]-FLUID_RANK[a.kind])){
  const n=id.get(h.key),l=lanes.find(l=>l.kind===h.kind&&l.end>h.t)||lanes.find(l=>l.end<=h.t)||[...lanes].sort((a,b)=>FLUID_RANK[a.kind]-FLUID_RANK[b.kind])[0]
  if(l.end>h.t&&l.kind!==h.kind&&FLUID_RANK[l.kind]>FLUID_RANK[h.kind])continue
  l.kind=h.kind;l.end=h.t+Math.ceil(samples[n-1].length*60/rate);plays.push([h.t,l.c,n,h.stop&&h.stop<l.end?h.stop:0])
 }
 // Early stops, unless the channel already moved on.
 plays.forEach(([t,c,,stop],i)=>{if(stop&&!plays.slice(i+1).some(x=>x[1]===c&&x[2]&&x[0]>=t&&x[0]<=stop))plays.push([stop,c,0])})
 plays.sort((a,b)=>a[0]-b[0])
 return {samples,plays}
}
// Same, on a single PCM channel: hits that overlap become premixed samples. The XGM2 driver
// falls behind on dense songs when it has to mix two or three channels itself.
function drumMix(hits,kit,{max=30,channel=0,rate=13300}={}){
 const step=h=>Math.max(-14,Math.min(1,Math.round(20*Math.log10(Math.max(.001,h.gain))/2))),r=13983/rate
 const frames=k=>Math.ceil((kit[k].wave.length-1)/r*60/rate),times=new Map(),bank=new Map()
 for(const h of hits){if(!times.has(h.t))times.set(h.t,new Map());const m=times.get(h.t);if(!m.has(h.kind)||m.get(h.kind)<step(h))m.set(h.kind,step(h));if(h.stop)m.stop=h.stop}
 const events=[...times].sort((a,b)=>a[0]-b[0]);let live=[]
 for(const e of events){
  const [t,m]=e,fresh=[...m].map(([k,s])=>[k,s,0]).sort()
  live=live.filter(x=>t<x.stop&&t-x.t<frames(x.k)-1&&!m.has(x.k))
  const tails=live.map(x=>[x.k,x.s,t-x.t]).sort(),key=p=>p.map(x=>x.join(':')).join()
  e.alone=key(fresh);e.mixed=key([...fresh,...tails])
  for(const [k,p] of [[e.alone,fresh],[e.mixed,[...fresh,...tails]]]){if(!bank.has(k))bank.set(k,{parts:p,count:0,need:false});bank.get(k).count++}
  bank.get(e.alone).need=true
  for(const [k,s] of m)live.push({k,s,t,stop:m.stop||Infinity})
 }
 const size=x=>Math.max(...x.parts.map(([k,,d])=>kit[k].wave.length/r-d*rate/60));let bytes=0
 const list=[...bank].sort((a,b)=>b[1].need-a[1].need||b[1].count/size(b[1])-a[1].count/size(a[1])).filter(([,x])=>x.need||(bytes+=size(x))<65536&&x.count>1).slice(0,max),samples=[],id=new Map()
 for(const [key,x] of list){
  const n=Math.max(...x.parts.map(([k,,d])=>Math.floor((kit[k].wave.length-1)/r)-Math.round(d*rate/60))),out=new Int8Array(Math.ceil(n/256)*256),y=new Float32Array(n)
  for(const [k,s,d] of x.parts){
   const src=kit[k].wave,g=127*10**(s/10),o=Math.round(d*rate/60),z=Math.floor((src.length-1)/r)
   for(let i=0;i<z-o;i++){const p=(i+o)*r,j=Math.floor(p);y[i]+=(src[j]+(src[j+1]-src[j])*(p-j))*g*Math.min(1,(z-o-i)/32)*(d?Math.min(1,(i+8)/16):1)}
  }
  for(let i=0;i<n;i++)out[i]=Math.max(-127,Math.min(127,Math.round(y[i])))
  samples.push(out);id.set(key,samples.length)
 }
 const near=e=>id.get(e.mixed)??id.get(e.alone)??1,plays=[]
 events.forEach((e,i)=>{
  const [t,m]=e,n=near(e);plays.push([t,channel,n])
  if(m.stop&&m.stop<t+samples[n-1].length*60/rate&&!(events[i+1]?.[0]<=m.stop))plays.push([m.stop,channel,0])
 })
 return {samples,plays}
}
// frames[t]: list of [type, data...] as in psg.js; plays from drumBank.
function buildXGC(frames,last,loop,{samples=[],plays=[]}={}){
 const head=new Uint8Array(256),h=new DataView(head.buffer);let size=0
 for(let j=0;j<63;j++){
  const s=samples[j];if(!s){h.setUint16(j*4,65535,true);head[j*4+2]=1;continue}
  h.setUint16(j*4,size/256,true);h.setUint16(j*4+2,s.length/256,true);size+=s.length
 }
 h.setUint16(252,size/256,true);head[254]=1
 const pcm=new Map();for(const [t,c,id] of plays){if(!pcm.has(t))pcm.set(t,[]);pcm.get(t).push([160+c*2,id])}
 const data=[];let target=-1
 for(let t=0;t<=last;t++){
  if(t===loop)target=data.length
  const f=frames[t]||[],ops=[]
  for(let k=0;k<f.length;){
   const [type,...args]=f[k++],max=type===24?4:type===16?8:16;let n=1
   while(n<max&&f[k]?.[0]===type){args.push(...f[k++].slice(1));n++}
   ops.push([(type+n-1)*2,...args])
  }
  ops.push(...pcm.get(t)||[])
  if(t===last)ops.push(target<0?[254]:[252,target&255,target>>8&255,target>>16&255])
  let packet=[]
  for(const op of ops){if(packet.length+op.length>250){data.push(packet.length+2,...packet,250);packet=[]}packet.push(...op)}
  data.push(packet.length+1,...packet)
 }
 if(size+260+data.length>0x1fff00)throw Error('XGC acima do limite')
 const out=new Uint8Array(260+size+data.length);out.set(head);let off=256
 for(const s of samples){out.set(new Uint8Array(s.buffer,s.byteOffset,s.length),off);off+=s.length}
 new DataView(out.buffer).setUint32(off,data.length,true);out.set(data,off+4);return out
}

// Songs of samples (modules, VGM with streams) as files for games: VGM, XGC and XG2. MDMusic, GPL-3.0-or-later.
// In a game the 68000 has no time to mix. Here all the samples are mixed beforehand into one PCM channel, cut in stretches of whole
// frames, and what repeats is kept once: the drivers of SGDK play it as it is, and the other PCM channels stay free for the effects of
// the game. The FM and the PSG go as notes. An idea of Luc Niemann (29/12).
const MIX=44100,MIX_FRAME=735
// Without what the rate below cannot carry. ratio: over 1, how much faster than the output the sample is read.
function mixSoft(x,ratio){
 if(ratio<1.05)return x
 const R=Math.ceil(6*ratio),h=Float32Array.from({length:2*R+1},(_,i)=>{const u=i-R,z=Math.PI*u/ratio;return (z?Math.sin(z)/z:1)*(.5+.5*Math.cos(Math.PI*u/(R+1)))}),sum=h.reduce((a,v)=>a+v,0),o=new Float32Array(x.data.length),n=x.end,at=i=>i<0?x.loop===0?x.data[(i%n+n)%n]:0:i<n?x.data[i]:x.loop>=0?x.data[x.loop+(i-n)%(n-x.loop)]:0
 for(let i=0;i<n;i++){let s=0;for(let k=-R;k<=R;k++)s+=at(i+k)*h[k+R];o[i]=s/sum}
 return {...x,data:o}
}
// All the notes, mixed at 44.1 kHz: a frame has a whole number of points there, so what the song repeats comes out the same.
function mixNotes(notes,end){
 const N=Math.ceil(end*MIX),out=new Float32Array(N+1),top=new Map(),soft=new Map()
 for(const n of notes)top.set(n.key,Math.max(top.get(n.key)||0,...n.rate.map(q=>q[1])))
 for(const n of notes){
  if(!soft.has(n.key))soft.set(n.key,mixSoft(n.pcm,top.get(n.key)/13317))
  const x=soft.get(n.key),d=x.data,turn=x.loop>=0?x.end-x.loop:0,a=Math.round(n.t*MIX),z=Math.min(N,Math.round(Math.min(n.off,end)*MIX)),fade=n.goes?0:Math.min(110,z-a)
  let p=n.from||0,vi=0,ri=0,vol=n.vol[0][1],step=n.rate[0][1]/MIX,nv=n.vol[1]?Math.round(n.vol[1][0]*MIX):1/0,nr=n.rate[1]?Math.round(n.rate[1][0]*MIX):1/0,want=vol
  for(let i=a;i<z;i++){
   while(i>=nv){want=n.vol[++vi][1];nv=n.vol[vi+1]?Math.round(n.vol[vi+1][0]*MIX):1/0}
   while(i>=nr){step=n.rate[++ri][1]/MIX;nr=n.rate[ri+1]?Math.round(n.rate[ri+1][0]*MIX):1/0}
   vol+=(want-vol)*.05
   while(turn&&p>=x.end)p-=turn
   if(!turn&&p>=x.end)break
   const k=p|0,f=p-k,u=k+1<x.end?d[k+1]:turn?d[x.loop]:0,y=d[k]*(1-f)+u*f
   if(i>=0)out[i]+=y*vol*(z-i<fade?(z-i)/fade:1);p+=step
  }
 }
 return out
}
// The samples of the pieces: kinds = [{f: first frame, n: frames}].
function mixRender(x,kinds,half,gain){
 const F=MIX_FRAME
 // Each piece goes a little past its end, until the next one enters.
 const HZ=half?13317/2:13317,k=MIX/HZ,R=Math.ceil(8*k),h=Float32Array.from({length:R*32+1},(_,i)=>{const u=i/32,z=Math.PI*u/k*.96;return (z?Math.sin(z)/z:1)*(.5+.5*Math.cos(Math.PI*u/R))})
 return kinds.map(({f,n})=>{const m=Math.ceil((n/59.9227*HZ+60)/256)*256,o=new Int8Array(m);let e=0
  for(let i=0;i<m;i++){const p=f*F+i*k,a=Math.ceil(p-R),b=Math.floor(p+R);let s=0,w=0;for(let j=a;j<=b;j++){const c=h[Math.abs(j-p)*32|0];w+=c;s+=(x[j]||0)*c}
   let y=s/w*gain;const q=Math.abs(y);if(q>110)y=Math.sign(y)*(110+17*Math.tanh((q-110)/17));o[i]=Math.max(-127,Math.min(127,Math.round(y)))}
  return o})
}
// The mix as pieces for one PCM channel: {samples, plays: [[frame, 0, number, half]], half}. gain: steps of the driver for an amplitude of 1.
function mixPieces(x,frames,loop,gain){
 const F=MIX_FRAME,power=new Float64Array(frames),sig=new Float32Array(frames*8)
 for(let f=0;f<frames;f++)for(let k=0;k<8;k++){let s=0;for(let i=0;i<92;i++){const v=x[f*F+k*92+i]||0;s+=v*v}power[f]+=s;sig[f*8+k]=Math.sqrt(s)}
 // At which distances does the song repeat itself?
 const score=[];for(let l=24;l<Math.min(frames-1,1200);l++){let n=0,all=0;for(let f=0;f+l<frames;f+=2){const p=f*8,q=(f+l)*8;let d=0,w=0;for(let k=0;k<8;k++){d+=Math.abs(sig[p+k]-sig[q+k]);w+=sig[p+k]+sig[q+k]}if(w>.4){all++;if(d<w*.02)n++}}score.push([n/Math.max(1,all),l])}
 score.sort((a,b)=>b[0]-a[0]||a[1]-b[1]);const steps=new Set([128]);for(const [n,l] of score.slice(0,8))if(n>.03)for(let k=1;k<=24;k++)if(l%k===0&&l/k>=24&&l/k<=256)steps.add(l/k)
 const same=(a,b,n)=>{ // stretches of n frames
  let p=0,q=0;for(let f=0;f<n;f++){p+=power[a+f];q+=power[b+f]}if(Math.abs(p-q)>Math.max(p,q)*.03+1e-3)return false
  let e=0;const lim=Math.max(p,q)*3e-4+n*2e-3;for(let i=0;i<n*F;i+=3){const d=(x[a*F+i]||0)-(x[b*F+i]||0);e+=d*d;if(e*3>lim)return false}return true}
 const plan=step=>{
  const cuts=[];for(let f=0;f<(loop>0?loop:frames);f+=step)cuts.push(f);if(loop>0)for(let f=loop;f<frames;f+=step)cuts.push(f)
  const kinds=[],plays=[];let size=0
  cuts.forEach((f,c)=>{const n=(cuts[c+1]??frames)-f;let p=0;for(let k=0;k<n;k++)p+=power[f+k];if(p<n*F*3e-7){plays.push([f,0]);return}
   let i=kinds.findIndex(k=>k.n>=n&&same(k.f,f,n));if(i<0){kinds.push({f,n});size+=n;i=kinds.length-1}plays.push([f,i+1])})
  return {step,kinds,plays,size}
 }
 const fits=(p,half)=>p.kinds.length<=(half?60:120)&&p.size*222.3*(half?.5:1)+p.kinds.length*300<0x1fff00-160000
 let best=null;for(const half of [false,true]){for(const s of [...steps,192,256,360,540]){const p=plan(s);if(fits(p,half)&&(!best||p.size+p.kinds.length*2<best.size+best.kinds.length*2))best={...p,half}}if(best)break}
 if(!best)throw Error('as amostras da música não cabem nos 2 MiB do driver')
 const samples=mixRender(x,best.kinds,best.half,gain)
 return {samples,half:best.half,plays:best.plays.map(([f,id])=>[f,0,id,best.half]),step:best.step,seconds:best.size/60}
}
// Writes [time in 1/44100 s, where, register, value] by frame, as devkit.js has them.
function writesByFrame(list,frames){
 const o=[];for(const [t,q,r,v] of list){const f=Math.max(0,Math.min(frames-1,Math.floor(t/MIX_FRAME+1e-6)));(o[f]??=[]).push(q===1?[0x50,v]:[0x52+(q>>1),r,v])}return o
}
// A song of the player as songOfXG2 gives it: {hz, end, loop, frames, samples, plays, rate, half}.
function songOfSamples(t){
 const s=moduleHeard(t.smp),end=Math.max(2,Math.round(s.end*60)),loop=s.loop>=0?Math.min(end-1,Math.round(s.loop*60)):-1,chips=s.raw?moduleRaw(s):moduleChips(s),notes=chips.keep.map(n=>({...n,pcm:s.pcm.get(n.key)}))
 const mix=mixNotes(notes,end/60);let top=0;{const h=new Uint32Array(4097);for(const v of mix)h[Math.min(4096,Math.abs(v)*1024|0)]++;let over=mix.length*.0002,i=4096;while(i>1&&(over-=h[i])>=0)i--;top=i/1024}
 let gain=Math.min(127,top>.002?118/top:127,chips.need>1e-6?118/chips.need:127);if(!s.raw)gain=Math.min(top>.002?118/top:1/0,chips.need>1e-6?118/chips.need:1/0)
 if(chips.snap)gain=chips.snap(gain)
 let list
 if(s.raw)list=rawWrites(s.raw,Math.max(0,Math.round(-8*Math.log2(gain/127))))
 else{const {slots}=chips.writes(gain,-1),run=MD8.run/MD8.rate*44100;list=[];slots.forEach((l,i)=>{for(const [,w,r,v] of l)list.push([i*run,w,r,v])})}
 const frames=writesByFrame(list,end),pcm=top>.002?mixPieces(mix,end,loop,gain):{samples:[],plays:[],half:false};(frames[0]??=[]).unshift([0x50,0x9f],[0x50,0xbf],[0x50,0xdf],[0x50,0xff],...[0,1,2,4,5].map(k=>[0x52,0x28,k]))
 return {hz:60,end,loop,frames,samples:pcm.samples,plays:pcm.plays,half:pcm.half,rate:13317,info:{step:pcm.step,seconds:pcm.seconds,pieces:pcm.samples.length}}
}

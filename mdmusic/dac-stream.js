// Games that mix their samples while they play send one stream to the DAC of the YM2612: the VGM jumps in its data dozens of times in a
// second, and no stretch of it is a sample. The converter of SGDK looks for samples there and repeats pieces where the original is silent.
// Here the sound of the DAC is put together as it was and goes to one PCM channel in pieces that the song repeats (mixPieces, song-files.js).
// MDMusic, GPL-3.0-or-later.
// {x: the DAC at 44.1 kHz (1 = full scale), jumps: how many in a second, fm6: notes of the sixth FM voice, bare: the VGM without the DAC}. Null: nothing there.
function dacWave(b){
 if(b.length<256||b[0]!==0x56)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),start=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 const total=v.getUint32(24,true);if(!total||total>44100*60*12)return null
 const x=new Float32Array(total+1),bare=[],blocks=[];let size=0,data=null,p=start,t=0,at=0,from=0,level=0,on=false,jumps=0,writes=0,fm6=0,held=0
 // A level that does not move for a frame is silence, wherever it stopped.
 const till=z=>{z=Math.min(z,total);for(let i=from;i<z;i++){const k=i-held;x[i]=on?k<735?level:level*Math.max(0,1-(k-735)/256):0}from=Math.max(from,z)}
 const put=y=>{till(t);if(!on)on=true;if(y!==level)held=t;level=y;writes++}
 const loopAt=v.getUint32(28,true)?28+v.getUint32(28,true):-1;let loopOut=-1,dac=false
 const wait=n=>{t+=n;while(n>0){const k=Math.min(65535,n);bare.push([0x61,k&255,k>>8]);n-=k}}
 while(p<b.length){const c=b[p];if(p===loopAt)loopOut=bare.length
  if(c===0x66)break
  if(c===0x67){const n=v.getUint32(p+3,true)&0x7fffffff;if(b[p+2]===0){blocks.push(b.subarray(p+7,p+7+n));size+=n;data=null}else return null;p+=7+n}
  else if(c===0x61){wait(v.getUint16(p+1,true));p+=3}else if(c===0x62){wait(735);p++}else if(c===0x63){wait(882);p++}
  else if(c>=0x70&&c<0x80){wait((c&15)+1);p++}
  else if(c>=0x80&&c<0x90){
   if(!data){data=new Uint8Array(size);let o=0;for(const q of blocks){data.set(q,o);o+=q.length}}
   if(dac)put(((data[at]??128)-128)/128);at++;if(c&15)wait(c&15);p++}
  else if(c===0xe0){at=v.getUint32(p+1,true);jumps++;p+=5}
  else if(c===0x52&&b[p+1]===0x2a){if(dac)put((b[p+2]-128)/128);p+=3}
  else if(c===0x52&&b[p+1]===0x2b){const y=!!(b[p+2]&128);if(y!==dac){till(t);dac=y;if(!y)on=false}p+=3}
  else if(c>=0x90&&c<0x96)return null
  else{
   const n=c>=0x30&&c<0x40||c===0x4f||c===0x50?2:c>=0x40&&c<0x4f||c>=0x51&&c<0x60||c>=0xa0&&c<0xc0?3:c>=0xc0&&c<0xe0?4:c>0xe0?5:0;if(!n)return null
   if(c===0x52&&b[p+1]===0x28&&(b[p+2]&7)===6&&b[p+2]&0xf0&&!dac)fm6++
   bare.push(b.subarray(p,p+n));p+=n}
 }
 till(total);if(!writes)return null
 return {x,jumps:jumps/(total/44100),fm6,writes,bare:()=>{
  const n=bare.reduce((s,q)=>s+q.length,0),o=new Uint8Array(start+n+1);o.set(b.subarray(0,start));let q=start,loop=0;bare.forEach((y,i)=>{if(i===loopOut)loop=q;o.set(y,q);q+=y.length});o[q]=0x66
  const w=new DataView(o.buffer);w.setUint32(4,o.length-4,true);w.setUint32(20,0,true);w.setUint32(28,loop?loop-28:0,true);return o}}
}
// The same sound cut where each hit begins. A hit like one before it plays the sample of that one; what is silent has no sample.
// {kinds, plays: [[frame, number]], size in frames} within the limits of the driver, or null.
function dacCuts(x,frames,loop){
 const F=MIX_FRAME,E=new Float64Array(frames),H=new Float32Array(frames*F);let low=0,top=0
 for(let i=0;i<H.length;i++){const y=x[i]||0;low+=(y-low)*.01;H[i]=y-low}
 for(let f=0;f<frames;f++){let s=0;for(let i=f*F;i<f*F+F;i++)s+=H[i]*H[i];E[f]=s/F;top=Math.max(top,E[f])}
 const quiet=top*1e-4,cuts=[];let open=false,at=0
 for(let f=0;f<frames;f++){
  if(E[f]<=quiet){if(open||f===0||f===loop)cuts.push([f,0]);open=false}
  else if(!open||f===loop||f-at>=4&&E[f]>(E[f-1]||0)*2+quiet*4){open=true;at=f;cuts.push([f,1])}
 }
 // tol: how much of its energy a hit may differ. shift: how far, in 1/44100 s, the two may be from each other.
 for(const [tol,shift] of [[.03,0],[.03,240],[.1,240]]){
  const kinds=[],plays=[];let size=0
  for(let c=0;c<cuts.length&&kinds.length<=120;c++){
   const [f,on]=cuts[c];if(!on){plays.push([f,0]);continue}
   const n=(cuts[c+1]?.[0]??frames)-f,A=f*F;let p=0;for(let i=0;i<n*F;i+=3)p+=H[A+i]**2
   const near=k=>{if(k.n<n)return false;for(let s=0;s<=shift;s+=8)for(const K of s?[k.f*F+s,k.f*F-s]:[k.f*F]){let e=0,i=0;for(;i<n*F;i+=3){const d=H[A+i]-(H[K+i]||0);e+=d*d;if(e>p*tol)break}if(i>=n*F)return true}return false}
   let i=kinds.findIndex(near);if(i<0){kinds.push({f,n});size+=n;i=kinds.length-1}plays.push([f,i+1])
  }
  if(kinds.length<=120&&size*222.3+kinds.length*300<0x1fff00-160000)return {kinds,plays,size}
 }
 return null
}
const DAC_JUMPS=40 // in a second: fewer are samples played from their start
// VGM -> XG2 as convertVGM does it, with the stream of the DAC as it sounded. notes: what fmdNotes read, to align the two.
async function convertDAC(vgm,notes){
 const plain=b=>convertVGM(b).catch(()=>convertVGM(vgmTonePairs(b)))
 const w=notes?.length?dacWave(vgm):null;if(!w||w.fm6)return plain(vgm)
 // Few jumps: samples as the converter knows them, unless it found none and there is sound.
 if(w.jumps<DAC_JUMPS){const b=await plain(vgm);if(songOfXG2(b).plays.some(p=>p[2])||!w.x.some(y=>Math.abs(y)>.05))return b}
 try{
  let top=0;for(const y of w.x)top=Math.max(top,Math.abs(y))
  const base=await plain(w.bare());if(top<.02)return base // the game feeds the DAC with silence
  const v=new DataView(vgm.buffer,vgm.byteOffset,vgm.length),n=v.getUint32(24,true),frames=Math.ceil(n/MIX_FRAME),loop=v.getUint32(28,true)?Math.floor((n-v.getUint32(32,true))/MIX_FRAME):-1
  const y=dacCuts(w.x,frames,loop),x=y?{samples:mixRender(w.x,y.kinds,false,127),half:false,plays:y.plays.map(([f,id])=>[f,0,id])}:mixPieces(w.x,frames,loop,127);if(!x.samples.length)return base
  return xg2AddDrums(base,{hits:[],kit:{},info:{notes},moved:0,kept:0,track:{samples:x.samples,half:x.half,plays:x.plays.map(([f,,id])=>[f*MIX_FRAME,id])}})
 }catch(e){console.info('DAC em fluxo · '+e.message);return plain(vgm)}
}

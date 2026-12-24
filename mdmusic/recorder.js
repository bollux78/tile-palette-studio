// Plays a VGM with libvgm (rec.wasm, built by tool/rec) and records it. Used for the chips that
// ym.js and tones.js cannot turn into YM2612 and PSG notes, alone or beside FM chips that they can.
let recWasm=null
// YRW801, the 2 MiB sample ROM that most YMF278B songs need. Yamaha's: the user brings the file.
let opl4ROM=null
const OPL4_HELP='falta a ROM de samples do YMF278B. Carregue a sua yrw801.rom em "ROM do YMF278B (MoonSound)" e adicione a música de novo.'
async function recorder(){
 recWasm??=loadAsset('rec.wasm?v=05ejo').then(b=>WebAssembly.compile(b)).catch(e=>{recWasm=null;throw e})
 const module=await recWasm;let x
 const mem=()=>new DataView(x.memory.buffer),none=()=>0
 const wasi={fd_write:(fd,p,n,w)=>{let s=0;for(let i=0;i<n;i++)s+=mem().getUint32(p+8*i+4,true);mem().setUint32(w,s,true);return 0},proc_exit:c=>{throw Error('emulador '+c)},environ_sizes_get:(a,b)=>{mem().setUint32(a,0,true);mem().setUint32(b,0,true);return 0},clock_time_get:(i,p,o)=>{mem().setBigUint64(o,0n,true);return 0}}
 x=(await WebAssembly.instantiate(module,{wasi_snapshot_preview1:new Proxy(wasi,{get:(o,k)=>o[k]||(()=>52),has:()=>true})})).exports
 x._initialize?.();return x
}
// mode 0: everything; 1: only the sample chips that have no translation. One pass of the song.
// seconds: how much of the second pass follows. Returns mono floats, 1 = 16-bit full scale.
// There is one emulator: recordings wait for each other.
let recording=Promise.resolve()
function recordVGM(...a){const r=recording.then(()=>recordNow(...a));recording=r.catch(()=>{});return r}
async function recordNow(b,rate=44100,mode=0,extra=0){
 const x=await recorder()
 if(opl4ROM){const q=x.rec_rom(opl4ROM.length);new Uint8Array(x.memory.buffer).set(opl4ROM,q)}
 const p=x.rec_alloc(b.length);new Uint8Array(x.memory.buffer).set(b,p)
 const err=x.rec_open(b.length,rate,mode);if(err)throw Error('emulador não abriu a música ('+err+')')
 if(!opl4ROM&&x.rec_need())throw Object.assign(Error(OPL4_HELP),{final:true})
 const v=new DataView(b.buffer,b.byteOffset,b.length),total=Math.ceil(v.getUint32(24,true)*rate/44100),want=total+(v.getUint32(28,true)?Math.round(extra*rate):0)
 if(total>rate*1200)throw Error('faixa muito longa')
 const out=new Float32Array(want);let n=0,calls=0
 while(n<want){
  const k=x.rec_render(Math.min(4096,want-n));if(k<=0)break
  const s=new Int16Array(x.memory.buffer,x.rec_out(),k*2);for(let i=0;i<k;i++)out[n+i]=(s[2*i]+s[2*i+1])/65536
  n+=k;if(++calls%64===0)await new Promise(r=>setTimeout(r,0))
 }
 // Some chips (NES, HuC6280) rest far from zero.
 let y=0,last=out[0]||0;const a=1-2*Math.PI*12/rate;for(let i=0;i<n;i++){const s=out[i];y=a*y+s-last;last=s;out[i]=y}
 return out.subarray(0,n)
}
// A recorded part for the DAC beside FM music, as XGM2 samples that follow each other. Two entries
// of the sample table per piece are left for nothing: these songs have no PCM volume.
// plays: [VGM time, sample number]. gain: 1 = the DAC as loud as 16-bit full scale.
function sampleTrack(x,rate,gain,total,loop){
 const HZ=13317,FPS=59.9227,per=735,k=rate/HZ,frames=Math.ceil(total/per),room=0x1fff00-120000,size=n=>Math.ceil((n/FPS*HZ+200)/256)*256
 const step=Math.max(120,Math.ceil(frames/110)),cuts=[];for(let f=0;f<frames;f+=step)cuts.push(f)
 if(loop>=0){const l=Math.floor(loop/per);if(!cuts.includes(l))cuts.push(l);cuts.sort((a,b)=>a-b)}
 const samples=[],plays=[];let bytes=0
 cuts.forEach((f,c)=>{
  const z=cuts[c+1]??frames;if(z<=f)return
  const n=size(z-f),out=new Int8Array(n);let top=0
  for(let i=0;i<n;i++){
   // Triangle filter over two output steps: enough for a chip that is itself 8 to 32 kHz.
   const p=f*per*rate/44100+i*k,a=Math.ceil(p-k),b=Math.floor(p+k);let s=0,w=0;for(let j=Math.max(0,a);j<=b&&j<x.length;j++){const q=1-Math.abs(j-p)/k;s+=x[j]*q;w+=q}
   let y=w?s/w*gain:0;const m=Math.abs(y);if(m>.75)y=Math.sign(y)*(.75+.25*Math.tanh((m-.75)/.25));out[i]=Math.round(y*127);top=Math.max(top,Math.abs(out[i]))
  }
  if(top<2){plays.push([f*per,0]);return}
  bytes+=n;samples.push(out);plays.push([f*per,samples.length])
 })
 if(bytes>room)throw Error('trilha de samples acima de 2 MiB')
 return {samples,plays}
}

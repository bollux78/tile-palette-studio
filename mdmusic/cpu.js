// Runs a Mega Drive program without picture and returns what it sent to the sound chips: see tool/cpu.
// MDMusic, GPL-3.0-or-later. Used in the worker below and, by the tests, directly.
// wasm: bytes of cpu.wasm. rom: image from address 0. ram: [[address, value]] set before the start (long words).
// Returns {frames, list}: list = Uint32Array of [frame, master clock inside it, kind << 24 | address << 8 | value].
// Kinds: 1 YM2612 (part << 8 | register), 2 PSG, 3 Z80 memory $100-$12f. Writes that repeat the value of the DAC are left out.
const CPU_FRAME=896040
let cpuModule=null
async function runCPU({wasm,rom,ram=[],frames},progress=()=>{}){
 cpuModule??=await WebAssembly.compile(wasm)
 const x=(await WebAssembly.instantiate(cpuModule,{wasi_snapshot_preview1:new Proxy({},{get:()=>()=>52,has:()=>true})})).exports;x._initialize?.()
 const mem=()=>new Uint8Array(x.memory.buffer)
 if(rom.length>0x400000)throw Error('ROM acima de 4 MiB no emulador')
 mem().set(rom,x.cpu_rom());for(const [a,v] of ram)new DataView(x.memory.buffer).setUint32(x.cpu_ram()+(a&0xffff),v)
 x.cpu_start();const parts=[];let size=0,dac=-1
 for(let f=0;f<frames;f+=30){
  const n=x.cpu_run(Math.min(30,frames-f));if(n===0xffffffff||n<0)throw Error('emulador: escritas demais')
  const all=new Uint32Array(x.memory.buffer,x.cpu_log(),n*3),out=new Uint32Array(n*3);let o=0
  for(let i=0;i<all.length;i+=3){
   const w=all[i+2],kind=w>>>24,a=w>>>8&0xffff
   if(kind===3&&(a<0x100||a>=0x130))continue
   if(kind===1&&a===0x2a){if((w&255)===dac)continue;dac=w&255}
   out[o++]=all[i];out[o++]=all[i+1];out[o++]=w
  }
  parts.push(out.slice(0,o));size+=o;if(f%300===0)progress(f/frames)
 }
 const list=new Uint32Array(size);let p=0;for(const y of parts){list.set(y,p);p+=y.length}
 return {frames,list}
}

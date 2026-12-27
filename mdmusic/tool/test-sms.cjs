// The songs in a Master System ROM, read as the Z80 does, give back every register write of the VGM at its step.
// node mdmusic/tool/test-sms.cjs file.vgm...  (without files: a small song made here)
const fs=require('fs'),zlib=require('zlib'),path=require('path'),{smsSong,buildMaster}=require('../master.js'),core=new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'../sms.gz')))),assert=require('assert')
function own(){const d=[];let loop=0;for(let i=0;i<600;i++){if(i===60)loop=64+d.length;d.push(0x50,0x80|i*7&15,0x50,i>>2&63,0x50,0x90|i&15);if(i%8===0)d.push(0x50,0xe4,0x50,0xf2);d.push(0x51,0x10,i*5&255,0x51,0x20,0x10|i>>4&15,0x51,0x30,i>>5<<4);if(i%200===7)d.push(0x61,0,0x80);d.push(0x62)}d.push(0x66);const b=new Uint8Array(64+d.length),v=new DataView(b.buffer);b.set([86,103,109,32]);v.setUint32(8,0x150,true);v.setUint32(28,loop-28,true);v.setUint32(52,12,true);b.set(d,64);return b}
function play(rom,p){ // p: entry of the version in the table. One pass and the start of the second.
 const v=new DataView(rom.buffer),out=[];let bank=rom[p],at=v.getUint16(p+1,true),sub=null,t=0,pass=0,loopStep=-1
 const rd=()=>rom[bank*16384+at++-0x8000]
 for(;;){
  if(sub&&at===sub[0]){at=sub[1];sub=null}
  if(!pass&&!sub&&bank===rom[p+3]&&at===v.getUint16(p+4,true))loopStep=t
  const c=rd()
  if(c<0x40)t+=c+1
  else if(c<0x80)for(let i=0;i<c-0x3f;i++)(out[t]??=[]).push([rd()])
  else if(c<0xc0)for(let i=0;i<c-0x7f;i++)(out[t]??=[]).push([rd(),rd()])
  else if(c===0xc0){assert(!sub,'nested');const n=rd(),a=rd()+256*rd();sub=[a+n,at];at=a}
  else if(c===254){assert(!sub);bank++;at=0x8000}
  else return {out,end:t,loop:loopStep}
 }
}
const files=process.argv.slice(2),songs=files.length?files.map(f=>{let b=fs.readFileSync(f);if(b[0]===31)b=zlib.gunzipSync(b);return new Uint8Array(b)}):[own()]
const list=songs.map((b,i)=>{const s=smsSong(b);return {name:'S'+i,psg:s.fm?null:s,fm:s.fm?s:null}}),{rom,used}=buildMaster(core,list)
list.forEach((x,i)=>{const s=x.fm||x.psg,r=play(rom,16384+64+48*i+(x.fm?38:32)),want=[]
 s.frames.forEach((f,t)=>{if(f)want[t]=f.order.flatMap(o=>{const y=[];if(o.kind==='psg')for(const q of o.bytes)y.push([q]);else for(let j=0;j<o.bytes.length;j+=2)y.push([o.bytes[j],o.bytes[j+1]]);return y})})
 for(let t=0;t<Math.max(want.length,r.out.length);t++)assert.deepStrictEqual(r.out[t]||[],want[t]||[],files[i]+' step '+t);assert.equal(r.end,s.end);assert.equal(r.loop,s.loop)})
console.log('PASS',list.length,'songs,',used,'bytes')

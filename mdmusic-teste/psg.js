// Single Sega PSG VGM -> native XGC. Preserve latch/data order, including
// tone 2-linked noise and volume writes; quantize waits to the XGC frame clock.
// enhanced: tones 1-2 and drums on the YM2612, see sn7-enhance.js (null if nothing to change).
// kit: the second level, with Fluid drums.
function segaPSG(b,enhanced=false,kit=null){
 if(b.length<64||b[0]!==86||b[1]!==103||b[2]!==109||b[3]!==32)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true)
 const version=u(8),clock=u(12),rawClock=clock&0x3fffffff
 if(!rawClock||u(44)||(version<0x110&&u(16)>5000000))return null
 const bad=s=>{throw Error('Master System PSG · '+s)}
 if(clock>>>30)bad('PSG duplo ou variante incompatível')
 if(rawClock<3500000||rawClock>3600000)bad('clock PSG não compatível com Sega')
 if(version>=0x110){
  const fb=v.getUint16(40,true),width=b[42]
  if((fb&&fb!==9)||(width&&width!==16)||(version>=0x151&&(b[43]&25)))bad('variante de PSG não compatível com Sega')
 }
 let p=version>=0x150&&u(52)?52+u(52):64
 const end=u(4)?4+u(4):b.length,loopAt=u(28)?28+u(28):-1
 if(p<64||p>=end||end>b.length||end-p>32*1048576)bad('VGM truncado ou inválido')
 let time=0,loop=-1,done=false,writes=0,latch=0,wait60=735,wait50=882
 const frames=[],tick=()=>3+Math.round(time/735)
 function read(){if(p>=end)bad('comando truncado');return b[p++]}
 function word(){const lo=read();return lo+256*read()}
 function write(d){
  if(d&128)latch=(d>>4)&7
  const f=frames[tick()]??(frames[tick()]=[])
  f.push([latch&1?24:16,d]);writes++
 }
 while(p<end){
  if(p===loopAt)loop=tick()
  const op=read()
  if(op===0x66){done=true;break}
  if(op===0x50)write(read())
  else if(op===0x61)time+=word()
  else if(op===0x62)time+=wait60
  else if(op===0x63)time+=wait50
  else if(op===0x64){const c=read(),n=word();if(c===0x62)wait60=n;else if(c===0x63)wait50=n;else bad('wait inválido')}
  else if(op>=0x70&&op<=0x7f)time+=op-0x6f
  else if(op===0x4f)read() // Game Gear stereo mask
  else if(op===0x51){read();read()} // idle FM Unit; segaFM handles the real soundtracks
  else bad('comando 0x'+op.toString(16)+' não suportado')
  if(time>44100*1200||writes>1000000)bad('faixa muito longa')
 }
 if(!done||!time||!writes||(loopAt>=0&&loop<0))bad('VGM incompleto ou sem PSG')
 const head=new Uint8Array(256),h=new DataView(head.buffer)
 for(let i=0;i<63;i++)h.setUint32(i*4,0x1ffff,true)
 head[254]=1 // XGC compiled format, 60 Hz
 const data=[],last=tick()
 if(enhanced){const r=segaPSG.info=enhanceSN7(frames,3,last,loop,rawClock,kit);return r&&buildXGC(frames,last,loop,r.pcm)}
 let target=-1
 for(let i=0;i<=last;i++){
  if(i===loop)target=data.length
  const f=frames[i]||[],ops=[]
  for(let j=0;j<f.length;){
   const [type,...args]=f[j++],max=type===24?4:type===16?8:16;let count=1
   while(count<max&&f[j]?.[0]===type){args.push(...f[j++].slice(1));count++}
   ops.push([(type+count-1)*2,...args])
  }
  if(i===last)ops.push(target<0?[254]:[252,target&255,(target>>8)&255,(target>>16)&255])
  let packet=[]
  for(const op of ops){
   if(packet.length+op.length>250){data.push(packet.length+2,...packet,250);packet=[]}
   packet.push(...op)
  }
  data.push(packet.length+1,...packet)
  if(data.length>0x1fff00-260)bad('XGC acima do limite')
 }
 const out=new Uint8Array(260+data.length)
 out.set(head);new DataView(out.buffer).setUint32(256,data.length,true);out.set(data,260)
 return out
}

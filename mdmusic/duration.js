// Playlist time metadata, independent of playback. A loop counts one pass.
// Unknown/unsupported timing never prevents importing a playable track.
const durationCache=new WeakMap()
function durationXGC(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),start=260+256*v.getUint16(252,true),end=start+v.getUint32(start-4,true)
 let frames=0
 for(let p=start;p<end;){
  const n=b[p],stop=p+n;if(!n||stop>end||stop>b.length)throw Error('XGC')
  frames++
  for(let j=p+1;j<stop;){
   const op=b[j]>>1,x=op&15
   let k=1
   if(op===0x7d)frames--
   else if(op===0x7e||op===0x7f){
    if(j+(op===0x7e?4:1)>stop)throw Error('XGC')
    return {ms:frames*1000/(b[255]&1?50:60),loop:op===0x7e}
   }else if(op>>4===1)k=2+(op&8?op&3:op&7)
   else if([2,3,6].includes(op>>4))k=3+2*x
   else if(op>>4===4)k=2+x
   else if(op>>4===5)k=2
   else throw Error('XGC')
   if(j+k>stop)throw Error('XGC')
   j+=k
  }
  p=stop
 }
 throw Error('XGC sem fim')
}
// SGDK XGM2 bytecode (raw or packed). Same bounded decoding as loader xgc2.c.
function durationXG2Stream(b,a,z,packed,fm){
 let p=a,lit=0,match=0,off=0,decoded=0,frames=0
 const prev=new Uint8Array(256),raw=()=>{if(p>=z)throw Error('XG2 truncado');return b[p++]}
 function get(){
  if(!packed)return raw()
  if(++decoded>64*1048576)throw Error('XG2 muito longo')
  while(!lit&&!match){const x=raw();lit=x>>5;match=x&31;if(match===1)match=0;off=0}
  let x
  if(lit){x=raw();lit--}
  else{if(!off)off=256-raw();if(decoded-1<off)throw Error('XG2 referência');x=prev[(decoded-1-off)&255];match--}
  prev[(decoded-1)&255]=x;return x
 }
 const terminal=()=>({frames,loop:(get()+256*get()+65536*get())!==0xffffff})
 for(;;){
  const v=get(),x=v&15,hi=v>>4
  let skip=0,add=0
  if(fm){
   if(hi===0)add=x<15?x+1:16+get()
   else if([1,9,10,12].includes(hi))skip=1
   else if(hi===2)skip=30
   else if(hi===3)skip=2
   else if(hi>=4&&hi<=7){}
   else if(hi===8){skip=2;add=1}
   else if(hi===11||hi===13){skip=1;add=1}
   else if(hi===14)skip=2*((x&7)+1)
   else if(v===255)return terminal()
   else if(v===0xf8||v===0xf9)skip=1
   else if(v!==0xf0&&(v<0xfa||v>0xfd))throw Error('XG2 FM')
  }else{
   if(hi===0){if(x===15)return terminal();add=x<14?x+1:15+get()}
   else if(hi===1){skip=1;add=x&1}
   else if(hi===2)skip=1
   else if(hi===3){skip=1;add=1}
   else if(hi<8||hi>11)add=(x&8)?1:0
  }
  while(skip--)get()
  frames+=add
 }
}
function durationXG2(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),a=256+256*v.getUint16(2,true),p=a+256*v.getUint16(4,true),z=p+256*v.getUint16(6,true),hz=b[1]&1?50:60
 if(z>b.length||p<=a||z<=p)throw Error('XG2')
 let tagged=null
 if((b[1]&12)===12&&z+4<=b.length){
  const end=z+4+v.getUint32(z,true);let j=z+4
  if(end<=b.length)for(let k=0;k<6;k++){while(j<end&&b[j])j++;j++}
  if(end<=b.length&&j+8<=end){
   const frames=v.getUint32(j,true),loopFrames=v.getUint32(j+4,true)
   if(frames)tagged={ms:frames*1000/hz,loop:loopFrames>0}
  }
 }
 try{
  const f=durationXG2Stream(b,a,p,b[1]&8,true),g=durationXG2Stream(b,p,z,b[1]&8,false)
  return {ms:tagged?.ms??Math.max(f.frames,g.frames)*1000/hz,loop:f.loop||g.loop}
 }catch(e){if(tagged)return tagged;throw e}
}
// ProTracker playback flow matches modhq.c: Bxx/Dxx, E6x, EEx and Fxx.
// marks, if given, gets a place of the song every six seconds: ms, order, row, speed and tempo.
function durationMOD(b,marks){
 let order=0,row=0,speed=6,bpm=125,ms=0
 const loops=Array.from({length:4},()=>({row:0,left:0})),seen=new Set()
 for(let i=0;order<b[950];i++){
  if(i>=524288)throw Error('MOD fluxo')
  const k=order*64+row
  if(seen.has(k)&&!loops.some(l=>l.left))return {ms,loop:true}
  seen.add(k)
  if(marks&&ms>=6000*(marks.length+1)&&!loops.some(l=>l.left||l.row))marks.push([ms,order,row,speed,bpm])
  let jump=-1,brk=-1,loop=-1,delay=0,stop=false
  const p=1084+b[952+order]*1024+row*16
  if(p+16>b.length)throw Error('MOD padrão')
  for(let c=0;c<4;c++){
   const fx=b[p+4*c+2]&15,x=b[p+4*c+3],n=x&15,l=loops[c]
   if(fx===11)jump=x
   else if(fx===13){brk=(x>>4)*10+n;if(brk>=64)brk=0}
   else if(fx===14){
    if(x>>4===6){if(!n)l.row=row;else{l.left=l.left?l.left-1:n;if(l.left)loop=l.row}}
    else if(x>>4===14)delay=n
   }else if(fx===15){if(!x)stop=true;else if(x<32)speed=x;else bpm=x}
  }
  if(stop)break
  ms+=speed*(delay+1)*2500/bpm
  let no=order,nr=row+1
  if(jump>=0||brk>=0){no=jump>=0?jump:order+1;nr=brk>=0?brk:0}
  else if(loop>=0)nr=loop
  else if(row===63){no=order+1;nr=0}
  if(no!==order)for(const l of loops){l.row=0;l.left=0}
  order=no;row=nr
 }
 return {ms,loop:false}
}
function trackDuration(t){
 if(t.duration)return t.duration
 if(durationCache.has(t))return durationCache.get(t)
 let d={ms:null,loop:false}
 try{
  const b=t.bytes
  if(t.kind===1)d={ms:MDMidi06.events(b).end*16.688,loop:false}
  else if(t.kind===2)d=durationXGC(b)
  else if(t.kind===3)d=durationXG2(b)
  else if(t.kind===4)d=durationMOD(b)
  else if(t.kind===5&&t.rate>0)d={ms:(t.hq?(65536*b[3]+256*b[4]+b[5])*2:b.length)*1000/t.rate,loop:false}
  if(!Number.isFinite(d.ms)||d.ms<0||d.ms>=0xffffffff)d.ms=null
  else d.ms=Math.round(d.ms)
 }catch(e){d={ms:null,loop:false}}
 durationCache.set(t,d);return d
}
function sumDurations(list){
 let ms=0,unknown=0,loop=false
 for(const t of list){const d=trackDuration(t);if(d.ms===null)unknown++;else ms+=d.ms;loop||=d.loop}
 return {ms:unknown===list.length&&unknown?null:ms,loop,unknown}
}
function durationText(d){
 if(d.ms===null)return '--:--'
 const n=Math.round(d.ms/1000),h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60
 return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0')+(d.unknown?'+?':'')
}
function timedLabel(label,d){
 const tail=durationText(d)
 return label.slice(0,35-tail.length).trimEnd().padEnd(36-tail.length,' ')+tail
}

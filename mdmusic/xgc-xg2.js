// XGC -> XG2. Only the XGM2 driver can turn the FM and the PSG down while a song plays, and that
// is the volume of the console (C + up/down): the samples stay at full level in the ROM, once.
function xgcParts(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),bank=256*v.getUint16(252,true),start=260+bank,samples=[],frames=[[]],plays=[],at=new Map();let rf=false
 for(let j=0;j<63;j++){const a=v.getUint16(j*4,true),n=v.getUint16(j*4+2,true);samples.push(a===65535?null:new Int8Array(b.buffer.slice(b.byteOffset+256+a*256,b.byteOffset+256+(a+n)*256)))}
 let p=start,t=0,loop=-1
 for(;;){
  if(!frames[t].length&&!at.has(p-start))at.set(p-start,t)
  const end=p+b[p];let q=p+1,more=false,last=false
  if(end<=p)throw Error('XGC inválido')
  while(q<end){
   const op=b[q++],x=op>>1&15,h=op>>5
   if(op===250)more=true
   else if(op===252||op===254){last=true;if(op===252){loop=at.get(b[q]+256*b[q+1]+65536*b[q+2]);if(loop===undefined)throw Error('loop XGC')}q=end}
   else if(h===1){for(let i=0;i<=(x&8?x&3:x&7);i++)frames[t].push([0x50,b[q++]])}
   else if(h===2||h===3)for(let i=0;i<=x;i++){frames[t].push([h===2?0x52:0x53,b[q],b[q+1]]);q+=2}
   else if(h===4)for(let i=0;i<=x;i++)frames[t].push([0x52,0x28,b[q++]])
   else if(h===5)plays.push([t,x&3,b[q++]])
   else if(h===6){q+=2*(x+1);rf=true} // state of the driver: rf.js turns the DAC on with it, only in Mega CD songs
   else throw Error('XGC 0x'+op.toString(16))
  }
  if(last)return {samples,frames,plays,loop,rf}
  p=end;if(!more)frames[++t]=[]
 }
}
async function xgcToXG2(b){
 const {samples,frames,plays,loop}=xgcParts(b),d=[],last=frames.length-1;let at=0,wait=0
 const flush=()=>{while(wait){const n=Math.min(65535,wait*735);const k=Math.floor(n/735);d.push(0x61,k*735&255,k*735>>8);wait-=k}}
 frames.forEach((f,t)=>{
  if(t===loop){flush();at=64+d.length}
  if(f.length){flush();for(const x of f)d.push(...x)}
  if(t<last)wait++
 })
 flush();d.push(0x66)
 const g=new Uint8Array(64+d.length),v=new DataView(g.buffer);g.set([86,103,109,32]);v.setUint32(4,g.length-4,true);v.setUint32(8,0x150,true)
 v.setUint32(12,3579545,true);v.setUint32(44,7670454,true);v.setUint32(24,last*735,true);v.setUint32(52,12,true);v.setUint32(36,60,true)
 if(loop>=0){v.setUint32(28,at-28,true);v.setUint32(32,(last-loop)*735,true)}
 g[40]=9;g[42]=16;g.set(d,64)
 let x;try{x=await convertVGM(g)}catch(e){x=await convertVGM(vgmTonePairs(g))}
 if(!plays.length)return x
 // XGM plays samples at 14 kHz, XGM2 at 13.3 kHz and in three channels.
 const step=13983/13300,short=samples.map(s=>{
  if(!s)return new Int8Array(256)
  const n=Math.floor((s.length-1)/step),o=new Int8Array(Math.ceil(n/256)*256)
  for(let i=0;i<n;i++){const p=i*step,j=Math.floor(p);o[i]=Math.round(s[j]+(s[j+1]-s[j])*(p-j))}
  return o
 }),mix=pcmLanes(short,plays),notes=[]
 frames.forEach((f,t)=>{if(f.some(x=>x[1]===0x28&&x[2]&240))notes.push({time:t*735})})
 return xg2AddDrums(x,{hits:[],kit:{},info:{notes:notes.length?notes:[{time:0}]},moved:0,kept:0,track:{samples:mix.samples,plays:mix.plays.map(([t,c,id])=>[t*735,id,c])}})
}
// Four channels into three. The driver mixes them while it plays: on dense songs it falls up to 3%
// behind. Premixed samples cure that, but the ROM grows: the user chose the smaller ROM.
function pcmLanes(short,plays){
 const lanes=[0,1,2].map(c=>({c,from:-1,end:-1})),out=[]
 for(const [t,c,id] of plays){
  const mine=lanes.find(l=>l.from===c&&l.end>t)
  if(!id){if(mine){out.push([t,mine.c,0]);mine.end=t}continue}
  const l=mine||lanes.find(l=>l.end<=t)||[...lanes].sort((a,b)=>a.end-b.end)[0]
  l.from=c;l.end=t+Math.ceil(short[id-1].length*60/13300);out.push([t,l.c,id])
 }
 const used=[...new Set(out.map(x=>x[2]).filter(Boolean))].sort((a,b)=>a-b)
 return {samples:used.map(i=>short[i-1]),plays:out.map(([t,c,id])=>[t,c,id?used.indexOf(id)+1:0])}
}

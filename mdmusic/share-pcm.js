// Samples of the XG2 songs, stored once for the whole ROM. The XGM2 driver adds the address of the
// song to every entry of its sample table and keeps 24 bits, so a sample can be anywhere, before or
// after the song. It takes the end of a sample from the next entry: each sample gets two entries.
const XG2_ENTRIES=124,looseSongs=new WeakMap(),sampleLists=new WeakMap()
const sampleKey=x=>{let s='';for(let i=0;i<x.length;i+=8192)s+=String.fromCharCode(...x.subarray(i,i+8192));return s}
// Samples by number: [{key, data}] in the order of the table.
function xg2Samples(b){
 if(sampleLists.has(b))return sampleLists.get(b)
 const le=i=>b[i]+256*b[i+1],ids=[],out=[];for(let i=0;i<124&&le(8+i*2)!==65535;i++)ids.push(le(8+i*2)*256)
 for(let i=0;i+1<ids.length;i++){const data=b.subarray(256+ids[i],256+ids[i+1]);out.push({key:sampleKey(data),data})}
 sampleLists.set(b,out);return out
}
// The song without its samples: {image, blocks:[{key, data, cuts}]}; the table of the image is empty.
// Entries go block by block, one for the start and one for the end of each of its samples.
function xg2Loose(b){
 if(looseSongs.has(b))return looseSongs.get(b)
 let r=null
 try{r=make()}catch(e){console.info('Samples não compartilhados · '+e.message)}
 looseSongs.set(b,r);return r
 function make(){
  const list=xg2Samples(b);if(!list.length)return null
  const le=i=>b[i]+256*b[i+1],s=le(2)*256,fmLen=le(4)*256,psgLen=le(6)*256,a=256+s,packed=!!(b[1]&8)
  const fm=xg2Unpack(b,a,packed,true),loop=x=>x.target<0?null:x.cmds.find(c=>c.pos===x.target),target=loop(fm)
  if(fm.target>=0&&!target)throw Error('loop XGM2')
  const plays=fm.cmds.filter(c=>!c.end&&c.data[0]>>4===1&&c.data[1]),one=new Map() // different samples in use
  for(const c of plays){const x=list[c.data[1]-1];if(!x)throw Error('amostra '+c.data[1]);if(x.data.length&&!one.has(x.key))one.set(x.key,x.data)}
  // Too many for two entries each: the last ones stay together and share their borders.
  const all=[...one].map(([key,data])=>({key,data,cuts:[0,data.length]})),m=Math.max(0,2*all.length+1-XG2_ENTRIES)
  if(m>all.length)throw Error('amostras demais')
  const blocks=m>1?all.slice(0,-m):all
  if(m>1){
   const run=all.slice(-m),data=new Uint8Array(run.reduce((n,x)=>n+x.data.length,0)),cuts=[0];let p=0
   for(const x of run){data.set(x.data,p);p+=x.data.length;cuts.push(p)}
   blocks.push({key:sampleKey(data),data,cuts,keys:run.map(x=>x.key)})
  }
  const id=new Map();let e=1;for(const x of blocks){(x.keys||[x.key]).forEach((k,i)=>id.set(k,e+i));e+=x.cuts.length}
  for(const c of plays){const x=list[c.data[1]-1];c.data=[c.data[0],id.get(x.key)??0]}
  const F=xg2Pack(fm.cmds,target,true);let P=b.subarray(a+fmLen,a+fmLen+psgLen)
  if(!packed){const psg=xg2Unpack(b,a+fmLen,false,false);P=xg2Pack(psg.cmds,loop(psg),false)}
  const image=new Uint8Array(256+F.length+P.length),w=new DataView(image.buffer)
  image.set(b.subarray(0,8));image[1]=b[1]&1|8;image.fill(255,8,256)
  w.setUint16(2,0,true);w.setUint16(4,F.length/256,true);w.setUint16(6,P.length/256,true);image.set(F,256);image.set(P,256+F.length)
  return {image,blocks}
 }
}
// Fills the table of a song at address a. where(block) returns the address of its samples.
function xg2Link(rom,a,blocks,where){
 const w=new DataView(rom.buffer,rom.byteOffset);let e=0
 for(const x of blocks){
  const at=where(x)
  for(const cut of x.cuts){
   const n=(at+cut-a-256>>8)&65535;if(n===65535)throw Error('Tabela de samples')
   w.setUint16(a+8+2*e++,n,true)
  }
 }
}
// Size of a list of songs in the ROM, counting equal samples once.
function sharedSize(songs){
 const seen=new Set();let n=0
 for(const b of songs){
  n+=b.length
  for(const {key,data} of xg2Samples(b)){if(seen.has(key))n-=data.length;else seen.add(key)}
 }
 return n
}

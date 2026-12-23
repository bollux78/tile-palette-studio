// PCM volume on the console (C + up/down). Neither XGM driver can scale samples, so the ROM holds
// quieter and louder copies and the player rewrites the sample table of the driver (tool/extra.s).
// Equal samples are shared by all songs that can reach them.
const PCM_LEVELS=[-8,-4,0,4]
const pcmPairs=new WeakMap()
// XGM2 takes the end of a sample from the start of the next one. Give each sample two entries,
// start and end, with 256 silent bytes between samples: then every sample can live anywhere.
function xg2Pairs(b){
 if(pcmPairs.has(b))return pcmPairs.get(b)
 let r=null
 try{r=make()}catch(e){console.info('Volume de PCM indisponível · '+e.message)}
 pcmPairs.set(b,r);return r
 function make(){
  const le=i=>b[i]+256*b[i+1],s=le(2)*256,fmLen=le(4)*256,psgLen=le(6)*256,a=256+s,packed=!!(b[1]&8),ids=[]
  for(let i=0;i<124&&le(8+i*2)!==65535;i++)ids.push(le(8+i*2)*256)
  const n=ids.length-1;if(n<1||n>61)return null
  const fm=xg2Unpack(b,a,packed,true),loop=x=>x.target<0?null:x.cmds.find(c=>c.pos===x.target),target=loop(fm)
  if(fm.target>=0&&!target)throw Error('loop XGM2')
  for(const c of fm.cmds)if(!c.end&&c.data[0]>>4===1&&c.data[1]){if(c.data[1]>n)throw Error('amostra '+c.data[1]);c.data=[c.data[0],2*c.data[1]-1]}
  const F=xg2Pack(fm.cmds,target,true);let P=b.subarray(a+fmLen,a+fmLen+psgLen)
  if(!packed){const psg=xg2Unpack(b,a+fmLen,false,false);P=xg2Pack(psg.cmds,loop(psg),false)}
  const size=s-ids[0]+(n-1)*256,o=new Uint8Array(256+size+F.length+P.length),w=new DataView(o.buffer);let p=0
  o.set(b.subarray(0,8));o[1]=b[1]&1|8;o.fill(255,8,256)
  w.setUint16(2,size/256,true);w.setUint16(4,F.length/256,true);w.setUint16(6,P.length/256,true)
  for(let i=0;i<n;i++){
   const x=b.subarray(256+ids[i],256+ids[i+1]);o.set(x,256+p);w.setUint16(8+i*4,p/256,true);p+=x.length;w.setUint16(10+i*4,p/256,true);if(i<n-1)p+=256
  }
  if(p!==size)throw Error('amostras XGM2')
  o.set(F,256+size);o.set(P,256+size+F.length);if(o.length>0x1fff00)throw Error('XG2 acima do limite');return o
 }
}
function pcmSamples(b,kind){
 const le=i=>b[i]+256*b[i+1],out=[]
 if(kind===2){for(let j=0;j<63;j++)if(le(j*4)!==65535)out.push({z:0x1c04+4*j,at:256+le(j*4)*256,n:le(j*4+2)*256})}
 else for(let j=0;j<62&&le(8+j*4)!==65535&&le(10+j*4)!==65535;j++)out.push({z:0x1c00+4*j,at:256+le(8+j*4)*256,n:(le(10+j*4)-le(8+j*4))*256})
 return out
}
const pcmKey=x=>{let s='';for(let i=0;i<x.length;i+=8192)s+=String.fromCharCode(...x.subarray(i,i+8192));return s}
// Writes the copies and the tables of one stored song. room(n, align) reserves ROM space, or
// returns -1 when the player cannot reach that address together with the song.
// Returns the distance from the song to its tables, 0 when it has no samples.
function pcmVolumeTables(rom,entry,kind,pool,room,reach){
 const list=pcmSamples(entry.bytes,kind);if(!list.length)return 0
 const find=(key,n)=>(pool.get(key)||[]).find(a=>reach(a,n)),keep=(key,a)=>{if(!pool.has(key))pool.set(key,[]);pool.get(key).push(a)}
 const rows=PCM_LEVELS.map(()=>[])
 for(const s of list){
  const src=entry.bytes.subarray(s.at,s.at+s.n),own=entry.a+s.at;if(find(pcmKey(src),s.n)===undefined)keep(pcmKey(src),own)
  for(const [l,db] of PCM_LEVELS.entries()){
   let a=own
   if(db){
    const g=10**(db/20),x=Uint8Array.from(src,v=>Math.max(-127,Math.min(127,Math.round((v<<24>>24)*g)))&255),key=pcmKey(x)
    a=find(key,s.n)
    if(a===undefined){a=room(s.n,256);if(a<0)return 0;rom.set(x,a);keep(key,a)}
   }
   rows[l].push([s.z,(a>>8)-(entry.a>>8)&65535,s.n>>8])
  }
 }
 const size=8+rows.reduce((n,r)=>n+2+6*r.length,0),p=room(size,2);if(p<0)return 0
 const v=new DataView(rom.buffer);let o=8
 rows.forEach((r,l)=>{v.setUint16(p+2*l,o);v.setUint16(p+o,r.length);o+=2;for(const x of r)for(const y of x){v.setUint16(p+o,y);o+=2}})
 return p-entry.a
}

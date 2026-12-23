// ZIP packages of game soundtracks. Every folder with music becomes an album, with its cover;
// music at the root uses the name of the ZIP. Everything is read in the browser.
// "Game (Mega Drive, Genesis) (1)" -> "Game": the console shows 29 characters.
const albumTitle=s=>s.replace(/\s*\((?:\d+|[^()]*(?:mega drive|genesis|master system|game gear|sega cd|mega-cd|32x|sg-1000)[^()]*)\)/gi,'').trim()||s
async function readZip(bytes){
 const b=bytes,v=new DataView(b.buffer,b.byteOffset,b.length);let e=b.length-22
 while(e>=0&&e>b.length-65558&&v.getUint32(e,true)!==0x06054b50)e--
 if(e<0||v.getUint32(e,true)!==0x06054b50)throw Error('ZIP inválido ou incompleto')
 const count=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const out=[]
 if(count===65535||p===0xffffffff)throw Error('ZIP64 sem suporte')
 for(let i=0;i<count;i++){
  if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)throw Error('ZIP danificado')
  const flags=v.getUint16(p+8,true),n=v.getUint16(p+28,true),raw=b.subarray(p+46,p+46+n);let name
  try{name=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{name=new TextDecoder('windows-1252').decode(raw)}
  out.push({path:name.replace(/\\/g,'/'),secret:!!(flags&1),method:v.getUint16(p+10,true),packed:v.getUint32(p+20,true),size:v.getUint32(p+24,true),at:v.getUint32(p+42,true)})
  p+=46+n+v.getUint16(p+30,true)+v.getUint16(p+32,true)
 }
 async function data(x){
  if(x.secret)throw Error('ZIP com senha')
  if(x.at+30>b.length||v.getUint32(x.at,true)!==0x04034b50)throw Error('ZIP danificado')
  const a=x.at+30+v.getUint16(x.at+26,true)+v.getUint16(x.at+28,true),src=b.subarray(a,a+x.packed)
  if(src.length!==x.packed)throw Error('ZIP incompleto')
  if(x.method===0)return src.slice()
  if(x.method!==8)throw Error('compressão ZIP sem suporte')
  // Stop at the declared size: a damaged or hostile file cannot fill the memory.
  const r=new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),y=new Uint8Array(x.size);let o=0
  for(;;){const {done,value}=await r.read();if(done)break;if(o+value.length>x.size){r.cancel();throw Error('ZIP danificado')}y.set(value,o);o+=value.length}
  if(o!==x.size)throw Error('ZIP danificado');return y
 }
 return {entries:out,data}
}
// entries: [{f, album}]; ZIP files are replaced by their music. errors: list of messages.
async function expandZips(entries,errors,depth=0){
 const out=[];let total=0
 for(const item of entries){
  if(!zipName(item.f.name)){out.push(item);continue}
  const before=errors.length
  try{
   if(item.f.size>256*MiB)throw Error('ZIP acima de 256 MiB')
   const zip=await readZip(new Uint8Array(await item.f.arrayBuffer())),base=item.f.name.replace(/\.zip$/i,''),folders=new Map()
   const use=zip.entries.filter(x=>!x.path.endsWith('/')&&!/(^|\/)(__MACOSX\/|\._)/.test(x.path))
   const split=x=>{const k=x.path.lastIndexOf('/');return [x.path.slice(0,Math.max(0,k)),x.path.slice(k+1)]}
   const open=async x=>{if(x.size>64*MiB||(total+=x.size)>512*MiB)throw Error('conteúdo grande demais');return new File([await zip.data(x)],split(x)[1])}
   let found=0
   for(const x of use)if(audioName(x.path)){const [d]=split(x);if(!folders.has(d))folders.set(d,[]);folders.get(d).push(x)}
   for(const [dir,list] of [...folders].sort((a,b)=>natural(a[0],b[0]))){
    const album={name:albumTitle(dir.split('/').pop()||base)}
    // Cover of the folder, or of the closest folder above it.
    for(let d=dir;;d=d.includes('/')?d.slice(0,d.lastIndexOf('/')):''){
     const art=use.filter(x=>split(x)[0]===d&&coverName(split(x)[1]))
     for(const x of art)try{chooseCover(album,await open(x),x.path)}catch{}
     if(art.length||!d)break
    }
    // An .m3u in the folder gives the order; the rest follows by name.
    const order=new Map(),m3u=use.find(x=>split(x)[0]===dir&&/\.m3u8?$/i.test(x.path)&&x.size<MiB)
    if(m3u)try{new TextDecoder().decode(await zip.data(m3u)).split(/\r?\n/).forEach((l,i)=>{const n=l.trim().split(/[\\/]/).pop().toLowerCase();if(n&&n[0]!=='#'&&!order.has(n))order.set(n,i)})}catch{}
    const rank=x=>order.get(split(x)[1].toLowerCase())??1e9
    for(const x of list.sort((a,b)=>rank(a)-rank(b)||natural(a.path,b.path)))
     try{out.push({f:await open(x),album});found++}catch(e){errors.push(split(x)[1]+' — '+e.message)}
   }
   // A package of packages: one ZIP per game.
   if(depth<1)for(const x of use.filter(x=>zipName(x.path)).sort((a,b)=>natural(a.path,b.path)))
    try{const more=await expandZips([{f:await open(x)}],errors,1);out.push(...more);found+=more.length}catch(e){errors.push(split(x)[1]+' — '+e.message)}
   if(!found&&errors.length===before)errors.push(item.f.name+' — nenhuma música compatível dentro do ZIP')
  }catch(e){errors.push(item.f.name+' — '+e.message)}
 }
 return out
}

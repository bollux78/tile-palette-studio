const audioName=name=>/\.(mid|midi|smf|rmi|vgm|vgz|xgc|xg2|mod|xm|s3m|it|mptm|umx|ssf|minissf|ssflib|wav|mp3|ogg)$/i.test(name)
const zipName=name=>/\.zip$/i.test(name)
const natural=(a,b)=>a.localeCompare(b,'pt-BR',{numeric:true,sensitivity:'base'})
function selectedFiles(files){
 const roots=new Map()
 const entries=Array.from(files,f=>{
  const path=f.webkitRelativePath||'',root=path.split('/')[0]
  if(root&&!roots.has(root))roots.set(root,{name:root})
  const album=roots.get(root)
  if(album&&coverName(f.name))chooseCover(album,f,path)
  return {f,path,album}
 })
 return entries.filter(x=>audioName(x.f.name)||zipName(x.f.name)).sort((a,b)=>natural(a.path,b.path))
}
async function droppedFiles(dt){
 // Capture all handles before leaving the drop event.
 const roots=Array.from(dt.items||[]).filter(i=>i.kind==='file').map(i=>i.webkitGetAsEntry?.()||i.getAsFile())
 if(!roots.length)return selectedFiles(dt.files)
 const out=[]
 async function walk(e,album,path=""){
  if(!e)return
  if(e.isDirectory){
   const reader=e.createReader(),children=[]
   for(;;){
    const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail))
    if(!batch.length)break
    children.push(...batch)
   }
   for(const child of children.sort((a,b)=>natural(a.name,b.name)))await walk(child,album,path+"/"+e.name)
  }else if(audioName(e.name)||zipName(e.name)||album&&coverName(e.name)){
   const f=e.isFile?await new Promise((ok,fail)=>e.file(ok,fail)):e
   if(coverName(f.name))chooseCover(album,f,path+"/"+f.name);else out.push({f,album})
  }
 }
 for(const e of roots)await walk(e,e?.isDirectory?{name:e.name}:undefined)
 return out
}
function albumTable(list,rom,alternate=false){
 const albums=[...new Set(list.map(t=>t.album))]
 const totals=new Map(albums.map(a=>[a,sumDurations(list.filter(t=>t.album===a))]))
 const first=albums.map(a=>list.findIndex(t=>t.album===a)),wide=list.length>128,v=new DataView(rom.buffer)
 list.forEach((t,i)=>{
  const idx=albums.indexOf(t.album),p=wide?(alternate?0x68000:ALBUM512)+48*i:0x14000+64*i
  if(wide){
   for(let j=0;j<4;j++){
    const dir=j%2?1:-1
    v.setUint16(p+j*2,j>=2&&albums.length>1?first[(idx+dir+albums.length)%albums.length]:(i+dir+list.length)%list.length)
   }
  }else for(let mask=0;mask<16;mask++){
   const dir=mask&5?-1:1
   rom[p+mask]=(mask&12)&&albums.length>1?first[(idx+dir+albums.length)%albums.length]:(i+dir+list.length)%list.length
  }
  const name=t.album?.name||'ARQUIVOS SOLTOS'
  const label=albums.length===1&&!t.album?'--- PLAYLIST ---':'ALBUM '+(idx+1)+'/'+albums.length+'  '+clean(name)
  rom.fill(0,p+(wide?8:16),p+(wide?48:64));rom.set(enc.encode(timedAlbumLabel(label,totals.get(t.album))),p+(wide?8:16))
 })
}

function timedAlbumLabel(label,d){
 const tail=durationText(d);return label.slice(0,31-tail.length).trimEnd().padEnd(32-tail.length," ")+tail
}

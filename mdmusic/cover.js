// 40x40 cover: 25 packed 4bpp tiles + 16 big-endian CRAM words.
// The image uses palette 3 only; index 0 is black/transparent.
const coverName=name=>/\.(png|jpe?g|gif)$/i.test(name)
function coverPriority(name){
 const base=name.split('/').pop().replace(/\.[^.]+$/,'')
 return /^(cover|folder|front|album|capa)$/i.test(base)?0:1
}
function chooseCover(album,file,path=file.name){
 if(!album||!coverName(file.name))return
 const old=album.coverFile,rank=coverPriority(path)*100+path.split('/').length
 if(!old||rank<album.coverRank||rank===album.coverRank&&natural(path,album.coverPath)<0){
  album.coverFile=file;album.coverRank=rank;album.coverPath=path
 }
}
function packCover(rgba){
 if(rgba.length!==40*40*4)throw Error('Capa não tem 40×40 pixels')
 const pixels=[],hist=new Map()
 for(let i=0;i<rgba.length;i+=4){
  const alpha=rgba[i+3]/255,quant=c=>Math.round(c*alpha*7/255)
  const rgb=[quant(rgba[i]),quant(rgba[i+1]),quant(rgba[i+2])],key=rgb[0]|rgb[1]<<3|rgb[2]<<6
  pixels.push([rgba[i]*alpha,rgba[i+1]*alpha,rgba[i+2]*alpha].map(Math.fround))
  if(key)hist.set(key,(hist.get(key)||0)+1)
 }
 const rgb=k=>[k&7,k>>3&7,k>>6&7],items=[...hist].map(([k,n])=>({c:rgb(k),n})),boxes=items.length?[items]:[]
 function stats(a){let weight=0,sum=[0,0,0],lo=[7,7,7],hi=[0,0,0]
  for(const {c,n} of a){weight+=n;for(let j=0;j<3;j++){sum[j]+=c[j]*n;lo[j]=Math.min(lo[j],c[j]);hi[j]=Math.max(hi[j],c[j])}}
  const range=hi.map((v,j)=>v-lo[j]),axis=range.indexOf(Math.max(...range))
  return {weight,axis,span:range[axis],avg:sum.map(v=>Math.round(v/weight))}
 }
 while(boxes.length<15){
  let best=-1,score=0
  boxes.forEach((a,i)=>{if(a.length<2)return;const s=stats(a),q=s.span*s.weight;if(q>score){score=q;best=i}})
  if(best<0)break
  const a=boxes[best],s=stats(a);a.sort((a,b)=>a.c[s.axis]-b.c[s.axis])
  let cum=0,cut=1;for(let i=0;i<a.length-1;i++){cum+=a[i].n;cut=i+1;if(cum>=s.weight/2)break}
  boxes.splice(best,1,a.slice(0,cut),a.slice(cut))
 }
 const pal=[[0,0,0],...boxes.map(a=>stats(a).avg)],out=new Uint8Array(832),v=new DataView(out.buffer)
 while(pal.length<16)pal.push([0,0,0])
 for(let i=0;i<16;i++){const [r,g,b]=pal[i];v.setUint16(800+i*2,r*2+g*32+b*512)}
 // Same ordered Diagonal2 kernel as Tile Palette Studio: 35%,
 // two luminance-sorted candidates, squared RGB error feedback.
 const f=Math.fround, strength=f(.35), colors=pal.slice(0,boxes.length+1).map(c=>c.map(v=>v*34))
 const sum3=(a,b,c)=>f(f(a+b)+c)
 const plans=new Map(),indices=new Uint8Array(1600)
 for(let i=0;i<pixels.length;i++){
  const c=pixels[i],key=c.join(',')
  let plan=plans.get(key)
  if(!plan){
   const l=c.map(v=>f(v*v)),err=[0,0,0];plan=[]
   for(let k=0;k<2;k++){
    const target=l.map((v,j)=>f(Math.sqrt(Math.min(65025,Math.max(0,f(v+f(err[j]*strength)))))))
    let best=0,min=Infinity
    for(let j=0;j<colors.length;j++){
     const d=target.map((v,n)=>f(v-colors[j][n]))
     const dist=sum3(f(f(d[0]*d[0])*2),f(f(d[1]*d[1])*4),f(d[2]*d[2]))
     if(dist<min){min=dist;best=j}
    }
    const q=colors[best],lum=sum3(f(q[0]*q[0]*f(.299)),f(q[1]*q[1]*f(.587)),f(q[2]*q[2]*f(.114)))
    plan.push([best,lum])
    for(let j=0;j<3;j++)err[j]=f(err[j]+f(l[j]-f(q[j]*q[j])))
   }
   plan.sort((a,b)=>a[1]-b[1]);plans.set(key,plan)
  }
  indices[i]=plan[((i%40)+Math.floor(i/40))&1][0]
 }
 let pos=0
 for(let ty=0;ty<5;ty++)for(let tx=0;tx<5;tx++)for(let y=0;y<8;y++)for(let x=0;x<8;x+=2){
  const i=(ty*8+y)*40+tx*8+x
  out[pos++]=indices[i]<<4|indices[i+1]
 }
 return out
}
async function loadCover(album){
 if(!album?.coverFile||album.cover)return
 const file=album.coverFile
 if(file.size>32*1048576)throw Error('Imagem acima de 32 MiB')
 let bitmap,url
 try{
  // Animated GIF: draw the initial decoded frame only.
  try{bitmap=await createImageBitmap(file)}catch(e){
   url=URL.createObjectURL(file);bitmap=await new Promise((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>fail(Error('Imagem não pôde ser decodificada'));i.src=url})
  }
  const w=bitmap.width,h=bitmap.height
  if(!w||!h)throw Error('Imagem sem dimensões')
  const canvas=document.createElement('canvas');canvas.width=canvas.height=40
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#000';ctx.fillRect(0,0,40,40)
  const scale=Math.min(40/w,40/h),dw=Math.max(1,Math.round(w*scale)),dh=Math.max(1,Math.round(h*scale))
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,Math.floor((40-dw)/2),Math.floor((40-dh)/2),dw,dh)
  album.cover=packCover(ctx.getImageData(0,0,40,40).data)
 }finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}
}

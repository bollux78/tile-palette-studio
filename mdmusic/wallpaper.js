// Wallpapers of the playlist: independent files (wallpapers/ID.json, made by tool/wall.py), each put
// in a place of its own in the ROM, compressed. There is room in the VRAM for 640 different tiles, more
// than the list shows: any picture fits, and changing it never moves or touches anything else.
const WALLPAPERS=[['pcb-escuro','PCB escuro'],['pcb','PCB'],['classico','Clássico']],WALL_POINTER=0x17600
const wallCache=new Map()
function loadWallpaper(id){
 if(!wallCache.has(id))wallCache.set(id,fetch('wallpapers/'+id+'.json?v=05t1').then(async r=>{
  if(!r.ok)throw Error('Papel de parede indisponível')
  const w=await r.json();return {...w,block:Uint8Array.from(atob(w.block),c=>c.charCodeAt(0))}
 }).catch(e=>{wallCache.delete(id);throw e}))
 return wallCache.get(id)
}
// LZ4: the longest match at every byte, then the cheapest way through them, from the end backwards.
function lzPack(x){
 const n=x.length,long=new Uint16Array(n),from=new Uint16Array(n),prev=new Int16Array(n).fill(-1),last=new Map()
 for(let i=0;i+4<=n;i++){
  const key=(x[i]<<24|x[i+1]<<16|x[i+2]<<8|x[i+3])>>>0,p=last.get(key);last.set(key,i);if(p===undefined)continue
  prev[i]=p;let top=0
  for(let q=p;q>=0&&top<n-i;q=prev[q]){if(top&&x[q+top]!==x[i+top])continue;let k=4;while(i+k<n&&x[i+k]===x[q+k])k++;if(k>top){top=k;from[i]=i-q}}
  long[i]=top
 }
 const cost=new Uint16Array(n+1),take=new Uint16Array(n)
 for(let i=n-1;i>=0;i--){
  cost[i]=cost[i+1]+1
  for(let m=long[i],stop=m>18?18:4;m>=stop;m=m>18?18:m-1){const c=cost[i+m]+3+(m>18?1+((m-19)/255|0):0);if(c<cost[i]){cost[i]=c;take[i]=m}}
 }
 const out=[],more=v=>{if(v>=15){v-=15;while(v>254){out.push(255);v-=255}out.push(v)}}
 for(let i=0;i<n;){
  let j=i;while(j<n&&!take[j])j++
  const l=j-i,m=j<n?take[j]:0;out.push(Math.min(15,l)<<4|(m?Math.min(15,m-4):0));more(l);for(let k=i;k<j;k++)out.push(x[k])
  i=j;if(m){out.push(from[j]>>8,from[j]&255);more(m-4);i+=m}
 }
 return out
}
function lzOpen(b,p,n){
 const o=[],more=v=>{if(v===15)for(;;){const x=b[p++];v+=x;if(x!==255)break}return v}
 for(;;){
  const t=b[p++];for(let l=more(t>>4);l;l--)o.push(b[p++])
  if(o.length>=n)return o
  const at=b[p++]*256+b[p++];for(let m=more(t&15)+4;m;m--)o.push(o[o.length-at])
  if(o.length>=n)return o
 }
}
// The block of the ROM (tool/wall.s): 17 packed parts, checked by opening them again.
const packedWalls=new WeakMap()
function wallBlock(w){
 if(packedWalls.has(w.block))return packedWalls.get(w.block)
 const b=w.block,d=new DataView(b.buffer,b.byteOffset),head=d.getUint32(0)
 if(head+0x5000!==b.length||d.getUint16(4)!==0x13ff||d.getUint32(6)!==0x64800003||d.getUint32(10)!==0x26000e||d.getUint16(28)!==0x204)throw Error('Papel de parede inválido')
 const raw=[...Array.from({length:16},(_,i)=>b.subarray(head+i*1280,head+(i+1)*1280)),b.subarray(42,1212)],parts=raw.map(lzPack)
 const o=new Uint8Array(62+parts.reduce((n,x)=>n+x.length,0)),v=new DataView(o.buffer);let p=62
 parts.forEach((x,i)=>{v.setUint16(i*2,p);o.set(x,p);p+=x.length});o.set(b.subarray(14,42),34)
 raw.forEach((x,i)=>{const y=lzOpen(o,v.getUint16(i*2),x.length);if(y.length!==x.length||y.some((z,j)=>z!==x[j]))throw Error('Papel de parede: erro ao comprimir')})
 packedWalls.set(b,o);return o
}
// Picture of an album, dimmed to 33% like the one that Daniel made in the Studio.
async function albumWallpaper(album){
 if(!album?.coverFile&&!album?.wall)return null
 return album.wall??=packWallpaper(dimWallpaper(await readWallpaper(album.coverFile),33))
}
// The user's own picture. Behind the list one sees 304x112 pixels, which start 7 to the right and 1
// down in the 39x15 cells of the map. The picture fills them without distortion: it is scaled by the
// side that leaves nothing empty, and what is left over on the other side is cut evenly.
const WALL_W=312,WALL_H=120,WALL_VIEW=[7,1,304,112]
function wallCrop(w,h){
 const s=Math.max(WALL_VIEW[2]/w,WALL_VIEW[3]/h),cw=WALL_VIEW[2]/s,ch=WALL_VIEW[3]/s
 return [(w-cw)/2,(h-ch)/2,cw,ch]
}
// rgba: 312x120 pixels. One palette: black, the bar colour of the player and 13 of the picture.
function packWallpaper(rgba){
 if(rgba.length!==WALL_W*WALL_H*4)throw Error('Imagem de fundo com tamanho errado')
 const lum=[2,4,1],px=[],hist=new Map(),L=255/7
 for(let i=0;i<rgba.length;i+=4){
  const c=[0,1,2].map(j=>rgba[i+j]*rgba[i+3]/255),k=c.map(v=>v>>3).join();px.push(c)
  const h=hist.get(k);if(h){h.n++;for(let j=0;j<3;j++)h.s[j]+=c[j]}else hist.set(k,{n:1,s:c.slice()})
 }
 const items=[...hist.values()].map(h=>({n:h.n,c:h.s.map(v=>v/h.n)})),dist=(a,b)=>lum.reduce((t,w,j)=>t+w*(a[j]-b[j])**2,0)
 // Median cut, then a few rounds that move each colour to the middle of the pixels it stands for.
 const boxes=[items],axis=a=>{let best=0,span=-1;for(let j=0;j<3;j++){const v=a.map(x=>x.c[j]),r=(v.reduce((m,x)=>Math.max(m,x))-v.reduce((m,x)=>Math.min(m,x)))*lum[j]**.5;if(r>span){span=r;best=j}}return [best,span]}
 while(boxes.length<13){
  let at=-1,top=0,ax=0
  boxes.forEach((a,i)=>{if(a.length<2)return;const [j,span]=axis(a),q=span*Math.sqrt(a.reduce((n,x)=>n+x.n,0));if(q>top){top=q;at=i;ax=j}})
  if(at<0)break
  const a=boxes[at].sort((x,y)=>x.c[ax]-y.c[ax]),half=a.reduce((n,x)=>n+x.n,0)/2;let cut=1,sum=a[0].n
  while(cut<a.length-1&&sum<half)sum+=a[cut++].n
  boxes.splice(at,1,a.slice(0,cut),a.slice(cut))
 }
 const mean=a=>{const n=a.reduce((t,x)=>t+x.n,0);return [0,1,2].map(j=>a.reduce((t,x)=>t+x.n*x.c[j],0)/n)}
 const bar=[2,0,1],fixed=[[0,0,0],bar.map(v=>v*L)];let pal=boxes.map(mean)
 for(let round=0;round<8;round++){
  const all=[...fixed,...pal],groups=all.map(()=>[])
  for(const x of items){let b=0,m=Infinity;all.forEach((c,i)=>{const d=dist(x.c,c);if(d<m){m=d;b=i}});groups[b].push(x)}
  pal=pal.map((c,i)=>groups[i+2].length?mean(groups[i+2]):c)
 }
 const level=pal.map(c=>c.map(v=>Math.max(0,Math.min(7,Math.round(v/L))))),seen=new Set(['0,0,0',bar.join()]),own=level.filter(c=>!seen.has(c.join())&&seen.add(c.join()))
 // Places 2 to 15 of the palette, place 9 for the bar.
 const slots=Array(14).fill(null);slots[7]=bar;for(const c of own)slots[slots.indexOf(null)]=c
 const colors=[{i:0,c:[0,0,0]},...slots.flatMap((c,i)=>c?[{i:i+2,c:c.map(v=>v*L)}]:[])]
 // Diagonal2 of Tile Palette Studio: two candidates per colour, in a checkerboard.
 const plans=new Map(),out=new Uint8Array(px.length)
 for(let i=0;i<px.length;i++){
  const key=px[i].map(v=>Math.round(v)).join();let plan=plans.get(key)
  if(!plan){
   const sq=px[i].map(v=>v*v);let err=[0,0,0];plan=[]
   for(let k=0;k<2;k++){
    const t=sq.map((v,j)=>Math.sqrt(Math.min(65025,Math.max(0,v+err[j]*.69))));let best=colors[0],m=Infinity
    for(const q of colors){const d=dist(t,q.c);if(d<m){m=d;best=q}}
    plan.push([best.i,best.c[0]**2*.299+best.c[1]**2*.587+best.c[2]**2*.114]);err=err.map((e,j)=>e+sq[j]-best.c[j]**2)
   }
   plan.sort((a,b)=>a[1]-b[1]);plan=plan.map(x=>x[0]);plans.set(key,plan)
  }
  out[i]=plan[i%WALL_W+Math.floor(i/WALL_W)&1]
 }
 const W=WALL_W/8,H=WALL_H/8,head=42+2*W*H+2>>2<<2,block=new Uint8Array(head+0x5000),v=new DataView(block.buffer),tiles=new Map()
 v.setUint32(0,head);v.setUint16(4,0x5000/4-1);v.setUint32(6,0x64800003);v.setUint16(10,W-1);v.setUint16(12,H-1)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const t=new Uint8Array(32);for(let j=0;j<8;j++)for(let i=0;i<8;i++)t[j*4+(i>>1)]|=out[(y*8+j)*WALL_W+x*8+i]<<(i&1?0:4)
  if(!t.some(Boolean))continue
  const key=t.join();let n=tiles.get(key);if(n===undefined){n=tiles.size;tiles.set(key,n);block.set(t,head+n*32)}
  v.setUint16(42+2*(y*W+x),0x4000|0x80+n)
 }
 slots.forEach((c,i)=>v.setUint16(14+2*i,c?c[0]*2+c[1]*32+c[2]*512:0))
 return {block,tiles:tiles.size}
}
// The pixels of a wallpaper, for the preview.
function wallPixels(w){
 const v=new DataView(w.block.buffer,w.block.byteOffset),head=v.getUint32(0),o=new Uint8ClampedArray(WALL_W*WALL_H*4)
 for(let y=0;y<WALL_H;y++)for(let x=0;x<WALL_W;x++){
  const m=v.getUint16(42+2*((y>>3)*39+(x>>3))),i=m&0x800?7-(x&7):x&7,j=m&0x1000?7-(y&7):y&7,n=m?w.block[head+((m&2047)-128)*32+j*4+(i>>1)]>>(i&1?0:4)&15:0,c=n>1?v.getUint16(10+2*n):0,p=(y*WALL_W+x)*4
  o[p]=(c>>1&7)*255/7;o[p+1]=(c>>5&7)*255/7;o[p+2]=(c>>9&7)*255/7;o[p+3]=255
 }
 return o
}
// Lanczos of three lobes, across and then down: the part x, y, w, h of a W x H picture in dw x dh pixels.
function lanczos(src,W,H,x,y,w,h,dw,dh){
 const L=t=>{t=Math.abs(t);if(t<1e-6)return 1;if(t>=3)return 0;t*=Math.PI;return 3*Math.sin(t)*Math.sin(t/3)/(t*t)}
 const weights=(from,size,n,max)=>Array.from({length:n},(_,i)=>{
  const s=size/n,r=Math.max(1,s),m=from+(i+.5)*s-.5,out=[];let sum=0
  for(let k=Math.ceil(m-3*r);k<=m+3*r;k++){const g=L((k-m)/r);sum+=g;out.push([Math.max(0,Math.min(max-1,k)),g])}
  for(const q of out)q[1]/=sum;return out
 })
 const A=weights(x,w,dw,W),B=weights(y,h,dh,H),mid=new Float32Array(dw*H*3),out=new Uint8ClampedArray(dw*dh*4)
 for(let j=0;j<H;j++)for(let i=0;i<dw;i++){let r=0,g=0,b=0;for(const [k,q] of A[i]){const p=(j*W+k)*4;r+=src[p]*q;g+=src[p+1]*q;b+=src[p+2]*q}const o=(j*dw+i)*3;mid[o]=r;mid[o+1]=g;mid[o+2]=b}
 for(let j=0;j<dh;j++)for(let i=0;i<dw;i++){let r=0,g=0,b=0;for(const [k,q] of B[j]){const p=(k*dw+i)*3;r+=mid[p]*q;g+=mid[p+1]*q;b+=mid[p+2]*q}const o=(j*dw+i)*4;out[o]=r;out[o+1]=g;out[o+2]=b;out[o+3]=255}
 return out
}
async function readWallpaper(file){
 if(file.size>32*1048576)throw Error('Imagem acima de 32 MiB')
 let bitmap,url
 try{
  try{bitmap=await createImageBitmap(file)}catch(e){
   url=URL.createObjectURL(file);bitmap=await new Promise((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>fail(Error('A imagem não pôde ser aberta. Use PNG, JPG, GIF ou WebP.'));i.src=url})
  }
  if(!bitmap.width||!bitmap.height)throw Error('Imagem sem dimensões')
  const [x,y,w,h]=wallCrop(bitmap.width,bitmap.height),X=Math.floor(x),Y=Math.floor(y),W=Math.min(bitmap.width-X,Math.ceil(w+1)),H=Math.min(bitmap.height-Y,Math.ceil(h+1))
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
  const c=canvas.getContext('2d',{willReadFrequently:true});c.fillStyle='#000';c.fillRect(0,0,W,H);c.drawImage(bitmap,-X,-Y)
  const small=lanczos(c.getImageData(0,0,W,H).data,W,H,x-X,y-Y,w,h,WALL_VIEW[2],WALL_VIEW[3]),o=new Uint8ClampedArray(WALL_W*WALL_H*4)
  for(let i=3;i<o.length;i+=4)o[i]=255
  for(let j=0;j<WALL_VIEW[3];j++)o.set(small.subarray(j*WALL_VIEW[2]*4,(j+1)*WALL_VIEW[2]*4),((j+WALL_VIEW[1])*WALL_W+WALL_VIEW[0])*4)
  return o
 }finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}
}
// Darker, so that the list can be read over it.
const dimWallpaper=(rgba,percent)=>rgba.map((v,i)=>i%4<3?v*percent/100:v)

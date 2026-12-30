// Visualizer of the detailed player: the pictures, and the light track of every song.
// The program is tool/vis/vis.c. A light track holds the notes, frame by frame, as the player hears them.
const VIS_BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
function visScenes(){
 const dith=(x,y)=>VIS_BAYER[(y&3)*4+(x&3)]/16
 const sheet=()=>{const list=[],seen=new Map();return {list,put(px,pal){ // px: 64 colours
  if(px.every(c=>!c))return 0
  const pack=(h,v)=>{let s='';for(let y=0;y<8;y++)for(let x=0;x<8;x++)s+=px[(v?7-y:y)*8+(h?7-x:x)].toString(16);return s}
  for(const [h,v] of [[0,0],[1,0],[0,1],[1,1]]){const k=seen.get(pack(h,v));if(k!==undefined)return pal<<13|v<<12|h<<11|k}
  const k=0x80+list.length,s=pack(0,0);seen.set(s,k);list.push(s);return pal<<13|k
 }}}
 const cut=(t,w,h,pal,f)=>{const m=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const px=[];for(let j=0;j<8;j++)for(let i=0;i<8;i++)px.push(f(x*8+i,y*8+j));m.push(t.put(px,typeof pal==='function'?pal(x,y):pal))}return m}
 // Thirty rings on two planes of fifteen colours. ring(x,y) counts them from the centre, in and out.
 const rings=(name,lamp,mirror,ring,over)=>{
  const t=sheet(),at=(x,y)=>{
   const o=over?.(x,y);if(o!==undefined)return o
   if(x>159){x=319-x;if(mirror==='point')y=207-y}
   const v=ring(x-159.5,y-103.5),e=v-Math.floor(v),d=dith(x,y);if(v<0)return 1
   if(e>.86&&d<.7)return 0
   return Math.min(30,Math.max(0,Math.floor(v+(d-.47)*.7))+1)
  }
  const a=cut(t,40,26,0,(x,y)=>{const c=at(x,y);return c<16?c:0}),b=cut(t,40,26,1,(x,y)=>{const c=at(x,y);return c>15?c-15:0})
  return {type:0,name,tiles:t.list,aw:lamp,ah:0,ax:0,bw:40,bh:25,a,b}
 }
 const flower=rings('FLOR',0,'point',(x,y)=>{const r=Math.hypot(x/1.12,y)+.5,a=Math.atan2(y,x/1.12),l=Math.log2(r);return (l+.17*Math.cos(6*a+l*2.2)+.05*Math.cos(12*a-l*5)-1.6)*4.9})
 const crystal=rings('CRISTAL',1,'point',(x,y)=>{const r=Math.hypot(x,y)+.5,l=Math.log2(r),q=Math.PI/4,a=Math.atan2(y,x)+l*.42+9,k=Math.floor(a/q),f=a-k*q-q/2;return (Math.log2(r*Math.cos(f))-1.7)*5+(k&1)*1.6})
 // A joypad seen as a map of distances: the light leaves it and runs to the edges.
 const pad=(x,y)=>{const c=(u,v,r)=>Math.hypot(Math.abs(x)-u,y-v)-r,box=(w,h)=>{const u=Math.abs(x)-w,v=Math.abs(y+6)-h;return Math.hypot(Math.max(u,0),Math.max(v,0))+Math.min(Math.max(u,v),0)},s=(a,b,k)=>{const h=Math.max(0,Math.min(1,.5+(b-a)/2/k));return b+(a-b)*h-k*h*(1-h)};return s(c(62,8,33),box(44,20)-7,14)}
 const hole=(x,y)=>{
  x-=159.5;y-=103.5;const u=x+60,v=y-5,R=(a,b)=>Math.hypot(x-a,y-b)
  if(Math.abs(u)<7&&Math.abs(v)<20||Math.abs(v)<7&&Math.abs(u)<20)return Math.abs(u)<4.5&&Math.abs(v)<17.5||Math.abs(v)<4.5&&Math.abs(u)<17.5?1:0
  for(const [a,b] of [[42,15],[62,8],[82,1]]){const d=R(a,b);if(d<9)return d<6.5?2:0}
  if(Math.abs(x)<10&&Math.abs(y+14)<4)return Math.abs(x)<7.5&&Math.abs(y+14)<1.6?1:0
 }
 const joypad=rings('CONTROLE',2,'side',(x,y)=>{const d=pad(x,y);return d<0?Math.max(2,9+d/5):9.9+d/6.6},hole)
 // Pearls: three sizes, four brightnesses; stars on the plane behind.
 const t1=sheet(),raw=px=>{t1.list.push(px.map(c=>c.toString(16)).join(''))}
 for(const D of [16,12,8])for(let lv=0;lv<4;lv++){
  const n=D===8?8:16,o=(n-D)/2,px=(x,y)=>{const u=(x-o+.5)/D*2-1,v=(y-o+.5)/D*2-1,q=u*u+v*v;if(q>=1)return 0;const s=Math.max(0,-u*.5-v*.55+Math.sqrt(1-q)*.67);return s>.93?13+Math.min(2,lv):1+lv*3+(s>.62?2:s>.3?1:0)}
  for(let tx=0;tx<n;tx+=8)for(let ty=0;ty<n;ty+=8){const c=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++)c.push(px(tx+x,ty+y));raw(c)}
 }
 const star=[];for(let i=0;i<6;i++){const c=Array(64).fill(0);c[(i*29+11)&63]=2+i%3;star.push(0x6000|0x80+t1.list.length);raw(c)}
 const sky=Array.from({length:64*26},(_,i)=>{const h=(i*2654435761>>>0)/2**32;return h<.09?star[Math.floor(h/.09*6)]:0})
 const pearls={type:1,name:'PEROLAS',tiles:t1.list,aw:0,ah:0,ax:0,bw:64,bh:25,a:null,b:sky}
 // Column: row n is a cut n pixels wide to each side; the lower half of the map is the same in shade.
 const t2=sheet(),turn=cut(t2,24,16,0,(x,y)=>{const d=x-95.5;return Math.abs(d)>y?0:Math.max(0,Math.min(14,Math.floor(Math.asin(d/Math.max(1,y))/Math.PI*14+7+dith(x,y))))+1})
 const beams=cut(t2,40,26,2,(x,y)=>{if(x>=136&&x<184)return 0;const m=x>159,X=m?319-x:x,dx=X-159.5,dy=230-y,a=(Math.atan2(dx,dy)/Math.PI*2+1)*7.5,k=Math.floor(a),r=Math.hypot(dx,dy);if(a-k>=.5||dith(X,y)>=.85-Math.abs(r-150)/190)return 0;return (m?14-k:k)+1})
 const column={type:2,name:'COLUNA',tiles:t2.list,aw:24,ah:32,ax:8,bw:40,bh:25,a:[...turn,...turn.map(w=>w?w|0x2000:0)],b:beams}
 return [flower,pearls,column,crystal,joypad]
}
// What a sample is, by its sound: 3 kick, 4 snare, 5 hi-hat.
function visSample(x){
 let e=0,d=0;const n=Math.min(x.length,2600);for(let i=1;i<n;i++){const a=(x[i]<<24>>24),b=(x[i-1]<<24>>24);e+=Math.abs(a);d+=Math.abs(a-b)}
 const r=d/Math.max(1,e);return r<.42?3:r>1.1&&x.length<2200?5:4
}
// Notes of a converted song: {ev:[[frame,channel,volume 0-15,note,frames]],end,loop}. Channels 0-5 FM, 6-8 PSG, 20-22 drums.
function visNotes(bytes,kind){
 const ev=[],on=new Array(9).fill(null),freq=new Uint16Array(6),tl=Array.from({length:6},()=>[127,127,127,127]),alg=new Uint8Array(6),vol=[15,15,15,15],per=[0,0,0,0];let t=0,latch=0
 const key=f=>Math.round(69+12*Math.log2(Math.max(16,f)/440)),off=c=>{if(on[c]){on[c][4]=t-on[c][0];on[c]=null}}
 const loud=c=>{const car=[[3],[3],[3],[3],[1,3],[1,2,3],[1,2,3],[0,1,2,3]][alg[c]];return Math.max(1,Math.round(15-Math.min(...car.map(i=>tl[c][i]))/3.6))}
 const start=(c,v,k)=>{off(c);ev.push(on[c]=[t,c,v,k,0])},fmKey=c=>start(c,loud(c),key((freq[c]&2047)*2**(freq[c]>>11&7)*7670454/144/2097152))
 // Registers go S1 S3 S2 S4; tl is kept as S1 S2 S3 S4.
 const slot=[0,2,1,3],setTL=(c,r,v)=>{tl[c][slot[r]]=v&127},raw=new Uint8Array(6)
 const reg=(q,r,d)=>{const c=(r&3)+q*3;if((r&3)===3)return;if(r>=0x40&&r<0x50)setTL(c,r>>2&3,d);else if(r>=0xa0&&r<0xa3)freq[c]=(raw[c]&63)<<8|d;else if(r>=0xa4&&r<0xa7)raw[c]=d;else if(r>=0xb0&&r<0xb3)alg[c]=d&7}
 const k28=d=>{const c=(d&3)+(d&4?3:0);if((d&3)===3)return;if(d>>4)fmKey(c);else off(c)}
 const setVol=(c,x)=>{x=Math.max(0,Math.min(15,x));if(c===3){if(x+2<vol[3])ev.push([t,22,Math.round((15-x)*.8),0,4])}else if(x+2<vol[c]&&per[c])start(6+c,Math.max(1,Math.round((15-x)*.8)),key(111861/per[c]));else if(x>13)off(6+c);vol[c]=x}
 const psg=d=>{if(d&128)latch=d>>4&7;const c=latch>>1;if(latch&1)setVol(c,d&15);else if(c<3)per[c]=d&128?per[c]&0x3f0|d&15:per[c]&15|(d&63)<<4}
 const le=i=>bytes[i]|bytes[i+1]<<8
 let loop=-1,end=0
 if(kind===3){
  const s=le(2)*256,fmLen=le(4)*256,a=256+s,packed=!!(bytes[1]&8),types=new Map(),type=id=>{if(!types.has(id)){const p=le(8+(id-1)*2),z=le(8+id*2);types.set(id,p===0xffff?0:visSample(bytes.subarray(256+p*256,256+(z===0xffff||z<=p?s/256:z)*256)))}return types.get(id)}
  const run=(x,f)=>{t=0;let l=-1;for(const c of x.cmds){if(c.pos===x.target)l=t;if(c.end)break;f(c.data);t+=c.wait}return [t,l]}
  const FM=run(xg2Unpack(bytes,a,packed,true),d=>{
   const v=d[0],hi=v>>4,x=v&15,c=(v&3)+(v&4?3:0)
   if(hi===1){const k=d[1]&&type(d[1]);if(k)ev.push([t,17+k,13,0,4])}
   else if(hi===2){for(let i=0;i<4;i++)setTL(c,i,d[1+4+i]);alg[c]=d[29]&7}
   else if(hi===3||hi===8){if(v&8&&(v&3)<3)return;const q=v&8?2:c,y=d[1]<<8|d[2];if(y&0x4000)off(q);freq[q]=y&0x3fff;if(y&0x8000)fmKey(q)}
   else if(hi===4){if(v&8)fmKey(c);else off(c)}
   else if(hi===5){if(v&8)off(c);else fmKey(c)}
   else if(hi===9)setTL((v&3)+(d[1]&1?3:0),x>>2,d[1]>>1)
   else if(hi===12||hi===13){const c=(v&3)+(d[1]&1?3:0),i=slot[x>>2];tl[c][i]=Math.max(0,Math.min(127,tl[c][i]+((d[1]>>2)+1)*(d[1]&2?-1:1)))}
   else if(hi===10||hi===11){const q=v&8?2:c;freq[q]+=((d[1]>>1)+1)*(d[1]&1?-1:1)}
   else if(hi===14)for(let i=1;i<d.length;i+=2)reg(v&8?1:0,d[i],d[i+1])
   else if(v===0xf8)k28(d[1])
  });
  for(let c=0;c<9;c++)off(c)
  const PS=run(xg2Unpack(bytes,a+fmLen,packed,false),d=>{
   const v=d[0],hi=v>>4,x=v&15
   if(hi===1)psg(d[1]);else if(hi===2||hi===3){const c=x>>2;if(c<3)per[c]=(x&3)<<8|d[1]}
   else if(hi>=4&&hi<8){if(hi<7)per[hi-4]+=((x&3)+1)*(x&4?-1:1)}
   else if(hi>=8&&hi<12)setVol(hi-8,x);else if(hi>=12)setVol(hi-12,vol[hi-12]+((x&3)+1)*(x&4?-1:1))
  });
  end=Math.max(FM[0],PS[0]);loop=FM[0]>=PS[0]?FM[1]:PS[1];if(loop>=0)end=(FM[0]>=PS[0]?FM:PS)[0]
 }else if(kind===2){
  const s=le(252)*256,types=new Map(),type=id=>{if(!types.has(id)){const p=le((id-1)*4)*256,n=le((id-1)*4+2)*256;types.set(id,visSample(bytes.subarray(256+p,256+p+n)))}return types.get(id)}
  const m=256+s+4,at=new Map();let p=m,stop=false
  while(p<bytes.length&&!stop){ // packets: size, commands (twice the code of the XGM file); 250 goes on in the same frame
   at.set(p-m,t);const z=p+bytes[p];if(z<=p)break
   let q=p+1,tick=1
   while(q<z&&!stop){const v=bytes[q++]
    if(v===250)tick=0
    else if(v===254)stop=true
    else if(v===252){loop=at.get(bytes[q]|bytes[q+1]<<8|bytes[q+2]<<16)??-1;stop=true}
    else{const o=v>>1,hi=o>>4,x=(o&15)+1
     if(hi===1)for(let i=0,k=x>8?x-8:x;i<k;i++)psg(bytes[q++])
     else if(hi===2||hi===3)for(let i=0;i<x;i++,q+=2)reg(hi-2,bytes[q],bytes[q+1])
     else if(hi===4)for(let i=0;i<x;i++)k28(bytes[q++])
     else if(hi===5){const id=bytes[q++];if(id)ev.push([t,17+type(id),13,0,4])}
     else q=z}
   }
   p=z;t+=tick
  }
  end=t
 }
 if(kind===3&&loop>=0)end++ // the driver takes a frame to go back
 for(let c=0;c<9;c++)off(c)
 if(bytes[kind===3?1:255]&1){const g=f=>Math.round(f*1.2);for(const e of ev){e[0]=g(e[0]);e[4]=g(e[4])}end=g(end);if(loop>=0)loop=g(loop)} // the lights run at 60 steps a second; a song of 50 Hz does not
 return {ev:ev.sort((a,b)=>a[0]-b[0]),end,loop}
}
// Notes heard in a recording: strength of the lows, the middle and the highs, sixty times a second.
function visAudio(pcm,rate){
 const n=Math.floor(pcm.length/rate*60),ev=[],past=[0,0,0];let a=0,b=0,quiet=[0,0,0]
 const kl=1-Math.exp(-2*Math.PI*160/rate),kh=1-Math.exp(-2*Math.PI*2400/rate),E=[[],[],[]]
 for(let f=0;f<n;f++){let e=[0,0,0];const p=Math.floor(f*rate/60),z=Math.floor((f+1)*rate/60);for(let i=p;i<z;i++){const x=(pcm[i]-128)/128;a+=(x-a)*kl;b+=(x-b)*kh;e[0]+=a*a;e[1]+=(b-a)**2;e[2]+=(x-b)**2}for(let k=0;k<3;k++)E[k].push(Math.sqrt(e[k]/(z-p)))}
 const top=E.map(x=>[...x].sort((p,q)=>p-q)[Math.floor(x.length*.97)]||1)
 for(let f=0;f<n;f++)for(let k=0;k<3;k++){
  const v=Math.min(1,E[k][f]/top[k]);if(v>.25&&v>past[k]*1.35+.06&&f-quiet[k]>5){quiet[k]=f;const g=Math.max(1,Math.round(v*15));if(k===0){ev.push([f,0,g,40,20]);if(v>.6)ev.push([f,20,g,0,4])}else if(k===1)ev.push([f,1,g,60+f%12,20]);else ev.push([f,v>.6?21:22,g,0,4],[f,2,g,55,8])}
  past[k]=past[k]*.86+v*.14
 }
 // The PCM drivers start three frames after the order.
 for(const e of ev)e[0]+=3
 return {ev,end:n+3,loop:-1}
}
// Six lanes: bass, melody, the rest, kick, snare, hi-hat. One byte to wait 1 to 128 frames; 0x80 + lane * 16 + volume,
// then the note for the first three (bit 7: it lasts); 0xf0 goes back to the loop, 0xff ends.
function visTrack(x){
 if(!x||x.ev.length<8)return null
 const by=new Map();for(const e of x.ev)if(e[1]<9){const q=by.get(e[1])||[0,0,0];q[0]++;q[1]+=e[3];q[2]+=e[2];by.set(e[1],q)}
 const all=[...by].filter(([,q])=>q[0]>=x.ev.length*.01),avg=c=>by.get(c)[1]/by.get(c)[0];let bass=-1,mel=-1
 if(all.length){bass=all.map(c=>c[0]).sort((a,b)=>avg(a)-avg(b))[0];const rest=all.filter(c=>c[0]!==bass);if(rest.length)mel=rest.sort((a,b)=>b[1][2]*(avg(b[0])>84?.5:1)-a[1][2]*(avg(a[0])>84?.5:1))[0][0]}
 const peak=[1,1,1],lane=c=>c>19?c-17:c===bass?0:c===mel?1:2;for(const e of x.ev)if(e[1]<9)peak[lane(e[1])]=Math.max(peak[lane(e[1])],e[2])
 const at=new Map();for(const e of x.ev){const l=lane(e[1]),k=e[0]*8+l,v=l<3?Math.max(1,Math.round(e[2]/peak[l]*15)):e[2],o=at.get(k);if(!o||v>o[2])at.set(k,[e[0],l,v,Math.max(0,Math.min(127,e[3])),e[4]>=12])}
 const out=[];let t=0,target=-1;const wait=z=>{while(t<z){const n=Math.min(128,z-t);out.push(n-1);t+=n}}
 for(const [f,l,v,k,long] of [...at.values()].sort((a,b)=>a[0]-b[0])){
  if(f>=x.end)break
  if(x.loop>=0&&target<0&&f>=x.loop){wait(x.loop);target=out.length}
  wait(f);out.push(128|l<<4|Math.min(15,v));if(l<3)out.push(k|(long?128:0))
 }
 wait(x.end);if(target<0&&x.loop>=0)target=-1;out.push(target<0?255:240)
 const r=new Uint8Array(4+out.length);new DataView(r.buffer).setUint32(0,target<0?0xffffffff:4+target);r.set(out,4);return r
}
// Puts program, pictures and light tracks in the ROM. tracks[i] = [Uint8Array or null for each version].
function visInstall(tracks,place){
 const code=Uint8Array.from(atob(VIS_CODE),c=>c.charCodeAt(0)),put=x=>place(x),w16=a=>{const r=new Uint8Array(a.length*2);a.forEach((w,i)=>{r[i*2]=w>>8;r[i*2+1]=w});return r},w32=a=>{const r=new Uint8Array(a.length*4),v=new DataView(r.buffer);a.forEach((x,i)=>v.setUint32(i*4,x));return r}
 const S=visScenes().map(s=>{
  const gfx=new Uint8Array(s.tiles.length*32);s.tiles.forEach((t,i)=>{for(let j=0;j<32;j++)gfx[i*32+j]=parseInt(t.substr(j*2,2),16)})
  const r=new Uint8Array(40),v=new DataView(r.buffer);v.setUint16(0,s.type);r.set(enc.encode(s.name).slice(0,13),2);[s.tiles.length,s.aw,s.ah,s.ax,s.bw,s.bh].forEach((x,i)=>v.setUint16(16+i*2,x))
  v.setUint32(28,put(gfx));v.setUint32(32,s.a?put(w16(s.a)):0);v.setUint32(36,s.b?put(w16(s.b)):0);return put(r)
 })
 const list=tracks.map(x=>{if(!x||!x.some(Boolean))return 0;const p=x.map(y=>y?put(y):0),r=new Uint8Array(4+p.length*4),v=new DataView(r.buffer);v.setUint16(0,p.length);p.forEach((a,i)=>v.setUint32(4+i*4,a));return put(r)})
 const v=new DataView(code.buffer);v.setUint32(4,put(w32(list)));v.setUint32(8,S.length);S.forEach((a,i)=>v.setUint32(12+i*4,a));return put(code)
}

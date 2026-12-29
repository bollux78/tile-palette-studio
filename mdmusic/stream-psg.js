// VGM for the SN76489 whose samples and wavetables go to its volumes by streams (commands 90-95), as the Furnace of Chiptune Studio, by Luc
// Niemann, writes them. MDMusic, GPL-3.0-or-later. The stream is cut in a new piece at every change of volume: here the pieces become one
// sample and one note again, and the tones and the noise of the chip become notes too. Then the song goes the way of the modules.
const CYCLE=64,STREAM_TO={0x90:0,0xb0:1,0xd0:2,0xf0:3}
// Score as sampleScore gives it, or null when the VGM has no such streams.
function streamScore(b){
 if(b.length<64||b[0]!==86||b[1]!==103||b[2]!==109)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),clock=u(12)&0x3fffffff||3579545,total=u(24)
 let p=u(8)>=0x150&&u(52)?52+u(52):64;const banks=new Map(),list=[],st=new Map();let t=0,found=0
 while(p<b.length){
  const o=b[p]
  if(o===0x66)break
  if(o===0x67){const k=b[p+2],n=u(p+3)&0x7fffffff,was=banks.get(k)||new Uint8Array(0),x=new Uint8Array(was.length+n);x.set(was);x.set(b.subarray(p+7,p+7+n),was.length);banks.set(k,x);p+=7+n;continue}
  if(o===0x90){st.set(b[p+1],{chip:b[p+2],to:STREAM_TO[b[p+4]],hz:0});p+=5;continue}
  if(o===0x91){const s=st.get(b[p+1]);if(s){s.bank=b[p+2];s.step=b[p+3]||1;s.base=b[p+4]}p+=5;continue}
  const s=st.get(b[p+1]),ours=s&&s.chip===0&&s.to!==undefined
  if(o===0x92){if(ours)list.push([t,'hz',s,u(p+2)]);p+=6;continue}
  if(o===0x93){if(ours){list.push([t,'on',s,u(p+2),b[p+6],u(p+7)]);found++}p+=11;continue}
  if(o===0x94){if(b[p+1]===255)for(const x of st.values())list.push([t,'off',x]);else if(ours)list.push([t,'off',s]);p+=2;continue}
  if(o===0x95){p+=5;continue}
  if(o===0x50){list.push([t,'sn',b[p+1]]);p+=2;continue}
  if(o===0x61){t+=v.getUint16(p+1,true);p+=3}else if(o===0x62){t+=735;p++}else if(o===0x63){t+=882;p++}else if(o>=0x70&&o<0x90){t+=(o&15)+(o<0x80?1:0);p++}
  else if(o>=0x30&&o<0x40||o===0x4f)p+=2;else if(o>=0x40&&o<0x60||o>=0xa0&&o<0xc0)p+=3;else if(o>=0xc0&&o<0xe0)p+=4;else if(o>=0xe0)p+=5;else return null
 }
 if(!found)return null
 const end=(total||t)/44100,LIN=Float32Array.from({length:16},(_,i)=>i===15?0:10**(-i/10)),pcm=new Map(),notes=[],cur=[null,null,null,null],lib=[],cycles=new Map(),first=new Map()
 const mean=(x,a,n)=>{let s=0;for(let i=a;i<a+n;i++)s+=x[i];return s/n}
 // How alike two stretches are, whatever their volumes: [likeness, volume of the first against the second].
 const like=(x,a,y,c,n)=>{const p=mean(x,a,n),q=mean(y,c,n);let xy=0,xx=0,yy=0;for(let i=0;i<n;i++){const d=x[a+i]-p,e=y[c+i]-q;xy+=d*e;xx+=d*d;yy+=e*e}return [xx<1e-4||yy<1e-4?0:xy/Math.sqrt(xx*yy),yy?xy/yy:1]}
 // A loop is one step of the tracker already made: whole cycles of a wave, and the volume or the wave may change on the way. It becomes
 // [{from, data: one cycle of 64 points}], from in cycles, with the same instrument at every pitch. null: no cycle in it.
 const cycle=D=>{
  const n=D.length
  for(let k=n>>3;k>1;k--){
   const P=n/k,at=i=>D[Math.min(n-1,Math.round(i))],w=Math.round(P),one=c=>Float32Array.from({length:w},(_,i)=>at(c*P+i)),all=Array.from({length:k},(_,c)=>one(c)),r=[]
   for(let c=1;c<k;c++)r.push(like(all[c-1],0,all[c],0,w)[0]);r.sort((a,b)=>a-b);if(r[r.length>>1]<.97)continue
   const out=[];all.forEach((x,c)=>{const y=out.at(-1);if(y&&like(x,0,y.x,0,w)[0]>.97&&Math.abs(like(x,0,y.x,0,w)[1]-1)<.08){y.n++;return}out.push({from:c,n:1,x})})
   for(const y of out){const m=mean(y.x,0,w);y.data=Float32Array.from({length:CYCLE},(_,i)=>{const f=i/CYCLE*w,a=Math.floor(f);return y.x[a]*(1-f+a)+y.x[(a+1)%w]*(f-a)-m})}
   return {list:out,scale:CYCLE/P,k}
  }
  return null
 }
 // The turn of the wave where a is most like b.
 const turned=(a,b)=>{let top=-9,at=0;for(let s=0;s<CYCLE;s++){let q=0;for(let i=0;i<CYCLE;i++)q+=a[(i+s)%CYCLE]*b[i];if(q>top){top=q;at=s}}return a.map((_,i)=>a[(i+at)%CYCLE])}
 const close=(c,t)=>{const n=cur[c];if(n&&n.off===Infinity)n.off=t;cur[c]=null}
 const open=(c,t,key,rate,vol,x)=>{close(c,t);const n={t,off:Infinity,j:c,key,from:0,drum:false,rate:[[t,rate]],vol:[[t,vol]],x,at:t,pos:0};notes.push(n);cur[c]=n;return n}
 const place=(n,t)=>n.pos+(t-n.at)*n.rate.at(-1)[1]
 // The chip itself: period and attenuation of each tone, and the noise.
 const per=[0,0,0],att=[15,15,15,15],busy=[false,false,false,false];let noise=0,latch=0
 const HALF=32;pcm.set('tom',{data:Float32Array.from({length:HALF*2},(_,i)=>i<HALF?.5:-.5),loop:0,end:HALF*2})
 let seed=1;const rnd=()=>{seed=seed>>>1^(seed&1?0xb400:0);return seed&1?.5:-.5};pcm.set('ruido',{data:Float32Array.from({length:16384},rnd),loop:0,end:16384});pcm.set('zumbido',{data:Float32Array.from({length:64},(_,i)=>i%16?-.03:.47),loop:0,end:64})
 const chip=(t,was)=>{
  for(let c=0;c<4;c++){
   if(busy[c])continue
   const vol=c===3&&(noise&3)===3&&per[2]<2?0:LIN[att[c]],hz=c<3?clock/32/Math.max(1,per[c]):clock/((noise&3)===3?32*Math.max(1,per[2]):512<<(noise&3))
   const key=c<3?'tom':noise&4?'ruido':'zumbido',rate=c<3?hz*HALF*2:hz,on=vol>0&&(c===3||per[c]>1&&hz<12000),n=cur[c]
   if(!on){if(n)close(c,t);continue}
   // A louder start at another pitch is a new note; the rest is the same note that changes.
   if(!n||n.x||n.key!==key||vol>n.vol.at(-1)[1]*1.35&&(c===3||Math.abs(12*Math.log2(rate/n.rate.at(-1)[1]))>.6)){open(c,t,key,rate,vol,null);continue}
   if(n.vol.at(-1)[1]!==vol)n.vol.push([t,vol]);if(n.rate.at(-1)[1]!==rate)n.rate.push([t,rate])
  }
 }
 // Each part of a loop is a command of its own, up to the next command of the stream.
 const slice=(s,a,mode,len)=>{const bank=banks.get(s.bank);if(!bank||!s.hz)return null
  const n=(mode&15)===3?bank.length-a:(mode&15)===2?Math.round(len*s.hz/1000):len;return Float32Array.from({length:Math.max(0,Math.min(n,Math.ceil((bank.length-a)/s.step)))},(_,i)=>LIN[bank[a+s.base+i*s.step]&15])}
 for(const s of st.values())s.hz=0
 const next=new Map(),until=new Array(list.length);for(let i=list.length-1;i>=0;i--){const s=list[i][2];if(typeof s==='object'){until[i]=next.get(s)??end*44100;next.set(s,list[i][0])}}
 const parts=[];list.forEach((e,i)=>{
  const [t,k,s,a,mode,len]=e;if(k==='hz')s.hz=a;if(k!=='on'||!(mode&128)){parts.push(e);return}
  const id=a+'/'+len+'/'+mode+(mode&2?'/'+s.hz:'');if(!cycles.has(id)){const D=slice(s,a,mode,len);if(!D){parts.push(e);return}cycles.set(id,D.length<16?null:cycle(D))}
  const y=cycles.get(id);if(!y){parts.push(e);return}
  const one=CYCLE/y.scale/s.hz*44100;let any=false
  for(let q=0,T=t;T<until[i]||!any;q++)for(const x of y.list){const from=t+(q*y.k+x.from)*one,to=Math.min(until[i],from+x.n*one);T=from+x.n*one;if(any&&(to-from<176||y.list.length===1))continue;if(!any&&y.list.length>1&&to-from<176&&x!==y.list.at(-1))continue;parts.push([any?from:t,'on',s,a,mode,len,x.data,y.scale]);any=true;if(y.list.length===1)break}
 })
 parts.sort((a,b)=>a[0]-b[0]);for(const s of st.values())s.hz=0
 for(let i=0;i<parts.length;i++){
  const [when,k,s,a,mode,len,wave,scale=1]=parts[i],T=when/44100
  if(k==='sn'){
   const d=s;if(d&128){latch=d>>4&7;const c=latch>>1;if(latch&1)att[c]=d&15;else if(c<3)per[c]=per[c]&0x3f0|d&15;else noise=d&7}
   else{const c=latch>>1;if(latch&1)att[c]=d&15;else if(c<3)per[c]=per[c]&15|(d&63)<<4;else noise=d&7}
  }else if(k==='hz'){s.hz=a;const n=cur[s.to];if(busy[s.to]&&n&&n.x&&a&&s.scale&&parts[i+1]?.[1]!=='on'){n.pos=place(n,T);n.at=T;n.rate.push([T,a*s.scale])}}
  else if(k==='off'){if(s.to!==undefined&&busy[s.to]){busy[s.to]=false;close(s.to,T)}}
  else{
   const c=s.to,loop=!!(mode&0x80),id=a+'/'+len+'/'+mode;let D=wave||slice(s,a,mode,len)
   if(!D||D.length<16)continue
   const hz=s.hz*scale;s.scale=scale;const was=cur[c]?.x?cur[c]:null,m=Math.min(D.length,1024);let hit=null
   busy[c]=true
   if(was&&was.x.loop===loop){
    const x=was.x
    if(loop&&x.data.length===D.length){if(wave)D=turned(D,x.data);const [r,g]=like(D,0,x.data,0,D.length);if(r>.9&&!(g>was.vol.at(-1)[1]*1.35))hit=[0,g]}
    else if(!loop){const q=Math.round(place(was,T));let top=.8;for(let d=-Math.min(90,q);d<=90;d++){const w=Math.min(m,x.data.length-q-d);if(w<100)break;const [r,g]=like(D,0,x.data,q+d,w);if(r>top){top=r;hit=[q+d,g]}}}
   }
   if(hit){
    const [q,g]=hit,x=was.x;if(!loop){for(let i=x.data.length-q;i<D.length;i++)x.data.push(D[i]/g);was.pos=q;was.at=T}
    if(Math.abs(g/was.vol.at(-1)[1]-1)>.03)was.vol.push([T,g]);if(was.rate.at(-1)[1]!==hz)was.rate.push([T,hz]);continue
   }
   // A new note: with a sample that is known, at its volume, or with a new one.
   let x=wave?null:first.get(id),g=x?.[1]??1;x=x?.[0]
   if(!x){for(const y of lib){if(y.loop!==loop||loop&&y.data.length!==D.length)continue;const w=loop?D.length:Math.min(m,y.data.length);if(wave)D=turned(D,y.data);if(!loop&&w<100)continue;const [r,h]=like(D,0,y.data,0,w);if(r>(wave?.9:.95)){x=y;g=h;if(!loop)for(let i=y.data.length;i<D.length;i++)y.data.push(D[i]/g);break}}
    if(!x){x={loop,data:[...D],key:'s'+lib.length};lib.push(x)}if(!wave)first.set(id,[x,g])}
   open(c,T,x.key,hz,g,x)
  }
  if(parts[i+1]?.[0]!==when)chip(T)
 }
 for(let c=0;c<4;c++)close(c,end)
 for(const x of lib){
  const n=x.data.length,m=mean(x.data,0,n),d=Float32Array.from(x.data,y=>y-m);if(!x.loop){const f=Math.min(48,n>>2);for(let i=0;i<f;i++){d[i]*=i/f;d[n-1-i]*=i/f}} // the middle of the volumes is not silence
  pcm.set(x.key,{data:d,loop:x.loop?0:-1,end:n})
 }
 const use=notes.filter(n=>n.off>n.t+.0005);for(const n of use){delete n.x;delete n.at;delete n.pos}
 const L=u(28)&&u(32)?end-u(32)/44100:-1
 return use.length?{end,loop:L,notes:use,other:[],pcm,module:true,sn7:true}:null
}

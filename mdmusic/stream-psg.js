// VGM for the SN76489 whose samples and wavetables go to its volumes by streams (commands 90-95), as the Furnace of Chiptune Studio, by Luc
// Niemann, writes them. MDMusic, GPL-3.0-or-later. The stream is cut in a new piece at every change of volume: here the pieces become one
// sample and one note again, and the tones and the noise of the chip become notes too. Then the song goes the way of the modules.
const CYCLE=64,STREAM_TO={0x90:0,0xb0:1,0xd0:2,0xf0:3}
// Score as sampleScore gives it, or null when the VGM has no such streams.
function streamScore(b){
 if(b.length<64||b[0]!==86||b[1]!==103||b[2]!==109)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),clock=u(12)&0x3fffffff||3579545,total=u(24)
 let p=u(8)>=0x150&&u(52)?52+u(52):64;const banks=new Map(),list=[],st=new Map(),ym=[],DT=[],DV=[];let t=0,found=0,seek=0
 while(p<b.length){
  const o=b[p]
  if(o===0x66)break
  if(o===0x67){const k=b[p+2],n=u(p+3)&0x7fffffff,was=banks.get(k)||new Uint8Array(0),x=new Uint8Array(was.length+n);x.set(was);x.set(b.subarray(p+7,p+7+n),was.length);banks.set(k,x);p+=7+n;continue}
  if(o===0x90){st.set(b[p+1],{chip:b[p+2],to:STREAM_TO[b[p+4]],hz:0});p+=5;continue}
  if(o===0x91){const s=st.get(b[p+1]);if(s){s.bank=b[p+2];s.step=b[p+3]||1;s.base=b[p+4]}p+=5;continue}
  if(o===0x52||o===0x53){if(o===0x52&&b[p+1]===0x2a){DT.push(t);DV.push(b[p+2])}else ym.push([t,o-0x52,b[p+1],b[p+2]]);p+=3;continue}
  if(o===0xe0){seek=u(p+1);p+=5;continue}
  if(o>=0x80&&o<0x90){const x=banks.get(0);if(x&&seek<x.length){DT.push(t);DV.push(x[seek++])}t+=o&15;p++;continue}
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
   const P=n/k,at=i=>D[Math.min(n-1,Math.round(i))],w=Math.round(P),one=c=>{const o=new Float32Array(w);for(let i=0;i<w;i++)o[i]=at(c*P+i);return o},all=[one(0)];let far=0
   for(let c=1;c<k&&far<=k-1>>1;c++){all.push(one(c));if(like(all[c-1],0,all[c],0,w)[0]<.97)far++}if(far>k-1>>1)continue // most of them unlike: not a cycle
   const out=[];all.forEach((x,c)=>{const y=out.at(-1);if(y&&like(x,0,y.x,0,w)[0]>.97&&Math.abs(like(x,0,y.x,0,w)[1]-1)<.08){y.n++;return}out.push({from:c,n:1,x})})
   if(n>2048&&out.length>4)return null // a long sound that never stops changing (strings, a flute): it stays whole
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
   if(was&&was.x.loop===loop&&!(loop&&D.length>2048)){
    const x=was.x
    if(loop&&x.data.length===D.length){if(wave)D=turned(D,x.data);const [r,g]=like(D,0,x.data,0,D.length);if(r>.9&&!(g>was.vol.at(-1)[1]*1.35))hit=[0,g]}
    else if(!loop){const q=Math.round(place(was,T));let top=.8;for(let d=-Math.min(90,q);d<=90;d++){const w=Math.min(m,x.data.length-q-d);if(w<100)break;const [r,g]=like(D,0,x.data,q+d,w);if(r>top&&g<2){top=r;hit=[q+d,g]}}}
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
 if(!use.length)return null
 // With the YM2612 in the song (Fritando o Mega, by Luc Niemann): its writes go as they are, and its DAC is one more voice of samples.
 if(!ym.some(w=>w[2]===0x28&&w[3]>15)&&DT.length<200)return {end,loop:L,notes:use,other:[],pcm,module:true,sn7:true}
 for(const n of use){if(CHIP_KEYS.has(n.key))n.chip=true;for(const q of n.vol)q[1]*=.5} // a voice of the PSG beside the full scale of the DAC, as the players of VGM mix them
 const dac=dacNotes(DT,DV,end);if(dac){pcm.set('dac',dac.pcm);use.push(...dac.notes)}
 return {end,loop:L,notes:use.sort((a,b)=>a.t-b.t),other:[],pcm,module:true,sn7:false,raw:{ym:freeSix(ym),sn:list.filter(e=>e[1]==='sn').map(e=>[e[0],e[2]]),streams:list.filter(e=>e[1]==='on').map(e=>[e[0],e[2].to])}}
}
const CHIP_KEYS=new Set(['tom','ruido','zumbido'])
// The sixth voice of the FM is the one of the DAC: when the song uses it too, it takes the place of a voice that is never heard.
function freeSix(ym){
 const on=new Set(ym.filter(w=>w[2]===0x28&&w[3]>15).map(w=>w[3]&7));if(!on.has(6))return ym
 const to=[0,1,2,4,5].find(c=>!on.has(c));if(to===undefined){console.info('FM6 e DAC na mesma música: a voz FM6 fica de fora');return ym}
 const own=(q,r)=>r>=0x30&&r<0xb8&&(r<0xa8||r>=0xb0)&&(r&3)<3?q*4+(r&3):-1
 return ym.filter(w=>own(w[1],w[2])!==to&&!(w[2]===0x28&&(w[3]&7)===to)).map(w=>w[2]===0x28&&(w[3]&7)===6?[w[0],0,0x28,w[3]&0xf0|to]:own(w[1],w[2])===6?[w[0],to>>2,w[2]&0xfc|to&3,w[3]]:w)
}
// What was written to the DAC, as notes of one sample: stretches that the song repeats are in it once (T: times in 1/44100 s).
function dacNotes(T,V,end){
 const N=T.length,W=1024,LEAST=4000;if(N<200)return null
 // Runs of a steady rate.
 const runs=[];let a=0
 for(let i=256;i<=N;i=Math.min(N,i+256)){
  const r=(T[i-1]-T[a])/(i-1-a)
  let ok=true;for(let k=Math.max(a,i-256);k<i;k+=16)if(Math.abs(T[a]+(k-a)*r-T[k])>90)ok=false
  if(!ok&&i-a>256){const cut=i-256;let k=cut;while(k<i-1&&T[k]-T[k-1]<60)k++;const z=k<i-1?k:cut;runs.push([a,z]);a=z;if(i-a<256&&i<N)i=a}
  if(i===N)break
 }
 runs.push([a,N])
 const data=[],index=new Map(),notes=[],P=0x01000193;let top=1;for(let k=0;k<W-1;k++)top=Math.imul(top,P)
 let filed=0;const file=()=>{for(;filed+W<=data.length;filed+=64){let h=0,flat=true;for(let k=0;k<W;k++){h=Math.imul(h,P)+data[filed+k]|0;if(data[filed+k]!==data[filed])flat=false}if(!flat&&!index.has(h))index.set(h,filed)}}
 const hzs=[]
 for(const [x,y] of runs){
  if(y-x<32)continue
  let hz=(y-1-x)/(T[y-1]-T[x])*44100;const known=hzs.find(q=>Math.abs(q/hz-1)<.003);if(known)hz=known;else hzs.push(hz)
  const when=i=>(T[x]+(i-x)/hz*44100)/44100,stop=Math.min(end,when(y)),pieces=[];let i=x,lit=x,h=0,at=-1
  const literal=z=>{if(z>lit){pieces.push([lit,data.length,z-lit]);for(let k=lit;k<z;k++)data.push(V[k]);file()}}
  while(i+W<=y){
   if(at!==i){h=0;for(let k=0;k<W;k++)h=Math.imul(h,P)+V[i+k]|0;at=i}
   const j=index.get(h);let n=0
   if(j!==undefined){while(i+n<y&&j+n<data.length&&V[i+n]===data[j+n])n++}
   if(n>=LEAST){literal(i);pieces.push([i,j,n]);i+=n;lit=i;continue}
   if(i-lit>=LEAST*4){literal(i);lit=i} // what has just been played can come back
   if(i+W<y){h=Math.imul(h-Math.imul(V[i],top)|0,P)+V[i+W]|0;at=i+1}
   i++
  }
  literal(y)
  // Pieces that follow each other in the sample are one note. The others join without a gap.
  const l=[];for(const q of pieces){const b=l.at(-1);if(b&&b[1]+b[2]===q[1])b[2]+=q[2];else l.push([...q])}
  l.forEach((q,k)=>{const t=when(q[0]),off=k+1<l.length?when(l[k+1][0]):stop;if(off>t)notes.push({t,off,j:4,key:'dac',from:q[1],drum:false,rate:[[t,hz]],vol:[[t,1]],join:k>0,goes:k+1<l.length})})
 }
 const d=Float32Array.from(data,v=>(v-128)/128);return notes.length&&d.some(v=>Math.abs(v)>.02)?{pcm:{data:d,loop:-1,end:d.length},notes}:null
}

// The writes of such a song by frame, without its samples, for the arrangements of the Master System.
function songOfWrites(s){
 const end=Math.max(2,Math.round(s.end*60)),frames=[],put=(t,...w)=>(frames[Math.min(end-1,Math.floor(t/735+1e-6))]??=[]).push(w)
 for(const [t,q,r,v] of s.raw.ym)if(r!==0x2b&&r!==0x27)put(t,0x52+q,r,v)
 return {hz:60,end,loop:s.loop>=0?Math.min(end-1,Math.round(s.loop*60)):-1,frames,samples:[],plays:[],rate:13317}
}

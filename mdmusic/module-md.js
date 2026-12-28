// Modules (XM, S3M, IT, MOD of any size) and songs of samples on the Mega Drive: one copy of each sample in the ROM, played at any
// pitch by the 68000, eight voices at once (tool/module). MDMusic, GPL-3.0-or-later.
// The score comes from master-samples.js. The player only mixes: every note, volume and turn of a loop is written here.
const MD8={rate:53267/4,run:16,voices:8,magic:0x4d445338}
// Score -> {bytes, info, wave()}. Times in runs of 16 output samples (1.2 ms).
function moduleMega(score){
 const {notes,pcm}=score,RATE=MD8.rate,RUN=MD8.run,at=t=>Math.round(t*RATE/RUN),end=Math.max(1,at(score.end)),loop=score.loop>=0?Math.min(end-1,at(score.loop)):-1
 const by=new Map();for(const n of notes){if(!by.has(n.key))by.set(n.key,[]);by.get(n.key).push(n)}
 const waves=new Map()
 for(const [key,list] of by){
  const x=pcm.get(key),r=list.flatMap(n=>n.rate.map(q=>q[1])).sort((a,b)=>a-b),top=r.at(-1)/RATE
  // The copy is at the speed most of its notes ask for: a step of about 1 is the cleanest. Never more than twice the original.
  let f=Math.max(.5,r[Math.floor(r.length*.75)]/RATE),len=x.end
  if(x.loop<0){let far=0;for(const n of list)far=Math.max(far,n.from+(Math.min(n.off,score.end)-n.t+.02)*Math.max(...n.rate.map(q=>q[1])));len=Math.min(len,Math.ceil(far)+8)}
  let ls=0,turn=0
  // The turn of the loop keeps its exact length: the copy moves to the nearest speed that gives a whole number.
  if(x.loop>=0){const n=x.end-x.loop,m=Math.max(1,Math.ceil(24*f/n)),ll=Math.max(2,Math.round(n*m/f));f=n*m/ll;ls=Math.ceil(x.loop/f);turn=ll*Math.max(1,Math.ceil(2400/ll))}
  const over=Math.ceil(top/f*RUN)+8,size=turn?ls+turn+over:Math.ceil(len/f)+over,w=sampleRead(x,f,size)
  let peak=0;for(const v of w)peak=Math.max(peak,Math.abs(v));if(peak<.002)continue
  const data=Int8Array.from(w,v=>Math.max(-127,Math.min(127,Math.round(v*127/peak))))
  // How loud each stretch is, to choose which notes give way when there are more than eight.
  const env=new Float32Array(Math.ceil(size/1024));for(let i=0;i<size;i++){const v=Math.abs(data[i])/127;if(v>env[i>>10])env[i>>10]=v}
  waves.set(key,{f,peak,ls,turn,size:turn?ls+turn:Math.ceil(len/f),data,env,off:0})
 }
 let top=1e-9;for(const n of notes){const w=waves.get(n.key);if(w)for(const q of n.vol)top=Math.max(top,q[1]*w.peak)}
 const vol=(w,v)=>Math.min(64,Math.round(64*v*w.peak/top)),step=(w,r)=>Math.min(0x1fffff,Math.round(r/RATE/w.f*65536))
 // What happens at each run.
 const marks=[];let count=0
 for(const n of notes){
  const w=waves.get(n.key),a=at(n.t);if(!w||a>=end||at(Math.min(n.off,score.end))<=a&&n.off<score.end)continue;count++
  const x={n,w,pos:Math.round(n.from/w.f)*65536,v:vol(w,n.vol[0][1]),s:step(w,n.rate[0][1]),voice:-1,heard:false,go:0};if(w.turn)while(x.pos>=(w.ls+w.turn)*65536)x.pos-=w.turn*65536
  marks.push([a,1,x]);if(n.off<score.end)marks.push([at(n.off),0,x])
  for(const q of n.vol.slice(1))marks.push([Math.max(a,at(q[0])),2,x,vol(w,q[1])]);for(const q of n.rate.slice(1))marks.push([Math.max(a,at(q[0])),3,x,step(w,q[1])])
 }
 marks.forEach((m,i)=>m.push(i));marks.sort((a,b)=>a[0]-b[0]||(a[1]?1:0)-(b[1]?1:0)||a.at(-1)-b.at(-1))
 const live=new Set(),voices=Array(MD8.voices).fill(null),ops=[],stops=[[0,[]]] // ops: [run, words...]; addresses are written last
 let mi=0,loopAt=-1,maxLive=0,cutTime=0,busy=0
 const loud=x=>x.v*(x.w.env[Math.min(x.w.env.length-1,x.pos/65536>>10)]||0)
 for(let t=0;t<end;t++){
  const out=[],fresh=[]
  for(let i=0;i<voices.length;i++){const x=voices[i];if(x&&x.go){x.go--;x.now=Math.floor(x.now*.5);if(x.go&&x.now)out.push([3,i,x.now]);else{out.push([5,i]);voices[i]=null}}}
  while(mi<marks.length&&marks[mi][0]<=t){
   const [,k,x,v]=marks[mi++]
   if(k===1){live.add(x);fresh.push(x)}
   else if(k===0){live.delete(x);if(x.voice>=0){const i=x.voice;voices[i]={...x,go:4,now:x.v};x.voice=-1}} // a short fade: no click
   else if(k===2&&x.v!==v){x.v=v;if(x.voice>=0)out.push([3,x.voice,v])}
   else if(k===3&&x.s!==v){x.s=v;if(x.voice>=0)out.push([2,x.voice,v])}
  }
  const give=x=>{
   let i=voices.indexOf(null)
   if(i<0)i=voices.findIndex(y=>y.go)
   if(i<0){let low=Infinity;voices.forEach((y,k)=>{const l=loud(y)+(fresh.includes(y)?1e3:0);if(l<low){low=l;i=k}});if(low>=loud(x)*(fresh.includes(x)?1.5:.7))return;voices[i].voice=-1}
   voices[i]=x;x.voice=i;x.heard=true;for(let k=out.length;k--;)if(out[k][1]===i)out.splice(k,1);out.push([4,i,x])
  }
  for(const x of fresh)if(live.has(x)&&(x.v||loud(x)))give(x)
  // Notes that had to wait, or that begin in silence, come in where they are.
  if(live.size)for(const x of live)if(x.voice<0&&x.v&&(!x.heard||t%32===0)&&loud(x)>.5)give(x)
  if(t===loop){loopAt=t;out.length=0;for(let i=0;i<voices.length;i++){const x=voices[i];if(x?.go){voices[i]=null;out.push([5,i])}else if(x){x.pos=Math.floor(x.pos/65536)*65536;out.push([4,i,x])}else out.push([5,i])}}
  // The addresses and the state, as they are now.
  if(out.length)ops.push([t,out.map(o=>o[0]===4?[4,o[1],o[2].w,Math.floor(o[2].pos/65536),o[2].s,o[2].v]:o)])
  maxLive=Math.max(maxLive,live.size);let waiting=0;for(const x of live)if(x.voice<0&&loud(x)>1)waiting++;cutTime+=waiting;busy+=voices.filter(Boolean).length
  // One run ahead: turns of the loops, and samples that end.
  const next=[];const go=x=>{x.pos+=x.s*RUN;const w=x.w;if(w.turn){let k=0;while(x.pos>=(w.ls+w.turn)*65536){x.pos-=w.turn*65536;k++}return k}return x.pos>=w.size*65536?-1:0}
  for(const x of [...live]){const k=go(x);if(k<0){live.delete(x);if(x.voice>=0){next.push([5,x.voice]);voices[x.voice]=null}}else if(k&&x.voice>=0)next.push([1,x.voice,k*x.w.turn])}
  for(let i=0;i<voices.length;i++){const x=voices[i];if(x?.go){const k=go(x);if(k<0){voices[i]=null;next.push([5,i])}else if(k)next.push([1,i,k*x.w.turn])}}
  if(next.length)ops.push([t+1,next])
 }
 // Runs that share a time become one list; the loop starts its own.
 const lists=new Map();for(const [t,l] of ops)if(t<end){if(!lists.has(t))lists.set(t,[]);lists.get(t).push(...(t===loopAt&&l[0]?.[0]===1?[]:l))}
 if(loopAt>=0){const l=lists.get(loopAt)||[],k=l.findIndex(o=>o[0]===4||o[0]===5);lists.set(loopAt,l.slice(Math.max(0,l.length-MD8.voices)))}
 const times=[...new Set([0,...lists.keys(),...(loopAt>=0?[loopAt]:[])])].sort((a,b)=>a-b)
 const SIZE={1:6,2:6,3:2,4:10,5:2};let evBytes=2;for(let i=0;i<times.length;i++){const d=(times[i+1]??end)-times[i];for(const o of lists.get(times[i])||[])evBytes+=SIZE[o[0]];evBytes+=2*Math.ceil(d/4095)}
 const HEAD=16;let p=HEAD+evBytes+(evBytes&1);for(const w of waves.values()){w.off=p;p+=w.data.length+(w.data.length&1)}
 const bytes=new Uint8Array(p),v=new DataView(bytes.buffer);for(const w of waves.values())bytes.set(new Uint8Array(w.data.buffer),w.off)
 let q=HEAD,loopPos=0
 for(let i=0;i<times.length;i++){
  const t=times[i];if(t===loopAt)loopPos=q
  for(const o of lists.get(t)||[]){
   const [k,c]=o,put=w=>{v.setUint16(q,k<<12|c<<8|w);q+=2},long=x=>{v.setUint32(q,x>>>0);q+=4}
   if(k===1){put(0);long(o[2])}else if(k===2){put(0);long(o[2])}else if(k===3)put(o[2]);else if(k===4){put(o[5]);long(o[2].off+o[3]);long(o[4])}else put(0)
  }
  let d=(times[i+1]??end)-t;while(d>0){const n=Math.min(4095,d);v.setUint16(q,n);q+=2;d-=n}
 }
 v.setUint16(q,0xf000);q+=2;v.setUint32(0,MD8.magic);v.setUint32(4,HEAD);v.setUint32(8,loopPos)
 // The sum of the voices, as the player makes it, says how far the volume can go.
 const {sums}=moduleSum(bytes,false),hist=new Uint32Array(1025);for(const s of sums)hist[Math.min(1024,Math.abs(s))]++
 let over=sums.length*.00004,peak=1024;while(peak>1&&(over-=hist[peak])>=0)peak--
 v.setUint32(12,Math.min(1024,Math.round(127*256/peak)))
 return {bytes,info:{notes:count,cut:+(cutTime*RUN/RATE).toFixed(1),busy:+(busy/end).toFixed(1),most:maxLive,seconds:+(end*RUN/RATE).toFixed(1),events:evBytes,samples:p-evBytes,peak},wave:()=>moduleSum(bytes,true).out}
}
// What the player does with those bytes (tool/module/module.c), one pass.
function moduleSum(bytes,sound){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),d=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),V=Array.from({length:8},()=>({on:false,src:0,pos:0,step:0,vol:0})),sums=[];let p=v.getUint32(4)
 for(;;){
  const c=v.getUint16(p),k=c>>12,x=V[c>>8&7];p+=2
  if(k===0){
   const n=c*MD8.run,s=new Int16Array(n);for(const y of V)if(y.on){let q=y.pos;for(let i=0;i<n;i++){s[i]+=d[y.src+(q>>>16)]*y.vol+32>>6;q+=y.step;if(q>=0x40000000){y.src+=q>>>16;q&=65535}}y.src+=q>>>16;y.pos=q&65535}
   sums.push(s)
  }else if(k===1){x.src-=v.getUint32(p);p+=4}
  else if(k===2){x.step=v.getUint32(p);p+=4}
  else if(k===3)x.vol=c&127
  else if(k===4){x.src=v.getUint32(p);x.pos=0;x.step=v.getUint32(p+4);x.vol=c&127;x.on=true;p+=8}
  else if(k===5)x.on=false
  else break
 }
 const all=new Int16Array(sums.reduce((n,s)=>n+s.length,0));let q=0;for(const s of sums){all.set(s,q);q+=s.length}
 const k=v.getUint32(12);return {sums:all,out:sound?Uint8Array.from(all,s=>Math.max(0,Math.min(255,128+(s*k>>8)))):null}
}
// Puts the mixer in the ROM and sends the four calls of the MOD player to it. The mixer gives way for a common MOD.
const MD8_CALLS=[[0x3a1e4,0x3e554,0],[0x3a20e,0x3b768,4],[0x3a23a,0x3e250,8],[0x3a7e4,0x3e250,8]]
function installModules(rom,engine,at){
 const v=new DataView(rom.buffer,rom.byteOffset);if(rom.subarray(at,at+engine.length).some(x=>x))throw Error('Espaço do leitor de módulos ocupado')
 for(const [p,was,to] of MD8_CALLS){if(v.getUint16(p)!==0x4eb9||v.getUint32(p+2)!==was)throw Error('Núcleo incompatível com módulos');v.setUint32(p+2,at+to)}
 rom.set(engine,at)
}

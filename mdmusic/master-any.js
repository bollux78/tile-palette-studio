// Any song that the page already turns into YM2612 + SN76489 + samples (songOfXG2, songOfXGC), read back as notes for the
// chips of the Master System. The arrangers are the ones of MIDI, in master-midi.js. MDMusic, GPL-3.0-or-later.
// Decay of the YM2612 in dB per second, and the time of its attack, for an effective rate of 0 to 63.
const opnDecay=r=>r<2?0:17755*2**((r>>2)-11)*(4+(r&3))/8*.09375,opnAttack=r=>r<2?9:r>=62?0:110/(17755*2**((r>>2)-11)*(4+(r&3))/8)
const opnMul=x=>x&15||.5,opnDetune=1
// The four operators of a channel: st = registers of its port, c = 0-2.
function opnVoice(st,c){
 const op=[0,8,4,12].map(o=>{const r=k=>st[k+o+c];return {mul:opnMul(r(0x30)),tl:r(0x40)&127,ks:r(0x50)>>6,ar:r(0x50)&31,d1:r(0x60)&31,d2:r(0x70)&31,sl:(r(0x80)>>4)===15?93:(r(0x80)>>4)*3,rr:r(0x80)&15}}),alg=st[0xb0+c]&7,fb=st[0xb0+c]>>3&7
 const carriers=alg<4?[3]:alg===4?[1,3]:alg<7?[1,2,3]:[0,1,2,3];let main=carriers[0];for(const x of carriers)if(op[x].tl<=op[main].tl&&op[x].ar)main=x
 const mods={0:{3:[2]},1:{3:[2]},2:{3:[2,0]},3:{3:[2,1]},4:{3:[2],1:[0]},5:{1:[0],2:[0],3:[0]},6:{1:[0]},7:{}}[alg][main]||[];let mod=mods[0];for(const x of mods)if(op[x].tl<op[mod].tl)mod=x
 return {op,alg,fb,carriers,main,mod}
}
// Level in dB below full of one operator, t seconds after the key.
function opnLevel(o,t,kc=16){
 const r=x=>x?Math.min(63,2*x+(kc>>3-o.ks)):0,a=opnAttack(r(o.ar));if(t<a)return 60*(1-t/a)**2
 const d=opnDecay(r(o.d1)),end=d?o.sl/d:o.sl?1e9:0;t-=a;return Math.min(96,t<end?d*t:o.sl+opnDecay(r(o.d2))*(t-end))
}
// Harmonics 1 to 12 of a sound in dB below the strongest one. ops: [{mul, level in dB, half sine}], route: who modulates whom.
function fmHarmonics(ops,route,out,fb,base){
 const N=512,y=ops.map(()=>new Float64Array(N)),amp=ops.map(o=>10**(-o.db/20)),fbk=fb?Math.PI*2**(fb-5):0;let y1=0,y2=0
 for(let pass=0;pass<2;pass++)for(let i=0;i<N;i++)for(let j=0;j<ops.length;j++){
  let ph=2*Math.PI*ops[j].mul/base*i/N*2;for(const m of route[j]||[])ph+=8*Math.PI*y[m][i];if(j===0&&fb)ph+=fbk*(y1+y2)/2
  let x=Math.sin(ph);if(ops[j].half&&x<0)x=0;x*=amp[j];y[j][i]=x;if(j===0){y2=y1;y1=x}
 }
 const h=[];for(let k=1;k<=12;k++){let a=0,b=0;for(let i=0;i<N;i++){let x=0;for(const j of out)x+=y[j][i];const w=2*Math.PI*2*k*i/N;a+=x*Math.cos(w);b+=x*Math.sin(w)}h.push(10*Math.log10(a*a+b*b+1e-9))}
 const top=Math.max(...h);return h.map(x=>Math.max(-40,x-top))
}
const opllDecay=r=>r?96/(39.28/2**(r-1)):0
let opllShapes=null
function opllShape(i){
 const r=OPLL_ROM[i],op=[0,1].map(k=>{const o=opllOp(r,k),sl=o.sl*3,lv=t=>{const d=opllDecay(o.dr),end=d?sl/d:1e9;return t<end?d*t:sl+(o.et?0:opllDecay(o.rr)*(t-end))};return {mul:o.mul||.5,half:o.half,lv}})
 return {h:fmHarmonics([{mul:op[0].mul,db:(r[2]&63)*.75+op[0].lv(.1),half:op[0].half},{mul:op[1].mul,db:0,half:op[1].half}],{1:[0]},[1],r[3]&7,1),e:[.1,.3,.7].map(op[1].lv)}
}
const gcd=(a,b)=>b?gcd(b,a%b):a
// A YM2612 instrument for the YM2413: the two operators that matter in its programmable voice, and the closest fixed one.
function opnPatch(v){
 const c=v.op[v.main],m=v.mod===undefined?null:v.op[v.mod],strong=m&&m.tl<50,heard=strong?gcd(c.mul*2,m.mul*2)/2:c.mul
 const r4=x=>x?Math.max(1,Math.min(15,Math.round((2*x-3)/4))):0,a4=x=>x?Math.max(1,Math.min(15,Math.round((2*x-4)/4))):0,sl=o=>Math.min(15,Math.round(o.sl/3)),mul=x=>x===.5?0:x
 const low=(o,main)=>(o.d2?0:32)|(o.ks>1?16:0)|mul(o.mul),mo=m||{mul:1,tl:63,ks:0,ar:31,d1:0,d2:0,sl:0,rr:15}
 const own={r:[low(mo),low(c),Math.min(63,mo.tl),v.mod===0||v.main===0||!m?(m?v.fb:0):0,a4(mo.ar)<<4|r4(mo.d1),a4(c.ar)<<4|r4(c.d1),sl(mo)<<4|(mo.d2?r4(mo.d2):Math.max(1,mo.rr)),sl(c)<<4|(c.d2?r4(c.d2):Math.max(1,c.rr))],v:2,o:Math.log2(1/heard)}
 const route=[{1:[0],2:[1],3:[2]},{2:[0,1],3:[2]},{2:[1],3:[0,2]},{1:[0],3:[1,2]},{1:[0],3:[2]},{1:[0],2:[0],3:[0]},{1:[0]},{}][v.alg]
 const h=fmHarmonics(v.op.map(o=>({mul:o.mul,db:Math.min(96,(o.tl)*.75+opnLevel(o,.1))})),route,v.carriers,v.fb,heard),e=[.1,.3,.7].map(t=>opnLevel(c,t))
 opllShapes??=OPLL_ROM.map((r,i)=>i?opllShape(i):null);let best=1e9,fixed=3
 for(let i=1;i<16;i++){const x=opllShapes[i];let d=0;for(let k=0;k<12;k++)d+=Math.abs(x.h[k]-h[k])/(1+k*.25);for(let k=0;k<3;k++)d+=2*Math.abs(Math.min(30,x.e[k])-Math.min(30,e[k]));if(d<best){best=d;fixed=i}}
 // A bell: a modulator above the carrier that does not fit it (7 to 2) leaves nothing at the note both have in common. The note is the carrier.
 const bell=strong&&m.mul>c.mul&&heard<c.mul&&Number.isInteger(Math.log2(c.mul/heard))&&h[0]<-20
 return {own:bell?{...own,o:-Math.log2(c.mul)}:own,fixed,heard:bell?c.mul:heard,gain:Math.max(.35,Math.min(2,best/45))}
}
// What a sample is, by its sound: a drum of General MIDI, or null for voices and long recordings.
const KIT_NOTE={kick:36,snare:38,snare2:40,stick:37,hat:42,open:46,ride:51,crash:49,tom1:41,tom2:43,tom3:45,tom4:47,tom5:48,tom6:50}
// The kit of the page is told by its waves, the rest by how it sounds.
function drumOfKit(x,rate,kit){
 const n=Math.min(700,Math.floor(x.length*14000/rate)-4);if(n<200)return null
 const at=(i,r)=>{const p=i*r/14000,k=p|0;return (x[k]||0)*(1-p+k)+(x[k+1]||0)*(p-k)};let best=0,second=0,name=null
 for(const r of [rate,14000]){const a=Float32Array.from({length:n},(_,i)=>at(i,r));let aa=0;for(const y of a)aa+=y*y
  for(const [k,{wave}] of Object.entries(kit))if(KIT_NOTE[k])for(let lag=-3;lag<4;lag++){let ab=0,bb=0;for(let i=3;i<n-3;i++){const y=wave[i+lag]||0;ab+=a[i]*y;bb+=y*y}const c=ab/Math.sqrt(aa*bb+1e-9);if(k===name)best=Math.max(best,c);else if(c>best){second=best;best=c;name=k}else second=Math.max(second,c)}}
 // The bright pieces lose their top octave on the way to the ROM (hi-hat: .74), but nothing else comes near them (.26).
 return best>.8||best>.55&&best>second*2?KIT_NOTE[name]:null
}
// What a sample of the song itself (not of the kit of the page) sounds like: is it bright, how loud, the pitch when it starts and later, its length.
function drumShape(x,rate){
 const n=x.length;let mean=0;for(let i=0;i<n;i++)mean+=x[i]/n
 const y=Float64Array.from(x,v=>v-mean),win=Math.round(rate*.01),env=[];for(let i=0;i<n;i+=win){let s=0,m=0;for(let j=i;j<Math.min(n,i+win);j++){s+=y[j]*y[j];m++}env.push(Math.sqrt(s/m))}
 const top=Math.max(...env),at=env.indexOf(top);let end=at;while(end<env.length&&env[end]>top*.2)end++
 const share=(a,b,f)=>{const N=2048,re=new Float64Array(N),im=new Float64Array(N),m=Math.min(N,b-a);for(let i=0;i<m;i++)re[i]=y[a+i]*(.5-.5*Math.cos(2*Math.PI*(i+.5)/m));fmdFFT(re,im);let s=0,q=0,best=0,hz=0;for(let i=2;i<N/2;i++){const p=re[i]**2+im[i]**2,k=i*rate/N;s+=p;if(k>f)q+=p;if(k>65&&k<500&&p>best){best=p;hz=k}}return [s?q/s:0,hz]}
 const from=Math.max(0,at-1)*win,half=Math.min(n,from+Math.round(rate*.05)),[bite]=share(0,Math.min(n,2048),1500),[,a]=share(from,half,0),[,b]=share(Math.min(half,Math.max(0,n-512)),Math.min(n,Math.max(half,end*win)),0)
 return {bite,loud:top,hz:[a,Math.min(a,Math.max(a*.6,b||a))],long:Math.max(3,Math.round((end-at)*.6))}
}
// Drums that the game mixes while they play (Golden Axe III) are one stream: the VGM jumps in its data dozens of times in a second and no
// piece is a hit. Then this is the whole sound of the DAC, and streamDrums looks for the hits in it.
function dacStream(b){
 if(b.length<256||b[0]!==0x56)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),RATE=13317,walk=f=>{
  let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64,t=0,at=0,data=null
  while(p<b.length){const c=b[p]
   if(c===0x66)break
   if(c===0x67){const n=v.getUint32(p+3,true);if(b[p+2]===0&&!data)data=b.subarray(p+7,p+7+n);p+=7+n}
   else if(c===0x61){t+=v.getUint16(p+1,true);p+=3}else if(c===0x62){t+=735;p++}else if(c===0x63){t+=882;p++}
   else if(c>=0x70&&c<0x80){t+=(c&15)+1;p++}else if(c>=0x80&&c<0x90){f(t,data?.[at++]??128);t+=c&15;p++}
   else if(c===0xe0){at=v.getUint32(p+1,true);f(t,-1);p+=5}
   else if(c===0x52||c===0x53){if(c===0x52&&b[p+1]===0x2a)f(t,b[p+2]);p+=3}
   else if(c>=0x90&&c<0x96)p+=[5,5,6,11,2,5][c-0x90]
   else if(c>=0x30&&c<0x40||c===0x4f||c===0x50)p+=2
   else if(c>=0x40&&c<0x4f||c>=0x51&&c<0x60||c>=0xa0&&c<0xc0)p+=3
   else if(c>=0xc0&&c<0xe0)p+=4
   else if(c>0xe0)p+=5
   else return -1
  }return t}
 let jumps=0;const end=walk((t,x)=>{if(x<0)jumps++});if(end<44100||jumps<300||jumps/(end/44100)<40)return null
 const x=new Int8Array(Math.ceil(end/44100*RATE)+1);let last=0,from=0;walk((t,y)=>{if(y<0)return;const q=Math.floor(t/44100*RATE);x.fill(last,from,q);from=q;last=y-128});x.fill(last,from);return {x,rate:RATE}
}
function streamDrums(s,kit){
 if(!s.dac)return null
 const {x:dac,rate}=s.dac,n=Math.min(dac.length,Math.ceil(s.end/s.hz*rate)),y=Float64Array.from(dac.subarray(0,n))
 let low=0;for(let i=0;i<n;i++){low+=(y[i]-low)*.02;y[i]-=low}
 const w=Math.round(rate/s.hz),env=[];for(let i=0;i+w<=n;i+=w){let q=0;for(let j=i;j<i+w;j++)q+=y[j]*y[j];env.push(Math.sqrt(q/w))}
 const top=[...env].sort((a,b)=>b-a)[Math.floor(env.length*.02)]||1,at=[];
 for(let i=0;i<env.length;i++){const before=Math.min(...env.slice(Math.max(0,i-3),i),i?1e9:0);if(env[i]>top*.18&&env[i]>before*1.9&&env[i]>=(env[i-1]||0)*1.25&&(!at.length||i-at[at.length-1]>=5))at.push(i)}
 const list=at.map((g,i)=>{const x=y.slice(g*w,Math.min(n,(at[i+1]??1e9)*w,g*w+Math.round(rate*.35)));return {g,x:Int8Array.from(x,v=>Math.max(-127,Math.min(127,v)))}}).filter(h=>h.x.length>200)
 return list
}
function drumOfSample(x,rate,kit=null){
 if(x.length<80||x.length>rate*1.6)return null
 const known=kit&&drumOfKit(x,rate,kit);if(known)return known
 const n=Math.floor(x.length*FMD_FS/rate),w=new Float64Array(Math.max(n,2048));for(let i=0;i<n;i++){const p=i*rate/FMD_FS,k=p|0;w[i]=((x[k]||0)*(1-p+k)+(x[k+1]||0)*(p-k))/128}
 const f=fmdFeatures(w);if(!f)return null
 if(f.high>.45||f.centre>4200)return f.decay<7?42:f.decay<22?46:49
 if(f.centre>2200&&f.decay>9&&f.tone<.4)return 49
 if(f.f0>140&&f.f0<300&&f.decay<9&&f.high>.03)return 38
 if(f.low>.4&&f.f0<95&&f.decay>8&&f.centre>280)return 41
 if(f.tone>.55&&f.centre<900&&f.f0>140&&f.f0<300&&drumShape(x,rate).bite>.06)return 38 // a snare with a body: a tom has nothing up there
 if(f.tone>.55&&f.centre<900&&f.f0>95)return f.f0<125?41:f.f0<165?45:f.f0<230?48:f.f0<420?50:null
 if(f.low>.4||f.centre<450)return 36
 return 38
}
// ---- The score of a sample chip (rf.js) ---------------------------------------------------------------------------
// score: {insts: Map(key -> {wave, loop}), notes: [{j, t, z, i, ev: [[t, level, pitch]]}], rate}. Nothing here knows any game: what an
// instrument is comes from how many pitches the song asks of it, where its energy is, how it falls and how often it is heard.
const scoreAt=(x,p)=>{const w=x.wave,l=x.loop;if(p<w.length)return w[p|0];return l.length?l[(p-w.length|0)%l.length]:0}
function rootOf(x,ratio,rate){ // key of the wave at that pitch: {k, steady}; from the sum of the correlations of several windows
 const total=x.wave.length+(x.loop.length>64?Math.max(x.loop.length,8192):0),sr=rate*ratio,low=Math.max(3,Math.floor(sr/2100)),high=Math.min(4000,Math.ceil(sr/32)),W=Math.max(1024,Math.min(4096,high*2)),sum=new Float64Array(high+2),found=[];let all=0
 const best=(r,min)=>{let l=low;while(l<high&&r[l]>.5)l++;let top=0;for(let i=l;i<=high;i++)top=Math.max(top,r[i]);if(top<min)return null;for(;l<high;l++)if(r[l]>top*.92&&r[l]>=r[l-1]&&r[l]>=r[l+1]){const a=r[l-1],b=r[l],c=r[l+1];return {k:69+12*Math.log2(sr/(l+(a-c)/(2*(a-2*b+c)||-1))/440),top}}return null}
 const last=Math.max(1,total-W-high)
 for(let j=0;j<8;j++){
  const p=Math.floor(last*(j+.4)/8),y=new Float32Array(W+high+2);for(let i=0;i<y.length;i++)y[i]=scoreAt(x,p+i)
  let m=0,e=0;for(let i=0;i<W;i++)m+=y[i]/W;for(let i=0;i<W;i++)e+=(y[i]-m)**2;if(e/W<2)continue
  const r=new Float64Array(high+2);let bb=0;for(let i=0;i<W;i++)bb+=(y[i+low-1]-m)**2
  for(let l=low-1;l<=high;l++){let ab=0;for(let i=0;i<W;i+=2)ab+=(y[i]-m)*(y[i+l]-m);r[l]=2*ab/Math.sqrt(e*bb+1e-9);bb+=(y[l+W]-m)**2-(y[l]-m)**2}
  for(let l=0;l<r.length;l++)sum[l]+=r[l];all++;const f=best(r,.72);if(f)found.push(f.k)
 }
 if(!all)return null
 for(let l=0;l<sum.length;l++)sum[l]/=all
 const f=best(sum,.12);if(!f)return null
 const near=found.filter(k=>Math.abs(k-f.k)<.4);return {k:f.k,steady:f.top>.6&&near.length>=all*.5}
}
// How much of each note of the scale a part plays; null when there is too little to tell.
function scaleOf(notes){const h=new Array(12).fill(0);let n=0;for(const x of notes)if(x.c<6&&x.a<1e8){h[(x.k%12+12)%12]+=Math.min(40,x.z-x.a);n++}const s=Math.hypot(...h);return n>100?h.map(x=>x/s):null}
function kindsOfScore(score,seconds){
 const kinds=new Map(),by=new Map();for(const n of score.notes)(by.get(n.i)||by.set(n.i,[]).get(n.i)).push(n)
 for(const [key,l] of by){
  const x=score.insts.get(key),mid=a=>a.sort((p,q)=>p-q)[a.length>>1],pitch=n=>{let r=n.ev[0][2];for(const e of n.ev)if(e[0]<200)r=e[2];return r},count=new Map()
  for(const n of l){const q=pitch(n);if(!q)continue;const s=Math.round(12*Math.log2(q)*2)/2;count.set(s,(count.get(s)||0)+1)}
  if(!count.size||x.wave.length<16){kinds.set(key,null);continue}
  const tones=[...count].filter(([,c])=>c>=Math.max(1,l.length*.01)).length,ratio=mid(l.map(pitch).filter(Boolean)),sr=score.rate*ratio,heard=mid(l.map(n=>(n.z-n.t)/44100)),often=l.length/seconds
  // Where the energy is and how it falls, in what the song lets be heard of it.
  const len=Math.max(.04,Math.min(heard,.5,(x.loop.length>64?9:x.wave.length)/sr)),N=2048,F=new Float64Array(5),env=[];let cent=0
  const hz=[40,60,85,120,150,220,330,480,700,1000,1500,2200,3100,4400,6200,8800,12000].filter(f=>f<sr/2),steps=Math.max(1,Math.min(4,Math.floor(len*sr/N))),M=Math.min(N,Math.floor(len*sr))
  const spec=hz.map(()=>0);for(let s=0;s<steps;s++){const p=Math.floor((len*sr-M)*s/Math.max(1,steps-1));hz.forEach((f,k)=>{for(const g of [f*.85,f,f*1.15]){let a=0,b=0;const w=2*Math.PI*g/sr;for(let i=0;i<M;i++){const y=scoreAt(x,p+i)*(1-Math.cos(2*Math.PI*i/M));a+=y*Math.cos(w*i);b+=y*Math.sin(w*i)}spec[k]+=(a*a+b*b)*f}})}
  let T=1e-9;hz.forEach((f,k)=>{T+=spec[k];cent+=spec[k]*f});cent/=T;const part=(a,b)=>hz.reduce((s,f,k)=>s+(f>=a&&f<b?spec[k]:0),0)/T
  for(let k=0;k<8;k++){let e=0;const p=len*sr*k/8,q=Math.max(8,len*sr/8);for(let i=0;i<q;i++)e+=scoreAt(x,p+i)**2;env.push(Math.sqrt(e/q))}
  const top=Math.max(...env,1e-6),falls=Math.max(env[0],env[1])>top*.95&&(env[4]+env[5])/2<top*.62,lo=part(0,140),hi=part(3900,1e9),root=rootOf(x,ratio,score.rate)
  const info={n:l.length,tones,heard,often,lo,hi,cent,falls,steady:!!root?.steady,ratio};let kind
  if(hi>.5&&!(root?.steady&&tones>4))kind=often>1.5?{drum:'hat'}:{drum:'crash'}
  else if(tones<3&&lo>.5&&falls&&heard<.8)kind={drum:36}
  else if(root&&(tones>4||root.steady&&(tones>2||!falls)||tones>1&&!falls||tones>2&&often>1.2&&cent<500)){let k=root.k;while(440*2**((k-69)/12)>cent*1.1&&k>36)k-=12;kind={root:k-12*Math.log2(ratio),steady:root.steady}} // the fundamental is not above the middle of the energy
  else if(tones>2&&falls)kind={drum:'tom'}
  else if(!falls&&cent>1800&&often<1.5)kind={drum:'crash'}
  else if(!falls&&(heard>1.2||often<.3))kind=null // a voice, an effect
  else kind={drum:cent>2500?39:cent<260&&falls?45:38}
  if(kind?.root!==undefined){
   const k=kind.root+12*Math.log2(ratio),f0=440*2**((k-69)/12),h=[],W=Math.min(4096,x.wave.length+(x.loop.length>64?4096:0)),p=Math.floor(Math.min(x.wave.length*.2,sr*.03))
   for(let q=1;q<=12;q++){let a=0,b=0;const w=2*Math.PI*f0*q/sr;if(f0*q<sr/2)for(let i=0;i<W;i++){const y=scoreAt(x,p+i)*(1-Math.cos(2*Math.PI*i/W));a+=y*Math.cos(w*i);b+=y*Math.sin(w*i)}h.push(10*Math.log10(a*a+b*b+1e-3))}
   const top=Math.max(...h),rms=t=>{let e=0;for(let i=0;i<500;i++)e+=scoreAt(x,t*sr+i)**2;return Math.sqrt(e/500)},peak=Math.max(rms(0),rms(.02),rms(.05),1),e=[.1,.3,.7].map(t=>Math.min(30,Math.max(0,20*Math.log10(peak/Math.max(.03,rms(t))))))
   opllShapes??=OPLL_ROM.map((r,i)=>i?opllShape(i):null);let best=1e9,fixed=3
   for(let i=1;i<16;i++){const s=opllShapes[i];let d=0;for(let q=0;q<12;q++)d+=Math.abs(s.h[q]-Math.max(-40,h[q]-top))/(1+q*.25);for(let q=0;q<3;q++)d+=2*Math.abs(Math.min(30,s.e[q])-e[q]);if(d<best){best=d;fixed=i}}
   kind.patch={own:null,fixed,heard:1,gain:1,far:best}
  }
  if(kind)kind.info=info;kinds.set(key,kind)
 }
 return kinds
}
function notesOfScore(score,end,scale=null,known=null){ // known: instruments already judged, whose pitch is to be kept as it is
 const at=t=>Math.round(t/44100*SMS_HZ)+3,kinds=known||kindsOfScore(score,end/SMS_HZ),out=[],hits=[],db=x=>Math.max(0,-20*Math.log10(x+1e-5)) // rf.js writes the FM three frames late too
 // Where the pitch of a sample leaves a doubt (a chord, a slap), the harmony that the FM plays decides it.
 if(scale)for(const [key,kind] of kinds)if(kind?.root!==undefined){
  const l=score.notes.filter(n=>n.i===key),k=[];for(const n of l){let r=n.ev[0][2];for(const e of n.ev)if(e[0]<200)r=e[2];if(r)k.push([kind.root+12*Math.log2(r),Math.min(40,(n.z-n.t)/735)])}
  const fit=d=>{const h=new Array(12).fill(0);for(const [x,w] of k)h[(Math.round(x+d)%12+12)%12]+=w;const s=Math.hypot(...h)||1;return h.reduce((a,x,i)=>a+x/s*scale[i],0)}
  // First the half step that rounding may miss, then any other, only when the song clearly says so.
  let d=0,best=fit(0);for(const x of [-.35,.35])if(fit(x)>best+.12){best=fit(x);d=x}
  if(l.length>=20)for(let x=-5;x<=6;x++)if(fit(d+x)>best+(kind.steady?.35:.2)){best=fit(d+x);kind.shift=x}
  kind.root+=d+(kind.shift||0)
 }
 // Loudness of each wave by blocks, so that a note can follow it.
 const B=256,blocks=x=>x.blocks??=(()=>{const e=(w,p)=>{let s=0,n=0;for(let i=p;i<Math.min(w.length,p+B);i++,n++)s+=w[i]**2;return Math.sqrt(2*s/(n||1))},f=w=>Float32Array.from({length:Math.ceil(w.length/B)},(_,i)=>e(w,i*B));return {w:f(x.wave),l:f(x.loop)}})()
 const tall=new Map();for(const n of score.notes){const v=Math.max(...n.ev.map(e=>e[1]));if(v>(tall.get(n.i)||0))tall.set(n.i,v)}
 const drumLoud=new Map()
 for(const n of score.notes){
  const kind=kinds.get(n.i);if(!kind)continue
  const a=at(n.t),z=Math.min(end,Math.max(a+1,at(n.z)));if(a>=end)continue
  const x=score.insts.get(n.i),b=blocks(x),len=x.wave.length;let e=0;while(e+1<n.ev.length&&n.ev[e+1][0]<200)e++
  if(kind.drum){
   const long=(n.z-n.t)/44100;let k=kind.drum,peak=0;for(let i=0;i<Math.min(8,b.w.length);i++)peak=Math.max(peak,b.w[i])
   if(k==='hat')k=long>.3?46:42;else if(k==='crash')k=long<.12?42:49
   else if(k==='tom'){const s=12*Math.log2(n.ev[e][2]/kind.info.ratio);k=s>2?48:s<-2?41:45}
   if(n.ev[e][1]<=0)continue
   hits.push({c:9,k,v:127,a,z:a+2,p:0,V:[[0,peak*n.ev[e][1]]],B:[[0,0]],s:0});continue
  }
  const key=r=>kind.root+12*Math.log2(r||1e-6),k0=key(n.ev[e][2]),real=Math.round(k0),snap=known?0:real-k0;if(real<0||real>110)continue
  let near=real;while(near<24)near+=12
  const V=[],Bd=[];let pos=0,last=-1,bent=1e9,stop=a+1
  for(let f=a;f<z;f++){
   const t=(f-a)*44100/SMS_HZ;while(e+1<n.ev.length&&n.ev[e+1][0]<=t+100)e++
   const [,v,r]=n.ev[e],w=pos<len?b.w[pos/B|0]:b.l.length&&x.loop.length>64?b.l[((pos-len)%x.loop.length)/B|0]:0,d=db(w*v*.59/75),y=Math.round(d);if(d<42)stop=f+1
   if(y!==last){V.push([f,10**(-d/26)]);last=y}
   const bend=key(r)-real+snap;if(r&&Math.abs(bend-bent)>.04){Bd.push([f,Math.abs(bend)<.04?0:bend]);bent=bend}
   pos+=r*score.rate/SMS_HZ
  }
  if(!V.length)continue
  out.push({c:20+n.j,k:near,v:127,a,z:stop,p:200+[...kinds.keys()].indexOf(n.i),patch:kind.patch,V,B:Bd.length?Bd:[[a,0]],s:0,env:[0,0,0,2,0],inst:n.i})
 }
 // Accents of the drums, with the loudest one of the song as the measure.
 const top=hits.reduce((m,h)=>Math.max(m,h.V[0][1]),1e-6);for(const h of hits)h.V[0][1]=10**(-Math.min(18,20*Math.log10(top/Math.max(1e-6,h.V[0][1])))*.5/26)
 return {notes:out,hits,kinds}
}
// {frames, plays, samples, end, loop, hz, rate} -> the notes that the arrangers take, for each kind of ROM.
// match: choose the instruments of the YM2413 by ear (sound-match.js), which takes a second or more by song. Not for who only wants the notes.
function notesOfSong(s,kit=null,match=true){
 const step=g=>Math.round(g*SMS_HZ/s.hz),end=Math.max(60,step(s.end)),loop=s.loop>=0?Math.min(step(s.loop),end-1):-1,notes=[],patches=new Map(),heardLater=[],st=[new Uint8Array(256),new Uint8Array(256)],live=new Array(6).fill(null)
 const hz=c=>{const q=st[c>2?1:0],k=c%3,y=q[0xa4+k]<<8|q[0xa0+k];return (y&2047)*2**(y>>11&7)*7670454/144/2**21},db=c=>{const v=live[c].voice,q=st[c>2?1:0];return (q[0x40+[0,8,4,12][v.main]+c%3]&127)*.75}
 const key=x=>69+12*Math.log2(x/440),X=d=>10**(-d/26)
 const close=(c,f)=>{const n=live[c];if(!n?.note)return;n.note.z=Math.max(n.note.a+1,f);notes.push(n.note);n.note=null},off=(c,f)=>{close(c,f);live[c]=null}
 // A note of the key that is down. Drivers that never lift it write music in the pitch and the volume: those parts are cut there.
 const start=(c,f)=>{
  const n=live[c],q=st[c>2?1:0],{voice,patch}=n,k0=key(hz(c)*patch.heard),k=Math.round(k0),o=voice.op[voice.main],kc=(q[0xa4+c%3]>>3&7)<<2|2,r=x=>x?Math.min(63,2*x+(kc>>3-o.ks)):0,per=x=>{const d=opnDecay(r(x));return d?120/d:0} // steps for each 2 dB
  n.note={c,k,v:127,a:f,z:1e9,p:patch.id,patch,V:[[f,X(db(c))]],B:[[f,k0-k]],s:0,env:[Math.min(12,Math.round(opnAttack(r(o.ar))*30)),o.sl?per(o.d1):0,o.d1?o.sl/2:0,5-Math.max(.15,Math.min(8,opnDecay(4*o.rr+2)/120)),per(o.d2)]}
  n.flat=o.sl<=6&&!o.d2;n.held=f;n.k=k0;n.db=db(c)
 }
 const sn=[0,1,2].map(()=>({p:0,v:15,n:null,held:0,k:0})),noise=new Array(end),psg=new Array(end);let latch=0,nr=0,nv=15,nh={},any=0,early=[0,0]
 for(let g=0;g<s.end;g++){
  const f=Math.min(end-1,step(g)),touched=new Set(),sound=[]
  for(const w of s.frames[g]||[]){
   if(w[0]===0x50){
    const d=w[1];sound.push(d);any++;if(d&128)latch=d>>4&7;const c=latch>>1
    if(latch&1){if(c<3)sn[c].v=d&15;else nv=d&15}
    else if(c<3)sn[c].p=d&128?sn[c].p&0x3f0|d&15:sn[c].p&15|(d&63)<<4
    else{nr=d&7;nh={}}
   }else if(w[1]===0x28&&w[0]===0x52){
    const c=(w[2]&3)===3?-1:(w[2]&3)+(w[2]&4?3:0);if(c<0)continue
    if(!(w[2]&0xf0)){off(c,f);continue}
    if(live[c])continue
    const q=st[c>2?1:0],voice=opnVoice(q,c%3),base=hz(c);if(base<8)continue
    let id='';for(const o of [0,4,8,12])for(const r of [0x30,0x40,0x50,0x60,0x70,0x80])id+=(r===0x40&&o===[0,8,4,12][voice.main]?0:q[r+o+c%3])+',';id+=q[0xb0+c%3]&63
    if(!patches.has(id)){patches.set(id,{...opnPatch(voice),id:128+patches.size});heardLater.push([patches.get(id),voice,q.slice(),c%3])}live[c]={note:null,voice,patch:patches.get(id)};start(c,f);touched.add(c)
   }else{st[w[0]-0x52][w[1]]=w[2];const r=w[1];if(r>=0x40&&r<0x50||r>=0xa0&&r<0xa7)touched.add((w[0]===0x53?3:0)+(r&3))}
  }
  for(const c of touched){const n=live[c];if(!n)continue;const h=hz(c),level=db(c)
   if(level>42){close(c,f);continue}
   if(!n.note){start(c,f);continue}
   if(h>8&&n.flat){const k=key(h*n.patch.heard),jump=Math.abs(k-n.k)>.8;if(jump&&f-n.held>=4||n.db-level>=6&&f>n.note.a){close(c,f);start(c,f);continue}if(jump)n.held=f;n.k=k;n.db=level}
   if(h>8){const b=key(h*n.patch.heard)-n.note.k;if(Math.abs(n.note.B.at(-1)[1]-b)>.02){if(n.note.B.at(-1)[0]===f)n.note.B.at(-1)[1]=b;else n.note.B.push([f,b])}}
   const x=X(db(c));if(n.note.V.at(-1)[0]===f)n.note.V.at(-1)[1]=x;else if(n.note.V.at(-1)[1]!==x)n.note.V.push([f,x])}
  if(sound.length)(psg[f]??=[]).push(...sound)
  if(loop>=0&&f===loop&&step(g-1)!==loop){ // everything again at the loop, for the second pass
   const o=[];sn.forEach((x,c)=>o.push(0x80|c<<5|x.p&15,x.p>>4,0x90|c<<5|x.v));o.push(0xe0|nr,0xf0|nv);psg[f]=[...o,...(psg[f]||[]).filter(()=>false)]
  }
  // The three tones as notes: from silence, from a jump in volume, or from a new pitch after a held one.
  sn.forEach((x,c)=>{
   const on=x.v<15&&x.p>5,k0=on?key(3579545/32/x.p):0,n=x.n
   if(n&&(!on||x.last-x.v>=3||x.held>=4&&Math.abs(k0-x.k)>.8)){n.z=Math.max(n.a+1,f);if(n.z>n.a)notes.push(n);x.n=null}
   if(on){
    if(!x.n){const k=Math.round(k0);x.n={c:10+c,k,v:127,a:f,z:1e9,p:80,V:[[f,X(4+2*x.v)]],B:[[f,k0-k]],s:0,env:[0,0,0,0]};x.held=0}
    else{const y=X(4+2*x.v),b=k0-x.n.k;if(x.n.V.at(-1)[1]!==y)x.n.V.at(-1)[0]===f?x.n.V.at(-1)[1]=y:x.n.V.push([f,y]);if(Math.abs(x.n.B.at(-1)[1]-b)>.02)x.n.B.at(-1)[0]===f?x.n.B.at(-1)[1]=b:x.n.B.push([f,b])}
    x.held=Math.abs(k0-x.k)<.3?x.held+1:0;x.k=k0
   }
   x.last=x.v
  })
  const rate=(nr&3)<3?nr&3:sn[2].p<24?0:sn[2].p<48?1:2;if(nv<15)noise[f]={r:rate,v:nv,h:nh}
 }
 for(let c=0;c<6;c++)off(c,end);for(const x of sn)if(x.n){x.n.z=end;notes.push(x.n)}
 // Each sound is compared as the song plays it: at its usual pitch and for as long as its notes last.
 if(match)for(const [p,voice,q,c] of heardLater){
  const l=notes.filter(n=>n.patch===p);if(!l.length)continue
  const mid=f=>{const x=l.map(f).sort((a,b)=>a-b);return x[x.length>>1]},m=matchPatch(p,voice,q,c,440*2**((mid(n=>n.k)-69)/12)/p.heard,mid(n=>n.z-n.a)/SMS_HZ),id=p.id;if(m!==p)Object.assign(p,m,{id})
 }
 // 50 Hz songs leave steps without a picture of the noise.
 if(s.hz!==60)for(let f=1;f<end;f++)noise[f]??=noise[f-1]&&noise[f+1]?noise[f-1]:undefined
 const cd=s.score?notesOfScore(s.score,end,scaleOf(notes)):null,stream=cd?null:streamDrums(s,kit),kinds=cd||stream?[]:s.samples.map(x=>drumOfSample(x,s.rate,kit)),hits=cd?cd.hits:[];if(cd)notes.push(...cd.notes)
 else{
  // Samples of the song itself keep how loud they are among those of their kind, and a tom its pitch.
  const rateOf=stream?s.dac.rate:s.rate,all=stream?stream.map(h=>({...h,k:drumOfSample(h.x,rateOf,kit)})):s.samples.map((x,i)=>({x,k:kinds[i]})),loudest={},shape=all.map(h=>h.k&&!(kit&&drumOfKit(h.x,rateOf,kit))?drumShape(h.x,rateOf):null)
  all.forEach((h,i)=>{if(shape[i])loudest[h.k]=Math.max(loudest[h.k]||0,shape[i].loud)})
  // A song without a bass drum has one that is higher than usual: the low tom that is heard all the time.
  const times=all.map(()=>0);if(stream)times.fill(1);else for(const p of s.plays)if(p[2])times[p[2]-1]++
  const sum=f=>all.reduce((n,h,i)=>n+(h.k&&f(h,i)?times[i]:0),0),total=sum(()=>true)
  if(!stream&&total>=24&&sum(h=>h.k===36)<total*.03){
   const low=[41,43,45,47,48].map(k=>[sum((h,i)=>h.k===k&&shape[i]&&shape[i].hz[0]<185),k]).sort((a,b)=>b[0]-a[0])[0]
   // Without a snare either, a blow above 140 Hz is the snare (Global Gladiators).
   const mine=(h,i)=>h.k===low[1]&&shape[i]&&shape[i].hz[0]<185,as=sum(h=>h.k===38||h.k===40)<total*.03&&sum((h,i)=>mine(h,i)&&shape[i].hz[0]>140)>low[0]*.5?38:36
   if(low[0]>total*.25){const l=all.map(mine);loudest[as]=0;all.forEach((h,i)=>{if(l[i])h.k=as;if(h.k===as&&shape[i])loudest[as]=Math.max(loudest[as],shape[i].loud)})}
  }
  const hit=(i,g)=>{const h=all[i],q=shape[i];if(h.k)hits.push({c:9,k:h.k,v:127,a:step(g),z:step(g)+2,p:0,V:[[0,q?X(Math.min(15,20*Math.log10(loudest[h.k]/q.loud))):1]],B:[[0,0]],s:0,...(q&&h.k>40&&h.k<51&&{tomHz:q.hz,tomLong:q.long})})}
  if(stream)stream.forEach((h,i)=>hit(i,h.g));else for(const [g,,id] of s.plays)if(id)hit(id-1,g)
 }
 const fm=notes.filter(n=>(n.c<6||n.c>19)&&n.a<end),all=[...notes.filter(n=>n.a<end),...hits.filter(n=>n.a<end)]
 if(!notes.length&&!hits.length&&!noise.some(Boolean))throw Error('sem notas para o Master System')
 return {sn7:{notes:all,end,loop,raw:true,noise,marked:true},opll:fm.length||hits.length?{notes:[...fm,...all.filter(n=>n.c===9)],end,loop,raw:true,marked:true,psg:any>4?psg:null}:null,info:{sampled:cd?.notes.length||0,cd:cd?.kinds,fm:fm.length,psg:notes.length-fm.length,hits:hits.length,kinds,patches:patches.size}}
}
// The drums of the YM2413 by its own registers: which piece, when and how loud.
function rhythmHits(s){
 const hits=[],r=new Uint8Array(64),add=(k,a,v)=>{if(v<15)hits.push({c:9,k,v:127,a,z:a+2,p:0,V:[[0,10**(-3*v/26)]],B:[[0,0]],s:0})}
 for(let f=0;f<s.end;f++){
  let up=0;for(const o of s.frames[f]?.order||[])if(o.kind==='fm')for(let i=0;i<o.bytes.length;i+=2){const [a,d]=[o.bytes[i],o.bytes[i+1]];if(a===14&&d&32)up|=d&31&~(r[14]&32?r[14]:0);r[a]=d}
  if(up&16)add(36,f,r[0x36]&15);if(up&8)add(38,f,r[0x37]&15);if(up&4)add(45,f,r[0x38]>>4);if(up&2)add(49,f,r[0x38]&15);if(up&1)add(42,f,r[0x37]>>4)
 }
 // The driver of Sega strikes the tom with every bass drum, only to give it a body: that is not a tom (Double Dragon, Phantasy Star).
 const kicks=new Set(hits.filter(h=>h.k===36).map(h=>h.a)),toms=hits.filter(h=>h.k===45)
 if(toms.length>7&&toms.filter(h=>kicks.has(h.a)).length>toms.length*.9)return hits.filter(h=>h.k!==45||!kicks.has(h.a))
 return hits
}
// The same for the noise of the SN76489, beside the notes of x (the song as notesOfSong gives it, which starts some steps later).
// The volume of each piece is the balance of the chip, the same in the whole song: what counts is how far a stroke is from the usual one.
function rhythmSN7(s,x){
 const hits=rhythmHits(s),late=s.loop>=0&&x.loop>=0?x.loop-s.loop:x.end-s.end,usual={},dB=h=>-26*Math.log10(h.V[0][1])
 for(const k of new Set(hits.map(h=>h.k))){const l=hits.filter(h=>h.k===k).map(dB).sort((a,b)=>a-b);usual[k]=l[l.length>>1]}
 // In dB under the bass drum, and a short cymbal: as the SN76489 versions of the same games have them.
 const under={42:2,45:2,49:8}
 return hits.map(h=>({...h,k:h.k===49?55:h.k,a:h.a+late,z:h.z+late,V:[[0,10**(-((under[h.k]||0)+Math.max(0,dB(h)-usual[h.k]))/26)]]}))
}
// The three voices that Sega itself gives to the SN76489 when a song exists for both chips (Kenseiden, Phantasy Star): channel 1 of the YM2413 is
// the melody, 2 the bass and 3 the harmony; the others double them to make the sound thicker. Read from the registers, each voice stays whole:
// no chord run through quickly. null when the other channels are not used or are not doubles (Wonder Boy III). s: {frames, end, loop}
function voicesOfSega(s){
 const all=opllNotes(s).notes.filter(n=>n.c>39&&n.c<46),main=all.filter(n=>n.c<43),more=all.filter(n=>n.c>42);if(more.length<8||!main.length)return null
 const near=new Map();for(const n of main)for(let f=n.a-3;f<n.a+31;f++)(near.get(f)||near.set(f,new Set()).get(f)).add(n.k%12)
 if(more.filter(n=>near.get(n.a)?.has(n.k%12)).length<more.length*.6)return null
 // The octave where those versions play: the melody around A 4 and up, the harmony with it, the bass just over the lowest note of the chip.
 const at=(c,q)=>{const l=main.filter(n=>n.c===c).map(n=>n.k).sort((a,b)=>a-b);return l.length?l[Math.floor(l.length*q)]:60},m=at(40,.5),up=m<57?24:m<68?12:0;let low=0;while(at(41,.05)+low<45)low+=12
 return main.map(n=>({...n,k:n.k+(n.c===41?low:up),p:n.gm,solo:n.c-40}))
}
// The song of a track. FM drums come from the enhanced version, where the page has already told them from the notes.
function masterSource(t){
 const read=t.kind===3?songOfXG2:songOfXGC,s=read(t.bytes);s.score=t.score;s.dac=t.dac;const keys=x=>x.frames.reduce((n,f)=>n+(f||[]).filter(w=>w[1]===0x28&&w[2]&0xf0).length,0)
 if(!s.plays.length&&t.alts?.length&&/^YM/.test(t.chip))for(const b of t.alts)try{const x=read(b);if(x.plays.length&&keys(x)<keys(s)*.98)return x}catch{}
 return s
}
if(typeof module!=='undefined')module.exports={notesOfSong}

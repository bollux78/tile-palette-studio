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
 return {own,fixed,heard,gain:Math.max(.35,Math.min(2,best/45))}
}
// What a sample is, by its sound: a drum of General MIDI, or null for voices and long recordings.
const KIT_NOTE={kick:36,snare:38,snare2:40,stick:37,hat:42,open:46,ride:51,crash:49,tom1:41,tom2:43,tom3:45,tom4:47,tom5:48,tom6:50}
// The kit of the page is told by its waves, the rest by how it sounds.
function drumOfKit(x,rate,kit){
 const n=Math.min(700,Math.floor(x.length*14000/rate)-4);if(n<200)return null
 const at=(i,r)=>{const p=i*r/14000,k=p|0;return (x[k]||0)*(1-p+k)+(x[k+1]||0)*(p-k)};let best=.8,name=null
 for(const r of [rate,14000]){const a=Float32Array.from({length:n},(_,i)=>at(i,r));let aa=0;for(const y of a)aa+=y*y
  for(const [k,{wave}] of Object.entries(kit))if(KIT_NOTE[k])for(let lag=-3;lag<4;lag++){let ab=0,bb=0;for(let i=3;i<n-3;i++){const y=wave[i+lag]||0;ab+=a[i]*y;bb+=y*y}const c=ab/Math.sqrt(aa*bb+1e-9);if(c>best){best=c;name=k}}}
 return name&&KIT_NOTE[name]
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
 if(f.tone>.55&&f.centre<900&&f.f0>95)return f.f0<125?41:f.f0<165?45:f.f0<230?48:f.f0<420?50:null
 if(f.low>.4||f.centre<450)return 36
 return 38
}
// The note of a sample: Mega CD songs play melody and bass with them. {k, harmonics as an instrument} or null when it has no steady pitch.
function noteOfSample(x,rate){
 let n=x.length;while(n&&Math.abs(x[n-1])<2)n--;if(n<rate*.09)return null
 const W=Math.min(1024,n>>1),low=Math.floor(rate/2200),high=Math.min(Math.floor(rate/45),W),found=[];let loud=0
 const spots=Math.min(12,Math.max(3,Math.floor(n/W))),power=[]
 for(let j=0;j<spots;j++){
  const p=Math.floor((n-W-high)*(j+.3)/spots);if(p<0)continue;let e=0,m=0;for(let i=0;i<W;i++)m+=x[p+i]/W;for(let i=0;i<W;i++)e+=(x[p+i]-m)**2;if(e/W<4)continue;loud++
  const r=new Float64Array(high+2);let top=0
  for(let l=low-1;l<=high;l++){let ab=0,bb=0;for(let i=0;i<W;i++){const y=(x[p+i+l]||0)-m;ab+=(x[p+i]-m)*y;bb+=y*y}r[l]=ab/Math.sqrt(e*bb+1e-9)}
  let l=low;while(l<high&&r[l]>.5)l++ // past the first fall
  for(let i=l;i<=high;i++)top=Math.max(top,r[i]);if(top<.75)continue
  for(;l<high;l++)if(r[l]>top*.93&&r[l]>=r[l-1]&&r[l]>=r[l+1]){const a=r[l-1],b=r[l],c=r[l+1];found.push({k:69+12*Math.log2(rate/(l+(a-c)/(2*(a-2*b+c)||-1))/440),p});power.push(e);break}
 }
 if(!loud||found.length<Math.max(2,loud*.5))return null
 const mid=found.map(f=>f.k).sort((a,b)=>a-b)[found.length>>1],same=found.filter(f=>Math.abs(f.k-mid)<.5);if(same.length<found.length*.6)return null
 if(n<rate*.8&&found[0].k<56&&found[0].k-found.at(-1).k>.25)return null // a tom: it falls while it sounds
 const k=same.reduce((s,f)=>s+f.k,0)/same.length,f0=440*2**((k-69)/12),p=same[0].p,h=[]
 for(let q=1;q<=12;q++){let a=0,b=0;const w=2*Math.PI*f0*q/rate;if(f0*q<rate/2)for(let i=0;i<W;i++){const y=x[p+i]*(1-Math.cos(2*Math.PI*i/W));a+=y*Math.cos(w*i);b+=y*Math.sin(w*i)}h.push(10*Math.log10(a*a+b*b+1e-3))}
 const top=Math.max(...h),rms=t=>{const o=Math.floor(t*rate);let e=0;for(let i=0;i<400;i++)e+=(x[o+i]||0)**2;return Math.sqrt(e/400)},peak=Math.max(rms(.01),rms(.03),rms(.06),1),e=[.1,.3,.7].map(t=>Math.min(30,Math.max(0,20*Math.log10(peak/Math.max(.03,rms(t))))))
 opllShapes??=OPLL_ROM.map((r,i)=>i?opllShape(i):null);let best=1e9,fixed=3
 for(let i=1;i<16;i++){const s=opllShapes[i];let d=0;for(let q=0;q<12;q++)d+=Math.abs(s.h[q]-Math.max(-40,h[q]-top))/(1+q*.25);for(let q=0;q<3;q++)d+=2*Math.abs(Math.min(30,s.e[q])-e[q]);if(d<best){best=d;fixed=i}}
 return {k,patch:{own:null,fixed,heard:1,gain:1}}
}
// The plays of tuned samples as notes, one part for each sample channel, with the volume that the wave has.
function sampleNotes(s,tuned,step,end){
 const out=[],spf=s.rate/SMS_HZ,live=new Map(),close=(c,f)=>{const n=live.get(c);if(n&&f<n.z)n.z=Math.max(n.a+1,f);live.delete(c)}
 for(const [g,c,id] of s.plays){
  const f=step(g);close(c,f);const t=id&&tuned[id-1];if(!t||f>=end)continue
  const x=s.samples[id-1],k=Math.round(t.k),len=Math.min(end-f,Math.ceil(x.length/spf)),V=[];let last=-1,z=1
  for(let i=0;i<len;i++){let e=0;const p=Math.floor(i*spf),q=Math.min(x.length,Math.floor(p+spf*2));for(let j=p;j<q;j++)e+=x[j]*x[j];const d=Math.max(0,-20*Math.log10(Math.sqrt(2*e/(q-p||1))/75+1e-4)),y=Math.round(d);if(d<42)z=i+1;if(y!==last){V.push([f+i,10**(-d/26)]);last=y}}
  const n={c:20+c,k,v:127,a:f,z:f+z,p:200+id,patch:t.patch,V,B:[[f,t.k-k]],s:0,env:[0,0,0,2,0]};live.set(c,n);out.push(n)
 }
 return out
}
// {frames, plays, samples, end, loop, hz, rate} -> the notes that the arrangers take, for each kind of ROM.
function notesOfSong(s,kit=null){
 const step=g=>Math.round(g*SMS_HZ/s.hz),end=Math.max(60,step(s.end)),loop=s.loop>=0?Math.min(step(s.loop),end-1):-1,notes=[],patches=new Map(),st=[new Uint8Array(256),new Uint8Array(256)],live=new Array(6).fill(null)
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
    if(!patches.has(id))patches.set(id,{...opnPatch(voice),id:128+patches.size});live[c]={note:null,voice,patch:patches.get(id)};start(c,f);touched.add(c)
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
 // 50 Hz songs leave steps without a picture of the noise.
 if(s.hz!==60)for(let f=1;f<end;f++)noise[f]??=noise[f-1]&&noise[f+1]?noise[f-1]:undefined
 const tuned=s.rf?s.samples.map(x=>kit&&drumOfKit(x,s.rate,kit)?null:noteOfSample(x,s.rate)):[],sampled=s.rf?sampleNotes(s,tuned,step,end):[];notes.push(...sampled)
 const kinds=s.samples.map((x,i)=>tuned[i]?null:drumOfSample(x,s.rate,kit)),hits=[];for(const [g,,id] of s.plays)if(id&&kinds[id-1])hits.push({c:9,k:kinds[id-1],v:127,a:step(g),z:step(g)+2,p:0,V:[[0,1]],B:[[0,0]],s:0})
 const fm=notes.filter(n=>(n.c<6||n.c>19)&&n.a<end),all=[...notes.filter(n=>n.a<end),...hits.filter(n=>n.a<end)]
 if(!notes.length&&!hits.length&&!noise.some(Boolean))throw Error('sem notas para o Master System')
 return {sn7:{notes:all,end,loop,raw:true,noise,marked:true},opll:fm.length||hits.length?{notes:[...fm,...all.filter(n=>n.c===9)],end,loop,raw:true,marked:true,psg:any>4?psg:null}:null,info:{sampled:sampled.length,fm:fm.length,psg:notes.length-fm.length,hits:hits.length,kinds,patches:patches.size}}
}
// The drums of the YM2413 by its own registers: which piece, when and how loud.
function rhythmHits(s){
 const hits=[],r=new Uint8Array(64),add=(k,a,v)=>{if(v<15)hits.push({c:9,k,v:127,a,z:a+2,p:0,V:[[0,10**(-3*v/26)]],B:[[0,0]],s:0})}
 for(let f=0;f<s.end;f++){
  let up=0;for(const o of s.frames[f]?.order||[])if(o.kind==='fm')for(let i=0;i<o.bytes.length;i+=2){const [a,d]=[o.bytes[i],o.bytes[i+1]];if(a===14&&d&32)up|=d&31&~(r[14]&32?r[14]:0);r[a]=d}
  if(up&16)add(36,f,r[0x36]&15);if(up&8)add(38,f,r[0x37]&15);if(up&4)add(45,f,r[0x38]>>4);if(up&2)add(49,f,r[0x38]&15);if(up&1)add(42,f,r[0x37]>>4)
 }
 return hits
}
// The song of a track. FM drums come from the enhanced version, where the page has already told them from the notes.
function masterSource(t){
 const read=t.kind===3?songOfXG2:songOfXGC,s=read(t.bytes),keys=x=>x.frames.reduce((n,f)=>n+(f||[]).filter(w=>w[1]===0x28&&w[2]&0xf0).length,0)
 if(!s.plays.length&&t.alts?.length&&/^YM/.test(t.chip))for(const b of t.alts)try{const x=read(b);if(x.plays.length&&keys(x)<keys(s)*.98)return x}catch{}
 return s
}
if(typeof module!=='undefined')module.exports={notesOfSong}

// Modules on the Mega Drive with as much as possible on its own chips: the FM first, then the square waves of the PSG, and
// samples only for what neither can imitate (choice of the user, 28/12). MDMusic, GPL-3.0-or-later.
// Every instrument of the module gets an FM instrument made for it: two pairs of operators (algorithm 4) whose harmonics, envelope and
// loss of brightness are the nearest to those of the sample.
const MF={clock:7670454,harm:24,psg:.305} // psg: full volume of one of its voices, for a full scale of the DAC of 1 (measured)
// The sound of one pair, as the chip makes it: power of each harmonic, for every setting that is tried.
let mfPairs=null
function mfTable(){
 if(mfPairs)return mfPairs
 const N=128,H=MF.harm,cos=Array.from({length:H},(_,q)=>Float32Array.from({length:N},(_,i)=>Math.cos(2*Math.PI*(q+1)*i/N))),sin=Array.from({length:H},(_,q)=>Float32Array.from({length:N},(_,i)=>Math.sin(2*Math.PI*(q+1)*i/N))),list=[]
 for(const m of [1,2,3,4,5,6,7,8,9,11,13])for(const fb of [0,3,4,5,6,7])for(let tl=8;tl<=68;tl+=4){
  // The operator reads its own last two outputs (feedback); the full scale of an output moves the phase of the next by four turns.
  const gain=2**(-tl/8),mod=new Float32Array(N);let a=0,b=0;for(let k=0;k<N*3;k++){const o=gain*Math.sin(2*Math.PI*(m*k/N+(fb?(a+b)*2**(fb-7):0)));b=a;a=o;if(k>=N*2)mod[k-N*2]=o}
  for(const c of [1,2,3,4]){
   if(c>1&&m%c===0)continue // the same sound, higher
   const w=new Float32Array(N);for(let i=0;i<N;i++)w[i]=Math.sin(2*Math.PI*(c*i/N+4*mod[i]))
   const p=new Float32Array(H);let sum=0;for(let q=0;q<H;q++){let x=0,y=0;const C=cos[q],S=sin[q];for(let i=0;i<N;i++){x+=w[i]*C[i];y+=w[i]*S[i]}p[q]=(x*x+y*y)*2/N/N;sum+=p[q]}
   // What passes above the last harmonic is brightness too: a sound that has much of it is not wanted for a dull sample.
   list.push({m,c,tl,fb,p:p.map(v=>v*2),rest:Math.max(0,1-sum*2)})
  }
 }
 return mfPairs=list
}
const mfDb=p=>Math.max(-42,10*Math.log10(p+1e-9))
// The ear hardly hears the lowest part of a bass: its note is in the harmonics above. Each one weighs by that too.
const mfEar=f=>f*f/(f*f+150*150)
let mfWeight=new Float32Array(MF.harm),mfWeights=1
function mfPitch(hz){mfWeight=Float32Array.from({length:MF.harm},(_,q)=>(.12+mfEar(hz*(q+1)))/(1+q*.18)*(hz*(q+1)<6500?1:.1));mfWeights=mfWeight.reduce((a,b)=>a+b,0)}
mfPitch(440)
function mfFar(p,want,extra){let d=0;for(let q=0;q<MF.harm;q++)d+=Math.abs(mfDb(p[q])-want[q])*mfWeight[q];return d/mfWeights+extra*14}
// How the sample sounds: {turn: periods a sample, clean: part of its energy that is in the harmonics, early, late: harmonics in dB, rms, env}
function mfListen(x,cycles,rate,heard){
 const d=x.data,at=i=>i<x.end?d[i]:x.loop<0?0:d[x.loop+(i-x.loop)%(x.end-x.loop)],len=x.loop<0?x.end:Infinity,block=Math.max(128,Math.min(1024,Math.round(rate*.012)),Math.min(4096,Math.round(Math.ceil(.008*rate*cycles)/cycles))) // whole periods, or a low note would seem louder than it is
 const span=Math.min(len,Math.max(rate*Math.min(2.5,Math.max(.08,heard*1.3)),2048)),env=[];let top=0
 for(let p=0;p<span;p+=block){let s=0,n=0;for(let i=p;i<Math.min(p+block,len);i++,n++)s+=at(i)**2;const v=Math.sqrt(s/(n||1));env.push(v);top=Math.max(top,v)}
 if(!top)return null
 const spectrum=(from,f)=>{
  const W=Math.round(Math.min(6144,Math.max(1024,8/f),Math.max(512,len-from))),h=[];let total=0,sw=0,sw2=0,sum=0;const w=new Float32Array(W);let mean=0;for(let i=0;i<W;i++)mean+=at(from+i);mean/=W
  for(let i=0;i<W;i++){const g=.5-.5*Math.cos(2*Math.PI*i/W);w[i]=(at(from+i)-mean)*g;sw+=g;sw2+=g*g;total+=w[i]**2}total/=sw2
  for(let q=1;q<=40&&f*q<.48;q++){let re=0,im=0;const c=Math.cos(2*Math.PI*f*q),s=Math.sin(2*Math.PI*f*q);let a=1,b=0;for(let i=0;i<W;i++){re+=w[i]*a;im+=w[i]*b;const t=a*c-b*s;b=a*s+b*c;a=t}const p=2*(re*re+im*im)/(sw*sw);h.push(p);sum+=p}
  while(h.length<MF.harm)h.push(0);return {clean:total?Math.min(1,sum/total):0,h,sum}
 }
 const peak=env.findIndex(v=>v>top*.8)*block,from=Math.round(Math.min(peak+rate*.02,Math.max(0,span*.4)))
 // The pitch, to a few cents: the judge of the drums only needed the note.
 let f=cycles,s=spectrum(from,f);if(x.loop<0||x.end-x.loop>8/f)for(const w of [12,4]){const base=f;for(const c of [-3,-2,-1,1,2,3]){const g=base*2**(c*w/1200),y=spectrum(from,g);if(y.clean>s.clean+.004){s=y;f=g}}}
 const low=spectrum(from,f/2);if(low.clean>s.clean+.25){s=low;f/=2}
 // Only every second (or third) harmonic: the note was taken an octave too low.
 for(const k of [2,3,2]){let on=0;s.h.forEach((v,q)=>{if((q+1)%k===0)on+=v});if(on>s.sum*.985){f*=k;s=spectrum(from,f)}}
 const dB=y=>Float32Array.from({length:MF.harm},(_,q)=>mfDb(y.h[q]/(y.sum||1)))
 const later=Math.round(Math.min(len===Infinity?1e9:len*.7,from+rate*Math.min(.5,Math.max(.12,heard*.6)))),l=spectrum(later,f)
 // How much the sound moves while it is held: a choir, a wind, a chord that turns. The FM would hold one fixed color for the
 // whole note, and that is heard as a tone that got stuck.
 const hold=Math.min(len,Math.max(rate*Math.min(12,heard),1)),spots=[];let alive=0,pure=s.clean
 if(hold>rate*.8){
  for(let i=1;i<=6;i++){const y=spectrum(Math.round(from+(hold-from)*i/7),f);if(y.sum>s.sum*1e-3)spots.push(y)}
  if(spots.length>2){
   const l=spots.map(y=>[...dB(y)]),W=[...mfWeight].slice(0,8),sw=W.reduce((a,b)=>a+b,0)
   for(let q=0;q<8;q++){const v=l.map(x=>Math.max(-30,x[q])),m=v.reduce((a,b)=>a+b,0)/v.length;alive+=W[q]/sw*Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)}
   pure=spots.reduce((a,y)=>a+y.clean,0)/spots.length
  }
 }
 return {alive,pure,cycles:f,clean:s.clean,early:dB(s),late:l.sum>s.sum*1e-3?dB(l):null,rms:top,env:env.map(v=>Math.max(-60,20*Math.log10(v/top+1e-6))),step:block/rate,peak:peak/rate,ends:len<span+block}
}
// dB per second of a rate of the envelope (0-31), in the middle of the keyboard.
const mfRate=r=>{if(!r)return 0;const R=Math.min(63,2*r+1);return 17756/2**(11-(R>>2))*(4+(R&3))/8*.09375*8/8}
function mfInstrument(s){
 mfPitch(s.cycles*s.rate)
 const T=mfTable(),want=s.early,one=T.map(t=>[mfFar(t.p,want,t.rest),t]).sort((a,b)=>a[0]-b[0]);let best={far:one[0][0],a:one[0][1],b:null,mix:1}
 const mix=new Float32Array(MF.harm)
 for(const [,a] of one.slice(0,60))for(const b of T){if(b.fb)continue;for(const k of [.85,.65,.45]){for(let q=0;q<MF.harm;q++)mix[q]=a.p[q]*k+b.p[q]*(1-k);const d=mfFar(mix,want,a.rest*k+b.rest*(1-k))+.25;if(d<best.far)best={far:d,a,b,mix:k}}}
 // How much duller it gets: the modulators go down by this many steps of .75 dB.
 let dull=0
 if(s.late){const find=(o,down)=>T.find(t=>t.m===o.m&&t.c===o.c&&t.fb===o.fb&&t.tl===Math.min(68,o.tl+down));let low=1e9;for(let d=0;d<=32;d+=4){const a=find(best.a,d),b=best.b&&find(best.b,d);if(!a||best.b&&!b)continue;for(let q=0;q<MF.harm;q++)mix[q]=b?a.p[q]*best.mix+b.p[q]*(1-best.mix):a.p[q];const e=mfFar(mix,s.late,0)+d*.02;if(e<low){low=e;dull=d}}}
 // Envelope: attack, then two slopes.
 const env=s.env,first=env.findIndex(v=>v>-1.5),n=env.length,use=Math.max(1,Math.floor(n/28));let slope={e:1e9,d1:0,sl:0,d2:0}
 for(let d1=0;d1<32;d1++)for(let sl=0;sl<16;sl++){if(!d1&&sl)break;const x=mfRate(d1),L=sl===15?93:sl*3;for(let d2=0;d2<32;d2++){const y=mfRate(d2),knee=x?L/x:0;let e=0;for(let i=first;i<n;i+=use){const t=(i-first)*s.step,v=x&&t<knee?-x*t:-(x?L:0)-y*Math.max(0,t-knee),w=env[i];e+=Math.min(18,Math.abs(Math.max(-48,v)-Math.max(-48,w)))*(w>-24?1:.4);if(e>=slope.e)break}if(e<slope.e)slope={e,d1,sl,d2}}}
 let ar=31;const rise=first*s.step;if(rise>.02)for(ar=31;ar>4;ar--){const R=2*ar+1;if(110/(17756/2**(11-(R>>2))*(4+(R&3))/8)>=rise)break}
 let far=0,n2=0,gain=0;for(let i=first;i<n;i++){const t=(i-first)*s.step,x=mfRate(slope.d1),L=slope.sl===15?93:slope.sl*3,knee=x?L/x:0,v=x&&t<knee?-x*t:-(x?L:0)-mfRate(slope.d2)*Math.max(0,t-knee);if(env[i]>-30){far+=Math.abs(v-env[i]);gain+=env[i]-v;n2++}}
 return {...best,dull,...slope,ar,wobble:n2?far/n2:0,bias:n2?Math.max(-9,Math.min(3,gain/n2)):0} // wobble: how far the volume of the sample goes from those two slopes, in dB
}
// The same instrument with all the algorithms of the chip and its four operators, from the best that two pairs gave: a climb in small steps.
const MF_CAR=[[3],[3],[3],[3],[1,3],[1,2,3],[1,2,3],[0,1,2,3]],MF_AT=[0,8,4,12] // carriers; registers of operators 1 to 4
let mfCos=null,mfSin=null
function mfSound(k,down=0){
 const N=128,H=MF.harm,TAU=2*Math.PI,g=k.o.map((o,i)=>MF_CAR[k.alg].includes(i)?1:2**(-(o.tl+down)/8)),w=new Float32Array(N),m=k.o.map(o=>o.m),S=(i,p,x)=>g[i]*Math.sin(TAU*(m[i]*p+4*x)),L=k.o.map(o=>2**(-o.tl/8)),fb=k.fb?2**(k.fb-7):0,q1=k.alg===7
 if(!mfCos){mfCos=Array.from({length:H},(_,q)=>Float32Array.from({length:N},(_,i)=>Math.cos(TAU*(q+1)*i/N)));mfSin=Array.from({length:H},(_,q)=>Float32Array.from({length:N},(_,i)=>Math.sin(TAU*(q+1)*i/N)))}
 let a=0,b=0,all=0;for(let j=fb?-N:0;j<N;j++){
  const p=j/N,x=g[0]*Math.sin(TAU*(m[0]*p+(a+b)*fb));b=a;a=x;if(j<0)continue;let y
  switch(k.alg){
   case 0:y=S(3,p,S(2,p,S(1,p,x)));break
   case 1:y=S(3,p,S(2,p,x+S(1,p,0)));break
   case 2:y=S(3,p,x+S(2,p,S(1,p,0)));break
   case 3:y=S(3,p,S(1,p,x)+S(2,p,0));break
   case 4:y=S(1,p,x)*L[1]+S(3,p,S(2,p,0))*L[3];break
   case 5:y=S(1,p,x)*L[1]+S(2,p,x)*L[2]+S(3,p,x)*L[3];break
   case 6:y=S(1,p,x)*L[1]+S(2,p,0)*L[2]+S(3,p,0)*L[3];break
   default:y=x*L[0]+S(1,p,0)*L[1]+S(2,p,0)*L[2]+S(3,p,0)*L[3]
  }
  w[j]=y;all+=y*y
 }
 let mean=0;for(const v of w)mean+=v;mean/=N;const P=Math.max(1e-9,(all/N-mean*mean)*2),h=new Float32Array(H);let sum=0
 for(let q=0;q<H;q++){let x=0,y=0;const C=mfCos[q],Z=mfSin[q];for(let i=0;i<N;i++){x+=w[i]*C[i];y+=w[i]*Z[i]}h[q]=(x*x+y*y)*4/N/N/P;sum+=h[q]}
 return {p:h,rest:Math.max(0,1-sum),P}
}
function mfClimb(s,k0){
 const amp=Float32Array.from(s.early,v=>10**(v/20)),na=Math.sqrt(amp.reduce((a,v)=>a+v*v,0)),far=k=>{const y=mfSound(k);let d=0,n=0;for(let q=0;q<MF.harm;q++){const v=Math.sqrt(y.p[q]);d+=v*amp[q];n+=v*v}return mfFar(y.p,s.early,y.rest)+8*(1-d/(na*Math.sqrt(n)+1e-9))}
 let seed=7;const rnd=n=>{seed=Math.imul(seed,1103515245)+12345&0x7fffffff;return (seed>>8)%n}
 const pair={alg:4,fb:k0.a.fb,o:[{m:k0.a.m,tl:k0.a.tl},{m:k0.a.c,tl:Math.round(-4*Math.log2(k0.mix))},{m:k0.b?.m||1,tl:k0.b?.tl??90},{m:k0.b?.c||1,tl:k0.b?Math.round(-4*Math.log2(1-k0.mix)):90}]}
 const loud=[...s.early.keys()].filter(q=>q<15).sort((a,b)=>s.early[b]-s.early[a]).slice(0,4).map(q=>({m:q+1,tl:Math.max(0,Math.round(-s.early[q]/.7526))}))
 const A=pair.o,starts=[pair,{alg:7,fb:0,o:loud},{alg:5,fb:A[0].m?k0.a.fb:0,o:[A[0],A[1],{...loud[1],tl:loud[1].tl+6},{...loud[2],tl:loud[2].tl+6}]},{alg:6,fb:k0.a.fb,o:[A[0],A[1],loud[1],loud[2]]},{alg:3,fb:k0.a.fb,o:[{m:1,tl:50},{m:A[0].m,tl:A[0].tl},{m:2,tl:50},A[1]]},{alg:2,fb:k0.a.fb,o:[A[0],{m:1,tl:50},{m:2,tl:45},A[1]]},{alg:1,fb:0,o:[{m:1,tl:50},{m:2,tl:50},A[0],A[1]]},{alg:0,fb:0,o:[{m:1,tl:60},{m:1,tl:50},A[0],A[1]]}]
 const copy=k=>({alg:k.alg,fb:k.fb,o:k.o.map(o=>({...o}))}),climb=(k,d,n)=>{for(let z=0;z<n;z++){const t=copy(k);for(let c=1+rnd(2);c--;){const o=t.o[rnd(4)],x=rnd(10);if(x<2)o.m=1+rnd(15);else if(x<3)t.fb=rnd(8);else o.tl=Math.max(0,Math.min(100,o.tl+[-12,-6,-3,-2,-1,1,2,3,6,12][rnd(10)]))}const e=far(t);if(e<d){d=e;k=t}}return [d,k]}
 const first=starts.map(k=>climb(copy(k),far(k),160)).sort((a,b)=>a[0]-b[0]).slice(0,3).map(([d,k])=>climb(k,d,500)).sort((a,b)=>a[0]-b[0])[0],k=first[1],y=mfSound(k)
 const out={...k0,k,far:mfFar(y.p,s.early,y.rest),p:y.p,car:MF_CAR[k.alg].map(i=>[MF_AT[i],2**(-k.o[i].tl/8)/Math.sqrt(y.P/1)])};if(first[0]>=far(pair)-1e-6&&0)return k0
 out.dull=0;if(s.late&&k.alg<7){let low=1e9;for(let d=0;d<=32;d+=2){const e=mfFar(mfSound(k,d).p,s.late,0)+d*.02;if(e<low){low=e;out.dull=d}}}
 return out
}
function mfPatch4(f){
 const k=f.k,out=[],sl=Math.min(15,Math.round(f.dull*.75/3));let d=0;if(sl)for(d=1;d<31;d++)if(sl*3/mfRate(d)<.35)break
 k.o.forEach((o,i)=>{const at=MF_AT[i],on=MF_CAR[k.alg].includes(i);out.push([0x30+at,o.m]);if(!on)out.push([0x40+at,o.tl]);out.push([0x50+at,on?f.ar:31],[0x60+at,on?f.d1:d],[0x70+at,on?f.d2:0],[0x80+at,on?f.sl<<4|11:sl<<4|8],[0x90+at,0])})
 out.push([0xb0,k.fb<<3|k.alg],[0xb4,0xc0]);return out
}
// Registers of an instrument, but for the levels of its carriers: [register (of the first channel), value].
function mfPatch(k){
 const out=[],op=(at,mul,tl,ar,d1,d2,sl,rr)=>{out.push([0x30+at,mul]);if(tl!==null)out.push([0x40+at,tl]);out.push([0x50+at,0x80*0|ar],[0x60+at,d1],[0x70+at,d2],[0x80+at,sl<<4|rr],[0x90+at,0])}
 const pair=(at,p,on)=>{
  // Modulators: a slope of their own only when the sound gets duller.
  const sl=Math.min(15,Math.round(k.dull*.75/3));let d=0;if(sl)for(d=1;d<31;d++)if(sl*3/mfRate(d)<.35)break
  op(at,p.m,p.tl,31,d,0,sl,8);op(at+8,p.c,on?null:127,k.ar,k.d1,k.d2,k.sl,11)
 }
 pair(0,k.a,true);if(k.b)pair(4,k.b,true);else pair(4,{m:1,c:1,tl:127},false)
 out.push([0xb0,k.a.fb<<3|4],[0xb4,0xc0]);return out
}
const mfSquare=Float32Array.from({length:MF.harm},(_,q)=>q&1?-42:mfDb(8/(Math.PI*(q+1))**2))
// A long note of a sound that moves, or that is a note only at moments: a fixed tone would be heard as stuck. seconds: how long it is held.
const mfMoves=(s,seconds)=>seconds>=2.5&&(s.alive+(s.fm?.wobble||0)>=4||s.pure<.72)
// Who plays what: {keep: the notes that stay samples, need: loudest amplitude of the FM, writes(gain), info}
function moduleChips(score){
 const split=splitDrums(score),full=split.full,kinds=tuneKinds(full,split.kinds),RATE=MD8.rate,RUN=MD8.run,at=t=>2*Math.round(t*RATE/RUN/2),end=Math.max(1,at(score.end)),units=new Map(),sounds=new Map()
 // lines: an instrument becomes lines, each note in the free one whose last note is the nearest, wherever the chip of origin played it.
 if(score.lines){const lanes=new Map(),key=n=>12*Math.log2(n.ev[0][2]);for(const n of [...full.notes].sort((a,b)=>a.t-b.t||key(b)-key(a))){const l=lanes.get(n.i)||lanes.set(n.i,[]).get(n.i);let k=-1;l.forEach((x,j)=>{if(x.z<=n.t+441&&(k<0||Math.abs(x.k-key(n))<Math.abs(l[k].k-key(n))))k=j});if(k<0)k=l.push({})-1;l[k]={z:n.z,k:key(n)};n.j=k}}
 for(const n of full.notes){const k=n.i+'/'+n.j;if(!units.has(k))units.set(k,{i:n.i,j:n.j,notes:[],w:0,busy:new Uint8Array(end+1)});units.get(k).notes.push(n)}
 const mid=a=>a.sort((x,y)=>x-y)[a.length>>1]
 for(const i of new Set(full.notes.map(n=>n.i))){
  const kind=kinds.get(i);if(kind?.root===undefined||split.keys?.has(i))continue
  const l=full.notes.filter(n=>n.i===i);if(split.drum(l[0].src))continue
  const x=score.pcm.get(i),rate=mid(l.map(n=>n.src.rate[0][1])),heard=mid(l.map(n=>(n.z-n.t)/44100)),s=mfListen(x,440*2**((kind.root-69)/12)/full.rate,rate,heard);if(!s)continue
  s.rate=rate;mfPitch(s.cycles*rate)
  s.square=mfFar(mfSquare.map(v=>10**(v/10)),s.early,0);s.fm=mfInstrument(s);if(score.strict&&s.clean>=.95&&s.alive<1.5){s.fm=mfClimb(s,s.fm);s.patch=mfPatch4(s.fm)}else s.patch=mfPatch(s.fm);{const ear=p=>{let a=0,b=0;for(let q=0;q<MF.harm;q++){a+=p(q)*mfEar(s.cycles*rate*(q+1));b+=p(q)}return a/(b||1)};s.tilt=Math.max(.4,Math.min(1.6,Math.sqrt(ear(q=>10**(s.early[q]/10))/ear(q=>s.fm.p?s.fm.p[q]:s.fm.a.p[q]*s.fm.mix+(s.fm.b?s.fm.b.p[q]*(1-s.fm.mix):0)))))}
  s.level=s.rms*s.tilt*10**(s.fm.bias/20); // the level of the FM is that of the whole note, not of its loudest instant
  s.kind=kind;s.heard=heard;s.rate=rate;s.id=sounds.size;sounds.set(i,s)
 }
 const DB=v=>10**(v/20),envAt=(s,t)=>DB(s.env[Math.min(s.env.length-1,t/s.step|0)])
 for(const u of units.values()){
  const s=sounds.get(u.i);u.s=s
  for(const n of u.notes){n.a=Math.min(end-1,at(n.t/44100));n.b=Math.min(end,Math.max(n.a+1,at(n.z/44100)));let v=0;for(const e of n.ev)v=Math.max(v,e[1]);n.top=v;if(v<=0)continue;const loud=v*(s?.rms||.3);u.w+=loud*(n.b-n.a);u.busy.fill(1,n.a,n.b)}
 }
 const info={fm:0,psg:0,sample:0,parts:units.size,sounds:[]},room=(n)=>({n,count:new Uint8Array(end+1)}),FM=room(5),PSG=room(3)
 const fits=(r,u)=>{let bad=0,all=0;for(let t=0;t<end;t++)if(u.busy[t]){all++;if(r.count[t]>=r.n)bad++}return bad<=all*(score.strict?u.part?0:.01:.03)},take=(r,u,to)=>{u.to=to;for(let t=0;t<end;t++)if(u.busy[t])r.count[t]++}
 const tone=u=>{let low=1e9,high=0;for(const n of u.notes)for(const e of n.ev){const f=u.s.cycles*e[2]*full.rate;low=Math.min(low,f);high=Math.max(high,f)}return low>=108&&high<6000}
 // The PSG is weak: a loud part would hold back the volume of all the others.
 const peak=u=>u.notes.reduce((m,n)=>Math.max(m,n.top),0)*(u.s?.rms||.3),loudest=[...units.values()].reduce((m,u)=>Math.max(m,u.w>0?peak(u):0),1e-9)
 const can=[...units.values()].filter(u=>u.s&&u.w>0&&u.s.clean>=.72&&(u.s.fm.far<11||u.s.square<8)&&(!score.strict||u.s.clean>=.95&&u.s.fm.far<score.strict&&u.s.alive<1.5)).sort((a,b)=>b.w*(b.s.clean-.3)/(3+b.s.fm.far)-a.w*(a.s.clean-.3)/(3+a.s.fm.far))
 // How long the notes of a part are, by the time that they fill.
 for(const u of units.values()){let a=0,b=0;for(const n of u.notes)if(n.top>0){const l=(n.b-n.a)*RUN/RATE;a+=l*l;b+=l}u.moves=!!u.s&&(mfMoves(u.s,b?a/b:0)||peak(u)<loudest*.12)} // and the very soft ones: at low volumes a voice of the YM2612 has few steps, and it is rough
 const late=can.filter(u=>u.moves);for(const u of late)can.splice(can.indexOf(u),1);if(score.strict)late.length=0
 for(const u of can)if(u.s.square<4&&u.s.square<=u.s.fm.far+1&&peak(u)<loudest*.45&&tone(u)&&fits(PSG,u))take(PSG,u,'psg') // it is a square wave: at home there
 for(const u of can)if(!u.to&&u.s.fm.far<11&&fits(FM,u))take(FM,u,'fm')
 for(const u of can)if(!u.to&&tone(u)&&u.s.square<(score.strict?4:14)&&peak(u)<loudest*.6&&fits(PSG,u))take(PSG,u,'psg')
 // Those that move go to the FM only when the eight voices of samples are not enough, the ones that move least first.
 const left=()=>{const c=new Uint8Array(end+1);for(const u of units.values())if(!u.to&&u.w>0)for(let t=0;t<end;t++)c[t]+=u.busy[t];return c}
 for(const u of late.sort((a,b)=>a.s.alive+a.s.fm.wobble-b.s.alive-b.s.fm.wobble)){const c=left();let over=0,all=0;for(let t=0;t<end;t++)if(u.busy[t]){all++;if(c[t]>MD8.voices)over++}if(over<=all*.03)continue;if(u.s.fm.far<11&&fits(FM,u))take(FM,u,'fm');else if(tone(u)&&u.s.square<14&&peak(u)<loudest*.6&&fits(PSG,u))take(PSG,u,'psg')}
 // A channel that is free for a while: phrases of the lines that did not fit whole.
 if(score.strict)for(const u of can)if(!u.to&&u.s.fm.far<11){
  const list=u.notes.filter(n=>n.top>0).sort((a,b)=>a.a-b.a),groups=[],one=RATE/RUN;for(const n of list){const g=groups.at(-1);if(!g||n.a-g.at(-1).b>one*.12&&n.a-g[0].a>one*.8||n.a-g[0].a>one*3)groups.push([n]);else g.push(n)}
  groups.forEach((g,k)=>{const x={...u,part:true,notes:g,busy:new Uint8Array(end+1),w:0,to:undefined};for(const n of g){x.busy.fill(1,n.a,n.b);x.w+=n.b-n.a}if(!fits(FM,x))return;take(FM,x,'fm');const gone=new Set(g);u.notes=u.notes.filter(n=>!gone.has(n));units.set(u.i+'/'+u.j+'/'+k,x)})
 }
 if(score.lines){let on=0;for(let t=0;t<end;t++)on+=FM.count[t];info.use=+(on/end).toFixed(2)}
 const gone=new Set();let need=1e-9;const all=[]
 for(const u of units.values()){info[u.to||'sample']++;if(u.to)for(const n of u.notes){gone.add(n.src);if(n.top>0)all.push(n.top*(u.to==='fm'?u.s.level*Math.SQRT2:u.s.rms*118/127/MF.psg/1.4))}}
 all.sort((a,b)=>a-b);if(all.length)need=all[Math.floor((all.length-1)*.995)]
 for(const [i,s] of sounds)info.sounds.push([String(i).slice(-6),'limpo '+s.clean.toFixed(2)+'/'+s.pure.toFixed(2),'vivo '+(s.alive+s.fm.wobble).toFixed(1),'cor '+s.alive.toFixed(1),'hz '+Math.round(s.cycles*s.rate),'nota '+s.heard.toFixed(1)+'s','fm '+s.fm.far.toFixed(1),'sn7 '+s.square.toFixed(1),[...units.values()].filter(u=>u.i===i).map(u=>(u.to||'sample')+(u.moves?'*':'')).join(',')].join(' '))
 // gain: steps of the DAC for an amplitude of 1. A carrier alone at full level is as strong as the DAC from end to end.
 function writes(gain,loopAt){
  const out=[],put=(t,w,r,v)=>out.push([t,w,r,v]),lost={fm:0,psg:0}
  const fm=Array.from({length:5},(_,c)=>({where:c>2?2:0,c:c%3,key:c>2?c+1:c,sound:null,until:-9,on:false,n:null,f:-1,l:[-1,-1],unit:null}))
  const list=[];for(const u of units.values())if(u.to==='fm')for(const n of u.notes)if(n.top>0)list.push({n,u,s:u.s});list.sort((a,b)=>a.n.a-b.n.a||b.n.top-a.n.top)
  const reg=(ch,t,r,v)=>put(t,ch.where,r+ch.c,v),level=(ch,s,t,v)=>{if(s.fm.car){const A=v*s.level*Math.SQRT2*gain/127;s.fm.car.forEach(([at,p],i)=>{const x=Math.max(0,Math.min(127,Math.round(-8*Math.log2(Math.max(1e-6,A*p)))));if(x!==ch.l[i]){reg(ch,t,0x40+at,x);ch.l[i]=x}});return}const A=v*s.level*Math.SQRT2*gain/127,tl=p=>Math.max(0,Math.min(127,Math.round(-8*Math.log2(Math.max(1e-6,A*Math.sqrt(p)))))),l=[tl(s.fm.mix),s.fm.b?tl(1-s.fm.mix):127];l.forEach((x,i)=>{if(x!==ch.l[i]){reg(ch,t,i?0x4c:0x48,x);ch.l[i]=x}})}
  const tune=(ch,s,t,r)=>{const f=s.cycles*r*full.rate;let b=0,F=f*144*2**21/MF.clock;while(F>=2047.5&&b<7){F/=2;b++}F=Math.min(2047,Math.round(F));if(b<7&&0)b++;const w=b<<11|F;if(w!==ch.f){reg(ch,t,0xa4,w>>8);reg(ch,t,0xa0,w&255);ch.f=w}}
  const step=n=>e=>Math.max(n.a,Math.min(n.b,at((n.t+e[0])/44100)))
  for(const x of list){
   const {n,u,s}=x;let ch=null
   for(const c of fm)if(c.until<=n.a){const p=(c.unit===u?4:0)+(c.sound===s?2:0)+Math.min(1,(n.a-c.until)/2000);if(!ch||p>ch[0])ch=[p,c]}
   if(!ch){lost.fm++;continue}ch=ch[1]
   if(ch.sound!==s){const t=Math.max(ch.until+2,n.a-6,0);for(const [r,v] of s.patch)reg(ch,Math.min(t,n.a),r,v);ch.l=[-1,-1,-1,-1];ch.sound=s}
   const when=step(n),ev=n.ev.map(e=>[when(e),e[1],e[2]]);let k=0;while(k+1<ev.length&&ev[k+1][0]<=n.a)k++
   level(ch,s,n.a,ev[k][1]);tune(ch,s,n.a,ev[k][2]);put(n.a,0,0x28,0xf0|ch.key)
   for(let i=k+1;i<ev.length;i++){const [t,v,r]=ev[i];if(t>=n.b||ev[i+1]&&ev[i+1][0]===t)continue;level(ch,s,t,v);tune(ch,s,t,r)}
   put(n.b,0,0x28,ch.key);ch.until=n.b;ch.unit=u
  }
  // Squares of the PSG: the envelope of the sample is written step by step.
  const sq=[0,1,2].map(c=>({c,until:-9,unit:null,v:15,f:-1})),plist=[];for(const u of units.values())if(u.to==='psg')for(const n of u.notes)if(n.top>0)plist.push({n,u,s:u.s});plist.sort((a,b)=>a.n.a-b.n.a||b.n.top-a.n.top)
  for(const {n,u,s} of plist){
   let ch=null;for(const c of sq)if(c.until<=n.a&&(!ch||c.unit===u&&ch.unit!==u))ch=c
   if(!ch){lost.psg++;continue}
   const when=step(n),ev=n.ev.map(e=>[when(e),e[1],e[2]]);let k=0
   for(let t=n.a;t<n.b;t+=4){
    while(k+1<ev.length&&ev[k+1][0]<=t)k++
    const f=s.cycles*ev[k][2]*full.rate,d=Math.max(1,Math.min(1023,Math.round(MF.clock*7/15/32/f))),A=ev[k][1]*s.rms*envAt(s,(t-n.a)*RUN/RATE)*gain/127/MF.psg,v=Math.max(0,Math.min(15,Math.round(-10*Math.log10(Math.max(1e-6,A)))))
    if(d!==ch.f){put(t,1,0,0x80|ch.c<<5|d&15);put(t,1,0,d>>4);ch.f=d}
    if(v!==ch.v){put(t,1,0,0x90|ch.c<<5|v);ch.v=v}
   }
   put(n.b,1,0,0x9f|ch.c<<5);ch.v=15;ch.until=n.b;ch.unit=u
  }
  return {...chipSlots(out,end,loopAt,fm.map(c=>c.key)),lost}
 }
 return {keep:score.notes.filter(n=>!gone.has(n)),need,writes,info}
}

// Writes [run, where, register, value] as the runs take them: the state of the chips at the loop comes back, and no run gets too many.
function chipSlots(out,end,loopAt,keys){
 out.forEach((w,i)=>w.push(i));out.sort((a,b)=>a[0]-b[0]||a[4]-b[4])
 // Back at the loop, the chips must be as they were there: written in the last moments of the song.
 const tail=16,state=new Map(),keep=out.filter(w=>w[0]<end-(loopAt>=0?tail:1)),kind=([,w,r,v])=>w===1?(v&0x80?'p'+(v>>4&7):'q'):r===0x28?'k'+(v&7):w+'/'+r
 const read=l=>{const m=new Map();let last=0;for(const w of l){if(w[1]===1){if(w[3]&0x80){last=w[3]>>4&7;m.set('p'+last,[w])}else m.set('p'+last,[(m.get('p'+last)||[w])[0],w])}else m.set(kind(w),[w])}return m}
 const close=t=>{const l=[];for(const k of keys)l.push([t,0,0x28,k]);for(let c=0;c<3;c++)l.push([t,1,0,0x9f|c<<5]);return l}
 if(loopAt>=0){
  const then=read(keep.filter(w=>w[0]<loopAt)),now=read(keep),t=end-tail,last=[],sees=x=>JSON.stringify(x?.map(w=>[w[2],w[3]]));keep.push(...close(t))
  for(const [k,x] of then)if(k[0]!=='k'&&(sees(x)!==sees(now.get(k))||/^p[1357]/.test(k)||/\/16[0-6]$/.test(k)))last.push(...x.map(w=>[t+1,w[1],w[2],w[3]]))
  // The high part of a pitch waits for the low one.
  last.sort((a,b)=>(a[1]!==1&&a[2]>=0xa0&&a[2]<0xb0?a[1]*100+(a[2]&3)*10+!(a[2]&4):-1)-(b[1]!==1&&b[2]>=0xa0&&b[2]<0xb0?b[1]*100+(b[2]&3)*10+!(b[2]&4):-1));keep.push(...last)
  for(const [k,x] of then)if(k[0]==='k'&&x[0][3]&0xf0)keep.push([end-1,0,0x28,x[0][3]])
 }else keep.push(...close(end-1))
 // Seven writes at most (the Z80 looks eight times) in each run of sixteen outputs, and never more than the queue of the Z80 holds.
 const slots=Array.from({length:end},()=>[]);let i=0,wait=[],far=0,sum=0
 for(let t=0;t<end;t++){while(i<keep.length&&keep[i][0]<=t)wait.push(keep[i++]);if(t>=258)sum-=slots[t-258].length;const n=Math.min(7,wait.length,480-sum);slots[t]=wait.splice(0,Math.max(0,n));sum+=slots[t].length;far=Math.max(far,wait.length?t-wait[0][0]:0)}
 return {slots,late:far,count:keep.length}
}
// A song that brings its own writes for the YM2612 and the PSG (stream-psg.js): they go as they are, only softer when the samples need it.
const FM_CARRIERS=[8,8,8,8,12,14,14,15] // operators in the order of the registers: bit 0 is 0x40
function moduleRaw(score){
 const RATE=MD8.rate,RUN=MD8.run,at=t=>2*Math.round(t*RATE/RUN/2),end=Math.max(1,at(score.end)),keys=[0,1,2,4,5]
 const info={fm:new Set(score.raw.ym.filter(w=>w[2]===0x28&&w[3]>15).map(w=>w[3]&7)).size,psg:new Set(score.notes.filter(n=>n.chip).map(n=>n.j)).size,sample:new Set(score.notes.filter(n=>!n.chip).map(n=>n.j)).size,parts:0,sounds:[]},steps=gain=>Math.max(0,Math.ceil(-8*Math.log2(gain/127)-.01))
 function writes(gain,loopAt){
  return chipSlots(rawWrites(score.raw,steps(gain)).map(w=>[Math.min(end-1,at(w[0]/44100)),...w.slice(1)]),end,loopAt,keys)
 }
 return {keep:score.notes.filter(n=>!n.chip),need:118/127,writes,info,snap:gain=>127*2**(-steps(gain)/8)}
}
// down: steps of 0.75 dB. -> [time in 1/44100 s, where (0 and 2: ports of the YM2612; 1: PSG), register, value]
function rawWrites(raw,down=0){
 const out=[],now=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)],tl=Array.from({length:8},()=>[127,127,127,127]),alg=new Uint8Array(8),low=Math.round(down*.7526/2)
 const list=[...raw.ym.map((w,i)=>[w[0],0,i,w]),...raw.sn.map((w,i)=>[w[0],1,i,w]),...raw.streams.map((w,i)=>[w[0],1,i-.5,w,true])].sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);let quiet=0
 const put=(t,q,r,v)=>{if(now[q][r]===v&&(r<0xa0||r>=0xb0)&&r!==0x28)return;now[q][r]=v;out.push([t,q?2:0,r,v])}
 for(const [t,k,,w,stream] of list){
  if(stream){if(!(quiet>>w[1]&1)){quiet|=1<<w[1];out.push([t,1,0,0x9f|w[1]<<5])}continue} // its samples come from the mixer
  if(k){const v=w[1];if((v&0x90)===0x90){const c=v>>5&3;quiet&=~(1<<c);out.push([t,1,0,v&0xf0|((v&15)===15?15:Math.min(15,(v&15)+low))])}else out.push([t,1,0,v]);continue}
  const [,q,r,v]=w,c=q*4+(r&3)
  if(r<0x30){if(!q&&(r===0x22||r===0x28&&(v&7)!==6))put(t,0,r,v);continue} // the timers and the DAC belong to the player
  if(r>=0xb8||(r&3)===3||c===6&&(r<0xa8||r>=0xb0))continue
  if(r>=0x40&&r<0x50){const o=r>>2&3;tl[c][o]=v&127;put(t,q,r,FM_CARRIERS[alg[c]]>>o&1?Math.min(127,(v&127)+down):v&127);continue}
  put(t,q,r,v)
  if(r>=0xb0&&r<0xb3&&(v&7)!==alg[c]){alg[c]=v&7;for(let o=0;o<4;o++)put(t,q,0x40+o*4+(r&3),FM_CARRIERS[alg[c]]>>o&1?Math.min(127,tl[c][o]+down):tl[c][o])}
 }
 return out
}

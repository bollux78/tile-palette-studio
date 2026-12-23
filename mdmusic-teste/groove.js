// Drums for songs that never had any (many FM songs of computers with three voices).
// The notes tell the tempo, the bar and where the bass falls; the rhythm follows them.
// Input: a Mega Drive VGM made by ym.js. Times in VGM samples. Null when there is no steady beat.
function songOnsets(b){
 const info=fmdNotes(b);if(!info)return null
 const hz=x=>(x&2047)*2**(x>>11&7)*FMD_FS/2097152,key=f=>69+12*Math.log2(Math.max(8,f)/440),on=[],drum=[]
 for(const n of info.notes){const v=Math.min(...n.patch.slice(4,8));on.push({t:n.time,end:n.end,k:key(hz(n.pitch.at(-1)[1]||n.pitch[0][1])),w:Math.max(.2,1-v/64),c:n.c})}
 const v=new DataView(b.buffer,b.byteOffset,b.length),vol=[15,15,15,15],per=[0,0,0,0];let p=52+v.getUint32(52,true),t=0,l=0,noise=0
 while(p<b.length&&b[p]!==0x66){
  const o=b[p],n=vgmLength(b,p);if(!n)break
  if(o===0x61)t+=v.getUint16(p+1,true);else if(o===0x62)t+=735;else if(o===0x63)t+=882;else if(o>=0x70&&o<0x80)t+=o-0x6f
  else if(o===0x50){
   const d=b[p+1];if(d&128)l=d>>4&7;const c=l>>1
   if(l&1){const x=d&15;if(x+2<vol[c]){if(c===3){noise++;drum.push(t)}else if(per[c])on.push({t,end:t+2000,k:key(111861/per[c]),w:.5*(1-x/15),c:6+c})}vol[c]=x}
   else if(c<3)per[c]=d&128?per[c]&0x3f0|d&15:per[c]&15|(d&63)<<4
  }
  p+=n
 }
 return {on:on.filter(x=>x.w>0).sort((a,b)=>a.t-b.t),noise,hits:drum,time:t,looped:v.getUint32(28,true)>0,loop:v.getUint32(28,true)?t-v.getUint32(32,true):songStart(on)}
}
// Where a bar surely starts: the loop point, else the first note.
const songStart=on=>on.reduce((m,o)=>Math.min(m,o.t),Infinity)
function songBeat(on){
 // Notes started together count once, with the weight of the group.
 const at=[];for(const n of on){const q=at.at(-1);if(q&&n.t-q.t<900){q.w+=n.w;q.low=Math.min(q.low,n.k)}else at.push({t:n.t,w:n.w,low:n.k})}
 if(at.length<16)return null
 const F=735,sum=at.reduce((s,x)=>s+Math.sqrt(x.w),0),wave=s=>{let a=0,b=0;for(const x of at){const p=2*Math.PI*x.t/s,w=Math.sqrt(x.w);a+=w*Math.cos(p);b+=w*Math.sin(p)}return [Math.hypot(a,b)/sum,Math.atan2(b,a)/(2*Math.PI)*s]}
 // The smallest step: the longest spacing that nearly all notes respect.
 const span=at.at(-1).t-at[0].t,list=[];for(let s=4*F;s<=26*F;s*=1+Math.min(.004,s/span/6))list.push([wave(s)[0],s])
 const best=Math.max(...list.map(x=>x[0]));if(best<.5)return null
 let [score,step]=list.filter(x=>x[0]>=best*.9).sort((a,b)=>b[1]-a[1])[0]
 for(let d=step*.004;d>.02;d/=2)for(const s of [step-d,step+d]){const x=wave(s)[0];if(x>score){score=x;step=s}}
 return {at,step,score,phase:wave(step)[1],wave}
}
// How well a song fits "kick here, snare one beat later". The weights come from a softmax fit on
// 191 songs (32 games) whose real drums are known (YM2612 patches found by fm-drums.js, rhythm of YM2413,
// YM2608 and OPL), hidden from the program: tool/groove/train.py. On games left out of the fit it finds the
// right beat and side in 73% of the songs; rules written by hand did in 43%.
const GROOVE_W=[0.101,0.405,0.157,0.19,0.0757,-0.0553,0.526,-0.292,0.0227,0.254,0.146,0.126,0.493,0.19,-0.149,-0.532,-0.925,-0.574,0.251,0.155,1.1,1.55,0.51,0.525,1.62,-0.0681,0.376,1.01,-0.861]
function grooveFit(x,g){
 const {step,phase}=g,F=735,n=Math.floor((x.time-phase)/step)+3,N=n+70,arr=()=>new Float64Array(N),E=arr(),bass=arr(),turn=arr(),long=arr(),high=arr(),fresh=arr(),any=arr(),sets=Array.from({length:N},()=>new Set()),last={}
 const ks=x.on.map(o=>o.k).sort((a,b)=>a-b),deep=Math.min(55,ks[Math.floor(ks.length*.33)]);let old=0
 for(const o of x.on){
  const i=Math.round((o.t-phase)/step),k=Math.round(o.k);if(i<0||i>=n||Math.abs(o.t-phase-i*step)>step*.35)continue
  any[i]=1;E[i]+=o.w;sets[i].add(k);long[i]=Math.max(long[i],Math.min((o.end-o.t)/(step*8),1))
  if(o.k<=deep){bass[i]=Math.max(bass[i],o.w);if(k!==old)turn[i]=1;old=k}else high[i]+=o.w
  if(last[o.c]!==k)fresh[i]++;last[o.c]=k
 }
 for(let i=0;i<N;i++)fresh[i]=Math.min(3,fresh[i])
 const A=[E,bass,turn,long,high,fresh],mean=A.map(a=>{let s=0;for(let i=0;i<n;i++)s+=a[i];return s/n+1e-6}),memo={}
 // Share of the notes that come back L steps later.
 const again=L=>memo[L]??=(()=>{if(L>=n)return 0;let q=0,c=0;for(let i=0;i<n-L;i++){const a=sets[i],z=sets[i+L];if(!a.size&&!z.size)continue;c++;let h=0;for(const k of a)if(z.has(k))h++;q+=h/Math.max(a.size,z.size)}return q/Math.max(1,c)})()
 const home=x.loop>=0&&x.looped!==false?(x.loop-phase)/step:null,first=(Math.min(...x.on.map(o=>o.t))-phase)/step,hit=(z,p,P)=>{if(z===null)return 0;const d=((z-p)%P+P)%P;return +(Math.min(d,P-d)<.3)}
 // Songs whose phrases come back after 6, 12, 24 steps and not after 8, 16, 32 count in threes.
 const three=again(6)+2*again(12)+2*again(24)+again(48)>1.5*(again(8)+2*again(16)+2*again(32)+again(64))&&[3,6,12].some(m=>m*step/F>=15&&m*step/F<=60)
 let best=null
 for(const m of three?[3,6,12]:[1,2,3,4,6,8,12,16]){
  const B=m*step/F,P=2*m;if(B<15||B>60)continue
  const prof=A.map((a,j)=>Array.from({length:P},(_,p)=>{let s=0,c=0;for(let i=p;i<n;i+=P){s+=a[i];c++}return c?s/c/mean[j]:0})),l=Math.log2(B/30),t=+(m%3===0)
  for(let p=0;p<P;p++){
   const v=[];for(const q of prof)v.push(q[p],q[(p+m)%P])
   for(const q of prof.slice(0,3))v.push(m%2===0?(q[(p+m/2)%P]+q[(p+m+m/2)%P])/2:t?(q[(p+m/3)%P]+q[(p+2*m/3)%P]+q[(p+m+m/3)%P]+q[(p+m+2*m/3)%P])/4:0)
   v.push(l,l*l,t,t*(again(6)+2*again(12)+2*again(24)+again(48)),(1-t)*(again(8)+2*again(16)+2*again(32)+again(64)),again(P),again(2*P))
   v.push(hit(home,p,P),home===null?0:hit(home-m,p,P),hit(first,p,P),hit(first-m,p,P),+(m===1),+(m===2),+(m>=8))
   let s=0;v.forEach((y,j)=>s+=y*GROOVE_W[j])
   // A few hits of noise, one or none per bar, are a snare that the song does have.
   if(x.noise>=8&&x.noise<n/m*.75)s+=4*x.hits.filter(z=>hit((z-phase)/step,p+m,P)).length/x.noise
   if(!best||s>best.s)best={s,m,p}
  }
 }
 return best&&{...best,n,E,bass,turn,any,home}
}
function songGroove(b){
 const x=songOnsets(b);if(!x||x.on.length<24||x.time<44100*8)return null
 const g=songBeat(x.on);if(!g)return null
 const fit=grooveFit(x,g);if(!fit)return null
 const {step,score,phase}=g,{m,n,bass,turn,any,home}=fit,F=735,B=m*step/F,triple=m%3===0,beats=Math.floor((n-fit.p)/m)+1
 if(x.noise>beats*.75)return null // the noise generator plays drums already
 // Of the two kicks in a bar, the first is where the bass moves or the loop begins.
 let first=0,second=0;for(let q=0;q<beats;q+=2){const i=fit.p+q*m;if(q%4)second+=turn[i]||0;else first+=turn[i]||0}
 const loopSide=home===null?0:((Math.round((home-fit.p)/m)%4)+4)%4,k=home!==null&&loopSide%2===0?loopSide:second>first*1.15?2:0,L=4
 const hits=[],time=i=>Math.max(0,Math.round((phase+i*step)/F)*F+20),put=(i,kind,gain)=>{const t=time(i);if(t<x.time-1500)hits.push({time:t,kind,gain})}
 // Nothing plays in pauses: a beat needs notes around it.
 const busy=i=>{let c=0;for(let j=Math.max(0,Math.round(i-m*2));j<=i+m*2;j++)c+=any[j]||0;return c>=2},half=triple?m/3:m%2===0?m/2:0
 // Kicks between the beats go with the bass: after the first kick of the pair, or before the next one.
 const share=o=>{let s=0,c=0;for(let i=fit.p+o;i<n;i+=2*m){s+=bass[i]>0;c++}return s/Math.max(1,c)},off=triple?2*half:half,after=share(off),before=share(m+off),lead=B<23?after>=.45||after>=before:after>before+.15
 // Real drummers double the hi-hat only when the beat leaves room for it.
 const dense=half&&B>=26
 for(let q=-2;q<beats;q++){
  const i=fit.p+q*m;if(i<0||!busy(i))continue
  const r=((q-k)%L+L)%L,bar=Math.floor((q-k)/L),last=bar%8===7&&q>=L*4
  if(r%2===0)put(i,'kick',r?.9:1);else put(i,'snare',.85)
  if(bar%16===0&&r===0&&bar>0)put(i,'crash',.45)
  put(i,'hat',B<23?.28:.36)
  if(!half)continue
  if(dense)for(let j=i+half;j<i+m;j+=half)if(busy(j))put(j,'hat',.24)
  const e=i+off;if(bass[e]&&busy(e)&&(lead?r%2===0:r%2===1)&&!(last&&r===3))put(e,'kick',.75)
  if(last&&r===L-1){put(e,'snare',.6);if(triple)put(i+half,'snare',.5);else if(half%2===0&&B>=23)put(e+half/2,'snare',.7)}
 }
 songGroove.info={step:step/F,score,beat:B,bpm:3600/B,m,p:fit.p,triple,k,noise:x.noise,hits:hits.length,lead}
 return hits.length>=16?hits.sort((a,b)=>a.time-b.time):null
}

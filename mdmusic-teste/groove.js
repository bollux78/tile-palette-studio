// Drums for songs that never had any (many FM songs of computers with three voices).
// The notes tell the tempo, the bar and where the bass falls; the rhythm follows them.
// Input: a Mega Drive VGM made by ym.js. Times in VGM samples. Null when there is no steady beat.
function songOnsets(b){
 const info=fmdNotes(b);if(!info)return null
 const hz=x=>(x&2047)*2**(x>>11&7)*FMD_FS/2097152,key=f=>69+12*Math.log2(Math.max(8,f)/440),on=[]
 for(const n of info.notes){const v=Math.min(...n.patch.slice(4,8));on.push({t:n.time,end:n.end,k:key(hz(n.pitch.at(-1)[1]||n.pitch[0][1])),w:Math.max(.2,1-v/64),c:n.c})}
 const v=new DataView(b.buffer,b.byteOffset,b.length),vol=[15,15,15,15],per=[0,0,0,0];let p=52+v.getUint32(52,true),t=0,l=0,noise=0
 while(p<b.length&&b[p]!==0x66){
  const o=b[p],n=vgmLength(b,p);if(!n)break
  if(o===0x61)t+=v.getUint16(p+1,true);else if(o===0x62)t+=735;else if(o===0x63)t+=882;else if(o>=0x70&&o<0x80)t+=o-0x6f
  else if(o===0x50){
   const d=b[p+1];if(d&128)l=d>>4&7;const c=l>>1
   if(l&1){const x=d&15;if(x+2<vol[c]){if(c===3)noise++;else if(per[c])on.push({t,end:t+2000,k:key(111861/per[c]),w:.5*(1-x/15),c:6+c})}vol[c]=x}
   else if(c<3)per[c]=d&128?per[c]&0x3f0|d&15:per[c]&15|(d&63)<<4
  }
  p+=n
 }
 return {on:on.filter(x=>x.w>0).sort((a,b)=>a.t-b.t),noise,time:t,loop:v.getUint32(28,true)?t-v.getUint32(32,true):songStart(on)}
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
function songGroove(b,kit){
 const x=songOnsets(b);if(!x||x.on.length<24||x.time<44100*8)return null
 const g=songBeat(x.on);if(!g)return null
 const {step,score,phase}=g,end=x.on.at(-1).t,n=Math.floor((end-phase)/step)+2,F=735
 // Strength of every grid place: notes, bass, changes of the bass, long notes.
 const E=new Float32Array(n+64),bass=new Float32Array(n+64),turn=new Float32Array(n+64),sets=Array.from({length:n+64},()=>new Set()),any=new Uint8Array(n+64),ks=x.on.map(o=>o.k).sort((a,b)=>a-b),deep=Math.min(55,ks[Math.floor(ks.length*.33)])
 let old=0;for(const o of x.on){const i=Math.round((o.t-phase)/step);if(i<0||Math.abs(o.t-phase-i*step)>step*.35)continue;any[i]=1;sets[i].add(Math.round(o.k));E[i]+=o.w*(o.end-o.t>step*3?1.5:1);if(o.k<=deep){bass[i]=Math.max(bass[i],o.w);if(Math.round(o.k)!==old)turn[i]=1;old=Math.round(o.k)}}
 // Beat: a multiple of the step near 0.5 s that carries more than its neighbours.
 const mean=(A,m,k)=>{let s=0,c=0;for(let i=k;i<n;i+=m){s+=A[i];c++}return s/Math.max(1,c)},all=mean(E,1,0)||1
 // Do phrases come back after 8, 16, 32 steps or after 6, 12, 24? Triplets or not.
 const again=L=>{let s=0,c=0;for(let i=0;i+L<n;i++){const a=sets[i],z=sets[i+L];if(!a.size&&!z.size)continue;c++;let q=0;for(const k of a)if(z.has(k))q++;s+=q/Math.max(a.size,z.size)}return s/Math.max(1,c)}
 const two=again(8)+2*again(16)+2*again(32)+again(64),three=again(6)+2*again(12)+2*again(24)+again(48),triple=three>two
 const home=Math.round((x.loop-phase)/step)
 let top=null
 for(const m of triple?[3,6,12]:[1,2,4,8,16]){const B=m*step/F;if(B<19||B>54)continue;for(let k=0;k<m;k++){const s=(mean(E,m,k)/all+.7*mean(bass,m,k)/(mean(bass,1,0)||1))*(1-.55*Math.abs(Math.log2(B/30)))*(((home-k)%m+m)%m?1:1.2);if(!top||s>top.s)top={m,k,s}}}
 if(!top)return null
 const m=top.m,beats=Math.floor((n-top.k)/m)+1,val=(A,q)=>{const i=top.k+q*m;return i>=0?A[i]||0:0}
 if(x.noise>beats*.75)return null // the noise generator plays drums already
 // Bar of four beats. The first one is where the bass moves.
 let bar=null;const L=4
 for(let k=0;k<L;k++){
  let s=0,c=0,o=0,d=0;for(let q=0;q<beats;q++){const y=val(turn,q)*1.4+val(bass,q)*.6+val(E,q)/all*.3,r=(q-k+L)%L;if(!r){s+=y;c++}else if(r===2){s+=y*.5;c+=.5}else{o+=y;d++}}
  const z=(s/Math.max(1,c))/(o/Math.max(1,d)+.05)*(((Math.round((home-top.k)/m)-k)%L+L)%L?1:1.25);if(!bar||z>bar.z)bar={k,z}
 }
 const {k}=bar,hits=[],time=i=>Math.max(0,Math.round((phase+i*step)/F)*F+20),put=(i,kind,gain)=>{const t=time(i);if(t<x.time-1500)hits.push({time:t,kind,gain})}
 // Nothing plays in pauses: a beat needs notes around it.
 const busy=i=>{let c=0;for(let j=Math.max(0,i-m*2);j<=i+m*2;j++)c+=any[j]||0;return c>=2},eighth=triple?m/3:m%2===0?m/2:0
 const pace=x.on.length/beats
 for(let q=-1;q<beats;q++){
  const i=top.k+q*m;if(i<0||!busy(i))continue
  const r=((q-k)%L+L)%L,nBar=Math.floor((q-k)/L),last=nBar%8===7&&q>=L*4
  if(r===0||r===2)put(i,'kick',r===0?1:.9);else put(i,'snare',.85)
  if(nBar%16===0&&r===0&&nBar>0)put(i,'crash',.45)
  if(eighth){
   put(i,'hat',.38);const e=i+(triple?2:1)*eighth;for(let j=i+eighth;j<i+m;j+=eighth)if(busy(j))put(j,'hat',.26)
   // The bass between two beats takes a kick with it, before the first and third beats.
   if(bass[e]&&(r===1||r===2)&&!(last&&r===3))put(e,'kick',.75)
   if(last&&r===L-1){put(e,'snare',.6);if(triple)put(i+eighth,'snare',.5);else if(eighth%2===0)put(e+eighth/2,'snare',.7)}
  }else put(i,'hat',.34)
 }
 songGroove.info={step:step/F,score,beat:m*step/F,bpm:60*60/(m*step/F),m,triple,k,z:bar.z,pace,noise:x.noise,hits:hits.length}
 return hits.length>=16?hits.sort((a,b)=>a.time-b.time):null
}

// Finds percussion played by YM2612 FM channels in a Mega Drive VGM.
// Every patch is judged by how it sounds: one note is synthesized from the registers and
// must decay fast and be either noisy/inharmonic or a falling sweep, at few fixed pitches.
const FMD_FS=7670454/144,FMD_KC=[0,0,0,0,0,0,0,1,2,3,3,3,3,3,3,3]
const FMD_DT=[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
 [0,0,0,0,1,1,1,1,1,1,1,1,2,2,2,2,2,3,3,3,4,4,4,5,5,6,6,7,8,8,8,8],
 [1,1,1,1,2,2,2,2,2,3,3,3,4,4,4,5,5,6,6,7,8,8,9,10,11,12,13,14,16,16,16,16],
 [2,2,2,2,2,3,3,3,4,4,4,5,5,6,6,7,8,8,9,10,11,12,13,14,16,17,19,20,22,22,22,22]]
// regs: 28 operator bytes ($30..$9C, register order S1 S3 S2 S4) + $B0. pitches: raw $A4/$A0 per frame.
// ops: raw pitches per frame of operators 1-3 when the channel is in special mode (one each).
function fmdRender(p,pitches,hold,mask,seconds=.4,own=null){
 const n=Math.floor(FMD_FS*seconds),out=new Float32Array(n),alg=p[28]&7,fb=p[28]>>3&7,slot=[0,2,1,3]
 const ops=slot.map((r,i)=>({mul:p[r]&15,dt:p[r]>>4&7,tl:p[4+r]&127,ks:p[8+r]>>6,ar:p[8+r]&31,d1:p[12+r]&31,d2:p[16+r]&31,sl:(p[20+r]>>4===15?31:p[20+r]>>4)*32,rr:(p[20+r]&15)*2+1,lv:1023,st:0,ph:0,inc:0,on:mask>>i&1}))
 const step=(o,r,kc)=>{if(!r)return 0;const x=Math.min(63,2*r+(kc>>(3-o.ks)));return (4+(x&3))/8*2**((x>>2)-11)/3}
 let kc=0,f1=0,f2=0,frame=-1
 const op=(o,mod)=>{const a=o.lv+o.tl*8;return a>=1023||!o.on?0:Math.sin(2*Math.PI*(o.ph+mod))*2**(-a/64)}
 for(let i=0;i<n;i++){
  const f=Math.floor(i*60/FMD_FS)
  if(f!==frame){
   frame=f
   for(const [j,o] of ops.entries()){const from=own&&j<3?own[j]:pitches,raw=from[Math.min(f,from.length-1)],fn=raw&2047,bl=raw>>11&7;kc=o.kc=bl<<2|FMD_KC[fn>>7];const d=FMD_DT[o.dt&3][kc]*(o.dt&4?-1:1);o.inc=((fn<<bl>>1)+d)*(o.mul||.5)/1048576;if(f>=hold)o.st=3}
  }
  for(const o of ops){
   if(o.st===0){const s=step(o,o.ar,o.kc);o.lv-=(o.lv+1)*Math.min(1,s/16*(2*o.ar+(kc>>(3-o.ks))>=62?99:1));if(o.lv<=1){o.lv=0;o.st=1}}
   else if(o.st===1){o.lv+=step(o,o.d1,o.kc);if(o.lv>=o.sl)o.st=2}
   else o.lv+=step(o,o.st===3?o.rr:o.d2,o.kc)
   if(o.lv>1023)o.lv=1023
   o.ph=(o.ph+o.inc)%1
  }
  const M=4 // full scale operator = 4 cycles
  const a=op(ops[0],fb?(f1+f2)*M/2**(8-fb):0);f2=f1;f1=a
  const [,B,C,D]=ops;let y
  if(alg===0)y=op(D,M*op(C,M*op(B,M*a)))
  else if(alg===1)y=op(D,M*op(C,M*(a+op(B,0))))
  else if(alg===2)y=op(D,M*(a+op(C,M*op(B,0))))
  else if(alg===3)y=op(D,M*(op(B,M*a)+op(C,0)))
  else if(alg===4)y=op(B,M*a)+op(D,M*op(C,0))
  else if(alg===5)y=op(B,M*a)+op(C,M*a)+op(D,M*a)
  else if(alg===6)y=op(B,M*a)+op(C,0)+op(D,0)
  else y=a+op(B,0)+op(C,0)+op(D,0)
  out[i]=y
 }
 return out
}
function fmdFFT(re,im){
 const n=re.length
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let l=2;l<=n;l<<=1)for(let i=0;i<n;i+=l)for(let k=0;k<l/2;k++){
  const a=-2*Math.PI*k/l,c=Math.cos(a),s=Math.sin(a),p=i+k,q=p+l/2,x=re[q]*c-im[q]*s,y=re[q]*s+im[q]*c
  re[q]=re[p]-x;im[q]=im[p]-y;re[p]+=x;im[p]+=y
 }
}
function fmdFeatures(w){
 const q=Math.floor(FMD_FS/120),env=[]
 for(let i=0;i+q<=w.length;i+=q){let s=0;for(let j=0;j<q;j++)s+=w[i+j]**2;env.push(Math.sqrt(s/q))}
 const peak=Math.max(...env),at=env.indexOf(peak);if(!(peak>.002))return null
 let t=at;while(t<env.length&&env[t]>peak*.126)t++ // -18 dB
 const N=8192,re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++)re[i]=(w[i]||0)*(i<64?1:Math.cos(Math.PI/2*i/N)**2)
 fmdFFT(re,im)
 const hz=FMD_FS/N,P=[];let sum=0,cen=0,low=0,high=0
 for(let i=2;i<Math.floor(16000/hz);i++){const x=re[i]**2+im[i]**2;P.push(x);sum+=x;cen+=x*i*hz;if(i*hz<220)low+=x;if(i*hz>3500)high+=x}
 // Peakiness: share of the energy in the 24 strongest bins. Tones are close to 1, noise is low.
 const top=[...P].sort((a,b)=>b-a).slice(0,24).reduce((a,b)=>a+b,0)/sum
 let f0=0,best=0;for(let i=2;i<Math.floor(900/hz);i++)if(P[i-2]>best){best=P[i-2];f0=i*hz}
 return {f0,peak,attack:at/2,decay:(t-at)/2,open:t>=env.length,centre:cen/sum,low:low/sum,high:high/sum,tone:top}
}
// Notes of the six FM channels. Times in samples of the VGM.
function fmdNotes(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true)
 let p=u(8)>=0x150&&u(52)?52+u(52):64,time=0,pool=0,dac=0;const reg=[new Uint8Array(256),new Uint8Array(256)],hi=new Uint8Array(6),raw=new Uint16Array(6),three=new Uint16Array(3),on=new Array(6).fill(null),notes=[],dacTimes=[]
 let special=false,dacOn=false,bank=0,seek=0;const live=new Map(),hear=x=>{const k=Math.floor(time/22050),q=live.get(k);if(!q)live.set(k,[x,x]);else if(x<q[0])q[0]=x;else if(x>q[1])q[1]=x},pcm=[]
 const patch=c=>{const r=reg[c>2?1:0],x=new Uint8Array(29),k=c%3;for(let j=0;j<7;j++)for(let i=0;i<4;i++)x[j*4+i]=r[0x30+j*16+i*4+k];x[28]=r[0xb0+k]&63;return x}
 while(p<b.length){
  const at=p,op=b[p++]
  if(op===0x66)break
  else if(op===0x61){time+=v.getUint16(p,true);p+=2}
  else if(op===0x62)time+=735
  else if(op===0x63)time+=882
  else if(op>=0x70&&op<0x80)time+=op-0x6f
  else if(op>=0x80&&op<0x90){dac++;dacTimes.push(time);hear(pcm[seek]??128);seek++;time+=op&15}
  else if(op===0x67){const n=u(p+2)&0x7fffffff;if(b[p+1]===0)for(let i=0;i<n&&bank<8e6;i++)pcm[bank++]=b[p+6+i];p+=6+n}
  else if(op===0x52||op===0x53){
   const q=op-0x52,r=b[p],d=b[p+1];p+=2;reg[q][r]=d
   if(!q&&r===0x2a){dac++;dacTimes.push(time);hear(d)}
   if(!q&&r===0x2b)dacOn=!!(d&128)
   if(!q&&r===0x27)special=!!(d&0xc0)
   if(!q&&r===0x28){
    const c=(d&3)+(d&4?3:0);if((d&3)===3)continue
    if(d>>4){if(!on[c]){const n={c,time,at,patch:patch(c),mask:d>>4,pitch:[[time,raw[c]]],end:Infinity,special:c===2&&special,ops:c===2&&special?[0,1,2].map(j=>[[time,three[j]]]):null,muted:c===5&&dacOn};on[c]=n;notes.push(n)}}
    else if(on[c]){on[c].end=time;on[c].off=at;on[c]=null}
   }
   if(r>=0xa0&&r<0xa3){const c=q*3+(r&3);raw[c]=(reg[q][r+4]&63)<<8|d;const n=on[c]??notes.findLast?.(x=>x.c===c);if(n&&time-n.time<8000)n.pitch.push([time,raw[c]])}
   // Special mode: $A9, $AA and $A8 are operators 1, 2 and 3; $A2 stays with the fourth.
   if(!q&&r>=0xa8&&r<0xab){const j=[2,0,1][r-0xa8];three[j]=(reg[0][r+4]&63)<<8|d;const n=on[2]??notes.findLast?.(x=>x.c===2);if(n?.ops&&time-n.time<8000)n.ops[j].push([time,three[j]])}
   // TL written right after the key still belongs to the note.
  }else if(op===0x50||op===0x4f)p++
  else if(op>=0x90&&op<=0x95){if(op===0x93||op===0x95){dac+=100;dacTimes.push(time);hear(0);hear(255)}p+=op===0x90||op===0x91||op===0x95?4:op===0x92?5:op===0x93?10:1}
  else if(op===0xe0){seek=u(p);p+=4}
  else if(op>=0x30&&op<0x40)p++
  else if(op>=0x40&&op<0x4f)p+=2
  else if(op>=0x51&&op<0x60||op>=0xa0&&op<0xc0)p+=2
  else if(op>=0xc0&&op<0xe0)p+=3
  else if(op>=0xe1)p+=4
  else return null
 }
 for(const n of notes)if(n.end===Infinity)n.end=time
 // Share of the song (in half seconds) in which samples really sound: silence sent to the DAC does not count.
 const played=[...live.values()].filter(([a,z])=>z-a>12).length/Math.max(1,time/22050)
 return {notes,dac,dacTimes,time,played}
}
// Groups notes by patch, decides which patches are drums and which drum they are.
// Long cymbals become 'crash': the Fluid ones last 0.18 s, so fm-enhance.js adds the FM tail.
function fmdDetect(info){
 const groups=new Map(),hz=x=>(x&2047)*2**(x>>11&7)*FMD_FS/2097152
 for(const n of info.notes){
  if(n.special&&n.mask!==15||n.muted||n.pitch[0][1]===0&&n.pitch.length<2)continue
  const follow=list=>{const t=[];let j=0;for(let i=0;i<10;i++){while(j+1<list.length&&list[j+1][0]<=n.time+i*735+367)j++;t.push(list[j][1])}return t}
  n.trace=follow(n.pitch);n.free=n.ops?n.ops.map(follow):null
  // The same patch with its operators tuned apart in another way is another sound.
  const apart=n.free?n.free.map(t=>Math.round(Math.log2(Math.max(1,hz(t[1]))/Math.max(1,hz(n.trace[1])))*4)).join():''
  const key=[...n.patch].filter((x,i)=>i<4||i>7).join()+':'+n.mask+':'+apart
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n)
 }
 // Drivers often release a drum after one frame and let it ring while the pitch falls:
 // follow the pitch until the next note of the channel, not only while the key is down.
 const next=new Array(6).fill(Infinity)
 for(const n of [...info.notes].reverse()){n.room=Math.max(1,Math.min(24,Math.round((next[n.c]-n.time)/735)));next[n.c]=n.time}
 const long=n=>{const t=[];let j=0;for(let i=0;i<n.room;i++){while(j+1<n.pitch.length&&n.pitch[j+1][0]<=n.time+i*735+367)j++;t.push(n.pitch[j][1])}return t}
 const slide=n=>{const h=long(n).map(hz);let k=1;while(k<h.length&&h[k]<=h[k-1]*1.003)k++;return h[0]/h[k-1]}
 const out=[]
 for(const a of groups.values()){
  // Judge the most common starting pitch.
  const count=new Map();for(const n of a){const k=Math.round(Math.log2(Math.max(1,hz(n.trace[0])))*12);count.set(k,(count.get(k)||0)+1)}
  const rank=[...count].sort((x,y)=>y[1]-x[1]),fixed=rank.slice(0,3).reduce((s,x)=>s+x[1],0)/a.length,first=rank[0][1]/a.length
  const same=a.filter(n=>Math.round(Math.log2(Math.max(1,hz(n.trace[0])))*12)===rank[0][0]),e=same[same.length>>1]
  const hold=Math.max(1,(e.end-e.time)/735),wave=fmdRender(e.patch,e.trace,hold,e.mask,.4,e.free),f=fmdFeatures(wave);if(!f)continue
  const fall=hz(e.trace[0])/hz(Math.min(...e.trace.slice(0,Math.max(2,Math.min(8,Math.ceil(hold))))))
  const g={notes:a,...f,fall,fixed,first,hz:hz(e.trace[0]),hold,ch:[...new Set(a.map(n=>n.c))],kind:'',e}
  // Share of the notes that slide down by themselves.
  const free=a.filter(n=>n.room>=8),pick=free.length>=4?free:a,some=pick.filter((n,i)=>i%Math.ceil(pick.length/60)===0).map(slide).sort((x,y)=>x-y)
  g.slides=some.filter(x=>x>=1.12).length/some.length;g.glide=some[some.length>>1]
  if(a.length<4){out.push(g);continue}
  const fast=!f.open&&f.decay<=14&&f.attack<=3,noisy=f.tone<.3||f.tone<.45&&f.high>.25
  if(fast){
   if(f.tone<.15&&(fixed>.6||f.decay<=7)||noisy&&fixed>.8)g.kind='noise'
   else if(fall>=1.35&&fixed>.8&&f.centre<1500)g.kind='body'
   else if(f.low>.6&&fixed>.85&&first>.6&&g.hz<70&&g.hz>20&&f.decay<=9)g.kind='kick'
   // One pitch for the whole song, dull or slightly falling: a drum channel.
   else if(info.dac<1000&&first>.95&&a.length>=12&&f.peak>.05&&(f.tone<.55||fall>=1.15&&f.tone<.85))g.kind='body'
  }
  if(g.kind==='noise'&&f.low>.4)g.kind='body'
  out.push(g)
 }
 // With drums around, a dark short sound that never changes pitch is the kick.
 if(out.some(g=>g.kind))for(const g of out)if(!g.kind&&g.notes.length>=8&&g.first>.97&&!g.open&&g.attack<=3&&g.decay<=17&&g.low>.75&&g.centre<1200&&g.hz>90)g.kind='kick'
 // Long noisy cymbals, and the few other short notes of a channel that is mostly drums.
 for(let c=0;c<6;c++){
  const all=info.notes.filter(n=>n.c===c&&!n.muted).length,share=()=>out.filter(g=>g.kind).reduce((s,g)=>s+g.notes.filter(n=>n.c===c).length,0)/all
  if(!all||share()<.5)continue
  for(const g of out)if(!g.kind&&g.ch.includes(c)&&g.tone<.3&&(g.open||g.decay>14)&&g.first>.9&&g.attack<=3&&g.notes.filter(n=>n.c===c).length>g.notes.length*.8)g.kind='crash'
  for(const g of out)if(!g.kind&&!g.open&&g.decay<16&&g.attack<=3&&(share()>.85&&g.ch.length===1&&g.ch[0]===c||share()>.6&&g.fixed>.9&&g.notes.length>=4&&g.notes.filter(n=>n.c===c).length>g.notes.length*.6))g.kind=g.tone<.4?'noise':'tom'
 }
 // A drum channel: different sounds take turns, each with its own pitch or its own slide.
 // Melodies and basses change pitch; a single repeated sound is not enough.
 for(let c=0;c<6;c++){
  const all=info.notes.filter(n=>n.c===c&&!n.muted),mine=out.map(g=>[g,g.notes.filter(n=>n.c===c).length]).filter(([g,n])=>n>=4&&n>g.notes.length*.6)
  const fit=([g])=>g.kind||g.attack<=5&&(g.first>.9||g.fixed>.65&&g.slides>.8)
  let set=mine.filter(fit),n=set.reduce((s,x)=>s+x[1],0)
  // Shared with a melody: only sounds that hardly ever change pitch and slide or are noisy.
  if(n<all.length*.75){set=mine.filter(([g,n])=>n>=12&&(g.kind||g.attack<=3&&g.fixed>.9&&(g.first>.65&&g.slides>.8||g.first>.9&&g.slides>.4&&g.tone<.7)));n=set.reduce((s,x)=>s+x[1],0)}
  if(all.length<12||n<20||set.length<2)continue
  const noise=set.some(([g])=>g.tone<.6&&g.centre>1500),slid=set.filter(([g])=>g.slides>.8||g.first>.9&&g.slides>.4).length
  // Nothing but sounds of one pitch each, and one of them dives: also a drum channel.
  const only=n>=all.length*.95&&set.every(([g])=>g.first>.9&&g.attack<=2)&&slid>0
  if(!noise&&slid<2&&!only)continue
  const open=set.map(x=>x[0]).filter(g=>!g.kind||g.kind==='tom'||g.kind==='body'||g.kind==='kick'||g.kind==='snare'&&g.tone>.3)
  const toms=open.filter(g=>g.first<.62&&g.tone>.6),rest=open.filter(g=>!toms.includes(g)).sort((a,b)=>a.centre-b.centre)
  // Next to a real kick, a low sound that moves between pitches is a floor tom or surdo.
  if(rest.some(g=>g.first>.95&&g.low>.7&&g.centre<1300))for(const g of rest.filter(g=>g.first<.8&&g.tone>.6&&g.slides>.7)){toms.push(g);rest.splice(rest.indexOf(g),1)}
  for(const g of toms)g.kind='tom'
  const many=rest.filter(g=>g.notes.length>=8),top=many.at(-1),snares=set.filter(([g])=>!open.includes(g)&&(g.kind==='snare'||g.kind==='noise'&&!(g.centre>6000&&g.decay<=5.5||g.centre>7500))).reduce((n,x)=>n+x[1],0)
  for(const g of rest)g.kind=g.centre>5000?(g.decay>8?'open':'hat'):g.centre>1600||g.tone<.5?'snare':'kick'
  // Two sounds of the same family: the brighter one is the snare.
  if(many.length>1&&many.every(g=>g.kind==='kick')&&snares<top.notes.length*.5&&(top.centre>many[0].centre*1.3||top.hz>many[0].hz*1.4))for(const g of rest)if(g.centre>=top.centre)g.kind='snare'
  // Kick plus one higher drum and nothing else: that one plays the snare part.
  if(many.length===1&&many[0].kind==='kick'&&toms.length===1&&!snares&&toms[0].notes.length>=many[0].notes.length*.3)toms[0].kind='snare'
  if(many.length>1&&many.every(g=>g.kind==='snare')&&many[0].centre<many.at(-1).centre*.75)many[0].kind='kick'
 }
 // A channel that belongs to sounds of fixed pitch is percussion, whatever its rhythm: war drums
 // with accents, timpani on two or three pitches, a hi-hat that rings. Melodies and pedal notes
 // either move or sing (tone close to 1, long).
 for(let c=0;c<6;c++){
  const all=info.notes.filter(n=>n.c===c&&!n.muted);if(all.length<24)continue
  const mine=out.map(g=>[g,g.notes.filter(n=>n.c===c).length]).filter(([g,n])=>n>g.notes.length*.8)
  const still=g=>g.first>.95||g.fixed>.97&&g.slides>.8,solid=mine.filter(([g])=>still(g)&&g.attack<=3&&!g.open&&g.decay<=15&&(g.tone<.8||g.slides>.8)),near=mine.filter(([g])=>g.kind||still(g)&&g.attack<=6&&(g.centre>5000||g.slides>.8||g.decay<=15))
  const n=[...new Set([...solid,...near])].reduce((s,x)=>s+x[1],0)
  if(!solid.length||solid.reduce((s,x)=>s+x[1],0)<all.length*.25||n<all.length*.93)continue
  const has=out.some(g=>['snare','noise','body'].includes(g.kind)&&g.notes.length>=8) // one snare is enough
  for(const [g] of new Set([...solid,...near]))if(!g.kind)g.kind=has&&g.centre<=5000&&!(g.low>.6&&g.centre<1400)?(g.low>.3||g.centre<2500?'tom':'hat'):g.centre>5000?(g.decay>8&&g.notes.length<all.length*.2?'open':'hat'):g.first<=.95||g.low>.6&&g.hz>=110?'tom':g.low>.6&&g.centre<1400?'kick':'snare'
 }
 // One low sound that always starts on the same pitch and dives: a kick on its own.
 for(const g of out)if(!g.kind&&g.notes.length>=16&&g.first>.9&&g.fixed>.95&&g.slides>.9&&g.glide>1.5&&g.low>.6)g.kind='kick'
 // A channel that only rolls one noisy drum on one pitch: marches.
 for(const g of out)if(!g.kind&&g.notes.length>=16&&g.first>.85&&g.fixed>.95&&g.tone<.6&&g.centre>1500&&!g.open&&g.decay<=14&&g.attack<=3&&g.ch.length===1&&g.notes.length>info.notes.filter(n=>n.c===g.ch[0]).length*.9)g.kind='snare'
 // The whole kit made of one sound at two or three pitches, always diving (Thunder Force III):
 // the high one plays the snare, the others the kick.
 if(info.dac<1000)for(const g of [...out]){
  if(g.kind||g.notes.length<24||g.slides<=.9||g.glide<1.15||g.fixed<=.9||g.attack>2||g.low<=.6)continue
  const f=n=>hz(n.trace[0]),many=new Map();for(const n of g.notes){const k=Math.round(f(n));many.set(k,(many.get(k)||0)+1)}
  const main=[...many].filter(([,n])=>n>=g.notes.length*.1).map(x=>x[0]).sort((a,b)=>a-b),top=main.at(-1)
  if(main.length<2||top<main[0]*1.4)continue
  const high=g.notes.filter(n=>f(n)>top/1.6),deep=g.notes.filter(n=>f(n)<=top/1.6)
  if(high.length<4||deep.length<4)continue
  out.splice(out.indexOf(g),1,{...g,notes:deep,kind:'kick',e:deep[deep.length>>1]},{...g,notes:high,kind:'snare',e:high[high.length>>1]})
 }
 // The few sounds left over in a channel that is drums from beginning to end.
 for(let c=0;c<6;c++){
  const all=info.notes.filter(n=>n.c===c&&!n.muted).length,on=(g)=>g.notes.filter(n=>n.c===c).length
  const part=out.filter(g=>g.kind).reduce((s,g)=>s+on(g),0)/all;if(all<24||part<.88)continue
  for(const g of out)if(!g.kind&&on(g)===g.notes.length&&(part>=.95||g.fixed>.95&&!g.open&&g.decay<=15&&g.attack<=3))g.kind=g.centre>5000?(g.decay>8?'open':'hat'):g.centre>1600||g.tone<.5?'snare':'tom'
 }
 // Chips with three voices squeeze the snare into the bass line: a dry, brighter sound, one hit at
 // a time between bass notes, at an even pace, and on the pitch that the bass has just played
 // (the driver changes the sound and lets the melody of the bass go on). Only without other drums.
 if(info.dac<100&&!out.some(g=>g.kind))for(let c=0;c<6;c++){
  const line=info.notes.filter(n=>n.c===c&&!n.muted);if(line.length<48)continue
  const host=[...out].sort((a,b)=>b.notes.filter(n=>n.c===c).length-a.notes.filter(n=>n.c===c).length)[0]
  const at=new Map(line.map((n,i)=>[n,i])),cls=n=>12*Math.log2(Math.max(1,hz(n.trace?.[0]??n.pitch[0][1]))),near=(a,b)=>{const d=((cls(a)-cls(b))%12+12)%12;return Math.min(d,12-d)<.6}
  for(const g of out){
   if(g===host||g.notes.length<16||g.ch.length>1||g.ch[0]!==c||g.open||g.decay>16||g.attack>3||g.centre<host.centre*2)continue
   const own=new Set(g.notes),gaps=[];let alone=0,glued=0
   for(const [j,n] of g.notes.entries()){
    const i=at.get(n),p=line[i-1],q=line[i+1];if(!own.has(p)&&!own.has(q))alone++;if(p&&near(n,p)||q&&near(n,q))glued++
    if(j)gaps.push((n.time-g.notes[j-1].time)/735)
   }
   const mid=[...gaps].sort((a,b)=>a-b)[gaps.length>>1],even=gaps.filter(x=>Math.abs(x-mid)<mid*.08).length/gaps.length
   if(alone>=g.notes.length*.9&&glued>=g.notes.length*.85&&even>=.65&&mid>=30&&mid<=90)g.kind='snare'
  }
 }
 const body=out.filter(g=>g.kind==='body').sort((a,b)=>a.centre-b.centre)
 // Kicks are low and dark; snares keep energy in the middle. Two dull sounds and no kick:
 // the darker one plays that part.
 for(const g of body)g.kind=g.centre>5000?(g.decay>8?'open':'hat'):g.low>.7&&g.centre<1400||g.hz<70&&g.low>.6?'kick':'snare'
 if(body.length>1&&!out.some(g=>g.kind==='kick')&&body[0].centre<body.at(-1).centre*.85)body[0].kind='kick'
 // Far above the kick and on a clear pitch: a conga or a tom, not a second kick.
 const low=out.filter(g=>g.kind==='kick'&&g.notes.length>=16).sort((a,b)=>a.hz-b.hz)[0]
 if(low)for(const g of out)if(g.kind==='kick'&&g.tone>.6&&g.hz>=200&&g.hz>low.hz*3&&g.centre>low.centre*2)g.kind='tom'
 const noise=out.filter(g=>g.kind==='noise')
 for(const g of noise)g.kind=g.centre>6000&&g.decay<=5.5||g.centre>7500?(g.decay>8?'open':'hat'):'snare'
 // A song needs a backbeat: with several bright sounds and no snare, the longest and lowest is one.
 if(noise.length>1&&!noise.some(g=>g.kind==='snare')){const s=[...noise].sort((a,b)=>b.decay*8000/b.centre-a.decay*8000/a.centre)[0];s.kind='snare'}
 // Shakers, congas and pulses tuned like a bass repeat one sound without a break, five to thirty times
 // a second. That is not what a kick, a snare or a tom does: with no kit around, the song keeps them.
 const pulse=g=>{
  if(!['kick','snare','tom'].includes(g.kind)||g.notes.length<40||g.tone<.45)return false
  const t=g.notes.map(n=>n.time/735).sort((a,b)=>a-b),d=t.slice(1).map((x,i)=>x-t[i]),m=[...d].sort((a,b)=>a-b)[d.length>>1]
  return m<=11&&d.filter(x=>Math.abs(x-m)<=1.2).length>=d.length*(g.kind==='kick'?.9:.5)
 }
 const beats=out.filter(pulse),rest=out.filter(g=>!beats.includes(g))
 if(beats.length&&!rest.some(g=>['kick','snare'].includes(g.kind)&&g.notes.length>=8))for(const g of out)g.kind=''
 // Extra pieces of the kit: a second, brighter snare, a very short one (side stick) and a long
 // cymbal that keeps time (ride). piece() is what the enhanced version plays.
 const snares=out.filter(g=>g.kind==='snare'&&g.notes.length>=8).sort((a,b)=>b.notes.length-a.notes.length),main=snares[0]
 for(const g of snares.slice(1))g.piece=g.decay<=2.5&&g.centre>1200?'stick':g.centre>main.centre*1.4?'snare2':'snare'
 for(const g of out)if(g.kind==='open'&&g.decay>=14&&g.notes.length>=24)g.piece='ride'
 // Two channels can play the same hit: drop the channel whose hits are all covered by others.
 const beat=g=>['kick','snare','tom'].includes(g.kind)
 for(const g of out.filter(beat).sort((a,b)=>b.notes.length-a.notes.length)){
  const other=new Set(out.filter(x=>beat(x)&&x!==g&&!x.layer&&!x.ch.some(c=>g.ch.includes(c))).flatMap(x=>x.notes.map(n=>Math.round(n.time/735))))
  if(g.notes.filter(n=>{const t=Math.round(n.time/735);return [-2,-1,0,1,2].some(d=>other.has(t+d))}).length>g.notes.length*.85)g.layer=true
 }
 return out
}

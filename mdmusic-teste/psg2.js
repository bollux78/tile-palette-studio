// Two Sega PSGs (Sega System E and similar boards) -> native XGC for one Mega Drive.
// The chip that plays the noise keeps the real PSG. The tones of the other one go to the YM2612.
// level 0: square waves; 1: the synth and bass of sn7-enhance.js, with echo on whatever voice
// of the FM or PSG is free; 2: the same with Fluid drums.
const SQUARE_VOICE={db:-10.2,ratio:1}
function segaPSG2(b,level=0,kit=null){
 if(b.length<64||b[0]!==86||b[1]!==103||b[2]!==109||b[3]!==32)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),version=u(8),clock=u(12)&0x3fffffff
 if(!(u(12)>>>30&1)||version<0x110||u(16)||u(44)||u(48))return null
 const bad=s=>{throw Error('PSG duplo · '+s)}
 if(clock<3500000||clock>3600000)bad('clock não compatível com Sega')
 let p=version>=0x150&&u(52)?52+u(52):64
 const end=u(4)?Math.min(b.length,4+u(4)):b.length,loopAt=u(28)?28+u(28):-1
 let time=0,loop=-1,done=false
 const raw=[[],[]],tick=()=>3+Math.round(time/735)
 while(p<end){
  if(p===loopAt)loop=tick()
  const op=b[p++]
  if(op===0x66){done=true;break}
  if(op===0x50||op===0x30)(raw[op===0x30?1:0][tick()]??=[]).push(b[p++])
  else if(op===0x61){time+=v.getUint16(p,true);p+=2}
  else if(op===0x62)time+=735
  else if(op===0x63)time+=882
  else if(op>=0x70&&op<=0x7f)time+=op-0x6f
  else if(op===0x4f||op===0x3f)p++
  else bad('comando 0x'+op.toString(16)+' não suportado')
  if(time>44100*1200)bad('faixa muito longa')
 }
 if(!done||!time)bad('VGM incompleto')
 const last=tick(),n=last+1,first=3
 // State of both chips at every frame. hit: a note got louder, i.e. a new attack.
 const chips=raw.map(w=>{
  const tone=[0,1,2].map(()=>({vol:new Uint8Array(n).fill(15),per:new Uint16Array(n),hit:new Uint8Array(n)})),noise=new Uint8Array(n).fill(15),cur=[[15,0],[15,0],[15,0],[15,0]];let l=0
  for(let t=0;t<n;t++){
   for(const d of w[t]||[]){
    if(d&128)l=d>>4&7
    const c=l>>1
    if(l&1){if(c<3&&(d&15)+2<cur[c][0])tone[c].hit[t]=1;cur[c][0]=d&15}
    else if(c<3)cur[c][1]=d&128?(cur[c][1]&0x3f0)|(d&15):(cur[c][1]&15)|(d&63)<<4
   }
   tone.forEach((q,c)=>{q.vol[t]=cur[c][0];q.per[t]=cur[c][1]});noise[t]=cur[3][0]
  }
  return {raw:w,tone,loud:noise.reduce((s,x)=>s+(x<15),0)}
 })
 const playing=(q,t)=>t>=0&&q.vol[t]<15&&q.per[t]>4,active=q=>q.vol.reduce((s,x,t)=>s+playing(q,t),0)
 const main=chips[1].loud>chips[0].loud?1:0,own=chips[main],other=chips[1-main],frames=[],at=t=>frames[t]??=[]
 // 1. PSG: everything of the main chip, or only its third tone and the noise.
 for(let t=0,l=0;t<n;t++)for(const d of own.raw[t]||[]){if(d&128)l=d>>4&7;if(!level||l>=4)at(t).push([l&1?24:16,d])}
 let pcm
 if(level){
  if(level===2){
   const r=enhanceSN7(frames,first,last,loop,clock,kit)
   if(!r)return null
   pcm=r.pcm
  }else at(first).push([24,0x9f],[24,0xbf])
 }
 // 2. FM voices.
 const code=c=>c>2?c+1:c,port=c=>c>2?48:32,bytes=k=>k.p.match(/../g).map(x=>parseInt(x,16))
 // Square wave: four sines of an additive patch (algorithm 7), odd harmonics 1, 3, 5 and 7.
 const square=()=>{const o=[1,3,5,7].map((m,i)=>[m,[0,13,19,23][i],0x1f,0,0,0x0f]);return [7,...o.flat()]}
 const carriers=q=>[[3],[3],[3],[3],[2,3],[1,2,3],[1,2,3],[0,1,2,3]][q[0]&7]
 function patch(t,ch,q){
  for(let i=0;i<4;i++)for(let j=0;j<6;j++)at(t).push([port(ch),0x30+j*16+i*4+ch%3,q[1+i*6+j]])
  at(t).push([port(ch),0xb0+ch%3,q[0]],[port(ch),0xb4+ch%3,0xc0])
 }
 function pitch(t,ch,hz){
  let f=hz*2097152/(7670454/144),bl=0;while(f>1290&&bl<7){f/=2;bl++}
  f=Math.min(2047,Math.round(f));at(t).push([port(ch),0xa4+ch%3,bl<<3|f>>8],[port(ch),0xa0+ch%3,f&255])
 }
 const setup=level===2?null:at(2)
 if(setup)setup.unshift([32,0x22,0],[32,0x27,0],[32,0x2b,0])
 function voice(q,ch,k,delay,db){
  const x=k===SQUARE_VOICE?square():bytes(k);patch(2,ch,x);let on=false,vol=-1,per=-1
  for(let t=first;t<n;t++){
   const s=t-delay,act=playing(q,s),force=t===loop
   if(!act){if(on||force)at(t).push([64,code(ch)]);on=false;continue}
   // A square wave has no attack of its own: the volume writes shape it.
   const start=!on||q.hit[s]&&k!==SQUARE_VOICE
   if(start&&on)at(t).push([64,code(ch)])
   if(start||force||q.per[s]!==per){per=q.per[s];pitch(t,ch,clock/32/per*k.ratio)}
   if(start||force||q.vol[s]!==vol){vol=q.vol[s];for(const i of carriers(x))at(t).push([port(ch),0x40+i*4+ch%3,Math.min(127,Math.round(x[2+i*6]+(vol*2-k.db-db)/.75))])}
   if(start||force)at(t).push([64,0xf0|code(ch)])
   on=true
  }
 }
 if(!level)other.tone.forEach((q,c)=>active(q)&&voice(q,c,SQUARE_VOICE,0,0))
 else{
  const mid=q=>{const a=[...q.per].filter((x,t)=>playing(q,t)).sort((x,y)=>x-y);return a[a.length>>1]}
  const list=[...other.tone,own.tone[0],own.tone[1]].map(q=>({q,n:active(q)})).filter(x=>x.n).map(x=>({...x,k:mid(x.q)>400?SN7_VOICES[1]:SN7_VOICES[0]}))
  const free=[0,1,2,3,4,...level===1?[5]:[]]
  for(const x of list)voice(x.q,free.shift(),x.k,0,0)
  // Echo for the busiest voices: spare FM channels first, then the two idle PSG tones.
  const busy=[...list].sort((a,b)=>b.n-a.n),psg=[0,1]
  for(const x of busy){
   if(free.length){voice(x.q,free.shift(),x.k,SN7_ECHO.frames,SN7_ECHO.db);continue}
   if(!psg.length)break
   const c=psg.shift();let sv=-1,sp=-1
   for(let t=first;t<n;t++){
    const s=t-SN7_ECHO.frames,y=playing(x.q,s)?Math.min(15,x.q.vol[s]+6):15,force=t===loop
    if(y<15&&(x.q.per[s]!==sp||force)){sp=x.q.per[s];at(t).push([16,0x80|c<<5|sp&15],[16,sp>>4&63])}
    if(y!==sv||force){sv=y;at(t).push([24,0x90|c<<5|y])}
   }
  }
 }
 segaPSG2.info={main,own:own.tone.map(active),other:other.tone.map(active),noise:chips.map(c=>c.loud)}
 return buildXGC(frames,last,loop,pcm)
}

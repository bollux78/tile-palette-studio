// MSX songs with the YM2413 (MSX-MUSIC, FM-PAC) and the PSG of the computer at once: the AY-3-8910 becomes the SN76489 of the Sega consoles
// inside the VGM, and from there on it is a song of the Master System with its FM Unit. The YM2413 is not touched. MDMusic, GPL-3.0-or-later.
// Both PSGs have three squares and a noise and, at the clock of the MSX, divide it alike: the notes keep their exact pitch.
const MSX_PSG=-1.3 // dB added to the PSG
// dB below the top of each volume of the AY-3-8910, as measured by the emulator writers; the YM2149 goes down 3 dB at a time.
const AY_DB=[99,37.3,33.8,30.7,27.5,24.2,21.4,17.3,15.4,11.5,9.1,6.9,4.9,3.3,1.4,0]
function vgmMSX(b,drums=null){
 const n=vgmScan(b);if(!(n[0x51]>8&&n[0xa0]>0)||n[0x50]>4||n[0x52]+n[0x53]>4||n[0xd2]>4)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),version=v.getUint32(8,true),start=version>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 const loopAt=v.getUint32(28,true)?28+v.getUint32(28,true):-1,clk=start>0x77?v.getUint32(0x74,true):0
 if(clk>>>30)return null // two of them
 const base=(clk||1789772)/(start>0x79&&b[0x79]&16?2:1)/16,voices=[],ay=ymSSG(base,x=>(voices.push(x),x)),R=ay.reg
 const ym=start>0x78&&b[0x78]>=0x10,SN=3579545/32,STEP=367,out=[],last=[-1,-1,-1,-1,-1,-1,-1,-1];let size=0,time=0,from=0,p=start,dirty=false,loopOut=0,low=0,notes=0,started=false
 const put=x=>{out.push(x);size+=x.length},wait=k=>{while(k>0){const q=Math.min(65535,k);put([0x61,q&255,q>>8]);k-=q}}
 const tone=(c,x)=>{if(last[c]===x)return;last[c]=x;put([0x50,0x80|c<<5|x&15,0x50,x>>4])},level=(c,x)=>{if(last[4+c]!==x){last[4+c]=x;put([0x50,0x90|c<<5|x])}}
 const att=db=>db>32?15:Math.max(0,Math.min(14,Math.round((db-MSX_PSG)/2)))
 const buzz=()=>{const s=R[13];return s&8&&!(s&1)?base/16/Math.max(1,R[11]|R[12]<<8)/(s&2?2:1):0} // an envelope this fast is a note
 // What the PSG sounds like now, on the other chip.
 function play(){
  ay.update(time);const tones=[],bz=buzz();let hiss=99
  for(let c=0;c<3;c++){
   const x=voices[c],env=R[8+c]&16;let hz=x.hz,db=x.att<99&&!ym?AY_DB[15-Math.round(x.att/3)]:x.att,on=x.tone
   if(env&&bz>25){db=5;if(!on&&!x.noise){on=true;hz=bz}}
   if(x.noise&&!drums?.mute(time))hiss=Math.min(hiss,db)
   if(on&&drums?.mute(time,c))on=false
   let N=SN/hz;if(on&&N<5)on=false // above hearing
   if(on&&db<99){notes++;if(N>1023)low++}
   tones.push({on:on&&db<99,N,db})
  }
  let mode=-1
  // The SN76489 has no tone under 109 Hz: lower notes go one octave up. Its periodic noise reaches them, but it sounds harsh (rejected by ear).
  for(const x of tones)if(x.on){while(x.N>1023)x.N/=2;x.N=Math.max(1,Math.round(x.N))}
  if(hiss<99){
   const rate=Math.max(1,R[6]&31)
   // With the third voice free its divider gives the noise the very pitch it had.
   if(!tones[2].on){mode=3;tone(2,Math.max(1,Math.round(SN/base*rate)))}else mode=rate<23?0:rate<46?1:2
  }
  tones.forEach((x,c)=>{if(x.on)tone(c,x.N);level(c,x.on?att(x.db):15)})
  if(mode>=0&&last[3]!==mode){last[3]=mode;put([0x50,0xe4|mode])}
  level(3,mode<0?15:att(hiss))
 }
 // Up to the time z: the envelope moves by itself.
 function till(z){
  if(dirty&&z>time){play();dirty=false}
  while(time<z){const moving=[0,1,2].some(c=>R[8+c]&16)&&buzz()<=25,k=moving?Math.min(z-time,STEP-(time%STEP)):z-time;wait(k);time+=k;if(moving&&time%STEP===0)play()}
 }
 let now=0,w60=735,w50=882
 while(p<b.length&&b[p]!==0x66){
  if(p===loopAt){till(now);loopOut=size+1;last.fill(-1);play();dirty=false}
  const c=b[p],k=vgmLength(b,p);if(!k)return null
  if(c===0xa0){const r=b[p+1];if(r&128)return null;if(r<14){if(now>time)till(now);if(r===13)ay.now=now;ay.write(r,b[p+2]);dirty=true}}
  else if(c===0x61)now+=v.getUint16(p+1,true);else if(c===0x62)now+=w60;else if(c===0x63)now+=w50;else if(c>=0x70&&c<0x80)now+=(c&15)+1
  else if(c===0x64){const q=v.getUint16(p+2,true);if(b[p+1]===0x62)w60=q;else if(b[p+1]===0x63)w50=q}
  else if(c===0x51){till(now);put(b.subarray(p,p+k))}
  p+=k
 }
 till(now);if(dirty)play()
 const x=new Uint8Array(start+size+1);x.set(b.subarray(0,start));let q=start;for(const y of out){x.set(y,q);q+=y.length}x[q]=0x66
 const w=new DataView(x.buffer);w.setUint32(4,x.length-4,true);w.setUint32(12,3579545,true);w.setUint16(40,9,true);x[42]=16;x[43]=0;w.setUint32(20,0,true);w.setUint32(24,now,true)
 w.setUint32(28,loopOut?start+loopOut-1-28:0,true);if(start>0x77)w.setUint32(0x74,0,true)
 x.msx={low,notes};return x
}

// The percussion that a song plays on the PSG, for the enhanced version: a bright noise is a hi-hat, a dark one a snare (often a single step
// before a note of the bass, in the same voice), a square wave that falls for some steps is a tom. The PSG has no kick: with a clear backbeat it
// goes between the snares (sn7Backbeat), as in the songs of the SN76489. Times in samples of the VGM.
// {hits: [{time, kind, db, hz}], mute(time, voice, noise): what the PSG leaves out}, or null when there is too little of it.
function msxDrums(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),start=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64,R=new Uint8Array(16),S=[],F=735
 const ym=start>0x78&&b[0x78]>=0x10,base=((start>0x77?v.getUint32(0x74,true)&0x3fffffff:0)||1789772)/(start>0x79&&b[0x79]&16?2:1)/16,dbOfVol=x=>x&16?6:ym?x?(15-x)*3:99:AY_DB[x&15]
 let p=start,t=0,rhythm=0,old=0,dirty=false
 // The writes of one step arrive spread over some milliseconds: they are one state.
 const snap=()=>{const at=S.length&&t-S.at(-1).t<300?S.pop().t:t;S.push({t:at,np:R[6]&31,v:[0,1,2].map(c=>({N:R[2*c]|(R[2*c+1]&15)<<8,vol:R[8+c]&16?12:R[8+c]&15,db:dbOfVol(R[8+c]&31),tone:!(R[7]>>c&1)&&(R[8+c]&31)>0,noise:!(R[7]>>(3+c)&1)&&(R[8+c]&31)>0}))});dirty=false}
 while(p<b.length&&b[p]!==0x66){
  const c=b[p],k=vgmLength(b,p);if(!k)return null
  const w=c===0x61?v.getUint16(p+1,true):c===0x62?735:c===0x63?882:c>=0x70&&c<0x80?(c&15)+1:0
  if(w){if(dirty)snap();t+=w}else if(c===0xa0&&b[p+1]<14){R[b[p+1]]=b[p+2];dirty=true}
  else if(c===0x51&&b[p+1]===14){const x=b[p+2]&32?b[p+2]&31:0;if(x&16&&!(old&16))rhythm++;old=x}
  p+=k
 }
 const end=t,noise=s=>{let m=null,c=-1;s.v.forEach((x,i)=>{if(x.noise&&(!m||x.vol>m.vol)){m=x;c=i}});return m&&{vol:m.vol,db:m.db,c}},hits=[],long=[],voices=new Set()
 for(let i=0,was=null;i<S.length;i++){
  const n=noise(S[i]);if(n&&(!was||n.vol>was.vol+1||S[i].np<6!==was.np<6&&n.vol>=was.vol)){
   let j=i+1,last=n.vol;while(j<S.length&&S[j].t-S[i].t<F*40){const m=noise(S[j]);if(!m||m.vol>last+1||S[j].np<6!==S[j-1].np<6&&m.vol>=last)break;last=m.vol;j++}
   const z=S[j]?.t??end;if(z-S[i].t>F*24)long.push([S[i].t,z]);else{hits.push({time:S[i].t,kind:S[i].np<6?'hat':'snare',db:n.db,c:n.c});voices.add(n.c)}
  }
  was=n&&{...n,np:S[i].np}
 }
 const spans=[]
 for(const c of voices)for(let i=0;i<S.length;i++){
  const a=S[i].v[c];if(!a.tone||a.vol<12)continue
  let j=i,steps=0;while(S[j+1]&&S[j+1].t-S[j].t<F*2.5&&S[j+1].v[c].tone&&S[j+1].v[c].N>=S[j].v[c].N&&S[j+1].v[c].N<S[j].v[c].N*1.3&&S[j+1].v[c].vol<=S[j].v[c].vol+1){if(S[j+1].v[c].N>S[j].v[c].N)steps++;j++}
  const N=S[j].v[c].N,len=S[j].t-S[i].t;if(steps<3||len>F*14||N/a.N<1.15)continue
  spans.push({c,a:S[i].t,z:S[j+1]?.t??end,hz:base/a.N,db:a.db});i=j
 }
 if(spans.length>2)for(const x of spans){for(let i=hits.length-1;i>=0;i--)if(hits[i].c===x.c&&hits[i].time>=x.a-F*2&&hits[i].time<=x.a+F)hits.splice(i,1);hits.push({time:x.a,kind:'tom',db:x.db,hz:x.hz,c:x.c})}else spans.length=0
 if(hits.length<8)return null
 hits.sort((x,y)=>x.time-y.time)
 if(!rhythm){
  const g=k=>{const a=hits.filter(h=>h.kind===k).map(h=>({t:Math.round(h.time/F),a:h.db/2}));return a.length?[{kind:k,a,n:a.length,v:a.reduce((s,x)=>s+x.a,0)/a.length}]:[]},four=sn7Backbeat([...g('snare'),...g('hat')],Math.ceil(end/F))
  if(four?.kick.length>=.3*hits.filter(h=>h.kind==='snare').length){for(const [l,db] of [[four.kick,0],[four.extra,3]])for(const q of l)hits.push({time:Math.min(end-1,q*F),kind:'kick',db});hits.sort((x,y)=>x.time-y.time)}
 }
 const inside=(l,q)=>l.some(([a,z])=>q>=a&&q<z)
 return {hits,mute:(q,c)=>c===undefined?!inside(long,q):spans.some(x=>x.c===c&&q>=x.a&&q<x.z)}
}

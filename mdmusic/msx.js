// MSX songs with the YM2413 (MSX-MUSIC, FM-PAC) and the PSG of the computer at once: the AY-3-8910 becomes the SN76489 of the Sega consoles
// inside the VGM, and from there on it is a song of the Master System with its FM Unit. The YM2413 is not touched. MDMusic, GPL-3.0-or-later.
// Both PSGs have three squares and a noise and, at the clock of the MSX, divide it alike: the notes keep their exact pitch.
let MSX_PSG=-1.3 // dB added to the PSG
const MSX_LOW=8 // dB: a pulse of 1/16 has less power than a square
let MSX_BASS=true // notes under 109 Hz on the periodic noise, at their pitch
// dB below the top of each volume of the AY-3-8910, as measured by the emulator writers; the YM2149 goes down 3 dB at a time.
const AY_DB=[99,37.3,33.8,30.7,27.5,24.2,21.4,17.3,15.4,11.5,9.1,6.9,4.9,3.3,1.4,0]
function vgmMSX(b){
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
   if(x.noise)hiss=Math.min(hiss,db)
   let N=SN/hz;if(on&&N<5)on=false // above hearing
   if(on&&db<99){notes++;if(N>1023)low++}
   tones.push({on:on&&db<99,N,db})
  }
  let mode=-1,bass=-1
  // The SN76489 has no tone under 109 Hz, but its noise, made periodic, repeats every 16 steps of the third voice: the loudest low note goes
  // there. There is one noise: when the song has a hiss at the same time, the louder of the two stays.
  if(MSX_BASS)for(let c=0;c<3;c++)if(tones[c].on&&tones[c].N>1023&&(bass<0||tones[c].db<tones[bass].db))bass=c
  if(bass>=0&&hiss<99&&MSX_BASS!==2&&hiss<tones[bass].db)bass=-1
  if(bass>=0){const x=tones[bass];if(bass<2)tones[bass]=tones[2];tones[2]={on:false};tone(2,Math.max(1,Math.round(x.N/16)));mode=7;hiss=Math.max(0,x.db-MSX_LOW)}
  for(const x of tones)if(x.on){while(x.N>1023)x.N/=2;x.N=Math.max(1,Math.round(x.N))}
  if(hiss<99&&bass<0){
   const rate=Math.max(1,R[6]&31)
   // With the third voice free its divider gives the noise the very pitch it had.
   if(!tones[2].on){mode=3;tone(2,Math.max(1,Math.round(SN/base*rate)))}else mode=rate<23?0:rate<46?1:2
  }
  tones.forEach((x,c)=>{if(x.on)tone(c,x.N);level(c,x.on?att(x.db):15)})
  if(mode>=0&&last[3]!==mode){last[3]=mode;put([0x50,mode===7?0xe3:0xe4|mode])}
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

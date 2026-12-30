// Master System FM Unit (YM2413/OPLL + PSG) VGM -> native XGC (YM2612 + PSG + PCM).
// OPLL and OPN2 share the same operator maths (modulation index, feedback, 0.75 dB
// total level, key scaling), so voices are translated instead of being resynthesized.
// Channel plan: one OPLL voice per YM2612 channel; when more are needed FM3 special mode
// plays two independent 2-operator voices. Rhythm is rendered to PCM (FM6/DAC).
// The rendering and the mapping are original code; behaviour was cross-checked with
// emu2413 (the core used by Dega) and Nuked-OPLL.
const OPLL_ROM=[
 '','71611e17d0780017','13411a0dd8f72313','13019900f2c41123','31610e07a8647027','32211e06e0760028',
 '3122160 5e0711018'.replace(' ',''),'21611d07828 11007'.replace(' ',''),'23212d14a2720007','61611b0664651017','41610b1885f77107',
 '13018311fae41004','17c12407f8f82212','61500c05c2f52042','01015503c9950302','61418903f1e44013'
].map(s=>(s.match(/../g)||[]).map(x=>parseInt(x,16)))
// Best measured approximations of the half-sine instruments.
const OPLL_FIT={1:{mode:0,m:0,c:7,fb:7},8:{mode:1,m:-2,c:7,m2:0,c2:29,fb:3},10:{mode:2,m:0,c:7,m2:22,fb:0},11:{mode:1,m:0,c:7,m2:-13,c2:21,fb:2}}
const OPLL_KSL=[0,32,40,45,48,51,53,55,56,58,59,60,61,62,63,64]
const OPLL_FS=3579545/72,OPN_FS=7670454/144
function opllOp(b,c){ // c: 0 modulator, 1 carrier
 const x=b[c]
 return {am:x>>7,vib:x>>6&1,et:x>>5&1,ksr:x>>4&1,mul:[0,1,2,3,4,5,6,7,8,9,10,10,12,12,15,15][x&15],
  ksl:b[2+c]>>6,half:b[3]>>(3+c)&1,ar:b[4+c]>>4,dr:b[4+c]&15,sl:b[6+c]>>4,rr:b[6+c]&15}
}
// Key scale level, 0.75 dB units.
function opllKsl(ksl,fnum,block){
 return ksl?(Math.max(0,OPLL_KSL[fnum>>5]-((8-block)<<3))<<1>>(3-ksl))>>1:0
}
// Rhythm voices at the chip clock, decimated to the 14 kHz XGM PCM channels.
// hit: {d:0 BD,1 SD,2 TOM,3 CYM,4 HH, vol, f:[fnum,block]x3 (ch 7..9), hold: frames}
function renderDrum({d,vol,f,hold}){
 const P=[[1,1,0x18,0x0f,0xdf,0xf8,0x6a,0x6d],[1,1,0,0,0xc8,0xd8,0xa7,0x68],[5,1,0,0,0xf8,0xaa,0x59,0x55]]
 const ch=[0,1,2,2,1][d],[fn,bl]=f[ch],b=P[ch]
 const rate=14000,max=Math.floor(OPLL_FS*1.6),out=new Float32Array(max),off=Math.max(1,hold)*OPLL_FS/60
 const inc=(c,m)=>{const [n,k]=f[c];return n*2**k*(m||.5)/512} // 10-bit phase units
 function env(c,op){
  const o=opllOp(P[c],op),[n,k]=f[c],kc=k*2+(n>>8),ks=o.ksr?kc:kc>>2
  let state=0,level=127
  const step=r=>r?(4+(Math.min(63,4*r+ks)&3))*2**((Math.min(63,4*r+ks)>>2)-16):0 // levels per sample
  return i=>{
   if(i>=off&&state<3&&!(d===0&&op===0))state=3
   if(state===0){
    const r=4*o.ar+ks
    if(r>=60)level=0
    else level-=(level+1)*step(o.ar)/4
    if(level<=.5){level=0;state=1}
   }else if(state===1){level+=step(o.dr);if(level>=o.sl*8){state=2}}
   else level+=step(state===3?(o.et||d===2||d===4?o.rr:7):o.et?0:o.rr)
   return Math.min(127,level)
  }
 }
 const sine=(p,att)=>att>=127?0:Math.sin(2*Math.PI*p/1024)*10**(-att*.375/20)
 const op=d===0?1:d===1||d===3?1:0,e=env(ch,op),tl=vol*8
 const m=d===0?env(0,0):null
 let ph=0,pm=0,hh=0,tc=0,noise=1,f1=0,f2=0,last=0,i=0
 const pi=inc(ch,opllOp(b,op).mul),mi=inc(0,1),hi=inc(1,1),ti=inc(2,1)
 for(;i<max;i++){
  const att=e(i)+tl;let y
  if(d===0){
   // op 1 half-sine modulator with feedback, then the carrier.
   const s=sine(pm+(f1+f2)*1024,m(i)+0x18*2),x=Math.max(0,s);f2=f1;f1=x
   y=sine(ph+x*4096,att);pm=(pm+mi)%1024;ph=(ph+pi)%1024
  }else if(d===2){y=sine(ph,att);ph=(ph+pi)%1024}
  else{
   const h=hh|0,c=tc|0,res=((h>>2^h>>7)|(h>>3^c>>5)|(c>>3^c>>5))&1,n=noise&1
   const p=d===1?(h&256?512:256)^(n?256:0):d===3?(res?0x300:0x100):res?(n?0x2d0:0x234):(n?0x34:0xd0)
   y=sine(p,att);hh=(hh+hi)%1024;tc=(tc+ti)%1024
  }
  noise=noise>>>1|((noise^noise>>>14)&1)<<22
  out[i]=y
  if(Math.abs(y)>.004)last=i
  if(i>400&&att>=127&&i>off)break
 }
 const n=Math.min(Math.ceil((last+1)*rate/OPLL_FS)+4,Math.ceil(max*rate/OPLL_FS)),wave=new Float32Array(n),cut=.92*rate/OPLL_FS,rad=22
 for(let j=0;j<n;j++){
  const x=j*OPLL_FS/rate,a=Math.floor(x);let s=0,w=0
  for(let k=a-rad+1;k<=a+rad;k++){
   const z=Math.PI*(x-k),g=(z===0?cut:Math.sin(cut*z)/z)*(.5+.5*Math.cos(z/rad));w+=g
   if(k>=0&&k<max)s+=out[k]*g
  }
  wave[j]=s/w
 }
 return wave // 1.0 = one full scale operator
}
// The songs of a game share their drums: each sound is rendered once.
const drumWaves=new Map()
function drumWave(h){
 let r=drumWaves.get(h.key)
 if(!r){const w=renderDrum(h);let peak=0;for(const x of w)peak=Math.max(peak,Math.abs(x));if(drumWaves.size>999)drumWaves.clear();drumWaves.set(h.key,r={w,peak})}
 return r
}
// kit: Fluid drums for the FM ENHANCED version; levels follow the original rhythm.
// more: hits that the song plays on another chip (msxDrums, msx.js).
function segaFM(b,kit=null,more=null){
 if(b.length<64||b[0]!==86||b[1]!==103||b[2]!==109||b[3]!==32)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),version=u(8)
 const clock=u(16)&0x3fffffff
 if(!clock||u(44)||(version<0x110&&clock>5000000))return null
 const bad=s=>{throw Error('Master System FM · '+s)}
 if(u(16)>>>30)bad(u(16)>>>31?'VRC7 não é compatível':'dois YM2413 não são compatíveis')
 if(clock<3000000||clock>4000000)bad('clock do YM2413 incompatível')
 const psgClock=u(12)&0x3fffffff
 if(psgClock&&(u(12)>>>30||psgClock<3500000||psgClock>3600000))bad('PSG incompatível com Sega')
 let p=version>=0x150&&u(52)?52+u(52):64
 const end=u(4)?Math.min(b.length,4+u(4)):b.length,loopAt=u(28)?28+u(28):-1
 if(p<64||p>=end||end-p>32*1048576)bad('VGM truncado ou inválido')
 // 1. Flat command list.
 let time=0,loopTime=-1,loopIdx=-1,done=false,wait60=735,wait50=882
 const list=[],need=n=>{if(p+n>end)bad('comando truncado')}
 while(p<end){
  if(p===loopAt){loopTime=time;loopIdx=list.length}
  const op=b[p++]
  if(op===0x66){done=true;break}
  if(op===0x51){need(2);list.push([time,b[p]&63,b[p+1]]);p+=2}
  else if(op===0x50){need(1);list.push([time,-1,b[p++]])}
  else if(op===0x61){need(2);time+=v.getUint16(p,true);p+=2}
  else if(op===0x62)time+=wait60
  else if(op===0x63)time+=wait50
  else if(op===0x64){need(3);const n=v.getUint16(p+1,true);if(b[p]===0x62)wait60=n;else if(b[p]===0x63)wait50=n;p+=3}
  else if(op>=0x70&&op<0x80)time+=op-0x6f
  else if(op===0x4f){need(1);p++}
  else if(op===0x67){need(6);p+=6+(u(p+2)&0x7fffffff)}
  else if(op===0xa0)bad('MSX (AY-3-8910) não é compatível')
  else bad('comando 0x'+op.toString(16)+' não suportado')
  if(time>44100*1200||list.length>2000000)bad('faixa muito longa')
 }
 if(!done||!time)bad('VGM incompleto')
 if(!list.some(e=>e[1]>=16))return null // PSG soundtrack logged with the FM clock set
 if(loopAt>=0&&loopTime<0)bad('loop inválido')
 // 2. Frame grid. Cut at the widest silent gap so one driver update is never split.
 const hist=new Uint32Array(735);for(const e of list)hist[e[0]%735]++
 let cut=0,gap=-1
 for(let i=0,run=0,start=0;i<1470;i++){
  if(hist[i%735]){run=0;start=i+1}else if(++run>gap&&run<=735){gap=run;cut=(start+(run>>1))%735}
 }
 if(gap<60)cut=368
 const tick=t=>3+Math.floor((t+735-cut)/735)
 const loop=loopTime<0?-1:tick(loopTime),total=Math.max(tick(time),loop+1)
 // 3. What the song uses.
 const usedCh=Array.from({length:9},()=>new Map()),state=new Uint8Array(64);let rhythmUsed=false,latch=0
 for(const [,r,d] of list){
  if(r<0){if(d&128)latch=d>>4&7;continue}
  const old=state[r];state[r]=d
  if(r===14&&(d&32)&&(d&31))rhythmUsed=true
  const c=r&15
  if(r>=32&&r<41&&(d&16)&&!(old&16)&&!(c>5&&state[14]&32)){
   const inst=state[48+c]>>4,k=inst||'0:'+state.slice(0,8).join();usedCh[c].set(k,(usedCh[c].get(k)||0)+1)
  }
 }
 const used=usedCh.flatMap((m,c)=>m.size?[c]:[]),dac=rhythmUsed||!!more?.length,normal=dac?5:6,dual=used.length>normal
 // 4. YM2612 slots. pair -1: whole channel, 0: S1>S2, 1: S3>S4 (FM3 special mode).
 const slots=[{ch:0},{ch:1},{ch:3},{ch:4}];if(!dac)slots.push({ch:5})
 for(const s of slots)s.pair=-1
 if(dual)slots.push({ch:2,pair:0},{ch:2,pair:1});else slots.push({ch:2,pair:-1})
 for(const s of slots)Object.assign(s,{owner:-1,on:false,since:-1})
 const bytesOf=k=>typeof k==='number'?OPLL_ROM[k]:k.slice(2).split(',').map(Number)
 if(dual){
  // Which voices lose least in FM3: no feedback in the second pair, no half-sine partial.
  const cost=(c,second)=>{let s=0,n=0;for(const [k,q] of usedCh[c]){const x=bytesOf(k);n+=q;s+=q*((x[3]>>3&3?3:0)+(second?(x[3]&7)*Math.max(0,40-(x[2]&63))/40:0))}return s/n}
  const vib=c=>{let s=0,n=0;for(const [k,q] of usedCh[c]){n+=q;s+=q*(bytesOf(k)[1]>>6&1)}return s/n}
  let best=Infinity,pick=[used[0],used[1]]
  for(const x of used)for(const y of used)if(x!==y){const z=cost(x,0)+cost(y,1)+1.5*Math.abs(vib(x)-vib(y));if(z<best){best=z;pick=[x,y]}}
  slots[slots.length-2].owner=pick[0];slots[slots.length-1].owner=pick[1]
 }
 for(const c of used)if(!slots.some(s=>s.owner===c)){const s=slots.find(s=>s.owner<0&&s.pair<0);if(s)s.owner=c}
 // 5. Loudness. An FM Unit voice is half the level of a YM2612 one against the same PSG.
 const frames=[],frame=i=>frames[i]??={psg:[],fm:[],pcm:new Map()}
 const hits=[],reg=new Uint8Array(64),regs=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)]
 const chan=Array.from({length:9},(_,i)=>({i,on:false,trig:false,cutoff:false,dirty:false}))
 let boost=0
 // 6. Rhythm first: its peak limits how much louder the song can be.
 if(rhythmUsed){
  const r=new Uint8Array(64),open=[]
  for(const [t,a,d] of list){
   if(a<0)continue
   const old=r[a];r[a]=d
   if(a!==14)continue
   const now=d&32?d&31:0,was=old&32?old&31:0
   for(let k=0;k<5;k++){
    const bit=16>>k
    if(!(now&bit)&&open[k]){open[k].hold=Math.max(1,tick(t)-open[k].t);open[k]=null}
    if((now&bit)&&!(was&bit)){
     const vol=[r[54]&15,r[55]&15,r[56]>>4,r[56]&15,r[55]>>4][k]
     const fq=[6,7,8].map(c=>[r[16+c]|(r[32+c]&1)<<8,r[32+c]>>1&7])
     hits.push(open[k]={d:k,vol,f:fq,t:tick(t),hold:99,late:[]})
    }
   }
  }
  // Volumes are normally written with the hit, sometimes just after it in the same update.
 }
 for(const x of more||[]){
  const d={kick:0,snare:1,tom:2,hat:4}[x.kind],t=tick(x.time);if(hits.some(h=>h.d===d&&Math.abs(h.t-t)<3))continue
  let fn=(x.hz||0)*524288/49716,bl=0;while(fn>=511.5&&bl<7){fn/=2;bl++}
  hits.push({d,vol:Math.max(0,Math.min(15,1+Math.round(x.db/3))),f:[[0x120,2],[0x150,2],d===2?[Math.round(fn),bl]:[0x1c0,0]],t,hold:99,late:[]})
 }
 hits.sort((x,y)=>x.t-y.t)
 // Many songs fire the tom with every bass drum to thicken it. The Fluid kick does not need it.
 if(kit){
  const bd=new Set(hits.filter(h=>h.d===0).map(h=>h.t)),toms=hits.filter(h=>h.d===2)
  if(toms.length&&toms.filter(h=>bd.has(h.t)).length>toms.length*.85)for(let i=hits.length-1;i>=0;i--)if(hits[i].d===2)hits.splice(i,1)
  const left=hits.filter(h=>h.d===2),size=fluidToms(left.map(h=>h.f[2][0]*2**h.f[2][1]*49716/524288));left.forEach((h,i)=>h.piece=size[i])
 }
 const waves=new Map()
 for(const h of hits){
  h.hold=h.hold>=24?99:h.hold
  h.key=[h.d,h.vol,h.hold,...(h.d===0?h.f[0]:h.d===2?h.f[2]:[...h.f[1],...h.f[2]])].join()
  if(!waves.has(h.key)){const {w,peak}=drumWave(h);waves.set(h.key,{h,w,peak,count:0})}
  const w=waves.get(h.key);w.count++;h.peak=w.peak
 }
 if(kit&&!hits.length)return null
 if(kit)for(const w of waves.values()){
  const kind=w.h.piece||['kick','snare','tom','crash','hat'][w.h.d],k=kit[kind],g=Math.min(drumRms(w.w)/k.rms,1.2/10**(0/20)),own=w.w
  if(kind==='crash'){const x=own.slice();for(let i=0;i<Math.min(x.length,k.wave.length);i++)x[i]=x[i]*.8+k.wave[i]*g*.6;w.w=x} // short sample: keep the chip's tail
  else w.w=k.wave.map(x=>x*g)
 }
 // One level for every song: at 0 the FM and the drums of the chip keep their balance without
 // clipping. The enhanced version has the FM 2 dB up and the loudest drum always at -4 dB.
 // Songs without drums only have one version: they follow the enhanced ones of the same game.
 boost=kit||!hits.length?2:0
 const base=Math.round((6-boost)/.75)+1
 // 7. Voices.
 let now=0,lost=0,lfo=false,amLevel=0
 const push=(port,r,d,force)=>{if(!force&&regs[port][r]===d)return;regs[port][r]=d;frame(now).fm.push([port?48:32,r,d])}
 const key=(s,mask)=>{ // FM3 carries two voices in one key register
  s.keys=mask;let m=0;for(const x of slots)if(x.ch===s.ch)m|=x.keys||0
  frame(now).fm.push([64,m<<4|(s.ch>2?s.ch+1:s.ch)])
 }
 const patchOf=c=>{const i=reg[48+c]>>4;return i?OPLL_ROM[i]:reg}
 const rate=(r,on)=>on===false||!r?0:Math.min(31,2*r+3)
 function writeOp(s,n,o,tl,x={}){ // n: 0..3 = S1..S4
  const port=s.ch>2?1:0,a=s.ch%3+[0,8,4,12][n],mul=x.mul??o.mul
  push(port,0x30+a,mul);push(port,0x40+a,Math.max(0,Math.min(127,Math.round(tl))))
  push(port,0x50+a,(o.ksr?128:0)|(o.ar?Math.min(31,x.ar??o.ar*2+4):0))
  push(port,0x60+a,rate(o.dr));push(port,0x70+a,o.et?0:rate(o.rr))
  push(port,0x80+a,Math.min(14,o.sl)<<4|(x.rr??Math.min(15,o.rr+1)))
 }
 function voice(s,c){
  const b=patchOf(c),m=opllOp(b,0),k=opllOp(b,1),port=s.ch>2?1:0,cc=s.ch%3
  const fn=reg[16+c]|(reg[32+c]&1)<<8,bl=reg[32+c]>>1&7,vol=(reg[48+c]&15)*4,fb=b[3]&7
  const tm=(b[2]&63)+opllKsl(m.ksl,fn,bl)+(m.am?amLevel:0),tc=base+vol+opllKsl(k.ksl,fn,bl)+(k.am?amLevel:0)
  const rr=Math.min(15,(reg[32+c]&32?5:k.et?k.rr:7)+1)
  const double=o=>o.mul?o.mul*2:1
  let mask
  if(s.pair>=0){
   const q=s.pair*2;mask=3<<q
   writeOp(s,q,m,tm+(m.half?4:0));writeOp(s,q+1,k,tc+(k.half?(reg[48+c]>>4===10?14:7):0),{rr})
   if(s.pair===0)s.con=fb<<3|4
   push(0,0xb0+2,(slots.find(x=>x.ch===2&&x.pair===0).con??4))
  }else{
   const fit=OPLL_FIT[reg[48+c]>>4]||{mode:0,m:m.half?4:0,c:k.half?7:0}
   const q=fit.fb??fb
   writeOp(s,0,m,tm+fit.m)
   if(fit.mode===1){
    // Half-sine carrier = fundamental + second harmonic, both phase modulated.
    mask=15;writeOp(s,1,k,tc+fit.c,{rr})
    writeOp(s,2,m,tm+fit.m2,{mul:double(m)});writeOp(s,3,k,tc+fit.c2,{rr,mul:double(k)})
   }else if(fit.mode===2){
    // Half-sine modulator: two parallel modulators, S1 and S3, into S4.
    mask=13;writeOp(s,2,m,tm+fit.m2,{mul:double(m)});writeOp(s,3,k,tc+fit.c,{rr});push(port,0x40+cc+8,127)
   }else{mask=3;writeOp(s,1,k,tc+fit.c,{rr})}
   push(port,0xb0+cc,q<<3|(fit.mode===2?2:4))
  }
  s.mask=mask
  if(k.vib&&!lfo){lfo=true;push(0,0x22,8|2)}
  s.vib=k.vib
  const pms=slots.some(x=>x.ch===s.ch&&x.vib)?4:0
  push(port,0xb4+cc,0xc0|pms)
  const F=Math.min(2047,Math.round(fn*4*OPLL_FS/OPN_FS*clock/3579545)),hi=bl<<3|F>>8,lo=F&255
  if(s.f!==(hi<<8|lo)){
   s.f=hi<<8|lo
   for(const a of s.pair<0?[0xa0+cc]:s.pair?[0xa8,0xa2]:[0xa9,0xaa]){push(port,a+4,hi,true);push(port,a,lo,true)}
  }
 }
 function acquire(c){
  let s=slots.find(x=>x.owner===c);if(s)return s
  s=slots.find(x=>x.owner<0)
  if(!s){const free=slots.filter(x=>!x.on).sort((a,b)=>a.since-b.since);s=free[0]}
  if(!s){
   const q=[...slots].sort((a,b)=>(reg[48+b.owner]&15)-(reg[48+a.owner]&15)||a.since-b.since)[0];lost++
   if((reg[48+q.owner]&15)<=(reg[48+c]&15))return null
   key(q,0);q.on=false;s=q
  }
  s.owner=c;s.f=-1;return s
 }
 let snapshot=null
 function endFrame(){
  const rhythm=reg[14]&32
  // 3.7 Hz tremolo, 4.8 dB, in 0.75 dB steps; the hardware LFO is busy with vibrato.
  const ph=now*3.7/60%1;amLevel=Math.round((ph<.5?ph:1-ph)*2*6.5)
  for(const h of chan){
   const c=h.i;if(c>5&&rhythm){h.trig=h.cutoff=h.dirty=false;h.on=false;const s=slots.find(x=>x.owner===c);if(s?.on){key(s,0);s.on=false;s.since=now};continue}
   const b=patchOf(c),am=(b[0]|b[1])&128
   if(h.trig){
    const s=acquire(c);if(s){
     if(s.keys)key(s,0)
     voice(s,c);key(s,s.mask);s.on=true;s.since=now
     h.release=h.cutoff
    }
   }else{
    const s=slots.find(x=>x.owner===c)
    if(s&&s.keys&&(h.dirty||am))voice(s,c)
    if(s&&s.on&&(h.cutoff||h.release)){key(s,s.mask&~(s.pair<0?(s.mask===15?10:s.mask===13?8:2):2<<s.pair*2));s.on=false;s.since=now;h.release=false}
   }
   h.trig=h.cutoff=h.dirty=false
  }
 }
 function init(){
  regs[0].fill(-1);regs[1].fill(-1)
  push(0,0x22,0);push(0,0x27,dual?0x40:0);push(0,0x2b,0)
  for(const s of slots)key(s,0)
  for(let c=0;c<6;c++)for(let k=0;k<4;k++)push(c>2?1:0,0x40+c%3+k*4,127)
 }
 now=2;init()
 let i=0;latch=0
 for(now=3;now<=total;now++){
  if(now===loop){snapshot={regs:regs.map(r=>r.slice()),f:slots.map(s=>s.f),keys:slots.map(s=>s.keys)}}
  for(;i<list.length&&tick(list[i][0])<=now;i++){
   const [,r,d]=list[i]
   if(r<0){
    if(d&128)latch=d>>4&7
    const vol=latch&1,x=vol?(d&0xf0)|((d&15)===15?15:Math.max(0,(d&15)-boost/2)):d
    frame(now).psg.push([vol?24:16,x]);continue
   }
   const old=reg[r];reg[r]=d
   if(r<8){for(const h of chan)if(!(reg[48+h.i]>>4))h.dirty=true}
   else if(r>=16&&r<57&&(r&15)<9){
    const h=chan[r&15];if(old!==d)h.dirty=true
    if(r>=32&&r<48){
     if((d&16)&&!(old&16)){h.trig=true;h.cutoff=false}
     else if(!(d&16)&&(old&16))h.cutoff=true
    }
   }
  }
  endFrame()
 }
 now=total
 if(snapshot){ // The jump target expects the register file it had the first time.
  slots.forEach((s,j)=>{if((s.keys||0)&~(snapshot.keys[j]||0))key(s,snapshot.keys[j]&s.keys||0)})
  snapshot.regs.forEach((r,port)=>r.forEach((d,a)=>{
   if(d>=0&&(a<0xa0||a>=0xb0)&&d!==regs[port][a])push(port,a,d)
  }))
  slots.forEach((s,j)=>{const f=snapshot.f[j];if(f>=0&&f!==s.f){const port=s.ch>2?1:0,cc=s.ch%3
   for(const a of s.pair<0?[0xa0+cc]:s.pair?[0xa8,0xa2]:[0xa9,0xaa]){push(port,a+4,f>>8,true);push(port,a,f&255,true)}}})
 }
 // 8. PCM bank: merge the nearest variants if a song has more than 63.
 const bank=[...waves.values()].sort((x,y)=>y.count-x.count),keep=bank.slice(0,63),pcmId=new Map()
 keep.forEach((w,j)=>pcmId.set(w.h.key,j+1))
 for(const w of bank.slice(63)){
  let best=0,min=Infinity
  keep.forEach((q,j)=>{const z=(q.h.d===w.h.d?0:1e6)+Math.abs(q.h.vol-w.h.vol)*10+Math.abs(Math.min(24,q.h.hold)-Math.min(24,w.h.hold))+(q.h.f.join()===w.h.f.join()?0:5);if(z<min){min=z;best=j+1}})
  if(min<1e6)pcmId.set(w.h.key,best)
 }
 const samples=[],head=new Uint8Array(256),h=new DataView(head.buffer),scale=kit?DRUM_TOP/Math.max(.01,...keep.map(w=>w.w.reduce((m,x)=>Math.max(m,Math.abs(x)),0))):127*10**(boost/20);let size=0
 for(let j=0;j<63;j++){
  const w=keep[j]
  if(!w){h.setUint16(j*4,65535,true);head[j*4+2]=1;continue}
  let n=w.w.length;while(n>1&&Math.abs(w.w[n-1]*scale)<.75)n--
  const pcm=new Int8Array(Math.max(1,Math.ceil(n/256))*256)
  for(let k=0;k<n;k++)pcm[k]=Math.max(-127,Math.min(127,Math.round(w.w[k]*scale*Math.min(1,(n-k)/24))))
  w.frames=Math.ceil(pcm.length*60/14000)
  h.setUint16(j*4,size/256,true);h.setUint16(j*4+2,pcm.length/256,true);samples.push(pcm);size+=pcm.length
 }
 h.setUint16(252,size/256,true);head[254]=1
 const lanes=Array.from({length:4},()=>({end:0,d:-1}))
 for(const x of hits){
  const id=pcmId.get(x.key);if(!id)continue
  let c=lanes.findIndex(l=>l.d===x.d&&l.end>x.t);if(c<0)c=lanes.findIndex(l=>l.end<=x.t)
  if(c<0){const rank=[4,3,2,1,0];c=lanes.map((l,j)=>[rank[l.d]*1000+l.end,j]).sort((a,b)=>a[0]-b[0])[0][1]}
  lanes[c]={end:x.t+keep[id-1].frames,d:x.d};frame(x.t).pcm.set(c,id)
 }
 // 9. XGC stream.
 const data=[];let target=-1
 for(let j=0;j<=total;j++){
  if(j===loop)target=data.length
  const f=frame(j),ops=[],all=[...f.fm,...f.psg]
  for(let k=0;k<all.length;){
   const [type,...args]=all[k++],max=type===24?4:type===16?8:16;let n=1
   while(n<max&&all[k]?.[0]===type){args.push(...all[k++].slice(1));n++}
   ops.push([(type+n-1)*2,...args])
  }
  for(const [c,id] of f.pcm)ops.push([160+c*2,id])
  if(j===total)ops.push(target<0?[254]:[252,target&255,target>>8&255,target>>16&255])
  let packet=[]
  for(const op of ops){
   if(packet.length+op.length>250){data.push(packet.length+2,...packet,250);packet=[]}
   packet.push(...op)
  }
  data.push(packet.length+1,...packet)
 }
 if(size+260+data.length>0x1fff00)bad('XGC acima do limite')
 const out=new Uint8Array(260+size+data.length);out.set(head);let off=256
 for(const pcm of samples){out.set(new Uint8Array(pcm.buffer),off);off+=pcm.length}
 new DataView(out.buffer).setUint32(off,data.length,true);out.set(data,off+4)
 segaFM.info={channels:used.length,dual,rhythm:hits.length,samples:keep.length,pcmBytes:size,music:data.length,boost,lost}
 return out
}

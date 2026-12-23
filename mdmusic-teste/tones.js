// Chips that make notes from pulses and short waves, as voices for ym.js. Every chip is an object
// with write(command, data, time) and update(time), and its voices are in q:
//  hz, att (dB below one full channel), tone (sounding), noise, nhz (noise shift rate),
//  wave (null = square, else a key of ymWaves).
// Written from public hardware notes; checked against libvgm renderings.
const ymWaves=new Map()
function ymWave(list){ // samples of one cycle in any scale -> key, centred and scaled to +-1
 const n=list.length,avg=list.reduce((s,x)=>s+x,0)/n,key=n+':'+list.join()
 if(!ymWaves.has(key))ymWaves.set(key,Float32Array.from(list,x=>x-avg));return key
}
function ymPulse(high,n){return high*2===n?null:ymWave(Array.from({length:n},(_,i)=>i<high?1:-1))}
const YM_SQUARE=ymWave([1,-1])
const dbOf=(v,max)=>v>0?-20*Math.log10(v/max):99
const LENGTHS=[10,254,20,2,40,4,80,6,160,8,60,10,14,12,26,14,12,16,24,18,48,20,96,22,192,24,72,26,16,28,32,30]
const VSU_LOOP=tap=>VSU_LOOP[tap]??=(()=>{const T=[14,10,13,4,8,6,9,11][tap],n=[32767,1953,254,217,73,63,42,28][tap],w=[];let r=1;for(let i=0;i<200+n;i++){r=r<<1&0x7fff|((r>>7^r>>T)&1^1);if(i>=200)w.push(r&1?1:-1)}return ymWave(w)})()
const TONE_CHIPS={
 // SN76489 at any clock, for boards other than those of Sega.
 sn(add,clk,b){
  clk=clk||3579545;const width=b?.[0x2a]===15?15:16;const n=new Uint16Array(4),v=[15,15,15,15],q=[0,1,2,3].map(()=>add({}));let l=0
  return {q,v,write(o,[d]){if(d&128)l=d>>4&7;const c=l>>1;if(l&1)v[c]=d&15;else if(c===3)n[3]=d&7;else n[c]=d&128?n[c]&0x3f0|d&15:n[c]&15|(d&63)<<4},update(){
   for(let c=0;c<3;c++){const x=q[c];x.hz=clk/32/(n[c]||1024);x.tone=v[c]<15&&n[c]!==1;x.att=v[c]<15?v[c]*2:99;x.wave=null}
   const x=q[3],m=n[3]&3;x.tone=false;x.noise=v[3]<15;x.att=v[3]<15?v[3]*2:99;x.nhz=m<3?clk/512/2**m:clk/32/(n[2]||1024)
   if(!(n[3]&4)){x.tone=x.noise&&x.nhz>320;x.noise=false;x.hz=x.nhz/width;x.wave=x.wave16??=ymWave(Array.from({length:width},(_,i)=>i?-1:1))} // periodic noise is a note
   // Neo Geo Pocket (T6W28): the first chip has the tones, the second the noise, each with the volume of one side.
   if(this.mate)q.forEach((x,c)=>{const k=Math.min(v[c],this.mate.v[c]),on=k<15&&(c>2)===!!this.noisy;x.att=on?k*2:99;const p=c>2&&!(n[3]&4);x.tone=on&&(c<3?n[c]!==1:p);x.noise=on&&c>2&&!p})
  }}
 },
 // NES / Famicom 2A03: two pulses, triangle, noise. Samples of the DMC are hits (ymDMC).
 nes(add,clk){
  clk=clk||1789772;const r=new Uint8Array(32);r[0x15]=15;const q=[0,1,2,3].map(()=>add({})),env=[0,1,2,3].map(()=>({start:false,div:0,v:0})),len=[0,0,0,0],per=[0,0,0,0]
  const TRI=ymWave(Array.from({length:32},(_,i)=>i<16?15-i:i-16)),NP=[4,8,16,32,64,96,128,160,202,254,380,508,762,1016,2034,4068]
  let last=0,step=0,linear=0,reload=false;const sweep=[0,0],muted=[false,false]
  const target=c=>{const p=per[c],k=p>>(r[c*4+1]&7);return r[c*4+1]&8?p-k-(c?0:1):p+k}
  function tick(){ // 240 Hz
   for(const c of [0,1,3]){const e=env[c],x=r[c*4]&15;if(e.start){e.start=false;e.v=15;e.div=x}else if(e.div-->0);else{e.div=x;if(e.v)e.v--;else if(r[c*4]&32)e.v=15}}
   if(reload)linear=r[8]&127;else if(linear)linear--
   if(!(r[8]&128))reload=false
   if(++step&1)return
   for(let c=0;c<4;c++)if(len[c]&&!(r[c*4]&(c===2?128:32)))len[c]--
   for(const c of [0,1])if(--sweep[c]<0){sweep[c]=r[c*4+1]>>4&7;if(r[c*4+1]&128&&r[c*4+1]&7&&per[c]>7&&target(c)<0x800)per[c]=Math.max(0,target(c))}
  }
  return {q,write(o,[a,d],t){
   this.update(t);if(a>0x1f)return;r[a]=d;const c=a>>2
   if(a===0x15){for(let k=0;k<4;k++)if(!(d>>k&1))len[k]=0;return}
   if(a>15)return
   if((a&3)===2&&c<3)per[c]=per[c]&0x700|d
   if((a&3)===3){if(c<3)per[c]=per[c]&0xff|(d&7)<<8;if(r[0x15]>>c&1)len[c]=LENGTHS[d>>3];env[c].start=true;if(c===2)reload=true}
   if((a&3)===1&&c<2)sweep[c]=d>>4&7
  },update(t){
   while(last+183.75<=t){last+=183.75;tick()}
   for(const c of [0,1]){const x=q[c],v=r[c*4]&16?r[c*4]&15:env[c].start?15:env[c].v;x.hz=clk/16/(per[c]+1);x.tone=len[c]>0&&per[c]>7&&(target(c)<0x800||r[c*4+1]&8)>0;x.att=dbOf(v,15);x.wave=ymPulse([1,2,4,6][r[c*4]>>6],8)}
   const x=q[2];x.hz=clk/32/(per[2]+1);x.tone=len[2]>0&&(linear>0||reload)&&per[2]>2;x.att=x.tone?-1.5:99;x.wave=TRI
   const n=q[3];n.tone=false;n.noise=len[3]>0;n.att=dbOf(r[12]&16?r[12]&15:env[3].start?15:env[3].v,15)+3;n.nhz=clk/NP[r[14]&15];n.short=r[14]>>7
  }}
 },
 // Game Boy.
 gb(add,clk){
  const r=new Uint8Array(48);r[0x14]=0x77;r[0x15]=0xf3;const q=[0,1,2,3].map(()=>add({})),s=[0,1,2,3].map(()=>({on:false,v:0,div:0,len:0,per:0}));let last=0,n=0,sw=0
  const reg=c=>c*5
  function tick(){ // 256 Hz
   n++
   for(let c=0;c<4;c++)if(s[c].on&&r[reg(c)+4]&64&&--s[c].len<=0)s[c].on=false
   if(n%2===0){const x=r[0],p=x>>4&7;if(p&&s[0].on&&--sw<=0){sw=p;const k=s[0].per+(x&8?-1:1)*(s[0].per>>(x&7));if(x&7){if(k>2047)s[0].on=false;else if(k>=0)s[0].per=k}}}
   if(n%4===0)for(const c of [0,1,3]){const e=r[reg(c)+2],p=e&7;if(p&&--s[c].div<=0){s[c].div=p;s[c].v=Math.max(0,Math.min(15,s[c].v+(e&8?1:-1)))}}
  }
  return {q,write(o,[a,d],t){
   this.update(t);if(a>0x2f)return;r[a]=d;if(a>=0x14&&a!==0x15)return
   const c=Math.floor(a/5),k=a%5;if(c>3)return
   if(k===1)s[c].len=c===2?256-d:64-(d&63)
   if(k===2&&c!==2&&!(d&0xf8))s[c].on=false
   if(k===0&&c===2&&!(d&128))s[2].on=false
   if(k===3&&c<3)s[c].per=s[c].per&0x700|d
   if(k===4){if(c<3)s[c].per=s[c].per&255|(d&7)<<8;if(d&128){s[c].on=c===2?r[10]>>7>0:(r[reg(c)+2]&0xf8)>0;if(s[c].len<=0)s[c].len=c===2?256:64;s[c].v=r[reg(c)+2]>>4;s[c].div=r[reg(c)+2]&7;if(!c)sw=r[0]>>4&7||8}}
  },update(t){
   while(last+172.27<=t){last+=172.27;tick()}
   const pan=c=>r[0x15]>>c&0x11
   for(const c of [0,1]){const x=q[c];x.hz=131072/(2048-s[c].per);x.tone=s[c].on&&pan(c)>0;x.att=dbOf(s[c].v,15);x.wave=ymPulse([1,2,4,6][r[reg(c)+1]>>6],8)}
   const x=q[2],lv=r[12]>>5&3;x.hz=65536/(2048-s[2].per);x.tone=s[2].on&&pan(2)>0&&lv>0;x.att=[99,0,6,12][lv]
   if(x.tone){const w=[];for(let i=0;i<16;i++){const y=r[0x20+i];w.push((y>>4)/7.5-1,(y&15)/7.5-1)}x.wave=Math.max(...w)-Math.min(...w)<.05?(x.tone=false,null):ymWave(w)}
   const z=q[3],y=r[18];z.tone=false;z.noise=s[3].on&&pan(3)>0;z.att=dbOf(s[3].v,15);z.nhz=524288/((y&7)||.5)/2**((y>>4)+1);z.short=y>>3&1
  }}
 },
 // PC Engine HuC6280: six 32-step waves, noise on the last two. Direct samples are hits (ymDDA).
 huc(add,clk){
  clk=clk||3579545;const c6=Array.from({length:6},()=>({f:0,ctl:0,bal:255,w:new Uint8Array(32),i:0,noise:0,dirty:true,key:null})),q=c6.map(()=>add({}));let sel=0,main=255,lfoF=0,lfoC=0
  return {q,write(o,[a,d]){
   if(a===0){sel=d&7;return}if(a===1){main=d;return}if(a===8){lfoF=d;return}if(a===9){lfoC=d;return}
   const c=c6[sel];if(!c)return
   if(a===2)c.f=c.f&0xf00|d
   else if(a===3)c.f=c.f&255|(d&15)<<8
   else if(a===4){if(c.ctl&64&&!(d&64))c.i=0;c.ctl=d}
   else if(a===5)c.bal=d
   else if(a===6){if(!(c.ctl&0x40)){c.w[c.i]=d&31;c.i=c.i+1&31;c.dirty=true}}
   else if(a===7)c.noise=d
  },update(){
   c6.forEach((c,i)=>{
    const x=q[i],on=(c.ctl&0xc0)===0x80
    if(c.dirty){c.dirty=false;const lo=Math.min(...c.w),hi=Math.max(...c.w);c.key=hi===lo?'':ymWave(Array.from(c.w,y=>(y-15.5)/15.5))}
    const side=v=>(31-(c.ctl&31))*1.5+(15-(v?c.bal>>4:c.bal&15))*3+(15-(v?main>>4:main&15))*3
    x.att=Math.min(side(0),side(1));x.hz=clk/32/(c.f||4096);x.noise=on&&i>3&&c.noise>127;x.tone=on&&!x.noise&&c.key!=='';x.wave=c.key||null
    x.nhz=clk/64/Math.max(1,31-(c.noise&31));if(x.noise)x.att+=2
    if(!(c.ctl&31))x.att=99
   })
  }}
 },
 // Konami SCC (K051649) and SCC+ (K052539).
 scc(add,clk){
  clk=(clk&0x3fffffff)||1789772;const w=Array.from({length:5},()=>new Int8Array(32)),f=new Uint16Array(5),v=new Uint8Array(5),key=Array(5).fill(null),q=w.map(()=>add({}));let on=0
  return {q,write(o,[p,a,d]){
   if(p===0||p===4){const c=a>>5;if(c>4)return;w[c][a&31]=d;key[c]=null;if(p===0&&c===3){w[4][a&31]=d;key[4]=null}}
   else if(p===1){const c=a>>1;if(c<5)f[c]=a&1?f[c]&255|(d&15)<<8:f[c]&0xf00|d}
   else if(p===2){if(a<5)v[a]=d&15}
   else if(p===3)on=d
  },update(){for(let c=0;c<5;c++){key[c]??=w[c].every(x=>x===w[c][0])?'':ymWave(Array.from(w[c],x=>x/128));const x=q[c];x.hz=clk/16/(f[c]+1);x.tone=(on>>c&1)>0&&f[c]>8&&key[c]!=='';x.att=dbOf(v[c],15);x.wave=key[c]||null}}}
 },
 // Philips SAA1099: six squares, two noises.
 saa(add,clk){
  clk=clk||8e6;const r=new Uint8Array(32),q=Array.from({length:8},()=>add({}))
  return {q,write(o,[a,d]){r[a&31]=d},update(){
   for(let c=0;c<6;c++){const x=q[c],oct=r[0x10+(c>>1)]>>(c&1?4:0)&7,v=Math.max(r[c]&15,r[c]>>4);x.hz=clk/256/(511-r[8+c])*2**oct/2*1;x.tone=(r[0x14]>>c&1)>0&&r[0x1c]&1>0;x.att=dbOf(v,15);x.wave=null}
   for(const k of [0,1]){const x=q[6+k],m=r[0x15]>>(k*3)&7;let v=0;for(let c=0;c<3;c++)if(m>>c&1)v=Math.max(v,r[k*3+c]&15,r[k*3+c]>>4);x.tone=false;x.noise=v>0;x.att=dbOf(v,15)+2;const g=r[0x16]>>(k*4)&3;x.nhz=g<3?clk/256/2**g:q[k*3].hz}
  }}
 },
 // WonderSwan: four 32-step waves from RAM, noise on the last.
 ws(add,clk){
  clk=clk||3072000;const io=new Uint8Array(256),ram=new Uint8Array(65536),q=[0,1,2,3].map(()=>add({})),nz=add({});let last=0,wait=0,f3=0;const SW=8192/3072000*44100
  return {q,write(o,x,t){if(o===0xc6){ram[x[0]<<8|x[1]]=x[2];return}
   this.update(t);const a=x[0]+0x80&255;io[a]=x[1];if(a===0x84||a===0x85)f3=io[0x84]|(io[0x85]&7)<<8},update(t){
   while(last+SW<=t){last+=SW;if(io[0x90]&64&&io[0x8c]&&--wait<0){wait=io[0x8d]&31;f3=f3+(io[0x8c]<<24>>24)&0x7ff}} // sweep of the third voice
   const base=io[0x8f]<<6,ctl=io[0x90]
   for(let c=0;c<4;c++){
    const x=q[c],f=c===2?f3:io[0x80+c*2]|(io[0x81+c*2]&7)<<8,v=Math.max(io[0x88+c]&15,io[0x88+c]>>4),noise=c===3&&ctl&128,voice=c===1&&ctl&32
    const w=[];for(let i=0;i<16;i++){const y=ram[base+c*16+i];w.push((y&15)/7.5-1,(y>>4)/7.5-1)}
    const flat=w.every(y=>y===w[0]);x.hz=clk/32/(2048-f);x.tone=(ctl>>c&1)>0&&!noise&&!voice&&!flat;x.att=dbOf(v,15);x.wave=flat?null:ymWave(w)
    if(c===3){nz.tone=false;nz.noise=!!noise&&(ctl&8)>0;nz.att=x.att;nz.nhz=clk/(2048-f)}
   }
  }}
 },
 // Virtual Boy VSU: five waves (the fifth with sweep or modulation) and a noise. A VGM numbers its bytes one by one.
 vsu(add,clk){
  clk=clk||5e6;const m=new Uint8Array(0x800),q=Array.from({length:6},()=>add({})),s=q.map(()=>({t:0,start:0,on:false}));let last=0,sweep=0,pos=0,round=0,eff=0;const TICK=4800/5e6*44100
  const R=(c,i)=>m[0x100+c*16+i],freq=c=>R(c,2)|(R(c,3)&7)<<8
  function tick(){ // 1042 Hz: the sweep of the fifth voice
   const z=m[0x147],n=z>>4&7,e=R(4,5);if(!n||!(e&0x40)||++sweep<n*(z&128?8:1))return
   sweep=0;if(e&0x10){if(!round||e&0x20)eff=freq(4)+(m[0x80+pos]<<24>>24)&0x7ff}
   else if(round<2){const k=eff+(z&8?1:-1)*(eff>>(z&7));if(k>0x7ff)s[4].on=false;else eff=Math.max(0,k)}
   if(++pos>31){pos=0;round=1}
  }
  return {q,write(o,[h,l,d],t){
   this.update(t);const a=h<<8|l;if(a>=0x800)return;m[a]=d
   if(a===0x160&&d&1){for(const x of s)x.on=false;return}
   if(a<0x100||a>=0x160)return;const c=a-0x100>>4,r=a&15
   if(r===0){s[c].on=d>127;s[c].start=t;if(c===4){sweep=pos=round=0}}
   if(r===4)s[c].t=t
   if(c===4&&(r===2||r===3))eff=freq(4)
  },update(t){
   while(last+TICK<=t){last+=TICK;tick()}
   for(let c=0;c<6;c++){
    const x=q[c],lr=Math.max(R(c,1)>>4,R(c,1)&15),e0=R(c,4),e1=R(c,5);let e=e0>>4
    if(e1&1){const n=Math.floor((t-Math.max(s[c].t,s[c].start*(e1&2?1:0)))/44100/(((e0&7)+1)*.01536)),up=e0&8,left=up?15-e:e;e=n<=left?(up?e+n:e-n):e1&2?(up?e+(n-left-1)%(left+1):e-(n-left-1)%(left+1)):up?15:0}
    const on=s[c].on&&!(R(c,0)&32&&(t-s[c].start)/44100>((R(c,0)&31)+1)*.00384),f=c===4?eff:freq(c);x.att=dbOf(lr*e,225)
    if(c<5){const b=(R(c,6)&7)*32,w=Array.from(m.subarray(b,b+32),y=>(y&63)/31.5-1);if(b>=0xa0){x.tone=false;continue}const flat=w.every(y=>y===w[0]);x.hz=clk/32/(2048-f);x.tone=on&&!flat;x.wave=flat?null:ymWave(w)}
    else{ // the noise repeats every 32767 steps, or so soon that it is a note
     const tap=e1>>4&7,z=clk/10/(2048-f),w=tap>3?VSU_LOOP(tap):null;x.noise=on&&!w;x.tone=on&&!!w;x.wave=w;x.nhz=z;if(w)x.hz=z/ymWaves.get(w).length
    }
   }
  }}
 }
}
const TONE_CMD={0x50:['sn',0x0c],0x30:['sn',0x0c],0xb4:['nes',0x84],0xb3:['gb',0x80],0xb9:['huc',0xa4],0xd2:['scc',0x9c],0xbd:['saa',0xc8],0xbc:['ws',0xc0],0xc6:['ws',0xc0],0xc7:['vsu',0xc4]}
const TONE_NAMES={sn:'PSG SN76489',nes:'NES APU',gb:'GAME BOY',huc:'HUC6280',scc:'SCC',saa:'SAA1099',ws:'WONDERSWAN',vsu:'VSU',ay:'AY-3-8910'}
// FM patch for a wave: two pairs of operators (algorithm 4) fitted to its first 24 harmonics.
// Returns [fb/alg, operators] where the carrier levels belong to a wave of full scale.
const ymPatches=new Map()
function ymPatch(key){
 if(ymPatches.has(key))return ymPatches.get(key)
 const w=ymWaves.get(key),N=128,H=24,T=new Float32Array(H+1);ymPatch.trig??=Array.from({length:H+1},(_,h)=>[0,1].map(q=>Float32Array.from({length:N},(_,i)=>(q?Math.sin:Math.cos)(2*Math.PI*h*i/N)*2/N)))
 for(let h=1;h<=H;h++){let a=0,b=0;for(let i=0;i<w.length;i++){const p=2*Math.PI*h*(i+.5)/w.length;a+=w[i]*Math.cos(p);b+=w[i]*Math.sin(p)}const z=Math.PI*h/w.length;T[h]=Math.hypot(a,b)*2/w.length*Math.abs(Math.sin(z)/z)} // the chips hold every step
 const all=T.reduce((s,x)=>s+x*x,1e-9),sin=ymPatch.sin??=Float32Array.from({length:4096},(_,i)=>Math.sin(2*Math.PI*i/4096)),y=new Float32Array(N)
 // x: [carrier multiple, modulator multiple, modulator TL, amplitude] twice
 function cost(x){
  for(let i=0;i<N;i++){let s=0;for(const k of [0,4]){const I=4*10**(-x[k+2]*.75/20);s+=x[k+3]*sin[Math.floor((x[k]*i/N+I*sin[(x[k+1]*i*4096/N)&4095]+16)*4096)&4095]}y[i]=s}
  let e=0;for(let h=1;h<=H;h++){const [c,q]=ymPatch.trig[h];let a=0,b=0;for(let i=0;i<N;i++){a+=y[i]*c[i];b+=y[i]*q[i]}const d=Math.hypot(a,b)-T[h];e+=d*d*(h<4?1.5:1)}
  return e/all
 }
 let seed=7;const rnd=()=>(seed=Math.imul(seed,1103515245)+12345>>>0)/4294967296,pick=a=>a[Math.floor(rnd()*a.length)]
 const top=[...T.keys()].slice(1).sort((a,b)=>T[b]-T[a]).filter(h=>h<16).slice(0,3)
 let best=[top[0]||1,1,127,T[top[0]]||.5,top[1]||2,1,127,T[top[1]]||0],e=cost(best)
 for(let i=0;i<1400;i++){
  const x=best.slice(),wide=i<500
  if(wide){for(const k of [0,4]){x[k]=pick([1,1,2,3,top[0]||1,top[1]||1]);x[k+1]=pick([1,1,2,2,3,4,5]);x[k+2]=18+rnd()*40;x[k+3]=rnd()*1.3}}
  else{const k=pick([0,4]);const z=rnd();if(z<.4)x[k+2]=Math.max(8,Math.min(127,x[k+2]+(rnd()-.5)*12));else if(z<.85)x[k+3]=Math.max(0,x[k+3]+(rnd()-.5)*.25);else if(z<.93)x[k+1]=pick([1,2,3,4,5,6]);else x[k]=pick([1,2,3,4,5])}
  const c=cost(x);if(c<e){e=c;best=x}
 }
 const tl=a=>Math.min(127,Math.max(0,Math.round(-20*Math.log10(Math.max(1e-4,a))/.75))),o=(m,l)=>[m,l,31,0,0,15]
 // Register order S1 S3 S2 S4: pairs are S1>S2 and S3>S4.
 const r={fb:4,ops:[o(best[1],Math.round(best[2])),o(best[5],Math.round(best[6])),o(best[0],tl(best[3])),o(best[4],tl(best[7]))],error:e};ymPatches.set(key,r);return r
}
// Samples of the NES DMC as hits.
function ymDMC(list,blocks,clk,kit){
 const RATE=[428,380,340,320,286,254,226,214,190,160,142,128,106,84,72,54],mem=new Uint8Array(65536),hits=[],r=[0,0,0,0];let last=null
 const load=b=>{const a=b[0]|b[1]<<8;mem.set(b.subarray(2,2+65536-a),a)}
 for(const {type,data} of blocks)if(type===0xc2)load(data)
 for(const [t,o,x] of list){
  if(o!==0xb4)continue;const [a,d]=x
  if(a>=0x10&&a<0x14)r[a-0x10]=d
  if(a!==0x15)continue
  if(!(d&16)){if(last&&!last.stop)last.stop=t;continue}
  const at=0xc000+r[2]*64,n=r[3]*16+1,hz=(clk||1789772)/RATE[r[0]&15],key=['dmc',at,n,r[0]&15].join('_')
  if(!kit[key]){
   const w=new Float32Array(Math.floor(n*8*13983/hz));let v=64,min=0;const pcm=new Float32Array(n*8)
   for(let i=0;i<n*8;i++){v+=mem[0x8000|(at+(i>>3)&0x7fff)]>>(i&7)&1?(v<126?2:0):(v>1?-2:0);pcm[i]=v}
   const avg=pcm.reduce((s,y)=>s+y,0)/pcm.length;for(let i=0;i<w.length;i++)w[i]=(pcm[Math.floor(i*hz/13983)]-avg)/64;kit[key]={wave:w,rms:w.length>8?drumRms(w):0}
  }
  if(kit[key].rms>.01&&!(last&&!last.stop&&last.kind===key&&t-last.time<n*8/hz*44100*.9))hits.push(last={time:t,kind:key,gain:.6})
 }
 return hits
}
// Samples that PC Engine programs write straight to a channel.
function ymDDA(list,kit){
 const hits=[],run=Array.from({length:7},()=>[]),ctl=new Uint8Array(6),known=[];let sel=0,voice=0
 const close=c=>{
  const x=run[c];run[c]=[];if(x.length<80)return
  const span=(x.at(-1)[0]-x[0][0])/44100,w=new Float32Array(Math.floor(span*13983));if(w.length<200)return
  let j=0;for(let i=0;i<w.length;i++){const t=x[0][0]+i*44100/13983;while(j+1<x.length&&x[j+1][0]<=t)j++;w[i]=(x[j][1]-16)/16}
  const avg=w.reduce((s,y)=>s+y,0)/w.length;for(let i=0;i<w.length;i++)w[i]-=avg
  const like=known.find(k=>{const n=Math.min(k.w.length,w.length,1500);if(Math.abs(k.w.length-w.length)>600)return false;let a=0,b=0,z=0;for(let i=0;i<n;i+=2){a+=k.w[i]*w[i];b+=k.w[i]**2;z+=w[i]**2}return a>.85*Math.sqrt(b*z)})
  let key=like?.key;if(!key){key='dda_'+known.length;known.push({key,w});kit[key]={wave:w,rms:drumRms(w)}}
  if(kit[key].rms>.01)hits.push({time:x[0][0],kind:key,gain:.55})
 }
 for(const [t,o,x] of list){
  if(o===0xbc){ // the voice of the WonderSwan's second channel
   if(x[0]===0x10)voice=x[1]&32
   else if(x[0]===9&&voice){const q=run[6];if(q.length&&t-q.at(-1)[0]>220)close(6);run[6].push([t,x[1]/8])}
   continue
  }
  if(o!==0xb9)continue;const [a,d]=x
  if(a===0)sel=d&7;else if(sel<6&&a===4)ctl[sel]=d
  else if(sel<6&&a===6&&(ctl[sel]&0xc0)===0xc0){const q=run[sel];if(q.length&&t-q.at(-1)[0]>220)close(sel);run[sel].push([t,d&31])}
 }
 for(let c=0;c<7;c++)close(c);return hits.sort((a,b)=>a.time-b.time)
}

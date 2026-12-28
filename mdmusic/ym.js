// VGMs of other systems with Yamaha FM chips -> a Mega Drive VGM (YM2612 + SN76489) plus samples,
// which then takes the same path as any Mega Drive song: SGDK conversion, loop and FM ENHANCED.
//  OPN  YM2203, YM2608, YM2610: same registers; only the clock and the SSG (squares) differ.
//  OPM  YM2151: same operators in another register order; note codes instead of F-numbers.
//  OPL  YM3812, YM3526, Y8950, YMF262: two-operator voices, each on one YM2612 channel.
// Songs with more voices than the YM2612 has share its channels: a new note takes a free channel,
// else the quietest one. Rhythm parts and sample chips become PCM.
// Written from the register descriptions of the chips; checked against libvgm renderings.
const YM_OPN=7670454/144,YM_PSG=3579545/32
const YM_SSG_OFFSET=0 // dB; at 0 the PSG sits 11 dB below a full FM operator, 1 dB less than in a YM2203
const YM_OPNA_CUT=6 // YM2608/2610 with squares: FM 4.5 dB down, the squares are much louder there
const YM_CMD={0x52:['opn2',0,0],0x53:['opn2',0,1],0xa2:['opn2',1,0],0xa3:['opn2',1,1],0x54:['opm',0,0],0xa4:['opm',1,0],0x55:['opn',0,0],0xa5:['opn',1,0],0x56:['opna',0,0],0x57:['opna',0,1],0xa6:['opna',1,0],0xa7:['opna',1,1],0x58:['opnb',0,0],0x59:['opnb',0,1],0xa8:['opnb',1,0],0xa9:['opnb',1,1],0x5a:['opl2',0,0],0xaa:['opl2',1,0],0x5b:['opl',0,0],0xab:['opl',1,0],0x5c:['opl',0,0],0xac:['opl',1,0],0x5e:['opl3',0,0],0x5f:['opl3',0,1],0xae:['opl3',1,0],0xaf:['opl3',1,1]}
const YM_NAMES={opn2:'YM2612',opm:'YM2151',opn:'YM2203',opna:'YM2608',opnb:'YM2610',opl2:'YM3812',opl:'YM3526',opl3:'YMF262'}
const YM_CLOCK={opn2:0x2c,opm:0x30,opn:0x44,opna:0x48,opnb:0x4c,opl2:0x50,opl:0x54,opl3:0x5c}
const YM_CARRIERS=[[3],[3],[3],[3],[2,3],[1,2,3],[1,2,3],[0,1,2,3]] // register order S1 S3 S2 S4
const YM_KIT={0:'kick',1:'snare',2:'crash',3:'hat',4:'tom3',5:'stick'} // YM2608 rhythm
// Which chips play; null when the song belongs to another converter.
function ymChips(b){
 const n=vgmScan(b);if(n[0x51]>8)return null
 // Some arcade boards log their DAC as a YM2612 without notes.
 // Boards with two YM2612, or one beside an RF5C68 (Sega System 18 and 32), are not a Mega Drive.
 const twin=n[0xa2]+n[0xa3]>8||n[0xb0]>8&&n[0x52]+n[0x53]>8
 if(!twin&&n[0x52]+n[0x53]>8&&(!n[0x54]||ymKeys(b)))return null
 const found=new Set();for(const c in YM_CMD)if(n[c]>8&&(twin||YM_CMD[c][0]!=='opn2'))found.add(YM_CMD[c][0])
 if(n[0xd0]>8&&ymOPL4FM(b))found.add('opl3')
 const v=new DataView(b.buffer,b.byteOffset,b.length),sn=v.getUint32(12,true)&0x3fffffff,tones=Object.keys(TONE_CMD).some(c=>c!=='80'&&c!=='48'&&n[c]>8)||n[0xa0]>8||n[0x50]>8&&(sn<3500000||sn>3600000)
 if(!found.size&&(!tones||n[0x52]+n[0x53]>8))return null
 return [...found]
}
// Songs with NES or PC Engine samples: those are found by the translator itself.
const ymTones=b=>{const n=vgmScan(b);return Object.keys(TONE_CMD).some(c=>n[c]>8)}
// Does a YMF278B song use the FM half? Most play samples only and are recorded whole.
function ymOPL4FM(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64,k=0
 while(p<b.length&&b[p]!==0x66){const n=vgmLength(b,p);if(!n)break;if(b[p]===0xd0&&b[p+1]<2&&b[p+2]>=0xb0&&b[p+2]<0xb9&&b[p+3]&32)k++;p+=n}
 return k>0
}
function ymKeys(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 while(p<b.length&&b[p]!==0x66){const n=vgmLength(b,p);if(!n)break;if(b[p]===0x52&&b[p+1]===0x28&&b[p+2]>15)return true;p+=n}
 return false
}
function ymTranslate(b,kit,{track=false,drums=false,watch=null}={}){ // drums: leave FM6 to the DAC. watch(time, voices): the state of every tone voice
 const names=ymChips(b);if(!names)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),version=u(8),start=version>=0x150&&u(52)?52+u(52):64
 const head=p=>p+4<=start?u(p):0,clock=c=>(head(YM_CLOCK[c])||(c==='opl'?head(0x58):c==='opl3'?Math.round((head(0x60)&0x3fffffff)*288/684):0))&0x3fffffff
 const loopAt=u(28)?28+u(28):-1,seen=vgmScan(b)
 const kinds=[...new Set(Object.entries(TONE_CMD).filter(([c])=>seen[c]>8).map(([,x])=>x[0]))],label=[...names.map(c=>YM_NAMES[c]),...kinds.map(k=>TONE_NAMES[k]),...seen[0xa0]>8?[TONE_NAMES.ay]:[]],chip=label.join(' + ')
 for(const c of names)if(!clock(c))throw Error(YM_NAMES[c]+' sem clock no cabeçalho')
 // 1. Commands.
 const list=[],blocks=[];let p=start,time=0,loop=-1,done=false
 while(p<b.length){
  if(p===loopAt)loop=time
  const o=b[p],n=vgmLength(b,p);if(!n||p+n>b.length)break
  if(o===0x66){done=true;break}
  if(o===0x61)time+=v.getUint16(p+1,true)
  else if(o===0x62)time+=735
  else if(o===0x63)time+=882
  else if(o>=0x70&&o<0x80)time+=o-0x6f
  else if(YM_CMD[o])list.push([time,o,b[p+1],b[p+2]])
  else if(o===0xd0){if(b[p+1]<2)list.push([time,0x5e+b[p+1],b[p+2],b[p+3]])} // OPL4: its FM half
  else if(o===0xa0)list.push([time,o,b[p+1],b[p+2]])
  else if(o===0x67)blocks.push({type:b[p+2],data:b.subarray(p+7,p+n)})
  else if(o>=0x90&&o<=0x95||o===0xb7||o===0xb8||o===0xc0||TONE_CMD[o])list.push([time,o,b.subarray(p+1,p+n)])
  p+=n;if(time>44100*1200||list.length>4e6)throw Error(chip+' · faixa muito longa')
 }
 if(!time)throw Error('VGM incompleto')
 const total=time
 // 2. Voices.
 const voices=[],squares=[],hits=[],notes=[],sampleKit={},pcm=track?[]:ymSamples(list,blocks,head,sampleKit)
 for(const h of pcm)hits.push(h)
 if(!track&&kinds.includes('nes'))hits.push(...ymDMC(list,blocks,head(0x84)&0x3fffffff,sampleKit))
 if(!track&&(kinds.includes('huc')||kinds.includes('ws')))hits.push(...ymDDA(list,sampleKit))
 const op=()=>[1,127,31,0,0,15] // DT/MUL, TL, KS/AR, AM/D1R, D2R, SL/RR
 const addVoice=x=>{const o={ops:[op(),op(),op(),op()],fb:0,pan:0xc0,hz:0,key:0,phys:-1,off:-1e9,since:-1e9,...x};voices.push(o);return o}
 const addSquare=x=>{const o={per:0,hz:0,att:99,noise:false,npsg:-1,...x};squares.push(o);return o}
 const chips=[]
 const shift=(rate,r)=>r?Math.max(1,Math.min(31,Math.round(r+2*rate))):0,shiftRR=(rate,r)=>Math.max(0,Math.min(15,Math.round(r+rate)))
 for(const c of names)for(const id of [0,1]){
  if(!list.some(e=>YM_CMD[e[1]]?.[0]===c&&YM_CMD[e[1]][1]===id))continue
  const k=clock(c),x={c,id,k,reg:[new Uint8Array(256),new Uint8Array(256)]}
  if(c==='opm'){x.v=Array.from({length:8},()=>addVoice({}));x.rate=Math.log2(k/64/YM_OPN)}
  else if(c.startsWith('opn')){x.fs=k/(c==='opn'?72:144);x.v=Array.from({length:c==='opn'?3:6},()=>addVoice({}));x.rate=Math.log2(x.fs/YM_OPN);if(c!=='opn2')x.ssg=ymSSG(k/(c==='opn'?32:64),addSquare);x.special=0}
  else{x.fs=c==='opl3'?k/288:k/72;x.v=Array.from({length:c==='opl3'?18:9},()=>addVoice({two:true}));x.rate=Math.log2(x.fs/YM_OPN);x.m=x.v.map(()=>[0,0])}
  if(Math.abs(x.rate)<.25)x.rate=0
  chips.push(x)
 }
 const chipOf=new Map();for(const cmd in YM_CMD){const [c,id]=YM_CMD[cmd];const x=chips.find(x=>x.c===c&&x.id===id);if(x)chipOf.set(+cmd,x)}
 let ay=null;const sn=[]
 if(list.some(e=>e[1]===0xa0)){const k=(head(0x74)&0x3fffffff||1789772)/(start>0x79&&b[0x79]&16?2:1);ay=[0,1].map(()=>ymSSG(k/16,addSquare))}
 // Voices that never play do not count.
 const sounding=ymUsed(list,chipOf)
 const sources=new Map(),makeTones=add=>kinds.flatMap(k=>{const [c,[,p]]=Object.entries(TONE_CMD).find(([,x])=>x[0]===k),clk=head(p);const two=Array.from({length:clk>>>30&1&&k!=='scc'?2:1},(_,i)=>[k+i,TONE_CHIPS[k](add,clk&0x3fffffff,b,blocks)]);if(k==='sn'&&clk>>>31&&two[1]){two[0][1].mate=two[1][1];two[1][1].mate=two[0][1];two[1][1].noisy=true}return two})
 for(const [k,x] of makeTones(addSquare))sources.set(k,x)
 // The second chip of a pair has the top bit of the register number set.
 const toneWrite=(map,o,q,t)=>{const k=TONE_CMD[o][0],x=map.get(k+((k==='sn'?o===0x30:q[0]>>7)&&map.has(k+1)?1:0));x.write(o,['ws','vsu','sn','k5289','msm5232','mikey'].includes(k)?q:[q[0]&127,...q.subarray(1)],t)}
 const rhythm=chips.some(x=>x.c.startsWith('opl')&&list.some(e=>chipOf.get(e[1])===x&&YM_CMD[e[1]][2]===0&&e[2]===0xbd&&e[3]&32&&e[3]&31)||x.c==='opna'&&list.some(e=>chipOf.get(e[1])===x&&!YM_CMD[e[1]][2]&&e[2]===0x10&&!(e[3]&128)&&e[3]&63))
 const dac=track||drums||rhythm||hits.length>0,physN=dac?5:6,phys=Array.from({length:physN},()=>({owner:null,cache:new Map(),keyed:0}))
 const special=chips.find(x=>x.v&&x.c.startsWith('opn')&&list.some(e=>chipOf.get(e[1])===x&&!YM_CMD[e[1]][2]&&e[2]===0x27&&e[3]&0xc0))
 for(const x of chips)if((x.c==='opna'||x.c==='opnb')&&list.some(e=>chipOf.get(e[1])===x&&!YM_CMD[e[1]][2]&&e[2]>7&&e[2]<11&&e[3]&31))for(const q of x.v)q.cut=YM_OPNA_CUT
 if(names.length>1)for(const q of voices)q.cut=Math.max(q.cut||0,5)
 const live=voices.filter(x=>sounding.has(x)),fixed=live.length<=physN
 // 3. Output.
 const out=[];let sent=0,loopPos=-1
 const wait=t=>{let n=t-sent;sent=t;while(n>0){const k=Math.min(n,65535);if(k===735)out.push(0x62);else if(k<=16)out.push(0x6f+k);else out.push(0x61,k&255,k>>8);n-=k}}
 const psg=d=>out.push(0x50,d)
 const fmw=(ch,r,d)=>{const q=phys[ch],k=r;if(q.cache.get(k)===d)return;q.cache.set(k,d);out.push(ch>2?0x53:0x52,r+ch%3,d)}
 const raw=(port,r,d)=>out.push(port?0x53:0x52,r,d)
 const keyw=(ch,m)=>{phys[ch].keyed=m;out.push(0x52,0x28,m<<4|(ch>2?ch+1:ch))}
 const REG=[0x30,0x40,0x50,0x60,0x70,0x80]
 const pitch=hz=>{let f=hz/YM_OPN*2**21,bl=0;while(f>1234&&bl<7){f/=2;bl++}return bl<<11|Math.min(2047,Math.round(f))}
 const sendPitch=x=>{if(x.phys<0||!x.hz)return;const f=pitch(x.hz),q=phys[x.phys];if(q.f===f)return;q.f=f;out.push(x.phys>2?0x53:0x52,0xa4+x.phys%3,f>>8,x.phys>2?0x53:0x52,0xa0+x.phys%3,f&255)}
 const sendOp=(x,i,j)=>{if(x.phys>=0)fmw(x.phys,REG[j]+i*4,j===1&&x.cut&&YM_CARRIERS[x.fb&7].includes(i)?Math.min(127,x.ops[i][1]+x.cut):x.ops[i][j])}
 const sendAll=x=>{for(let j=0;j<6;j++)for(let i=0;i<4;i++)sendOp(x,i,j);fmw(x.phys,0xb0,x.fb);fmw(x.phys,0xb4,x.pan);sendPitch(x)}
 const loud=x=>Math.min(...YM_CARRIERS[x.fb&7].map(i=>x.ops[i][1]))
 function take(x,t){
  if(x.phys>=0&&phys[x.phys].owner===x)return true
  let c=-1
  if(special&&x===special.v[2])c=2
  else if(fixed){const taken=new Set(phys.flatMap((q,i)=>q.owner?[i]:[]));if(special)taken.add(2);c=phys.findIndex((q,i)=>!taken.has(i))}
  if(c<0){
   // Free channels first, the one released longest ago; then the quietest and oldest note.
   let best=Infinity
   phys.forEach((q,i)=>{if(special&&i===2)return;const o=q.owner,s=!o?-1e12:!o.key?-1e9+o.off:(127-loud(o))*2e4-(t-o.since)*.4+1e7;if(s<best){best=s;c=i}})
   const o=phys[c].owner;if(o?.key&&loud(x)>loud(o)+20)return false
  }
  const q=phys[c];if(q.owner){q.owner.phys=-1;if(q.keyed)keyw(c,0)}
  q.owner=x;x.phys=c;q.f=-1;return true
 }
 function key(x,m,t){
  if(m===x.key)return
  if(m&&!x.key||m&~x.key){
   notes.push({time:t});x.since=t;const had=x.key;x.key=m
   if(!take(x,t))return
   sendAll(x);if(had&&phys[x.phys].keyed)keyw(x.phys,had&m);keyw(x.phys,m);return
  }
  x.key=m;if(!m)x.off=t
  if(x.phys>=0)keyw(x.phys,m)
 }
 // Squares: PSG tones while there are any, spare YM2612 channels for the notes the PSG cannot reach.
 // Which voices need the YM2612: low notes and waves other than a square. A dry run tells.
 const spare=fixed?physN-live.length:0,stat=squares.map(()=>({n:0,deep:0,shaped:0}));let top=99
 {
  const map=new Map(makeTones(()=>({ghost:true}))),ghosts=[...map.values()].flatMap(x=>x.q),real=[...sources.values()].flatMap(x=>x.q)
  if(map.size){let i=0;for(let t=0;t<total;t+=735){while(i<list.length&&list[i][0]<=t){const [,o,q]=list[i++];if(TONE_CMD[o])toneWrite(map,o,q,list[i-1][0])}for(const x of map.values())x.update(t);ghosts.forEach((g,k)=>{if(!g.tone||g.att>=40)return;top=Math.min(top,g.att);const z=stat[squares.indexOf(real[k])];z.n++;if(g.hz<109)z.deep++;if(g.wave)z.shaped++})}}
  for(const [k,q] of squares.entries())if(q.ssg){stat[k].n=1;stat[k].deep=ymDeep(q,list,chipOf,ay)?1:0}
 }
 // Chips with several volume controls in a row are often far from full scale: bring them up.
 const quiet=top<90?Math.max(0,Math.min(14,top)):0,OFF=YM_SSG_OFFSET-quiet
 const used=squares.map((q,k)=>({q,...stat[k]})).filter(x=>x.n),want=used.filter(x=>x.deep>x.n*.03||x.shaped>x.n*.1).sort((a,b)=>b.n-a.n),rest=used.filter(x=>!want.includes(x)).sort((a,b)=>b.n-a.n)
 const onFM=want.slice(0,spare),onPSG=[...rest,...want.slice(spare)];while(onPSG.length>3&&onFM.length<spare)onFM.push(onPSG.shift())
 for(const {q} of onFM)q.fm=addVoice({fb:7,ops:[[1,127,31,0,0,15],[3,127,31,0,0,15],[5,127,31,0,0,15],[7,127,31,0,0,15]]})
 const free3=onPSG.length<3
 const tone=[null,null,null],tv=[-1,-1,-1],tp=[-1,-1,-1];let nv=-1,nm=-1
 function squaresOut(t,force){
  if(force){tv.fill(-1);tp.fill(-1);nv=nm=-1}
  let natt=99,nper=0
  for(const s of [...ay||[],...chips.map(x=>x.ssg).filter(Boolean),...sources.values()])s.update(t)
  watch?.(t,squares)
  for(const q of squares){
   const on=q.att<40&&q.tone&&q.hz>20&&q.hz<14000
   if(q.noise&&q.att<natt){natt=q.att;nper=q.nhz}
   if(q.fm){
    const shape=q.wave||(q.ssg||sources.size?YM_SQUARE:null)
    if(on&&shape){
     const k=q.fm;k.hz=q.hz;sendPitch(k)
     if(k.wave!==shape){k.wave=shape;const p=ymPatch(shape);k.base=p.ops.map(x=>x[1]);k.ops=p.ops.map(x=>[...x]);k.fb=p.fb;if(k.phys>=0)sendAll(k)}
     for(const i of [2,3]){k.ops[i][1]=Math.min(127,Math.max(0,Math.round(k.base[i]+(q.att+OFF+12.3)/.75)));sendOp(k,i,1)}
    }else if(on){if(q.fm.wave){q.fm.wave=null;q.fm.fb=7;q.fm.ops=[1,3,5,7].map(m=>[m,127,31,0,0,15]);if(q.fm.phys>=0)sendAll(q.fm)}q.fm.hz=q.hz;sendPitch(q.fm);const tl=i=>Math.min(127,Math.round([0,13,19,23][i]+(q.att+OFF+10.2)/.75));for(let i=0;i<4;i++){q.fm.ops[i][1]=tl(i);sendOp(q.fm,i,1)}}
    key(q.fm,on?15:0,t);continue
   }
   if(!on&&q.npsg>=0){tone[q.npsg]=null;q.npsg=-1}
   if(on&&q.npsg<0){let c=tone.indexOf(null);if(c===2&&free3)c=-1;if(c<0){c=tone.reduce((a,x,i)=>(x?.att??-99)>(tone[a]?.att??-99)?i:a,0);if(tone[c]&&tone[c].att>q.att+3)tone[c].npsg=-1;else c=-1}if(c>=0){tone[c]=q;q.npsg=c}}
  }
  tone.forEach((q,c)=>{
   const vol=q?Math.min(15,Math.max(0,Math.round((q.att+OFF)/2))):15
   if(q&&vol<15){let n=Math.round(YM_PSG/q.hz);while(n>1023)n=Math.round(n/2);if(n!==tp[c]){tp[c]=n;psg(0x80|c<<5|n&15);psg(n>>4)}}
   if(vol!==tv[c]){tv[c]=vol;psg(0x90|c<<5|vol)}
  })
  const vol=natt<40?Math.min(15,Math.max(0,Math.round((natt+OFF)/2))):15
  if(vol<15){if(free3){const n=Math.max(1,Math.min(1023,Math.round(YM_PSG/nper)));if(n!==tp[2]){tp[2]=n;psg(0xc0|n&15);psg(n>>4)}if(nm!==7){nm=7;psg(0xe7)}}else{const m=nper>5000?4:nper>2500?5:6;if(m!==nm){nm=m;psg(0xe0|m)}}}
  if(vol!==nv){nv=vol;psg(0xf0|vol)}
 }
 // 4. Play the registers.
 raw(0,0x22,0);raw(0,0x27,0);raw(0,0x2b,0);for(let c=0;c<6;c++){out.push(0x52,0x28,c>2?c+1:c)}
 for(let c=0;c<4;c++)psg(0x9f|c<<5)
 let i=0,frame=0
 const hasSquares=squares.length>0,forceLoop=()=>{
  loopPos=out.length
  phys.forEach((q,c)=>{q.cache.clear();q.f=-1;if(q.owner)sendAll(q.owner);keyw(c,q.owner?.key||0)})
  if(special)raw(0,0x27,special.special);if(hasSquares)squaresOut(loop,true)
 }
 let looped=loop<0;const lfo={v:-1}
 const setLFO=d=>{if(lfo.v!==d){lfo.v=d;raw(0,0x22,d)}}
 const api={key,sendOp,sendPitch,fmw,raw,hits,setLFO,shift,shiftRR,special,phys}
 while(i<list.length||time>frame){
  const t=i<list.length?list[i][0]:total
  // Envelopes of the squares move 60 times a second.
  while(hasSquares&&frame+735<t){frame+=735;if(!looped&&loop<=frame){wait(loop);forceLoop();looped=true}wait(frame);squaresOut(frame)}
  if(!looped&&loop<=t){wait(loop);forceLoop();looped=true}
  if(i>=list.length)break
  wait(t)
  for(;i<list.length&&list[i][0]===t;i++){
   const [,o,r,d]=list[i],x=chipOf.get(o)
   if(x){const port=YM_CMD[o][2];x.reg[port][r]=d
    if(x.c==='opm')ymOPM(x,r,d,t,api);else if(x.c.startsWith('opn'))ymOPN(x,port,r,d,t,api);else ymOPL(x,port,r,d,t,api)}
   else if(o===0xa0&&ay)ay[r>>7].write(r&15,d)
   else if(TONE_CMD[o])toneWrite(sources,o,r,t)
  }
  if(hasSquares)squaresOut(t)
 }
 wait(total);out.push(0x66)
 const h=new Uint8Array(256+out.length),w=new DataView(h.buffer);h.set([86,103,109,32]);w.setUint32(4,h.length-4,true);w.setUint32(8,0x160,true);w.setUint32(12,3579545,true);w.setUint32(24,total,true)
 if(loopPos>=0&&total>loop){w.setUint32(28,256+loopPos-28,true);w.setUint32(32,total-loop,true)}
 w.setUint32(36,60,true);w.setUint16(40,9,true);h[42]=16;w.setUint32(44,7670454,true);w.setUint32(52,256-52,true);h.set(out,256)
 ymTranslate.info={chip,voices:live.length,squares:squares.length,fm:onFM.length,psg:onPSG.length,hits:hits.length,kinds:new Set(hits.map(h=>h.kind)).size,fixed}
 return {vgm:h,chip,hits,notes,total,loop,kit:{...kit,...sampleKit},op:names.length?Math.min(...names.map(c=>c==='opm'||c==='opn'||c==='opn2'?.5:.125*(c.startsWith('opl')?1:2))):.5,cut:voices.some(x=>x.cut)}
}
// Voices that ever get a key-on.
function ymUsed(list,chipOf){
 const s=new Set()
 for(const [,o,r,d] of list){
  const x=chipOf.get(o);if(!x)continue;const port=YM_CMD[o][2]
  if(x.c==='opm'){if(r===8&&d&0x78)s.add(x.v[d&7])}
  else if(x.c.startsWith('opn')){if(r===0x28&&!port&&d>>4&&(d&3)<3&&(x.c!=='opn'||!(d&4)))s.add(x.v[(d&3)+(d&4?3:0)])}
  else{x.reg[port][r]=d;if(r>=0xb0&&r<0xb9&&d&32&&!(r>0xb5&&!port&&x.reg[0][0xbd]&32))s.add(x.v[r-0xb0+port*9])}
 }
 for(const x of chipOf.values())x.reg.forEach(r=>r.fill(0))
 return s
}
// Three squares and a noise: YM2149/AY-3-8910, alone or inside an OPN chip. base = Hz x period.
function ymSSG(base,add){
 const reg=new Uint8Array(16),hz=p=>base/Math.max(1,p),q=[0,1,2].map(c=>add({ssg:true})),env={t:0}
 const level=v=>v>0?(15-v)*3:99
 function envelope(t){
  const s=reg[13],per=Math.max(1,reg[11]|reg[12]<<8),n=(t-env.t)/44100*base/per // steps of 1/16 ramp
  const k=Math.floor(n/16),pos=Math.min(15,Math.floor(n)%16),up=!!(s&4)
  if(k<1)return up?pos:15-pos
  if(!(s&8))return 0
  const hold=s&1,alt=s&2
  if(hold)return up!==!!alt?15:0
  return (up!==!!(alt&&k&1))?pos:15-pos
 }
 return {reg,q,hz,write(r,d){reg[r]=d;if(r===13)env.t=this.now||0},update(t){
  this.now=t
  for(let c=0;c<3;c++){
   const x=q[c],v=reg[8+c];x.hz=base/Math.max(1,reg[c*2]|(reg[c*2+1]&15)<<8);x.tone=!(reg[7]>>c&1);x.noise=!(reg[7]>>(3+c)&1);x.nhz=base/Math.max(1,reg[6]&31)
   x.att=level(v&16?envelope(t):v&15)
  }
 }}
}
// Squares that play notes below the range of the PSG (109 Hz).
function ymDeep(q,list,chipOf,ay){
 if(!q.ssg)return false
 if(!ymDeep.cache||ymDeep.list!==list){
  ymDeep.list=list;const found=ymDeep.cache=new Set(),src=new Map()
  for(const [t,o,r,d] of list){
   const x=chipOf.get(o),real=x?.ssg&&!YM_CMD[o][2]&&r<16?x.ssg:o===0xa0&&ay?ay[r>>7]:null;if(!real||(r&127)>15)continue
   if(!src.has(real)){const copy=[];src.set(real,ymSSG(0,z=>(copy.push(z),z)))}
   const m=src.get(real).reg;m[r&15]=d
   for(let c=0;c<3;c++)if((m[8+c]&31)&&!(m[7]>>c&1)&&real.hz(m[c*2]|(m[c*2+1]&15)<<8)<109)found.add(real.q[c])
  }
 }
 return ymDeep.cache.has(q)
}
const ymNear=(a,x)=>a.reduce((b,y,i)=>Math.abs(y-x)<Math.abs(a[b]-x)?i:b,0)
const YM_LFO=[3.98,5.56,6.02,6.37,6.88,9.63,48.1,72.2],YM_PMS=[0,3.4,6.7,10,14,20,40,80],YM_AMS=[0,1.4,5.9,11.8]
function ymOPN(x,port,r,d,t,a){
 if(x.c==='opn2'&&!port&&r>0x28&&r<0x30)return
 if(!port){
  if(r<16){if(!x.ssg)return;x.ssg.now=t;x.ssg.write(r,d);return}
  if(x.c==='opna'&&r>=0x10&&r<0x1e){
   if(r===0x10&&!(d&128))for(let k=0;k<6;k++)if(d>>k&1)a.hits.push({time:t,kind:YM_KIT[k],gain:10**(-((63-(x.reg[0][0x11]&63))+(31-(x.reg[0][0x18+k]&31)))*.75/20)*1.1})
   return
  }
  if(r===0x22){if(x.c!=='opn')a.setLFO(d&15);return}
  if(r===0x27){if(x===a.special){x.special=d&0xc0;a.raw(0,0x27,x.special)}return}
  if(r===0x28){const c=d&3;if(c<3&&(x.c!=='opn'||!(d&4)))a.key(x.v[c+(d&4?3:0)],d>>4,t);return}
 }
 const c=r&3;if(r<0x30||c>2||port&&x.c==='opn')return
 const v=x.v[c+port*3],s=r>>2&3
 if(r<0xa0){
  const j=(r>>4)-3;let y=d
  if(j===6)return
  if(x.rate){if(j===2)y=d&0xc0|a.shift(x.rate,d&31);else if(j===3)y=d&0x80|a.shift(x.rate,d&31);else if(j===4)y=a.shift(x.rate,d&31);else if(j===5)y=d&0xf0|a.shiftRR(x.rate,d&15)}
  v.ops[s][j]=y;a.sendOp(v,s,j)
 }else if(r<0xa8){
  if(r&4){x.latch=d;return}
  const h=x.latch||0;v.hz=(d|(h&7)<<8)*2**((h>>3&7)-1)*x.fs/2**20;a.sendPitch(v)
 }else if(r<0xb0){
  if(r&4){x.latch3=d;return}
  if(x!==a.special||port)return
  const h=x.latch3||0;let f=(d|(h&7)<<8)*2**(h>>3&7)*x.fs/YM_OPN,bl=0;while(f>1234&&bl<7){f/=2;bl++}f=Math.min(2047,Math.round(f))
  a.raw(0,r+4,bl<<3|f>>8);a.raw(0,r,f&255)
 }else if(r<0xb4){v.fb=d&63;if(v.phys>=0){a.fmw(v.phys,0xb0,v.fb);if(v.cut)for(let i=0;i<4;i++)a.sendOp(v,i,1)}}
 else if(r<0xb7&&x.c!=='opn'){v.pan=d;if(v.phys>=0)a.fmw(v.phys,0xb4,v.pan)}
}
function ymOPM(x,r,d,t,a){
 const R=x.reg[0],pan=c=>{
  const v=x.v[c],y=R[0x20+c],s=R[0x38+c],pmd=x.pmd||0,amd=x.amd||0
  const cents=[0,5,10,20,50,100,400,700][s>>4&7]*pmd/127,db=[0,23.9,47.8,95.6][s&3]*amd/127
  v.pan=(y&0x40?0x80:0)|(y&0x80?0x40:0)|(cents<2?0:Math.max(1,ymNear(YM_PMS,cents)))|(db<.7?0:Math.max(1,ymNear(YM_AMS,db)))<<4
  if(v.phys>=0)a.fmw(v.phys,0xb4,v.pan)
 }
 if(r===8){a.key(x.v[d&7],d>>3&15,t);return}
 if(r===0x18){a.setLFO(8|ymNear(YM_LFO.map(Math.log2),Math.log2(52.9*x.k/3579545)+(d-255)/16));return}
 if(r===0x19){if(d&128)x.pmd=d&127;else x.amd=d&127;for(let c=0;c<8;c++)pan(c);return}
 if(r<0x20)return
 const c=r&7,v=x.v[c]
 if(r<0x28){v.fb=d&63;if(v.phys>=0)a.fmw(v.phys,0xb0,v.fb);pan(c);return}
 if(r<0x38){
  const k=R[0x28+c],n=k&15;v.hz=440*2**((k>>4&7)-4+(n-(n>>2)-8)/12+(R[0x30+c]>>2)/768)*x.k/3579545;a.sendPitch(v);return
 }
 if(r<0x40){pan(c);return}
 const s=r>>3&3,g=r-0x40>>5,o=v.ops[s],put=(j,y)=>{o[j]=y;a.sendOp(v,s,j)}
 if(g===0||g===4){
  const m=R[0x40+(s<<3)+c],e=R[0xc0+(s<<3)+c],k=(m&15||.5)*[1,1.414,1.581,1.732][e>>6]
  put(0,m&0x70|(k<.6?0:Math.min(15,Math.round(k))));put(4,x.rate?a.shift(x.rate,e&31):e&31)
 }
 else if(g===1)put(1,d&127)
 else if(g===2)put(2,d&0xc0|(x.rate?a.shift(x.rate,d&31):d&31))
 else if(g===3)put(3,d&0x80|(x.rate?a.shift(x.rate,d&31):d&31))
 else put(5,d&0xf0|(x.rate?a.shiftRR(x.rate,d&15):d&15))
}
const YM_OPL_KSL=[0,32,40,45,48,51,53,55,56,58,59,60,61,62,63,64]
const YM_OPL_SLOT=[0,1,2,8,9,10,16,17,18]
function ymOPL(x,port,r,d,t,a){
 const R=x.reg[port]
 if(!port&&r===0xbd){
  const on=d&32?d&31&~(x.drums||0):0;x.drums=d&32?d&31:0
  const hit=(bit,kind,reg,db)=>{if(on&bit)a.hits.push({time:t,kind,gain:10**(-((R[reg]&63)*.75+db)/20)})}
  hit(16,'kick',0x53,0);hit(8,'snare',0x54,1);hit(4,'tom3',0x52,2);hit(2,'crash',0x55,8);hit(1,'hat',0x51,8)
  return
 }
 let c=-1
 if(r>=0xa0&&r<0xc9&&(r&15)<9)c=r&15
 else{const o=r&31;if((r>=0x20&&r<0xa0||r>=0xe0&&r<0xf6)&&o<0x16&&(o&7)<6)c=(o>>3)*3+(o&7)%3}
 if(c<0||x.drums!==undefined&&!port&&c>5&&x.reg[0][0xbd]&32)return
 const v=x.v[c+port*9],s=YM_OPL_SLOT[c],fnum=R[0xa0+c]|(R[0xb0+c]&3)<<8,block=R[0xb0+c]>>2&7,on=R[0xb0+c]>>5&1
 if(r<0xa0||r>=0xc0||r>=0xb0&&on&&!v.key){
  const con=R[0xc0+c]&1,o3=x.c==='opl3'&&x.reg[1][5]&1
  let vib=0
  const op=(k,carrier)=>{
   const m=R[0x20+k],tl=R[0x40+k],ad=R[0x60+k],sr=R[0x80+k],w=R[0xe0+k]&(x.c==='opl'?0:x.c==='opl3'?7:3),ks=m&16?0x80:0;vib|=m&64
   const ksl=Math.max(0,(YM_OPL_KSL[fnum>>6]<<2)-(8-block<<5))/4/[1e9,2,4,1][tl>>6]
   const rate=(q,add)=>q?a.shift(x.rate,Math.min(31,2*q+add)):0,rr=a.shiftRR(x.rate,sr&15)
   const mul=[0,1,2,3,4,5,6,7,8,9,10,10,12,12,15,15][m&15],twice=w===2||w===3||w===4?Math.min(15,mul?mul*2:1):mul
   return [twice,Math.min(127,Math.round((tl&63)+ksl+(w===1||w>3?(carrier?8:4):w>1&&carrier?4:0))),ks|rate(ad>>4,2),rate(ad&15,1),m&32?0:rate(sr&15,1),sr&0xf0|rr]
  }
  const m=op(s,con),q=op(s+3,true),off=[1,127,31,0,0,15]
  v.ops=con?[m,q,off,off]:[m,off,q,off];v.fb=(R[0xc0+c]>>1&7)<<3|(con?7:4)
  v.pan=(o3?(R[0xc0+c]&16?0x80:0)|(R[0xc0+c]&32?0x40:0):0xc0)|(vib?2:0);if(vib)a.setLFO(10)
  if(v.phys>=0){for(let i=0;i<4;i++)for(let j=0;j<6;j++)a.sendOp(v,i,j);a.fmw(v.phys,0xb0,v.fb);a.fmw(v.phys,0xb4,v.pan)}
 }
 if(r>=0xa0&&r<0xc0){v.hz=fnum*2**(block-20)*x.fs;a.sendPitch(v)}
 if(r>=0xb0&&r<0xc0)a.key(v,on?15:0,t)
}
// Sample chips as hits of extra kit pieces: OKIM6258 (X68000), OKIM6295, Sega PCM.
function ymSamples(list,blocks,head,kit){
 const hits=[],RATE=13983
 const adpcm=(b,from,n,low)=>{
  const out=new Float32Array(n*2);let s=0,i=0
  for(let k=0;k<n*2;k++){
   const y=b[from+(k>>1)],c=(k&1)!==+low?y&15:y>>4,step=Math.floor(16*1.1**i);let e=step>>3
   if(c&1)e+=step>>2;if(c&2)e+=step>>1;if(c&4)e+=step
   s=Math.max(-2048,Math.min(2047,c&8?s-e:s+e));i=Math.max(0,Math.min(48,i+[-1,-1,-1,-1,2,4,6,8][c&7]));out[k]=s/2048
  }
  return out
 }
 const resample=(x,rate)=>{
  // Average when going down, so that hiss does not fold back.
  const k=rate/RATE,n=Math.min(Math.floor(x.length/k),RATE*4),o=new Float32Array(n)
  for(let i=0;i<n;i++){const a=i*k,b=a+Math.max(1,k);let s=0,w=0;for(let j=Math.floor(a);j<b&&j<x.length;j++){const q=Math.min(b,j+1)-Math.max(a,j);s+=x[j]*q;w+=q}o[i]=w?s/w:0}
  return o
 }
 const piece=(key,make)=>{if(!kit[key]){const wave=make();kit[key]={wave,rms:wave.length>8?drumRms(wave):0}}return kit[key].wave.length>64&&kit[key].rms>.004}
 // Sega PCM.
 const image=type=>{const q=blocks.filter(x=>x.type===type);if(!q.length)return null;let n=0;for(const {data:d} of q)n=Math.max(n,d[0]|d[1]<<8|d[2]<<16);const m=new Uint8Array(Math.min(n||1<<21,1<<24));for(const {data:d} of q){const a=d[4]|d[5]<<8|d[6]<<16;if(a<m.length)m.set(d.subarray(8,8+m.length-a),a)}return m}
 const sega=image(0x80),clk=head(0x38)&0x3fffffff
 if(sega&&clk){
  const face=head(0x3c),shift=face&15,mask=0x70|(face>>16&0xfc),ram=new Uint8Array(0x800)
  for(const [t,o,q] of list){
   if(o!==0xc0)continue
   const a=q[0]|q[1]<<8,old=ram[a&0x7ff];ram[a&0x7ff]=q[2]
   const c=a>>3&15,off=a&0x87;if(off!==0x86||q[2]&1)continue
   const g=i=>ram[c*8+i],bank=(g(0x86)&mask)<<shift,from=g(0x84)|g(0x85)<<8,end=(g(6)+1)<<8,delta=g(7);if(!delta||end<=from)continue
   const hz=clk/128*delta/256,key='pcm'+[bank,from,end,delta,g(0x86)&2].join('_')
   if(!piece(key,()=>{
    let x=Float32Array.from(sega.subarray(bank+from,bank+end),y=>(y-128)/128)
    if(!(g(0x86)&2)){const l=g(4)|g(5)<<8,n=Math.min(hz*.7,8e4);if(l<end&&x.length<n){const z=new Float32Array(Math.floor(n));z.set(x);const lp=sega.subarray(bank+l,bank+end);for(let i=x.length,j=0;i<z.length;i++,j=(j+1)%lp.length)z[i]=(lp[j]-128)/128*(1-(i-x.length)/(z.length-x.length));x=z}}
    return resample(x,hz)}))continue
   hits.push({time:t,kind:key,gain:Math.max(g(2)&127,g(3)&127)/127*1.4})
  }
 }
 // OKIM6295: phrases from a table in ROM, four voices.
 const oki=image(0x8b),ok=head(0x98)
 if(oki&&ok){
  let bank=0,want=-1,hz=(ok&0x3fffffff)/(ok>>>31?132:165)
  for(const [t,o,q] of list){
   if(o!==0xb8||q[0]&128)continue
   if(q[0]===0x0f)bank=q[1]<<18
   if(q[0]!==0)continue
   if(want>=0){
    const n=want*8,m=i=>oki[(i<0x40000?bank:0)+i]??0,from=(m(n)<<16|m(n+1)<<8|m(n+2))&0x3ffff,end=(m(n+3)<<16|m(n+4)<<8|m(n+5))&0x3ffff,db=[0,3.2,6,9.2,12,14.5,18,20.5,24,99,99,99,99,99,99,99][q[1]&15]
    if(q[1]>>4&&end>from&&piece('oki'+bank+'_'+want,()=>resample(adpcm(oki,bank+from,end-from+1,false),hz)))hits.push({time:t,kind:'oki'+bank+'_'+want,gain:10**(-db/20)*1.4})
    want=-1
   }else if(q[1]&128)want=q[1]&127
  }
 }
 // Blocks of data played through the stream commands: OKIM6258, or the DAC of a YM2612.
 for(const [chip,type] of [[0x17,4],[2,0]]){
  const bank=blocks.filter(x=>x.type===type);if(!bank.length||!list.some(e=>e[1]===0x93||e[1]===0x95))continue
  const at=[];let n=0;for(const x of bank){at.push(n);n+=x.data.length}
  const all=new Uint8Array(n);bank.forEach((x,i)=>all.set(x.data,at[i]));const st={}
  let last=null
  for(const [t,o,q] of list){
   if(!(o>=0x90&&o<=0x95))continue
   const s=st[q[0]]??={type:-1,hz:7812}
   if(o===0x90)s.type=q[1]&127
   if(s.type!==chip)continue
   if(o===0x92)s.hz=q[1]|q[2]<<8|q[3]<<16|q[4]<<24
   let from=-1,len=0
   if(o===0x95){const i=q[1]|q[2]<<8;if(i<bank.length){from=at[i];len=bank[i].data.length}}
   else if(o===0x93){const mode=q[5]&15,l=q[6]|q[7]<<8|q[8]<<16|q[9]<<24;from=q[1]|q[2]<<8|q[3]<<16|q[4]<<24;len=mode===1?l:mode===2?l*s.hz/1000|0:n-from}
   else if(o===0x94){if(last&&!last.stop)last.stop=t;continue}
   if(from<0||from>=n||!len||!s.hz)continue
   const key=['st',type,from,len,s.hz].join('_');if(last&&!last.stop)last.stop=t
   if(piece(key,()=>type?resample(adpcm(all,from,Math.min(len,s.hz*4,n-from),true),s.hz*2):resample(Float32Array.from(all.subarray(from,from+Math.min(len,s.hz*4)),y=>(y-128)/128),s.hz)))hits.push(last={time:t,kind:key,gain:type?1:1.4})
  }
 }
 // The same chip fed byte by byte. Cut the flow where it idles, then again where the beginning of a
 // sample already seen shows up, because a new drum interrupts the one before.
 const raw=list.filter(e=>e[1]===0xb7&&e[2][0]===1)
 if(raw.length>400){
  const idle=y=>y===0x80||y===8||y===0x88||y===0,data=Uint8Array.from(raw,e=>e[2][1]),gaps=[];for(let i=1;i<Math.min(raw.length,4000);i++)gaps.push(raw[i][0]-raw[i-1][0])
  gaps.sort((a,b)=>a-b);const hz=[3906,5208,7812].reduce((a,x)=>{const k=raw.length>2?44100/(gaps.slice(gaps.length>>2,gaps.length*3>>2).reduce((s,y)=>s+y,0)/(gaps.length>>1)):7812;return Math.abs(x-k)<Math.abs(a-k)?x:a}),segs=[]
  let from=-1,quiet=0
  for(let i=0;i<=data.length;i++){
   const pause=i===data.length||i&&raw[i][0]-raw[i-1][0]>400,off=i<data.length&&idle(data[i])
   if(from>=0&&(pause||off&&++quiet>=24)){const z=pause?i:i-quiet+1;if(z-from>=48)segs.push([from,z]);from=-1;quiet=0}
   if(i===data.length)break
   if(!off){quiet=0;if(from<0)from=i}
  }
  const SIG=24,sig=i=>{let h=0;for(let k=0;k<SIG;k++)h=Math.imul(h^data[i+k],16777619)+k|0;return h},known=new Map(),same=(a,b)=>{let k=0;while(k<SIG&&data[a+k]===data[b+k])k++;return k===SIG}
  for(const [a] of segs){const h=sig(a);if(!known.has(h))known.set(h,{at:a,best:a,len:0,count:0,id:known.size})}
  // Starts that occur once are not samples of a kit but the rest of a mix: they stay as they are.
  const parts=[]
  for(const [a,z] of segs){
   let s=a
   for(let i=a+1;i+SIG<z;i++){const k=known.get(sig(i));if(k&&same(k.at,i)&&i-s>=48){parts.push([s,i]);s=i;i+=SIG}}
   parts.push([s,z])
  }
  for(const [a,z] of parts){const k=known.get(sig(a));if(k&&z-a>k.len){k.len=z-a;k.best=a}}
  for(const [a,z] of parts){
   const k=known.get(sig(a));if(!k)continue;const key='x68_'+k.id
   if(piece(key,()=>resample(adpcm(data,k.best,Math.min(k.len,hz*4),true),hz*2)))hits.push({time:raw[a][0],kind:key,gain:1,...z-a<k.len-16?{stop:raw[z-1][0]}:{}})
  }
  ymSamples.info={hz,segs:segs.length,parts:parts.length,kinds:known.size}
 }
 for(const h of hits)if(!(h.gain>.01))h.gain=0
 return hits.filter(h=>h.gain)
}

// MIDI -> songs for the chips of the Master System: SN76489 alone, or YM2413. Used with master.js.
// MDMusic, GPL-3.0-or-later. The instruments for the programmable voice of the YM2413 come from GENMIDI of Freedoom (BSD).
const SMS_HZ=60
// Notes in steps of a 60th of a second: {c, k, v, a, z, p (program), vol: [[step, 0-1]], bend: [[step, semitones]]}
function smsNotes(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),div=v.getUint16(12)||480,ev=[],tags={};let p=8+v.getUint32(4),mark=-1,markEnd=-1
 for(let i=0;i<v.getUint16(10)&&p+8<=b.length;i++){
  const end=Math.min(b.length,p+8+v.getUint32(p+4));let q=p+8,tick=0,status=0
  const vl=()=>{let x=0;for(let j=0;j<4;j++){const a=b[q++];x=x*128+(a&127);if(!(a&128))break}return x}
  while(q<end){
   tick+=vl();const a=b[q]
   if(a===255){const type=b[q+1];q+=2;const n=vl();if(type===0x51&&n===3)ev.push([tick,0,b[q]*65536+b[q+1]*256+b[q+2]||500000])
    else if(type===6||type===1||type===7){const m=/^\W*loop[ _-]?(start|end)\W*$/i.exec(String.fromCharCode(...b.subarray(q,q+n)));if(m)ev.push([tick,m[1].toLowerCase()==='start'?1:2])}
    q+=n;if(type===47)break
   }else if(a===240||a===247){q++;const n=vl();q+=n;status=0}
   else{if(a&128){status=a;q++}const d=b[q++],e=(status&224)===192?0:b[q++];if(status>>4===11&&d===111)ev.push([tick,1]);ev.push([tick,status,d,e])}
  }
  ev.push([tick,3]);p=p+8+v.getUint32(p+4)
 }
 ev.forEach((e,i)=>e.i=i);const rank=e=>e[1]<4?0:e[1]>>4===8||e[1]>>4===9&&!e[3]?1:e[1]>>4===9?3:2;ev.sort((x,y)=>x[0]-y[0]||rank(x)-rank(y)||x.i-y.i)
 const C=Array.from({length:16},()=>({p:0,vol:100,exp:127,bend:0,range:2,rpn:[127,127],ped:false,on:new Map(),held:new Set(),V:[[0,100/127]],B:[[0,0]]})),notes=[]
 let tempo=500000,at=0,s=0,end=0
 const off=(c,k,f)=>{const n=C[c].on.get(k);if(!n)return;C[c].on.delete(k);C[c].held.delete(k);n.z=Math.max(n.a+1,f)}
 for(const [tick,st,d,e] of ev){
  s+=(tick-at)*(div&32768?1/((256-(div>>8))*(div&255)):tempo/1e6/div);at=tick;const f=Math.round(s*SMS_HZ)
  if(st===0){tempo=d;continue}if(st===1){if(mark<0)mark=f;continue}if(st===2){markEnd=f;continue}if(st===3){end=Math.max(end,f);continue}
  const c=st&15,x=C[c],put=(l,y)=>{if(l.at(-1)[0]===f)l.at(-1)[1]=y;else if(l.at(-1)[1]!==y)l.push([f,y])}
  switch(st>>4){
   case 9:if(e){off(c,d,f);const n={c,k:d,v:e,a:f,z:1e9,p:x.p,V:x.V,B:x.B};notes.push(n);x.on.set(d,n);break}
   case 8:if(x.ped)x.held.add(d);else off(c,d,f);break
   case 12:x.p=d;break
   case 14:x.bend=(e*128+d-8192)/8192;put(x.B,x.bend*x.range);break
   case 11:
    if(d===7)x.vol=e;else if(d===11)x.exp=e
    else if(d===64){x.ped=e>63;if(!x.ped)for(const k of [...x.held])off(c,k,f)}
    else if(d===100)x.rpn[1]=e;else if(d===101)x.rpn[0]=e
    else if(d===6&&!x.rpn[0]&&!x.rpn[1]){x.range=Math.min(24,e);put(x.B,x.bend*x.range)}
    else if(d===120||d===123)for(const k of [...x.on.keys()])off(c,k,f)
    else if(d===121){x.exp=127;x.bend=0;x.ped=false;put(x.B,0)}
    if(d===7||d===11||d===121)put(x.V,x.vol*x.exp/16129)
  }
 }
 if(markEnd>0)end=Math.min(end,markEnd);for(const n of notes)n.z=Math.min(n.z,end)
 const first=notes.reduce((m,n)=>Math.min(m,n.a),1e9),skip=mark<0&&first<1e9?Math.max(0,first-6):0 // no long silence before the first note
 for(const n of notes){n.a-=skip;n.z-=skip;n.s=skip}
 return {notes:notes.filter(n=>n.a<n.z&&n.a<end-skip),end:Math.max(60,end-skip),loop:mark<0?0:Math.min(mark-skip,end-skip-1),marked:mark>=0}
}
const smsAt=(l,f)=>{let a=0,b=l.length-1;while(a<b){const m=a+b+1>>1;if(l[m][0]<=f)a=m;else b=m-1}return l[a][1]}
// Loudness of a note in dB below the loudest, with the range of the MIDI pressed into what the chip has.
const smsLoud=(n,f)=>{const x=n.v/127*smsAt(n.V,f+n.s);return x>0?-26*Math.log10(x):60}
// Melody and bass first, inner voices of chords and doubled notes last. A note is the double of one that is played, never of another double:
// a melody that repeats a note over its own echo lost both.
function smsRank(notes){
 const S=new Map(),st=n=>{if(!S.has(n.c))S.set(n.c,{n:0,top:0,low:0,mono:0,k:0,len:0});return S.get(n.c)}
 const l=notes.filter(n=>n.c!==9).sort((a,b)=>a.a-b.a||a.k-b.k);let live=[]
 for(let i=0;i<l.length;){
  let j=i;while(j<l.length&&l[j].a===l[i].a)j++
  const now=l.slice(i,j);live=live.filter(n=>n.z>l[i].a).concat(now);const hi=Math.max(...live.map(n=>n.k)),lo=Math.min(...live.map(n=>n.k))
  for(const n of now){const mates=now.filter(m=>m.c===n.c),x=st(n);x.n++;x.k+=n.k;x.len+=n.z-n.a;n.top=n.k===hi;n.low=n.k===lo&&n.k<60;n.inner=mates.length>2&&n.k>mates[0].k&&n.k<mates.at(-1).k;const twins=live.filter(m=>m!==n&&!m.twin&&m.k===n.k&&(!m.tail||n.tail)&&(m.a<n.a||m.c<n.c)&&m.v>=n.v-10);n.twin=twins.length>0;n.other=n.patch&&twins.every(m=>m.p!==n.p);n.of=twins[0];n.alone=n.twin&&n.z-Math.max(...twins.map(m=>m.z))>Math.max(24,(n.z-n.a)/2);x.top+=n.top;x.low+=n.low;x.mono+=mates.length===1}
  i=j
 }
 for(const x of S.values()){x.key=x.k/x.n;x.lead=x.top/x.n*x.mono/x.n;x.bass=x.low/x.n}
 for(const n of l){const x=S.get(n.c);n.r=-smsLoud(n,n.a)*1.6+30*x.lead+40*x.bass+12*n.top+16*n.low-45*n.twin-10*n.inner-(n.p>95&&n.p<104?6:0)}
 const lead=[...S].filter(([c])=>!l.some(n=>n.c===c&&n.third)).sort((a,b)=>b[1].lead*Math.min(1,b[1].n/40)-a[1].lead*Math.min(1,a[1].n/40))[0]?.[0]
 return {S,lead}
}
// ---- SN76489 -----------------------------------------------------------------------------------------------
// Envelope by family of programs: attack in steps, fall in steps of the clock for each 2 dB, floor of the fall, release.
const SMS_ENV=p=>p<8?[0,7,15,2]:p<16?[0,5,15,2]:p<24?[1,0,0,1]:p<32?(p<29?[0,8,15,2]:[0,20,5,1]):p<40?[0,14,6,1]:p===45||p===46?[0,4,15,2]:p===47?[0,5,15,2]:p<52?[3,0,0,4]:p<55?[2,0,0,3]:p===55?[0,3,15,1]:p<80?[1,24,3,1]:p<88?[0,30,3,1]:p<96?[4,0,0,5]:p<104?[1,12,8,3]:p<112?[0,6,15,1]:[0,3,15,1]
// Drums, step by step. n: noise [rate 0 high, 1, 2 low, attenuation]; t: tone [Hz, attenuation] on the least important voice.
// The noise was fitted to a real kit in 13 bands; kick and toms are tones that fall, because the chip stops at 109 Hz.
const seq=(r,...v)=>v.map(x=>[r,x])
const SMS_KIT={
 kick:{n:[[2,3],[2,8]],t:[[300,0],[190,0],[140,0],[115,1],[110,3],[110,6],[110,10]],w:5},
 snare:{n:[[1,0],[1,1],[1,3],[0,4],[0,6],[0,8],[0,10],[0,12],[0,14]],t:[[380,1],[270,3],[215,6],[200,10]],w:6},
 snare2:{n:[[1,0],[1,1],[1,2],[1,4],[0,6],[1,7],[0,9],[1,10],[0,12],[0,14]],t:[[430,2],[300,4],[230,7],[210,11]],w:6},
 stick:{n:[[0,3],[0,8],[0,13]],t:[[1500,2],[1200,8]],w:3},
 clap:{n:[[0,3],[1,9],[0,3],[1,9],[1,2],[1,4],[1,6],[0,8],[0,10],[0,12],[0,14]],w:4},
 hat:{n:seq(0,3,6,10,13),w:1},pedal:{n:seq(0,7,10,13),w:1},
 open:{n:seq(0,3,4,5,5,6,6,7,7,8,8,9,10,11,12,13,14),w:2},
 crash:{n:[[1,0],[0,1],[0,2],[1,3],[0,3],...seq(0,4,4,4,5,5,5,5,6,6,6,6,7,7,7,7,7,8,8,8,8,8,9,9,9,9,9,10,10,10,10,10,11,11,11,11,11,12,12,12,12,13,13,13,14,14)],w:3},
 splash:{n:[[0,1],[0,2],...seq(0,3,4,4,5,6,6,7,8,8,9,10,11,12,13,14)],w:3},
 china:{n:[[1,0],[1,1],[0,2],[1,3],[1,4],[0,4],[1,5],[1,6],[0,6],[1,7],[1,8],[0,8],[1,9],[1,10],[0,10],[1,11],[1,12],[0,13]],w:3},
 ride:{n:seq(0,4,6,8,9,10,10,10,11,11,11,12,12,12,13,13,14),t:[[2900,7],[2900,11]],w:1},bell:{n:seq(0,8,10,11,12,13),t:[[2350,3],[2350,5],[2350,7],[2350,9],[2350,11]],w:2},
 tamb:{n:seq(0,5,5,7,8,10,11,13),w:1},shaker:{n:seq(0,10,6,8,12),w:1},cabasa:{n:seq(0,7,6,9,12),w:1},guiro:{n:seq(1,6,10,6,10,5,9,4,8,12),w:1},
 cow:{t:[[560,2],[845,3],[560,4],[845,5],[560,7],[845,8],[560,10],[845,12]],w:2},
 wood:{t:[[1750,1],[1650,5],[1600,10]],w:2},wood2:{t:[[1150,1],[1080,5],[1050,10]],w:2},agogo:{t:[[1480,2],[1480,3],[1480,5],[1480,7],[1480,9],[1480,12]],w:2},agogo2:{t:[[1050,2],[1050,3],[1050,5],[1050,7],[1050,9],[1050,12]],w:2},
 tri:{t:[[4400,6],[4400,7],[4400,8],[4400,9],[4400,11],[4400,13]],w:1},whistle:{t:[[2350,5],[2450,4],[2350,4],[2450,5],[2350,9]],w:1}
}
const drop=(f,w=4)=>({n:[[2,5],[2,9],[2,13]],t:[[f*1.7,0],[f*1.35,0],[f*1.15,1],[f*1.05,2],[f,4],[f,6],[f,8],[f,11],[f,13]],w})
const hand=(f,s)=>({n:s?[[0,4],[1,9]]:[[2,6],[2,11]],t:[[f*1.2,1],[f,2],[f,4],...(s?[]:[[f,6],[f,9],[f,12]])],w:3})
Object.assign(SMS_KIT,{t1:drop(112),t2:drop(126),t3:drop(142),t4:drop(165),t5:drop(195),t6:drop(230),bongoH:hand(480),bongoL:hand(360),congaM:hand(330,1),congaH:hand(320),congaL:hand(230),timbH:{...hand(520),n:[[1,2],[1,6],[1,10]]},timbL:{...hand(380),n:[[1,2],[1,6],[1,10]]},cuica:hand(620)})
// Drums for a song that already has them on the YM2413: only noise, as in the SN76489 versions of Double Dragon, Phantasy Star and Wonder Boy III
// (5 falling tones in 6700 strokes there). The kick is two steps and the snare falls slowly; the three voices stay with the melody.
const SMS_FRONT={kick:{n:[[2,3],[2,3],[2,12]],w:5},snare:{n:seq(1,1,1,3,4,5,6,7,8,9,11,13),w:6}}
const SMS_DRUM={27:'stick',28:'shaker',29:'guiro',30:'guiro',31:'stick',33:'stick',34:'tri',35:'kick',36:'kick',37:'stick',38:'snare',39:'clap',40:'snare2',41:'t1',42:'hat',43:'t2',44:'pedal',45:'t3',46:'open',47:'t4',48:'t5',49:'crash',50:'t6',51:'ride',52:'china',53:'bell',54:'tamb',55:'splash',56:'cow',57:'crash',58:'guiro',59:'ride',60:'bongoH',61:'bongoL',62:'congaM',63:'congaH',64:'congaL',65:'timbH',66:'timbL',67:'agogo',68:'agogo2',69:'cabasa',70:'shaker',71:'whistle',72:'whistle',73:'guiro',74:'guiro',75:'wood',76:'wood',77:'wood2',78:'cuica',79:'cuica',80:'tri',81:'tri',82:'shaker'}
const snPeriod=hz=>{let n=3579545/32/hz;while(n>1023.5)n/=2;return Math.max(5,Math.round(n))},midiHz=k=>440*2**((k-69)/12)
const midiToSN7=b=>arrangeSN7({...smsNotes(b),whole:true}),midiToOPLL=(b,voices)=>arrangeOPLL(smsNotes(b),voices)
// raw: notes read from another chip (master-any.js), with their own envelopes and bends; noise: [{r, v, h}] of its noise channel.
const OPLL_FRONT=.5 // how far the voices of the YM2413 go from the level of the loudest note (0) to the level of the song as it is heard (1); chosen by ear
let smsMix=1 // the choice of the page; 1 by ear, 2026-12-29
// mix 1: the melody in front; .5: the same with stronger drums. Levels follow the song as it is heard, not its one loudest note, and the drums stay under them.
// whole: every voice plays one line and what does not fit stays out, instead of notes that take turns quickly; drums only of noise. It is how the
// games of Sega sound, and the standard for the SN76489 alone (by ear, 30/12). Not for the part that plays beside the YM2413.
// front: a song written for the YM2413. Its drums stand as far forward as in the SN76489 versions of the same games, and a low song goes up an octave, as they do.
function arrangeSN7({notes,end,loop,marked,raw=false,noise=null,front=false,whole=false},mix=smsMix){
 const octave=front;if(whole)front=true
 const {S,lead}=smsRank(notes),mel=notes.filter(n=>n.c!==9)
 // Chords of one MIDI channel become one part that runs through its notes; the lead and the bass keep the outer one.
 const parts=[],by=new Map();for(const n of mel){const k=n.c+':'+n.a;(by.get(k)||by.set(k,[]).get(k)).push(n)}
 for(const g of by.values()){
  g.sort((x,y)=>x.k-y.k);const x=S.get(g[0].c),one=g.length===1||g[0].c===lead||x.bass>.6
  if(one){const n=x.bass>.6?g[0]:g.at(-1);parts.push({n,ks:[n.k],a:n.a,z:n.z,r:n.r,g:[n]});continue}
  if(whole){g.forEach((n,i)=>{if(!g.slice(i+1).some(m=>m.k%12===n.k%12))parts.push({n,ks:[n.k],a:n.a,z:n.z,r:n.r-(i<g.length-1?12:0),g:[n]})});continue}
  const seen=new Set(),ks=g.filter(n=>!seen.has(n.k%12)&&seen.add(n.k%12)),n=g.at(-1);parts.push({n,ks:ks.slice(-4).map(q=>q.k),a:n.a,z:Math.max(...g.map(q=>q.z)),r:Math.max(...g.map(q=>q.r))+4,g:ks.slice(-4)})
 }
 // Three tones: the best parts choose first, a later one may cut the tail of what sounded before.
 const T=[[],[],[]],lost=[],solo=notes.some(n=>n.solo!==undefined);parts.sort((x,y)=>y.r-x.r||x.a-y.a)
 for(const q of parts){
  if(solo){q.e=q.z;const l=T[q.n.solo],i=l.findIndex(x=>x.a>q.a);l.splice(i<0?l.length:i,0,q);continue} // each voice has its own (voicesOfSega)
  let best=null;const need=Math.min(q.z-q.a,Math.max(3,Math.round((q.z-q.a)*.45)))
  for(let c=0;c<3;c++){
   const l=T[c];let i=l.findIndex(x=>x.a>=q.a);if(i<0)i=l.length;const p=l[i-1],n=l[i]
   if(n&&n.a-q.a<need||p&&p.e>q.a&&(q.a-p.a)<Math.max(3,.6*(p.z-p.a)))continue
   const cost=(p?(p.e>q.a?30:0)+(p.n.c===q.n.c?-8:4):0)+(n&&n.a<q.z?20*(1-(n.a-q.a)/(q.z-q.a)):0)+c*.1
   if(!best||cost<best[0])best=[cost,c,i]
  }
  if(!best){lost.push(q);continue}
  const [,c,i]=best,l=T[c];q.e=Math.min(q.z,l[i]?.a??1e9);if(l[i-1]&&l[i-1].e>q.a)l[i-1].e=q.a;l.splice(i,0,q)
 }
 // What did not fit joins the run of an inner part that sounds during it: chords spread over several MIDI channels.
 let joined=0;const inner=T.flat().filter(p=>p.n.c!==lead&&S.get(p.n.c).bass<=.6)
 if(!whole)for(const q of lost.sort((x,y)=>y.r-x.r)){
  let todo=q.z-q.a,got=0
  for(const p of inner){if(!todo)break;const a=Math.max(p.a,q.a),z=Math.min(p.e,q.z);if(z-a<3)continue;p.more??=[];const k=q.ks.find(k=>!p.ks.some(y=>y%12===k%12)&&!p.more.some(m=>m.k%12===k%12&&m.a<z&&a<m.z));if(k===undefined){got=1;continue}if(p.ks.length+p.more.filter(m=>m.a<z&&a<m.z).length>=4)continue;p.more.push({k,a,z});got=1}
  joined+=got
 }
 // Square waves in the low octaves are only a buzz. Where the highest voice is mostly under G sharp 4, those games play everything an octave higher:
 // with this the melody is in the right octave in 19 of 27 songs of Double Dragon, Phantasy Star and Wonder Boy III (13 without).
 let up=0;if(octave&&!solo){const top=new Float64Array(end);for(const l of T)for(const q of l){const k=Math.max(...q.ks);for(let f=q.a;f<Math.min(end,q.e);f++)top[f]=Math.max(top[f],k)}const l=[...top].filter(Boolean).sort((a,b)=>a-b);if(l.length&&l[l.length>>1]<68)up=12}
 // Pictures of the four channels: [period, attenuation]
 const V=T.map(()=>new Array(end)),N=new Array(end),loudest=mel.reduce((m,n)=>Math.min(m,smsLoud(n,n.a)),60),drums=notes.filter(n=>n.c===9&&SMS_DRUM[n.k]),drumTop=drums.reduce((m,n)=>Math.min(m,smsLoud(n,n.a)),60)
 T.forEach((l,c)=>l.forEach((q,i)=>{
  const n=q.n,x=S.get(n.c),[at,fall,floor,rel,fall2]=n.env||SMS_ENV(n.p),role=(n.c===lead?0:x.bass>.6?1:q.ks.length>1?3:2)+(drums.length?1:0),stop=Math.min(end,l[i+1]?.a??end,q.e+(q.e===q.z?14:0))
  for(let f=q.a;f<stop;f++){
   const t=f-q.a;let v=(smsLoud(n,Math.min(f,q.z))-loudest)/2+role+(t<at?(at-t)*2:0)+(fall?Math.min(floor,(t-at)/fall):0)+(fall2&&t>at+floor*fall?(t-at-floor*fall)/fall2:0);if(f>=q.e)v+=(f-q.e+1)*(5-rel)
   if(v>=15){if(t>at)break;continue}
   const ks=q.more?[...q.ks,...q.more.filter(m=>m.a<=f&&f<m.z).map(m=>m.k)].sort((x,y)=>x-y):q.ks;let k=ks[ks.length>2?t%ks.length:ks.length>1?(t>>1)%2:0]+up+smsAt(n.B,f+n.s)
   if(!raw&&ks.length===1&&t>16&&n.p>15&&!(n.p>23&&n.p<29))k+=Math.sin((t-16)*.62)*Math.min(.22,(t-16)*.012) // vibrato on held notes
   V[c][f]=[snPeriod(midiHz(k)),Math.max(0,Math.round(v)),n.c,q.r]
  }
 }))
 if(mix){
  // The strongest voice of each moment should be near the top of the chip; soft voices come closer to it.
  const best=[];for(let f=0;f<end;f++){const v=Math.min(...V.map(l=>l[f]?l[f][1]:15));if(v<12)best.push(v)}
  best.sort((a,b)=>a-b);const lift=Math.min(8,Math.max(0,(best[best.length*.5|0]||0)-2)),near=v=>v<=9?v*.75:6.75+(v-9)*1.375
  for(const l of V)for(const x of l)if(x)x[1]=Math.max(0,Math.min(15,Math.round(near(Math.max(0,x[1]-(x[1]<13?lift:lift*(15-x[1])/3))))))
 }
 // Free moments repeat the lead, softer and a little later.
 const L=new Array(end);for(let f=0;f<end;f++)for(let c=0;c<3;c++)if(V[c][f]?.[2]===lead)L[f]=V[c][f]
 let echo=0;if(!raw)for(let f=9;f<end;f++)if(L[f-9]&&L[f-9][1]<9)for(let c=2;c>=0;c--)if(!V[c][f]){V[c][f]=[L[f-9][0]+(L[f-9][0]>200?1:0),L[f-9][1]+6,-1,-99];echo++;break}
 // Drums. One noise: the strongest piece of each moment. The falling tone takes the least important voice.
 const hits=drums.map(n=>({a:n.a,k:front&&SMS_FRONT[SMS_DRUM[n.k]]||SMS_KIT[SMS_DRUM[n.k]],add:Math.min(9,(smsLoud(n,n.a)-drumTop)/2),name:SMS_DRUM[n.k]})).sort((x,y)=>x.a-y.a||y.k.w-x.k.w)
 if(mix){
  // Pieces that never stop are a texture: the more often they come, the softer. Then all the noise goes under the voices.
  const last=new Map();for(const h of hits){if(h.k.w>2)continue;const gap=h.a-(last.get(h.name)??-60);last.set(h.name,h.a);h.add+=gap<9?3:gap<18?2:1}
  let tone=0,hiss=0;for(const l of V)for(const x of l)if(x)tone+=10**(-x[1]/5);for(const h of hits)h.k.n?.forEach(([,v],t)=>{if(v+h.add<15&&h.a+t<end)hiss+=10**(-(v+h.add)/5)})
  const under=hiss?Math.max(0,Math.min(5,((mix<1?7:10)-10*Math.log10(tone/hiss))/2)):0;for(const h of hits)h.add+=h.k.w>4?Math.min(3,under):under
 }
 for(const h of hits){
  const cut=/hat|pedal|open/.test(h.name)
  h.k.n?.forEach(([r,v],t)=>{const f=h.a+t;if(f>=end)return;const y=v+h.add,o=N[f];if(y<15&&(!o||y-(t<2?h.k.w:0)<o.score||cut&&o.hat&&o.h!==h))N[f]={r,v:Math.round(y),score:y-(t<2?h.k.w:0),h,hat:cut,new:t===0}})
 }
 if(noise)for(let f=0;f<end;f++){const x=noise[f],o=N[f];if(x&&x.v<15&&(!o||x.v<o.v-3))N[f]={r:x.r,v:x.v,score:x.v,h:x.h}}
 // The noise is already near the top of the chip: the voices come down, up to 6 dB.
 if(front&&hits.length>7){
  let tone=0,hiss=0;for(const l of V)for(const x of l)if(x&&x[1]<15)tone+=10**(-x[1]/5);for(const x of N)if(x&&x.v<15)hiss+=10**(-x.v/5)
  const down=Math.max(0,Math.min(3,Math.round(((mix<1?-6:-8)-10*Math.log10(hiss/tone))/2)));if(down)for(const l of V)for(const x of l)if(x&&x[1]<15)x[1]=Math.min(14,x[1]+down)
 }
 // Kick and snare open a little room for themselves: three square waves would cover the noise.
 for(const h of hits)if(h.k.w>4&&h.add<6)for(let f=h.a;f<Math.min(end,h.a+3);f++)if(N[f]?.h===h)for(let c=0;c<3;c++){const x=V[c][f];if(x&&!x[4])V[c][f]=[x[0],Math.min(15,x[1]+(mix?x[2]===lead?0:1:x[2]===lead?1:3)),x[2],x[3],1]}
 const busy=[-1,-1,-1];for(const h of hits)if(h.k.t){
  let c=0,worst=1e9;for(let i=0;i<3;i++){if(busy[i]>h.a)continue;const x=V[i][h.a],r=x?x[3]:-200;if(r<worst){worst=r;c=i}}
  if(worst===1e9)continue
  h.k.t.forEach(([hz,v],t)=>{const f=h.a+t,y=Math.round(v+h.add*.8);if(mix&&t>3&&V[c][f]&&V[c][f][2]!==9)return;if(f<end&&y<15&&!(V[c][f]&&y>V[c][f][1]+3&&t>2))V[c][f]=[snPeriod(hz),y,9,500]});busy[c]=h.a+Math.min(5,h.k.t.length)
 }
 // Register writes: only what changes.
 const frames=[],was=[[-1,-1],[-1,-1],[-1,-1]];let nr=-1,nv=-1,mh=null
 for(let f=0;f<end;f++){
  if(f===loop)was.forEach(x=>x.fill(-1)),nr=nv=-1
  const o=[];for(let c=0;c<3;c++){const x=V[c][f],v=x?x[1]:15,[p0,v0]=was[c];if(x&&x[0]!==p0){o.push(0x80|c<<5|x[0]&15);if(p0<0||p0>>4!==x[0]>>4)o.push(x[0]>>4);was[c][0]=x[0]}if(v!==v0){o.push(0x90|c<<5|v);was[c][1]=v}}
  const x=N[f],v=x?x.v:15;if(x&&(x.r!==nr||x.h!==mh)){o.push(0xe4|x.r);nr=x.r;mh=x.h}if(v!==nv){o.push(0xf0|v);nv=v}
  if(o.length)frames[f]={order:[{kind:'psg',bytes:o}]}
 }
 return {fm:false,psg:true,end,loop,frames,info:{parts:parts.length,lost:lost.length-joined,joined,echo,lead,drums:hits.length,marked}}
}
// ---- YM2413 ------------------------------------------------------------------------------------------------
const OPLL_BANK=('3631a507e1f123f42-1,3331a306f1f133f42-1,31301a84e1f1b3f400,31118e05fad173f41-1,1c016f86f2f2e7b80-1,3c319d07f4f2c7d72-1,34115103f1d123f54-1,01114403f1f159f74-1,,3f12a106f3c3a5f22-2,1a019e0456f604042-1,,18006383f6e5f6f700,16111f02f6f196f51-1,07029783f3f382e33-2,3122529491f310b50-1,,32016507f0f0f8f80-2,70b14402aa8a18082-1,,01825492806017170-1,21324d13a74125261-1,22219685f062ea1a1-1,2134920cf05207053-1,1601dd03a6f474b80-1,33119913f1f2e5e41-1,2412a545f0f21f882-1,1111871bedd232e70-1,31319784e4f3f4f50-1,1154405481f0f7f71-1,1158404581f0f7f73-1,e8f403058ab1f7493-1,2131970092c120e62-1,30319d05f0f1f9f820,2132cf85aaf126d71-1,31129a83d38110b61-1,19115e0094b3e6b62-1,1a11171095b2e6b61-1,30300e05f4f3f5f610,3132150d83d246172-1,21619505706125262-1,71314f05604142152-1,71220f91d05214170-1,71229003f56021162-1,f02197025160211520,11119f0552c4a0e40-1,3331a207e1f122f22-1,13149b45c4d2c3b41-3,702197025160211520,702197025130211410,32b1a40c475625020-1,22215890116103040-1,,21215003b46139072-1,f1b15a80706054740-1,1111901661d243140-1,21219406747514071-1,71611e07528123191-1,31619405538215371-1,7a32210a537418171-2,212121064172362b0-1,2121191683c057170-1,21219217f1f136370-1,21219b076161a6971-1,115251157050f3f60-1,21318a1b705206160-1,20308e1598530b0b00,2030871c80630b1b00,31645805506c23073-1,31329405786307072-1,313495859061191b2-1,32319306754517171-1,f171c0076e358d2a0-1,a161a6046065882a0-1,24215a03657417272-1,72b18d0a544527171-1,f261a807575704370-1,39a228073767545d0-1,,a2313703815205290-1,,,f1e1210d576733070-1,,2034461c74f12b2b1-1,72619604909002062-1,2030439dc170956300,1010871bedd032e700,78a1a50163a094051-1,3161d402114303050-1,22219816a1a145260-1,e1615911708104140-1,86e1a703615233540-1,88419d96904352530-1,32219803525134132-1,6221999c212052630-1,,24218c83213232130-1,2403c000f69374243-1,92318e18c0d1d2d21-1,5441990790c2f2f22-1,,61329c057080b6922-1,11019417558202740-1,212116017182b3f42-1,3311580b75f212f41-1,04070902faf8a6fb0-1,20230e0cf39432e41-1,,3124800b799b39092-1,30211e0fa16202260-1,31311294609113160-1,,9a1c8102e79601670-1,0602ca0363a904052-1,1e12a703f8f6d1980-1,120008c2f3f608040-2,00010000fbe6c8b70-1,90100004f8f318e70-2,,,d271a106373404340-1,,,20094242dab02f141-3,3020000efe2101140-4,2f208007834000041-4,3200000754f630e71-1').split(',').map(s=>s?{r:s.slice(0,16).match(/../g).map(x=>parseInt(x,16)),v:parseInt(s[16],16),o:+s.slice(17)}:null)
// How much the programmable instrument improves on the fixed one: the chip already has a piano, an organ, a flute...
const OPLL_GAIN=(()=>{const o=new Array(128).fill(1);const set=(a,b,x)=>{for(let i=a;i<=b;i++)o[i]=x};set(0,5,.3);set(6,7,.2);set(11,11,.2);set(16,23,.3);set(24,25,.4);set(29,31,2);set(32,35,.5);set(36,39,.8);set(40,43,.4);set(48,49,.8);set(56,60,.4);set(64,71,.7);set(72,79,.3);set(80,87,1.6);set(88,103,1.3);return o})()
// Steps of 3 dB that bring each fixed instrument to the same loudness, measured. The bank above has its own.
const OPLL_LEVEL=[0,0,0,2,0,1,2,1,0,0,0,1,0,0,2,2]
// The closest of the 15 instruments of the chip for each General MIDI program.
const OPLL_GM=[3,3,3,3,3,3,11,11, 12,12,12,12,12,12,12,12, 8,8,8,8,8,8,8,8, 2,2,15,15,15,15,15,15, 14,14,14,14,13,13,13,13, 1,1,1,1,1,2,11,14, 1,1,10,10,9,9,10,7, 7,9,9,7,9,7,7,7, 6,6,6,6,6,6,6,5, 4,4,4,4,4,4,4,4, 10,7,4,10,15,9,10,13, 10,9,10,9,1,10,9,9, 12,10,12,10,10,9,10,10, 11,2,11,11,12,6,1,6, 12,12,12,14,14,14,13,1, 10,10,10,10,10,10,10,10]
const OPLL_HIT={35:16,36:16,38:8,40:8,37:8,39:8,41:4,43:4,45:4,47:4,48:4,50:4,42:1,44:1,46:1,54:1,69:1,70:1,82:1,49:2,51:2,52:2,53:2,55:2,57:2,59:2,56:4,60:4,61:4,62:4,63:4,64:4,65:4,66:4,67:1,68:1,75:8,76:4,77:4}
const opllOwn=n=>n.pick?null:n.patch?n.patch.own:OPLL_BANK[n.p],opllFixed=n=>n.pick||(n.patch?n.patch.fixed:OPLL_GM[n.p]),opllGain=n=>n.patch?n.patch.gain:OPLL_GAIN[n.p]||1
// How much louder than the original each instrument is, in steps of 3 dB: measured (sound-match.js), or by ear. And its octave.
const opllLevel=n=>n.own?opllOwn(n).v:!n.pick&&n.patch?.fixedLevel!==undefined?n.patch.fixedLevel:OPLL_LEVEL[opllFixed(n)],opllOct=n=>n.own?opllOwn(n).o:!n.pick&&n.patch?.fixedOct||0
// The snare as the MSX games of Micro Cabin made it (The Tower of Gazzel, Xak): the snare of the rhythm mode so low that only its noise is
// left, together with the bass drum, both with a pitch that falls 10 units at every step. It takes no voice.
const MSX_SNARE={from:172,step:10,last:2,block:6}
let opllSnare=0 // 0: the one of the chip, as Sega used it (user, 29/12). 1: the one of the MSX (user, 30/12). A choice of the page
let opllTom=0 // 0: tom of the FM (approved by the user, 30/12). 1: the one of the MSX, a square wave of the SN76489 (withToms, master-rom.js)
// Pitches of the drums, as writes: bass drum, snare and hi-hat, tom and cymbal. The ones that Yamaha recommends, as Sega had them, and those of
// Xak for the MSX: a deeper bass drum (97 Hz against 109), hi-hat and cymbal almost without a body.
const OPLL_PITCH=[{bd:[[0x16,0x20],[0x26,5]],hh:[[0x17,0x50],[0x27,5]],cy:[[0x18,0xc0],[0x28,1]]},{bd:[[0x16,1],[0x26,5]],hh:[[0x17,1],[0x27,7]],cy:[[0x18,0],[0x28,0]]}]
let opllKit=0 // 0: Sega. 1: MSX (user, 30/12), with a short noise of the SN76489 over the hi-hat (withHats, master-rom.js). A choice of the page
// psg: register writes of the SN76489 by step, played beside the FM as they are.
// voices: {lead, bass, rest}: instruments 1 to 15 chosen by the user; 0 or nothing leaves the choice to the program.
function arrangeOPLL({notes,end,loop,marked,raw=false,psg=null,harmony=0,strict=false,fmToms=false},voices=null){
 const squareToms=opllTom&&!fmToms
 const {S,lead}=smsRank(notes),mel=notes.filter(n=>n.c!==9).sort((x,y)=>y.r-x.r||x.a-y.a),drums=notes.filter(n=>n.c===9&&OPLL_HIT[n.k]).sort((x,y)=>x.a-y.a),rhythm=drums.length>0,CH=rhythm?6:9
 if(voices)for(const n of mel)n.pick=voices[n.c===lead?'lead':S.get(n.c).bass>.6?'bass':'rest']||0
 const T=Array.from({length:CH},()=>[]);let lost=0
 for(const q of mel){
  let best=null;const need=Math.min(q.z-q.a,Math.max(3,Math.round((q.z-q.a)*.4)))
  if(q.twin&&q.r<-20&&!q.alone&&!q.other){lost++;if(q.of&&q.patch)q.of.two=true;continue} // alone: it goes on long after the other one; other: another instrument. They may have a free channel
  for(let c=0;c<CH;c++){
   const l=T[c];let i=l.findIndex(x=>x.a>=q.a);if(i<0)i=l.length;const p=l[i-1],n=l[i]
   if((q.alone||q.other)&&q.twin&&q.r<-20&&p&&p.e>q.a)continue
   if(n&&n.a-q.a<need||p&&p.e>q.a&&(q.a-p.a)<Math.max(3,.6*(p.z-p.a)))continue
   const cost=(p?(p.e>q.a?30:0)+(p.c===q.c?-10:5)-Math.min(4,(q.a-p.e)/30):0)+(n&&n.a<q.z?20*(1-(n.a-q.a)/(q.z-q.a)):0)
   if(!best||cost<best[0])best=[cost,c,i]
  }
  if(!best){lost++;continue}
  const [,c,i]=best,l=T[c];q.ch=c;q.e=Math.min(q.z,l[i]?.a??1e9);if(l[i-1]&&l[i-1].e>q.a)l[i-1].e=q.a;l.splice(i,0,q)
 }
 // The programmable instrument is one for the whole chip, but it can change at any moment. So it goes around phrase by
 // phrase: each one reserves its moments, those that gain the most first. A phrase never changes instrument inside.
 const placed=T.flat(),slot=[],tail=6,custom=new Set(),phrases=[]
 for(const c of S.keys()){
  let cur=null;for(const n of placed.filter(n=>n.c===c).sort((x,y)=>x.a-y.a)){if(!cur||n.a-cur.z>=10||n.a-cur.a>480&&n.a-cur.z>=0||n.p!==cur.p){cur={c,p:n.p,n,a:n.a,z:n.e,l:[]};phrases.push(cur)}cur.l.push(n);cur.z=Math.max(cur.z,n.e)}
 }
 for(const x of phrases)x.w=opllGain(x.n)*(x.c===lead?2.5:1)*x.l.reduce((s,n)=>s+Math.max(1,60+n.r)*Math.min(40,n.e-n.a),0)/(x.z-x.a+tail) // gain for each moment it takes
 for(const x of phrases.sort((x,y)=>y.w-x.w)){if(!opllOwn(x.n)||opllGain(x.n)<=.3)continue
  const busy=slot.filter(s=>s.p!==x.p&&s.a<x.z+tail&&x.a<s.z)
  if(busy.length){
   const q=x.n.patch&&!x.n.pick&&busy.every(s=>s.p===busy[0].p)&&busy[0].patch?lentVoice(x.n.patch,busy[0].patch):null;if(!q)continue
   slot.push({p:busy[0].p,patch:busy[0].patch,a:x.a,z:x.z+tail});custom.add(x.c);for(const n of x.l){n.own=true;n.patch=q}continue
  }
  slot.push({p:x.p,patch:x.n.patch,a:x.a,z:x.z+tail});custom.add(x.c);for(const n of x.l)n.own=true}
 // Free channels repeat the lead with the same instrument, ten steps later and a little sharp: echo and width at once,
 // as in the MSX and Master System music written by hand for this chip. Taken by phrase, so it does not come and go.
 const held=Array.from({length:CH},()=>new Uint8Array(end+16)) // time of the voices that the toms take
 // A tom falls in pitch for a tenth of a second. The one of the rhythm mode is a short whistle at five times its frequency, so a free channel
 // plays it (instrument 5, the closest one to the toms of the YM2612); without one, the rhythm mode does it, at the right pitch.
 const TOM_HZ={41:135,43:157,45:185,47:210,48:227,50:260},tomHz=k=>TOM_HZ[k]||185*2**((Math.max(40,Math.min(64,k))-45)/12),tomAt=(x,t)=>{const [a,b]=x.tomHz||[tomHz(x.k),tomHz(x.k)*.68];return 69+12*Math.log2((b+(a-b)*Math.exp(-t/3.5))/440)},toms=new Map()
 if(rhythm&&!squareToms){
  const times=[...new Map(drums.filter(n=>OPLL_HIT[n.k]===4).map(n=>[n.a,n]))].sort((x,y)=>x[0]-y[0])
  times.forEach(([f,x],i)=>{
   const room=Math.min(x.tomLong||10,10,(times[i+1]?.[0]??1e9)-f-1,end-f-2);if(room<3||f<1)return;let best=null
   for(let c=CH-1;c>=0;c--){let n=0;while(n<room&&!held[c][f+n]&&!T[c].some(x=>x.a<=f+n+1&&x.e>=f+n-(n?0:1)))n++;if(n>=3&&(!best||n>best[1]))best=[c,n]}
   if(best){held[best[0]].fill(1,f-1,f+best[1]+1);toms.set(f,best)}
  })
 }
 const hats=new Map() // hi-hats for the SN76489: step -> {v, open}
 const square=new Map() // toms for the SN76489: step -> {v: 3 dB under the loudest, hz}
 const isHeld=(c,a,z)=>{for(let f=Math.max(0,a);f<Math.min(end,z);f++)if(held[c][f])return true;return false}
 let echo=0;const lines=[];if(!raw)for(const n of placed.filter(n=>n.c===lead).sort((x,y)=>x.a-y.a)){const l=lines.at(-1);if(l&&n.a-l.at(-1).e<30&&n.a-l[0].a<480)l.push(n);else lines.push([n])}
 for(const l of lines){
  const copy=l.map(n=>({...n,a:n.a+10,z:n.z+10,e:Math.min(n.e+10,end),s:n.s-10,echo:true})).filter(n=>n.a<end-3&&!(n.own&&slot.some(s=>s.p!==n.p&&s.a<n.e+tail&&n.a<s.z)))
  let best=null;for(let c=0;c<CH;c++){const fit=copy.filter(n=>!T[c].some(x=>x.a<n.e+1&&n.a<x.e+1)&&!isHeld(c,n.a-1,n.e+1));if(!best||fit.length>best[1].length)best=[c,fit]}
  if(!best||best[1].length<l.length*.6)continue
  for(const n of best[1]){n.ch=best[0];T[best[0]].push(n);echo++;if(n.own)slot.push({p:n.p,a:n.a,z:n.e+tail})}T[best[0]].sort((x,y)=>x.a-y.a)
 }
 const loudest=mel.reduce((m,n)=>Math.min(m,smsLoud(n,n.a)),60),drumTop=drums.reduce((m,n)=>Math.min(m,smsLoud(n,n.a)),60)
 // With measured instruments the mix of the original is kept as it is; two channels that became one are 3 dB louder. The rest puts the melody in front.
 const measured=n=>n.patch?.fixedLevel!==undefined&&!n.pick,place=n=>measured(n)?(n.two?-1:0):n.c===lead?0:S.get(n.c).bass>.6?0:n.inner?2:1
 // The loudest note of the song uses the full volume.
 const part=n=>place(n)+opllLevel(n),lift=placed.length?Math.max(placed.some(n=>n.patch?.fixedLevel!==undefined)?-1e9:0,Math.min(...placed.map(n=>(smsLoud(n,n.a)-loudest)/3+part(n)))):0
 const F=Array.from({length:end},()=>({off:[],set:[],on:[]})),reg=new Int16Array(64).fill(-1)
 const pitch=(k,o)=>{const hz=midiHz(k+12*o);let bl=0,fn=hz*2**19/49716;while(fn>=511.5&&bl<7){fn/=2;bl++}return bl<<9|Math.min(511,Math.round(fn))}
 for(const l of T)l.forEach((n,i)=>{const m=l[i+1];if(m&&n.e>=m.a)n.e=m.a-n.a>2?m.a-1:m.a}) // released one step before the next note
 const level=(n,f)=>(smsLoud(n,f)-loudest)/3+(n.echo?1:place(n))+opllLevel(n)-lift
 // The strongest voice of each moment should be near the full volume, and the soft ones closer to it; fades keep their end.
 let up=0;{const best=new Array(end).fill(99);for(const l of T)for(const n of l)for(let f=n.a;f<n.e;f++)best[f]=Math.min(best[f],level(n,f));const b=best.filter(v=>v<9).sort((x,y)=>x-y);up=Math.min(5,Math.max(0,(b[b.length>>1]||0)-1))}
 const near=v=>{if(!up)return v;const x=Math.max(0,v-(v<9?up:up*Math.max(0,15-v)/6)),y=x<7?x*.8:5.6+(x-7)*1.175;return v+(y-v)*OPLL_FRONT}
 T.forEach((l,c)=>l.forEach((n,i)=>{
  const B=n.own?opllOwn(n):null,inst=B?0:opllFixed(n),o=opllOct(n)
  const vol=f=>Math.max(0,Math.min(15,Math.round(near(level(n,f)))))
  if(B)F[n.a].set.push(...B.r.map((v,r)=>[r,v]))
  let last=-1,lv=-1
  for(let f=n.a;f<n.e;f++){
   let k=n.k+smsAt(n.B,f+n.s);const t=f-n.a;if(!raw&&t>18&&n.p>39&&n.p<80&&!B)k+=Math.sin((t-18)*.6)*Math.min(.15,(t-18)*.01)
   if(n.echo)k+=.08;const p=pitch(k,o),v=vol(f);if(v!==lv){F[f].set.push([0x30+c,inst<<4|v]);lv=v}
   if(p!==last){if(f===n.a)F[f].on.push([0x10+c,p&255],[0x20+c,0x10|p>>8]);else F[f].set.push([0x10+c,p&255],[0x20+c,0x10|p>>8]);last=p}
  }
  if(n.e<end)F[n.e].off.push(c)
 }))
 // A song of the SN76489 leaves half of the chip empty: its chords go there (harmony.js), under the melody.
 if(harmony&&mel.length){
  const at=new Array(end).fill(99);for(const l of T)for(const n of l)if(!n.echo)for(let f=n.a;f<n.e;f++)at[f]=Math.min(at[f],near(level(n,f)))
  const bass=mel.filter(n=>S.get(n.c).bass>.6||n.low).map(n=>n.a),taken=Array.from({length:CH},(_,c)=>{const u=new Uint8Array(end+1);for(const n of T[c])u.fill(1,Math.max(0,n.a-1),Math.min(end,n.e+2));for(let f=0;f<end;f++)if(held[c][f])u[f]=1;return u})
  // The notes as they sound: many songs play a chord as one long note whose pitch jumps at every step (AY-3-8910, NES).
  const heard=[];for(const n of mel){let k=n.k,a=n.a;for(const [f] of strict&&n.B||[]){const t=f-n.s,x=Math.round(n.k+smsAt(n.B,f));if(t<=a||t>=n.z||x===k)continue;heard.push({k,a,z:t,w:1});k=x;a=t}heard.push({k,a,z:n.z,w:1})}
  const add=fillChords({notes:heard,end,loop,level:at,hits:[...new Set(bass)].sort((a,b)=>a-b),busy:(c,f)=>taken[c][f],channels:CH,style:harmony,strict})
  for(const n of add){
   const p=pitch(n.k,0),vol=f=>Math.max(0,Math.min(15,Math.round(Math.max(0,n.v(f))+(harmony===2?3:3.5)+OPLL_LEVEL[n.i])));let lv=-1
   for(let f=n.a;f<n.z;f++){const v=vol(f);if(v!==lv&&(lv<0||Math.abs(v-lv)>1||f%8===0)){F[f].set.push([0x30+n.c,n.i<<4|v]);lv=v}}
   F[n.a].on.push([0x10+n.c,p&255],[0x20+n.c,0x10|p>>8]);if(n.z<end)F[n.z].off.push(n.c)
  }
 }
 if(rhythm){
  // Pitches of the drums as Yamaha recommends. A piece is released one step before it is struck again.
  const {bd,hh,cy}=OPLL_PITCH[opllKit];F[0].set.push(bd[0],hh[0],cy[0],bd[1],hh[1],cy[1],[0x0e,0x20])
  const at=new Map();for(const n of drums){if(squareToms&&OPLL_HIT[n.k]===4){const v=Math.round((smsLoud(n,n.a)-drumTop)/3),y=square.get(n.a);if(!y||v<y.v)square.set(n.a,{v,hz:n.tomHz?.[0]||tomHz(n.k)});continue}const x=at.get(n.a)||at.set(n.a,{m:0,v:[15,15,15,15,15],tom:0}).get(n.a),m=OPLL_HIT[n.k],i=[16,8,4,2,1].indexOf(m),soft=(n.k===44||n.k===42?2:n.k===51||n.k===53||n.k===59?1:0);x.m|=m;x.v[i]=Math.min(x.v[i],Math.round((smsLoud(n,n.a)-drumTop)/3)+soft);if(m===4)x.tom=n;if(m===8)x.sn=n.k;if(n.k===46)x.open=true}
  if(opllSnare)for(const x of at.values())if(x.m&8&&[38,40].includes(x.sn)){x.fall=true;x.kick=!!(x.m&16);x.m|=16}
  const order=[...at.keys()].sort((x,y)=>x-y),later=(f,m)=>{for(const g of order)if(g>f&&at.get(g).m&m)return g;return end}
  const vol=[0,1,1,3,2] // by ear (29/12): between 3 and 6 dB over the first ones, [2,2,3,4,4]
  const now=[15,15,15,15,15];let keep=0,low=false,hatBack=0
  for(const f of order){
   const x=at.get(f);if(f>0&&keep){keep&=~x.m;F[f-1].set.push([0x0e,0x20|keep])}
   x.v.forEach((v,i)=>{if(x.m&[16,8,4,2,1][i]&&v<15)now[i]=Math.min(15,v+vol[i])})
   if(x.fall){
    const under=Math.max(0,now[1]-2);now[0]=x.kick?Math.min(now[0],under):under;low=true
    const hat=Math.max(f+4,later(f,1)) // the hi-hat has the pitch of the snare: it gets its own back
    for(let t=0,z=later(f,24);f+t<z;t++){const n=Math.max(MSX_SNARE.last,MSX_SNARE.from-MSX_SNARE.step*t);F[f+t].set.push([0x16,n],[0x26,MSX_SNARE.block]);if(f+t<hat)F[f+t].set.push([0x17,n],[0x27,0]);if(n===MSX_SNARE.last)break}
    hatBack=hat
   }else if(low&&x.m&24){low=false;F[f].set.push(...bd,...hh)}
   else if(low&&x.m&1&&f>=hatBack)F[f].set.push(...hh)
   if(opllKit&&!fmToms&&x.m&1&&x.v[4]<15)hats.set(f,{v:x.v[4],open:!!x.open})
   F[f].set.push([0x36,now[0]],[0x37,now[4]<<4|now[1]],[0x38,now[2]<<4|now[3]])
   const own=x.m&4&&toms.get(f);if(own){
    const [c,n]=own;x.m&=~4;F[f].set.push([0x30+c,5<<4|Math.max(0,now[2]-1)]);let lp=-1
    for(let t=0;t<n;t++){const p=pitch(tomAt(x.tom,t),0);if(p!==lp)(t?F[f+t].set:F[f].on).push([0x10+c,p&255],[0x20+c,0x10|p>>8]);lp=p}
    F[f+n].off.push(c)
   }else if(x.m&4)for(let t=0;t<6&&f+t<end&&(!t||!at.has(f+t));t++){const p=pitch(tomAt(x.tom,t)-12*Math.log2(5),0);F[f+t].set.push([0x18,p&255],[0x28,p>>8])}
   keep|=x.m;F[f].on.push([0x0e,0x20|keep])
  }
 }
 const frames=[];for(let f=0;f<end;f++){
  if(f===loop)reg.fill(-1)
  const o=[],w=(r,v)=>{if(reg[r]!==v){reg[r]=v;o.push(r,v)}},x=F[f]
  for(const c of x.off){const v=reg[0x20+c];if(v<0||v&16)w(0x20+c,(v<0?0:v)&15)}
  for(const [r,v] of x.set)w(r,v);for(const [r,v] of x.on)w(r,v)
  const sn=psg?.[f];if(o.length||sn?.length){const order=[];if(sn?.length)for(let i=0;i<sn.length;i+=64)order.push({kind:'psg',bytes:sn.slice(i,i+64)});for(let i=0;i<o.length;i+=128)order.push({kind:'fm',bytes:o.slice(i,i+128)});frames[f]={order}}
 }
 // Nothing rings over the jump.
 return {fm:true,psg:!!psg,end,loop,frames,...(square.size&&{square}),...(hats.size&&{hats}),info:{notes:mel.length,lost,echo,custom:[...custom],channels:S.size,own:Math.round(100*placed.filter(n=>n.own).length/placed.length),drums:drums.length,patches:new Set(slot.map(s=>s.p)).size,lead,marked}}
}
if(typeof module!=='undefined')module.exports={smsNotes,midiToSN7,midiToOPLL,arrangeSN7,arrangeOPLL}

// The playlist as a Master System ROM: which songs can go, each one converted, the opening screen. Uses master.js and master-midi.js.
// MDMusic, GPL-3.0-or-later.
// VGM written for the chips of the console, at their speed, needs no conversion: gives it back, or null.
function masterVGM(b){
 // Some rips silence a YM2413 that their header does not have.
 if(!new DataView(b.buffer,b.byteOffset,b.length).getUint32(16,true)&&vgmScan(b)[0x51]<100)b=vgmWithout(b,0x51)
 const v=new DataView(b.buffer,b.byteOffset,b.length),n=vgmScan(b),near=c=>Math.abs((c&0x3fffffff)/3579545-1)<.02
 if(!(n[0x50]>4)&&!(n[0x51]>4)||n[0x50]>4&&!near(v.getUint32(12,true))||n[0x51]>4&&!near(v.getUint32(16,true)))return null
 for(let c=0x30;c<0x100;c++)if(n[c]>4&&!(c===0x4f||c===0x50||c===0x51||c>=0x61&&c<=0x67||c>=0x70&&c<0x80))return null
 return b
}
const masterReady=t=>!!t.master||t.kind>0&&t.kind<4||!!t.raw
const masterNames=()=>[$('smsSN7').checked&&'SN7',$('smsFM').checked&&'YM2413'].filter(Boolean).join(' + ')||'SN7'
// Instruments of the YM2413, for the choice of the user (timbre.js): t.voices = {lead, bass, rest}.
const canPickVoices=t=>masterReady(t)&&(t.master||t.kind<4)&&$('smsFM').checked&&!(t.master&&smsSong(t.master)?.fm)
// The two versions of a song: {psg, fm}, null for the one that does not exist.
// Fast arpeggios and tremolos of the AY-3-8910, NES and others arrive as notes of one or two steps. The YM2413 has slow
// attacks: struck like that its instruments never sound. They become one note whose pitch and volume move; a clearly louder
// step strikes again, at most ten times a second.
function joinFast(notes){
 const by=new Map(),out=[];for(const n of notes)if(n.c===9)out.push(n);else(by.get(n.c)||by.set(n.c,[]).get(n.c)).push(n)
 for(const l of by.values()){
  let cur=null;for(const n of l.sort((a,b)=>a.a-b.a)){
   const last=cur?.V.at(-1)[1]??0
   if(cur&&n.a-cur.z<=2&&(cur.z-cur.a<6||n.z-n.a<6||n.a-cur.last<6)&&!(n.a-cur.a>=6&&n.V[0][1]>last*1.6)){
    for(const [f,b] of n.B)cur.B.push([Math.max(f,n.a),n.k+b-cur.k]);for(const v of n.V)cur.V.push([Math.max(v[0],n.a),v[1]]);cur.last=n.a;cur.z=Math.max(cur.z,n.z);continue
   }
   cur={...n,B:n.B.map(x=>[...x]),V:n.V.map(x=>[...x]),last:n.a};out.push(cur)
  }
 }
 return out
}
// The enhanced version leaves the third tone of the song on the SN76489, where the louder FM covers it. The YM2413 has room for
// it: it becomes one more voice, as loud as it was beside the others, and the harmony hears it. The noise stays.
function thirdVoice(x,sn7,keep=false){
 const third=sn7.notes.filter(n=>n.c===12);for(const n of x.notes)if(n.c===3||n.c===4)n.tail=true // its echoes: a note repeated over the echo of the one before is still a note
 if(!x.psg)return x
 const mute=!keep
 for(const n of third){n.third=true;n.patch={own:null,fixed:6,gain:0};n.V=n.V.map(([f,v])=>[f,v*10**(-4/26)])}
 let latch=0;const psg=x.psg.map(l=>l&&l.map(d=>{if(d&128)latch=d>>4&7;return mute&&latch<6&&latch&1?0x9f|latch>>1<<5:d}))
 return {...x,notes:[...x.notes,...third],psg}
}
const SMS_UNDER=3 // steps of 2 dB: the SN76489 under a song made for the YM2413
let smsBoth=false // the choice of the page: the SN76489 keeps playing the melodies beside the YM2413
// The SN76489 beside the YM2413. tones: a song of the SN76489 whose tones go under the FM version, softer. used: tones that
// the FM version already plays there (they stay); the others take the tones of the song in order. The noise of the FM version stays.
function withTones(fm,tones,{soft=2,shift=fm.loop>=0&&tones.loop>=0?fm.loop-tones.loop:3,used=new Set()}={}){
 const frames=[],free=[0,1,2].filter(c=>!used.has(c)),lo=new Uint8Array(8);let latch=0,from=0
 const keeps=l=>l>5||used.has(l>>1)
 for(let f=0;f<fm.end;f++){
  const own=fm.frames[f]?.order,bytes=[]
  for(const x of tones.frames[f-shift]?.order||[])if(x.kind==='psg')for(const d of x.bytes){
   if(d&128)from=d>>4&7;const c=free[from>>1];if(from>5||c===undefined)continue
   if(!(d&128))bytes.push(d);else{const v=d&15;bytes.push(128|c<<5|(from&1)<<4|(from&1&&v<15?Math.min(14,v+soft):v))}
  }
  // A driver may send the second half of a period alone, counting on the register chosen before: here others wrote in between.
  let sure=false;for(const x of own||[])if(x.kind==='psg')for(const d of x.bytes){
   if(d&128){latch=d>>4&7;lo[latch]=d&15;sure=true}else if(!sure&&keeps(latch)){bytes.push(128|latch<<4|lo[latch]);sure=true}
   if(keeps(latch))bytes.push(d)
  }
  const order=[];for(let i=0;i<bytes.length;i+=64)order.push({kind:'psg',bytes:bytes.slice(i,i+64)})
  if(own)order.push(...own.filter(x=>x.kind==='fm'));if(order.length)frames[f]={order}
 }
 return {...fm,psg:true,both:true,frames}
}
// Any other song: the SN76489 plays an arrangement of the same notes, without drums, in the tones that the song leaves free.
function withArrangement(fm,x){
 const used=new Set(x.notes.filter(n=>x.raw&&n.c>9&&n.c<13).map(n=>n.c-10));if(used.size>2)return fm
 return withTones(fm,arrangeSN7({...x,notes:x.notes.filter(n=>n.c!==9&&!(x.raw&&n.c>9&&n.c<13)),noise:null}),{soft:6,shift:0,used})
}
// The noise of the SN76489 beside the YM2413, as a choice of the listener (button 2). song: where the noise is, as the console plays it alone.
// The stream has both: the noise of the song, and the few long ones that the FM version keeps for itself, heard when that is off.
const SMS_NOISE=-2 // steps of 2 dB: over the level of the SN76489 alone, or the YM2413 covers it (at 0 it adds .2 dB over 4 kHz; here about 1)
function withNoise(fm,song,shift=0){
 if(!fm?.both||!song)return fm
 let hits=0;const lists=[]
 for(let f=0;f<fm.end;f++){
  const o=[];for(const x of song.frames[f-shift]?.order||[])if(x.kind==='psg')for(const d of x.bytes)if(d>=0xf0){const v=d&15;if(v<15)hits++;o.push(0xf0|(v<15?Math.max(0,Math.min(14,v+SMS_NOISE)):15))}else if(d>=0xe0)o.push(d)
  if(o.length)lists[f]=o
 }
 if(hits<4)return fm
 const frames=[];for(let f=0;f<fm.end;f++){
  const own=fm.frames[f]?.order,order=[],few=[];let last=-1
  for(const x of own||[]){if(x.kind!=='psg'){order.push(x);continue}const b=[];for(const d of x.bytes){if(d&128)last=d;if(last>=0xe0){if(d&128)few.push(d)}else b.push(d)}if(b.length)order.push({kind:'psg',bytes:b})}
  if(few.length)order.push({kind:'few',bytes:few});if(lists[f])order.push({kind:'noise',bytes:lists[f]});if(order.length)frames[f]={order}
 }
 return {...fm,frames,noise:true}
}
// 50 Hz songs (at50 in skin.js): every frame of the finished song lasts 20% longer.
function stretch50(s){
 if(!s)return s
 const g=f=>Math.round(f*1.2),frames=[];s.frames.forEach((x,f)=>{if(x)frames[g(f)]=x})
 return {...s,frames,end:g(s.end),loop:s.loop>=0?g(s.loop):s.loop}
}
// The tom of the MSX games of Micro Cabin (Xak, Path to the Fort): a square wave whose period grows 40 units at each of its six steps, while
// it gets a little softer. It takes the tone of the SN76489 that is heard the least at that moment, which comes back afterwards. The tokens of
// its own ('tom') sound also when the listener turns off the tones of the chip.
const MSX_TOM={grow:40,vol:[0,0,1,1,2,2]}
function withToms(s){
 const {square}=s,at=[...square.keys()].filter(f=>f<s.end).sort((a,b)=>a-b),per=[0,0,0],vol=[15,15,15],frames=s.frames.slice();let latch=0,chip=-1,ch=-1,from=0,tom=null,next=0
 // The volumes ahead, to choose the tone.
 const V=[0,1,2].map(()=>new Uint8Array(s.end).fill(15));{const v=[15,15,15];for(let f=0;f<s.end;f++){for(const x of s.frames[f]?.order||[])if(x.kind==='psg')for(const d of x.bytes)if((d&0x90)===0x90&&d<0xe0)v[d>>5&3]=d&15;for(let c=0;c<3;c++)V[c][f]=v[c]}}
 for(let f=0;f<s.end;f++){
  const own=s.frames[f]?.order||[],order=[],raw=[],back=[];let end=false
  if(ch>=0&&(f-from>=MSX_TOM.vol.length||f===at[next]||f===s.loop))end=true
  const old=ch;if(end)ch=-1
  if(f===at[next]){tom=square.get(f);next++;from=f;let best=-1,most=-1;for(let c=2;c>=0;c--){let q=0;for(let t=0;t<6&&f+t<s.end;t++)q+=V[c][f+t];if(q>most){most=q;best=c}}ch=best}
  if(end&&old!==ch){raw.push(0x9f|old<<5)}
  const mine=ch
  if(end&&old!==ch)back.push(old)
  for(const x of own){
   if(x.kind!=='psg'){order.push(x);if(x.kind!=='fm')chip=-1;continue}
   const b=[];for(const d of x.bytes){
    if(d&128)latch=d>>4&7;const c=latch>>1;if(c<3){if(latch&1)vol[c]=d&15;else per[c]=d&128?per[c]&0x3f0|d&15:per[c]&15|(d&63)<<4}
    if(c<3&&(c===mine||back.includes(c)))continue
    if(!(d&128)&&chip!==latch)b.push(128|latch<<4|(latch&1?vol[c]:per[c]&15));b.push(d);chip=latch}
   if(b.length)order.push({kind:'psg',bytes:b})}
  if(ch>=0){const t=f-from,N=Math.min(1023,Math.round(111861/tom.hz)+MSX_TOM.grow*t);raw.push(0x80|ch<<5|N&15,N>>4,0x90|ch<<5|Math.min(14,MSX_TOM.vol[t]+Math.round(1.5*tom.v)));chip=-1}
  if(raw.length)order.push({kind:'tom',bytes:raw})
  for(const c of back){order.push({kind:'psg',bytes:[0x80|c<<5|per[c]&15,per[c]>>4,0x90|c<<5|vol[c]]});chip=c*2+1}
  if(order.length)frames[f]={order};else delete frames[f]
 }
 return {...s,frames,square:null}
}
// The hi-hat of the same games has two layers: the one of the YM2413 and a short noise of the PSG. The noise goes as 'few', which is heard with
// the tones of the SN76489 on or off, and gives way when the listener asks for the noise of the song. It never covers a noise of the FM version.
const MSX_HAT={short:[4,5,6,7,9],long:[4,5,5,6,6,7,7,8,9,10,11,12]}
function withHats(s){
 const {hats}=s,at=[...hats.keys()].filter(f=>f<s.end).sort((a,b)=>a-b),frames=s.frames.slice();let level=15,latch=0,on=null,from=0,next=0,sent=15
 for(let f=0;f<s.end;f++){
  const order=[...s.frames[f]?.order||[]];for(const x of order)if(x.kind==='psg'||x.kind==='few')for(const d of x.bytes){if(d&128)latch=d>>4&7;if(latch===7)level=d&15}
  const b=[],free=level===15
  if(f===at[next]){on=hats.get(f);from=f;next++;if(free)b.push(0xe4)}
  let v=15;if(on){const l=on.open?MSX_HAT.long:MSX_HAT.short,t=f-from;if(t<l.length&&f!==s.loop-1&&f<s.end-1)v=Math.min(15,l[t]+Math.round(1.5*on.v));else on=null}
  if(!free){on=null;sent=15;continue}
  if(v!==sent||f===s.loop&&v<15){b.push(0xf0|v);sent=v}
  if(b.length){order.push({kind:'few',bytes:b});frames[f]={order}}
 }
 return {...s,frames,hats:null}
}
async function masterVersions(...a){const x=await versionsOf(...a);let f=x.fm;if(f?.square)f=withToms(f);if(f?.hats)f=withHats(f);return f===x.fm?x:{...x,fm:f}}
async function versionsOf(t,kit,sn7,fm){
 if(t.slow){const x=await masterVersions({...t.slow,voices:t.voices},kit,sn7,fm);return {...x,psg:stretch50(x.psg),fm:stretch50(x.fm)}}
 await loadChips()
 if(t.master){
  const s=smsSong(t.master);if(!s)throw Error('sem notas')
  // A song for the YM2413 would be silent on a console without it: the SN76489 gets its own version.
  let psg=s.fm?null:s;if(s.fm&&sn7)try{const own=voicesOfSega(s),x=own?{notes:own,end:s.end,loop:s.loop,raw:true,marked:true}:notesOfSong(masterSource(t),kit,false).sn7,d=rhythmSN7(s,x);if(d.length){x.notes=x.notes.filter(n=>n.c!==9).concat(d)}x.front=true;x.whole=!own&&new Set(opllNotes(s).notes.filter(n=>n.c>39).map(n=>n.c)).size>3;psg=arrangeSN7(x)}catch(e){console.info(t.name,e)}
  // And a song for the SN76489 alone gets a YM2413 version from the enhanced one of the page: FM instruments, echo and drums.
  let own=s.fm?s:null;if(!s.fm&&fm&&t.alts?.length)try{const {opll:x,sn7}=notesOfSong(songOfXG2(t.alts.at(-1)),kit);if(x)own=arrangeOPLL({...thirdVoice(x,sn7),harmony:2},t.voices);if(own&&smsBoth)own=withNoise(withTones(own,s),s,own.loop>=0&&s.loop>=0?own.loop-s.loop:3)}catch(e){console.info(t.name,e)}
  // A song of the YM2413 has its own SN76489 version under it as a choice, tones only: the same voices on both chips. Not if it already uses the SN76489.
  if(s.fm&&psg&&smsBoth&&sn7){let l=0,uses=false;for(const f of s.frames)for(const x of f?.order||[])if(x.kind!=='fm')for(const d of x.bytes){if(d&128)l=d>>4&7;if(l&1&&(d&15)<15)uses=true}
   if(!uses)own={...withTones(s,psg,{soft:SMS_UNDER,shift:0}),duo:true}}
  return {psg,fm:own}
 }
 // Samples of a tracker or of a sample chip: the SN76489 plays them, beside the FM part when the song has one (master-samples.js).
 if(hasSamples(t)){
  const s=t.kind<4?notesOfSong(masterSource(t),kit):t.smp?.raw?notesOfSong(songOfWrites(t.smp),kit):null,own=s?.opll?.notes.filter(n=>n.c<9)||[] // the rest are samples
  let x=null;try{x=await versionsJob(t,own.length?{...s.opll,notes:own}:null,fm)}catch(e){console.info(t.name,e)}
  if(x)return own.length?{psg:sn7||!x.fm?arrangeSN7({...s.sn7,whole:true}):null,fm:x.fm}:{psg:sn7||!x.fm?x.psg:null,fm:x.fm}
  if(t.kind>3)throw Error('sem notas: é uma gravação')
 }
 if(t.kind>1){const s=notesOfSong(masterSource(t),kit,fm)
  // Chips with few voices: the YM2413 comes from the enhanced version, as for the SN76489, whose tones are already in it.
  if(t.few&&fm&&t.alts?.length)try{const {opll:x,sn7:y}=notesOfSong((t.kind===3?songOfXG2:songOfXGC)(t.alts.at(-1)),kit);if(x)return {psg:sn7?arrangeSN7({...s.sn7,whole:true}):null,fm:withNoise({...arrangeOPLL((q=>({...q,notes:joinFast(q.notes),harmony:2,strict:true}))(thirdVoice(x,y,smsBoth)),t.voices),both:smsBoth},smsBoth&&arrangeSN7(s.sn7))}}catch(e){console.info(t.name,e)}
  let f=fm&&s.opll?arrangeOPLL(s.opll,t.voices):null
  if(f&&smsBoth)f=withNoise(withArrangement(f,s.sn7),arrangeSN7(s.sn7))
  return {psg:sn7||!f?arrangeSN7({...s.sn7,whole:true}):null,fm:f}}
 return {psg:sn7?midiToSN7(t.bytes):null,fm:fm?(f=>smsBoth?withNoise(withArrangement(f,smsNotes(t.bytes)),arrangeSN7(smsNotes(t.bytes))):f)(midiToOPLL(t.bytes,t.voices)):null}
}
let masterCore=null
// The console shows 28 letters: when every file begins with the name of the game, and then its number, the title is what comes after.
// {titles, game}. Nothing is taken away if a title would be left without letters.
function shortTitles(names){
 const x=commonTitles(names);if(x.game||names.length<2)return x
 // Several games in the list: each title loses its own, when a number says where it ends.
 return {game:'',titles:x.titles.map(s=>{const m=/^.+?\s[-–—]\s+\d+\s*[-–—.]\s+(.+)$/.exec(s);return m&&/\p{L}/u.test(m[1])?m[1]:s})}
}
function commonTitles(names){
 const plain=s=>s.replace(/^\d+\s*[-.\s]\s*/,''),all=names.map(plain),keep={titles:all,game:''};if(all.length<2)return keep
 let n=0;while(all.every(s=>n<s.length&&s[n]===all[0][n]))n++
 const m=/^.*\s[-–—]\s+/.exec(all[0].slice(0,n));if(!m)return keep
 let rest=all.map(s=>s.slice(m[0].length));if(rest.every(s=>/^\d+\s*[-.\s]\s*\S/.test(s)))rest=rest.map(plain)
 return rest.every(s=>/\p{L}/u.test(s))?{titles:rest,game:m[0].replace(/\s[-–—]\s+$/,'').trim()}:keep
}
async function buildMasterROM(list,{name='',sn7=true,fm=true,limit=4,progress=()=>{}}={}){
 masterCore??=loadAsset('sms.gz').then(b=>new Uint8Array(b)).catch(e=>{masterCore=null;throw e})
 const core=(await masterCore).slice(),songs=[],problems=[],kit=await fluidKit();if(!sn7&&!fm)sn7=true
 if(list.some(t=>t.raw))await loadSampleReader()
 // Several at once: the songs of samples go to the workers (sample-jobs.js). The ROM keeps the order of the list.
 const short=shortTitles(list.map(t=>t.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ')));name||=short.game
 const made=new Array(list.length),bad=[];let next=0,ready=0
 async function one(){
  while(next<list.length){
   const i=next++,t=list[i];progress(ready/list.length*.95,'Convertendo · '+(ready+1)+' de '+list.length+' · '+t.name);await new Promise(r=>setTimeout(r,0))
   const title=short.titles[i]
   try{made[i]={name:title,...await masterVersions(t,kit,sn7,fm)};if(fm&&!made[i].fm)bad[i]=t.name+' — só SN7: sem versão para o YM2413'}catch(e){console.info(t.name,e);bad[i]=t.name+' — '+e.message}
   ready++
  }
 }
 await Promise.all(Array.from({length:CONVERTERS+1},one));songs.push(...made.filter(Boolean));problems.push(...bad.filter(Boolean))
 if(!songs.length)throw Error(problems.join('\n')||'sem notas')
 progress(.96,'Montando a ROM…');await new Promise(r=>setTimeout(r,0))
 // As many ROMs as the songs need: each one takes what fits, in the order of the playlist.
 const cuts=[];for(let from=0;from<songs.length;){
  let to=Math.min(songs.length,from+300);progress(.96,'Montando a ROM…');await new Promise(r=>setTimeout(r,0))
  try{buildMaster(core,songs.slice(from,to),{limit})}catch(e){if(e.at===undefined)throw e;if(!e.at){problems.push(songs[from].name+' — não cabe na ROM');songs.splice(from,1);continue}to=from+e.at}
  cuts.push([from,to]);from=to
 }
 if(!cuts.length)throw Error(problems.join('\n'))
 const parts=cuts.map(([from,to],part)=>{
 const own=songs.slice(from,to).map((s,i)=>({...s,name:String(i+1).padStart(2,'0')+' '+s.name}))
 // Everything in the two languages: the console has no setting to choose one.
 // The band with the name of the player takes the first four lines, and the console writes on line 21 whether it has the YM2413.
 const intro=['','','','',...(name.toUpperCase()||'SMSMUSIC').match(/.{1,28}/g).slice(0,1).map(s=>'  '+s),'  '+own.length+' MUSICAS / SONGS'+(cuts.length>1?'   ROM '+(part+1)+'/'+cuts.length:''),'',
  '  CIMA/BAIXO  ESCOLHE A MUSICA','  LADOS       PULA UMA PAGINA','  BOTAO 1     TOCA E PAUSA','  1+LADOS     10 SEGUNDOS','  BOTAO 2     FM, SN7 E RUIDO','  2+CIMA/BAIXO  VOLUME DO FM','',
  '  UP/DOWN     CHOOSE A SONG','  LEFT/RIGHT  SKIP A PAGE','  BUTTON 1    PLAY AND PAUSE','  1+SIDES     10 SECONDS','  BUTTON 2    FM, SN7 AND NOISE','  2+UP/DOWN   FM VOLUME']
 while(intro.length<22)intro.push('');intro.length=22;intro.push('  1 = COMECA / START')
 return buildMaster(core,own,{name:name||'SMSMUSIC',intro,limit})
 })
 return {parts,problems}
}

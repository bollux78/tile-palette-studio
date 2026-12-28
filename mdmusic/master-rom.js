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
const masterReady=t=>!!t.master||t.kind>0&&t.kind<4
const masterNames=()=>[$('smsSN7').checked&&'SN7',$('smsFM').checked&&'YM2413'].filter(Boolean).join(' + ')||'SN7'
// Instruments of the YM2413, for the choice of the user (timbre.js): t.voices = {lead, bass, rest}.
const canPickVoices=t=>masterReady(t)&&$('smsFM').checked&&!(t.master&&smsSong(t.master)?.fm)
// The two versions of a song: {psg, fm}, null for the one that does not exist.
// The enhanced version leaves the third tone of the song on the SN76489, where the louder FM covers it. The YM2413 has room for
// it: it becomes one more voice, as loud as it was beside the others, and the harmony hears it. The noise stays.
function thirdVoice(x,sn7){
 const third=sn7.notes.filter(n=>n.c===12);for(const n of x.notes)if(n.c===3||n.c===4)n.tail=true // its echoes: a note repeated over the echo of the one before is still a note
 if(!x.psg)return x
 for(const n of third){n.third=true;n.patch={own:null,fixed:6,gain:0};n.V=n.V.map(([f,v])=>[f,v*10**(-4/26)])}
 let latch=0;const psg=x.psg.map(l=>l&&l.map(d=>{if(d&128)latch=d>>4&7;return latch<6&&latch&1?0x9f|latch>>1<<5:d}))
 return {...x,notes:[...x.notes,...third],psg}
}
let smsBoth=false // the choice of the page: the SN76489 keeps playing the melodies beside the YM2413
// The tones of the original song under its YM2413 version, softer. The noise is the one of the FM version: the drums are there.
function withTones(fm,s,soft=2,shift=fm.loop>=0&&s.loop>=0?fm.loop-s.loop:3){
 const frames=[]
 const pick=(o,low)=>{let latch=0;const r=[];for(const x of o||[])if(x.kind==='psg')for(const d of x.bytes){if(d&128)latch=d>>4&7;if(latch<6===low)r.push(low&&d&128&&latch&1?d&0xf0|((d&15)===15?15:Math.min(14,(d&15)+soft)):d)}return r}
 for(let f=0;f<fm.end;f++){
  const own=fm.frames[f]?.order,bytes=[...pick(s.frames[f-shift]?.order,true),...pick(own,false)],order=[]
  for(let i=0;i<bytes.length;i+=64)order.push({kind:'psg',bytes:bytes.slice(i,i+64)})
  if(own)order.push(...own.filter(x=>x.kind==='fm'));if(order.length)frames[f]={order}
 }
 return {...fm,psg:true,both:true,frames}
}
function masterVersions(t,kit,sn7,fm){
 if(t.master){
  const s=smsSong(t.master);if(!s)throw Error('sem notas')
  // A song for the YM2413 would be silent on a console without it: the SN76489 gets its own version.
  let psg=s.fm?null:s;if(s.fm&&sn7)try{const x=notesOfSong(masterSource(t),kit).sn7,d=rhythmHits(s);if(d.length)x.notes=x.notes.filter(n=>n.c!==9).concat(d);psg=arrangeSN7(x)}catch(e){console.info(t.name,e)}
  // And a song for the SN76489 alone gets a YM2413 version from the enhanced one of the page: FM instruments, echo and drums.
  let own=s.fm?s:null;if(!s.fm&&fm&&t.alts?.length)try{const {opll:x,sn7}=notesOfSong(songOfXG2(t.alts.at(-1)),kit);if(x)own=arrangeOPLL({...thirdVoice(x,sn7),harmony:2},t.voices);if(own&&smsBoth)own=withTones(own,s)}catch(e){console.info(t.name,e)}
  return {psg,fm:own}
 }
 if(t.kind>1){const s=notesOfSong(masterSource(t),kit);let f=fm&&s.opll?arrangeOPLL(s.opll,t.voices):null
  // Songs of other chips that leave the SN76489 free: it plays the arrangement of the same notes, without drums.
  if(f&&smsBoth&&!s.sn7.notes.some(n=>n.c>9&&n.c<13))f=withTones(f,arrangeSN7({...s.sn7,notes:s.sn7.notes.filter(n=>n.c!==9),noise:null}),6,0) // 12 dB softer: that arrangement fills the chip, and here it only accompanies
  return {psg:sn7||!f?arrangeSN7(s.sn7):null,fm:f}}
 return {psg:sn7?midiToSN7(t.bytes):null,fm:fm?midiToOPLL(t.bytes,t.voices):null}
}
let masterCore=null
async function buildMasterROM(list,{name='',sn7=true,fm=true,limit=4,progress=()=>{}}={}){
 masterCore??=loadAsset('sms.gz').then(b=>new Uint8Array(b)).catch(e=>{masterCore=null;throw e})
 const core=(await masterCore).slice(),songs=[],problems=[],kit=await fluidKit();if(!sn7&&!fm)sn7=true
 for(let i=0;i<list.length;i++){
  const t=list[i];progress(i/list.length*.95,'Convertendo · '+(i+1)+' de '+list.length+' · '+t.name);await new Promise(r=>setTimeout(r,0))
  const title=t.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ').replace(/^\d+\s*[-.\s]\s*/,'')
  try{songs.push({name:title,...masterVersions(t,kit,sn7,fm)})
  }catch(e){console.info(t.name,e);problems.push(t.name+' — '+e.message)}
 }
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
 const intro=['  MDMUSIC STUDIO','',...(name.toUpperCase()||'MDMUSIC').match(/.{1,28}/g).slice(0,2).map(s=>'  '+s),'  '+own.length+' MUSICAS / SONGS'+(cuts.length>1?'   ROM '+(part+1)+'/'+cuts.length:''),'',
  '  CIMA/BAIXO  ESCOLHE A MUSICA','  LADOS       PULA UMA PAGINA','  BOTAO 1     TOCA','  BOTAO 2     TROCA FM / SN7','  PAUSE       PAUSA','',
  '  UP/DOWN     CHOOSE A SONG','  LEFT/RIGHT  SKIP A PAGE','  BUTTON 1    PLAY','  BUTTON 2    SWITCH FM / SN7']
 while(intro.length<20)intro.push('');intro.length=20;intro.push('  APERTE 1 OU AGUARDE 15 SEG.','  PRESS 1 OR WAIT 15 SECONDS')
 return buildMaster(core,own,{name:name||'MDMUSIC',intro,limit})
 })
 return {parts,problems}
}

// The instruments of each song on the YM2413, chosen by the user: melody, bass and backing, with a listen button.
// MDMusic, GPL-3.0-or-later.
const OPLL_NAMES=['Automático','Violino','Violão','Piano','Flauta','Clarinete','Oboé','Trompete','Órgão','Trompa','Sintetizador','Cravo','Vibrafone','Baixo sintetizado','Baixo acústico','Guitarra elétrica']
// First seconds of a converted song as a VGM, for the emulator of the page (recorder.js).
function masterVGMFile(s,seconds=25){
 const n=Math.min(s.end,seconds*60),d=[];let wait=0;const flush=()=>{while(wait>0){const k=Math.min(65535,wait);d.push(0x61,k&255,k>>8);wait-=k}}
 for(let f=0;f<n;f++){if(s.frames[f]){flush();for(const o of s.frames[f].order)if(o.kind==='psg')for(const x of o.bytes)d.push(0x50,x);else for(let i=0;i<o.bytes.length;i+=2)d.push(0x51,o.bytes[i],o.bytes[i+1])}wait+=735}
 flush();d.push(0x66);const b=new Uint8Array(64+d.length),v=new DataView(b.buffer);b.set([86,103,109,32]);v.setUint32(4,b.length-4,true);v.setUint32(8,0x150,true);v.setUint32(12,3579545,true);v.setUint32(16,3579545,true);v.setUint32(24,n*735,true);v.setUint16(40,9,true);b[42]=16;v.setUint32(52,12,true);b.set(d,64);return b
}
const say_=s=>typeof language==='string'&&language==='en'?toEnglish(s):s
const openTimbre=(()=>{
 const box=$('timbre'),picks={lead:$('voiceLead'),bass:$('voiceBass'),rest:$('voiceRest')};let song=null,sound=null,context=null,turn=0
 for(const s of Object.values(picks))s.append(...OPLL_NAMES.map((n,i)=>{const o=show(document.createElement('option'),n);o.value=i;return o}))
 const chosen=()=>{const v=Object.fromEntries(Object.entries(picks).map(([k,s])=>[k,+s.value]));return Object.values(v).some(Boolean)?v:null}
 const say=(s,error)=>{show($('timbreMsg'),s);$('timbreMsg').className=error?'error':''}
 function stop(){turn++;sound?.stop();sound=null;show($('timbrePlay'),'▶ Ouvir')}
 async function play(){
  stop();const my=turn;context??=new AudioContext();context.resume();say('Preparando…');await new Promise(r=>setTimeout(r,16))
  try{
   const s=(await masterVersions(song,await fluidKit(),false,true)).fm;if(!s)throw Error('sem notas');const x=await recordVGM(masterVGMFile(s),44100,0);if(my!==turn)return
   let top=.05;for(const y of x)top=Math.max(top,Math.abs(y));const b=context.createBuffer(1,x.length,44100),c=b.getChannelData(0);for(let i=0;i<x.length;i++)c[i]=x[i]*.8/top
   sound=context.createBufferSource();sound.buffer=b;sound.connect(context.destination);sound.onended=()=>{if(my===turn)stop()};sound.start();show($('timbrePlay'),'■ Parar');say('Tocando os primeiros segundos, no YM2413.')
  }catch(e){if(my===turn)say(e.message,true)}
 }
 $('timbrePlay').onclick=()=>sound?(stop(),say('')):play()
 // While it plays, a new choice is heard at once.
 for(const s of Object.values(picks))s.onchange=()=>{song.voices=chosen();if(sound)play()}
 $('timbreAlbum').onclick=()=>{let n=0;for(const t of tracks)if(t.album===song.album&&canPickVoices(t)){t.voices=chosen();n++}say('Aplicado a '+n+' músicas.')}
 $('timbreGuess').onclick=()=>{
  const v=suggestVoices(song);if(!v)return
  for(const [k,s] of Object.entries(picks))s.value=v[k];song.voices=chosen();say('Pelo desenho das notas: '+['lead','bass','rest'].map(k=>say_(OPLL_NAMES[v[k]])).join(', ')+'.');if(sound)play()
 }
 $('timbreAuto').onclick=()=>{for(const s of Object.values(picks))s.value=0;song.voices=null;if(sound)play()}
 $('timbreClose').onclick=()=>box.close();box.addEventListener('click',e=>{if(e.target===box)box.close()})
 box.addEventListener('close',()=>{stop();song=null;render()})
 return t=>{song=t;$('timbreName').textContent=t.name;for(const [k,s] of Object.entries(picks))s.value=t.voices?.[k]||0;$('timbreGuess').hidden=!(t.master&&t.kind!==1);$('timbreAlbum').hidden=tracks.filter(x=>x.album===t.album).length<2;say('');box.showModal()}
})()
// ---- Which instrument was the composer after? The SN76489 has one timbre, but its music draws each note with the volume:
// a sound that dies away is plucked or struck, one that swells is bowed, a held one with vibrato is blown.
// notes: of one part. Gives an instrument of the YM2413.
function timbreOfNotes(notes,role){
 const mid=(l,q=.5)=>{const x=l.filter(Number.isFinite).sort((a,b)=>a-b);return x.length?x[Math.min(x.length-1,Math.floor(x.length*q))]:0},level=(n,f)=>-26*Math.log10(Math.max(1e-6,smsAt(n.V,f)))
 const F=notes.filter(n=>n.z-n.a>=3).map(n=>{
  const len=n.z-n.a,L=Array.from({length:Math.min(len,48)},(_,i)=>level(n,n.a+i)),peak=Math.min(...L),at=L.indexOf(peak),after=L[Math.min(L.length-1,at+10)]-peak
  // Vibrato: the pitch comes and goes; a slide only goes.
  let turns=0,last=0,dir=0;for(const [f,b] of n.B)if(f>n.a+4){const d=Math.sign(b-last);if(d&&dir&&d!==dir)turns++;if(d)dir=d;last=b}
  return {len,at,drop:after/Math.max(1,Math.min(10,L.length-1-at))*10,vib:len>14?+(turns>=3):NaN,key:n.k}
 })
 if(F.length<4)return 0
 const len=mid(F.map(x=>x.len)),at=mid(F.map(x=>x.at)),drop=mid(F.map(x=>x.drop)),key=mid(F.map(x=>x.key)),V=F.map(x=>x.vib).filter(Number.isFinite),vib=V.length>=3&&V.reduce((a,b)=>a+b,0)/V.length>.3
 if(role==='bass')return drop>=5?14:at>=4?9:13                                   // plucked: acoustic; swelling: horn; flat: synth
 if(at>=5&&len>12)return key>=62?1:9                                            // swells: violin, or horn below
 if(drop>=9)return key>=81?12:len<=9?11:key>=60?3:2                             // dies fast: vibraphone, harpsichord, piano, guitar
 if(drop>=4)return vib?key>=72?1:15:key>=79?12:role==='lead'?7:2                // falls a little: violin or electric guitar, trumpet
 if(vib)return key>=79?4:key>=67?6:key>=58?5:9                                  // held and trembling: flute, oboe, clarinet, horn
 return len>=30?role==='rest'?8:key>=74?4:5:role==='rest'?10:key>=74?10:7       // held and still: organ, flute, clarinet; short: synth, trumpet
}
// {lead, bass, rest} for a song written for the SN76489, or null.
function suggestVoices(t){
 const s=t.master&&smsSong(t.master);if(!s||s.fm)return null
 const frames=[];for(let f=0;f<s.end;f++)if(s.frames[f])frames[f]=s.frames[f].order.filter(o=>o.kind==='psg').flatMap(o=>o.bytes.map(x=>[0x50,x]))
 const {notes}=notesOfSong({frames,plays:[],samples:[],end:s.end,loop:-1,hz:60,rate:1}).sn7,{S,lead}=smsRank(notes),part=f=>notes.filter(n=>n.c!==9&&f(n))
 const bass=n=>n.c!==lead&&S.get(n.c).bass>.6;return {lead:timbreOfNotes(part(n=>n.c===lead),'lead'),bass:timbreOfNotes(part(bass),'bass'),rest:timbreOfNotes(part(n=>n.c!==lead&&!bass(n)),'rest')}
}

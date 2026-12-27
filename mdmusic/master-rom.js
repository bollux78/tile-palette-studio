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
let masterCore=null
async function buildMasterROM(list,{name='',sn7=true,fm=true,english=false,progress=()=>{}}={}){
 if(list.length>300)throw Error('A ROM de Master System leva até 300 músicas')
 masterCore??=loadAsset('sms.gz').then(b=>new Uint8Array(b)).catch(e=>{masterCore=null;throw e})
 const core=(await masterCore).slice(),songs=[],problems=[],kit=await fluidKit();if(!sn7&&!fm)sn7=true
 for(let i=0;i<list.length;i++){
  const t=list[i];progress(i/list.length*.95,'Convertendo · '+(i+1)+' de '+list.length+' · '+t.name);await new Promise(r=>setTimeout(r,0))
  const title=String(songs.length+1).padStart(2,'0')+' '+t.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ').replace(/^\d+\s*[-.\s]\s*/,'')
  try{
   if(t.master){const s=smsSong(t.master);if(!s)throw Error('sem notas');
    // A song for the YM2413 would be silent on a console without it: the SN76489 gets its own version.
    let psg=s.fm?null:s;if(s.fm&&sn7)try{{const x=notesOfSong(masterSource(t),kit).sn7,d=rhythmHits(s);if(d.length)x.notes=x.notes.filter(n=>n.c!==9).concat(d);psg=arrangeSN7(x)}}catch(e){console.info(t.name,e)}
    // And a song for the SN76489 alone gets a YM2413 version from the enhanced one of the page: FM instruments, echo and drums.
    let own=s.fm?s:null;if(!s.fm&&fm&&t.alts?.length)try{const x=notesOfSong(songOfXG2(t.alts.at(-1)),kit).opll;if(x)own=arrangeOPLL(x)}catch(e){console.info(t.name,e)}
    songs.push({name:title,psg,fm:own})}
   else if(t.kind>1){const s=notesOfSong(masterSource(t),kit),f=fm&&s.opll?arrangeOPLL(s.opll):null;songs.push({name:title,psg:sn7||!f?arrangeSN7(s.sn7):null,fm:f})}
   else songs.push({name:title,psg:sn7?midiToSN7(t.bytes):null,fm:fm?midiToOPLL(t.bytes):null})
  }catch(e){console.info(t.name,e);problems.push(t.name+' — '+e.message)}
 }
 if(!songs.length)throw Error(problems.join('\n')||'sem notas')
 progress(.96,'Montando a ROM…');await new Promise(r=>setTimeout(r,0))
 if(english)for(const [a,z] of [['YM2413 (FM): ENCONTRADO     ','YM2413 (FM): FOUND          '],['YM2413 (FM): NAO ENCONTRADO ','YM2413 (FM): NOT FOUND      '],[' 1:TOCA  2:FM/SN7  PAUSE        ',' 1:PLAY  2:FM/SN7  PAUSE        '],[' SEM YM2413 AQUI. 2 = TOCA ASSIM',' NO YM2413 HERE. 2 = PLAY ANYWAY']]){
  const x=[...a].map(c=>c.charCodeAt(0)),p=core.findIndex((_,i)=>x.every((c,j)=>core[i+j]===c));if(p<0||a.length!==z.length)throw Error('Player incompatível');for(let i=0;i<z.length;i++)core[p+i]=z.charCodeAt(i)
 }
 const count=n=>n+(english?(n===1?' SONG':' SONGS'):(n===1?' MUSICA':' MUSICAS')),wrap=s=>(s||'MDMUSIC').match(/.{1,28}/g).slice(0,2)
 const intro=['','','  MDMUSIC STUDIO','',...wrap(name.toUpperCase()).map(s=>'  '+s),'','  '+count(songs.length),'','',...(english?['  UP/DOWN      CHOOSE','  LEFT/RIGHT   PAGE','  BUTTON 1     PLAY','  BUTTON 2     YM2413 / SN7','  PAUSE        PAUSE']:['  CIMA/BAIXO   ESCOLHE','  LADOS        PAGINA','  BOTAO 1      TOCA','  BOTAO 2      YM2413 / SN7','  PAUSE        PAUSA'])]
 while(intro.length<21)intro.push('');intro.length=21;intro.push(english?'  PRESS 1 OR WAIT 15 SECONDS':'  APERTE 1 OU AGUARDE 15 SEG.')
 const r=buildMaster(core,songs,{name:name||'MDMUSIC',intro});return {...r,problems}
}

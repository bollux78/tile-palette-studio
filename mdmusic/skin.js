// 05EI: full-size SGDK artwork, independent cover palette, and revised playlist.
const SKIN_TITLE_FREE=0x1d000,SKIN_TITLE_END=0x20000
function installSkin(rom,table){
 const b=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),v=new DataView(rom.buffer)
 const patch=(p,old,hex)=>{if(!b(old).every((x,i)=>rom[p+i]===x))throw Error('Núcleo incompatível com interface gráfica: '+p.toString(16));rom.set(b(hex),p)}
 const jump=(p,old,addr,op='4ef9')=>patch(p,old,op+addr.toString(16).padStart(8,'0')+'4e71'.repeat((old.length/2-6)/2))
 const nop=p=>patch(p,'4eb90003943c','4e714e714e71')
 // The MIDI engine 06E keeps the table of its samples at $18000: nothing of the player may live there.
 if([[0x16000,0x17600],[0x13010,0x13c10],[0x17600,0x18000],[0x19400,SKIN_TITLE_FREE]].some(([a,z])=>rom.subarray(a,z).some(x=>x)))throw Error('Área gráfica ocupada no stub')
 rom.set(b(SKIN_CODE),0x16000);v.setUint32(0x11008,table)
 if(SKIN_ART.tileCount!==226||b(SKIN_ART.tiles).length!==0x1c40)throw Error('Arte incompatível')
 if(SKIN_EXTRA.length>0x2800||rom.subarray(0x1bc00,SKIN_TITLE_FREE).some(x=>x))throw Error('Área da ajuda ocupada no stub')
 rom.set(b(SKIN_EXTRA),0x1bc00)
 rom.set(b(SKIN_WALL),0x17604);rom.set(b(SKIN_PAD),0x17a00)
 rom.set(b(SKIN_ART.tiles),0x19400);rom.set(b(SKIN_ART.map),0x1b040)
 rom.set(b(SKIN_ART.palette),0x1b900);rom.set(b(SKIN_ART.detail),0x1b980);rom.set(b(SKIN_ART.status),0x1ba00);rom.set(b(SKIN_ART.activity),0x1ba40)
 const text=(p,old,now)=>{if(now.length>old.length)throw Error('Texto longo');patch(p,[...enc.encode(old)].map(x=>x.toString(16).padStart(2,'0')).join(''),[...enc.encode(now.padEnd(old.length))].map(x=>x.toString(16).padStart(2,'0')).join(''))}
 jump(0x39bde,'4eb900039664',SKIN_ENTRY.init,'4eb9')
 jump(0x3fdae,'4eb900039188',SKIN_ENTRY.coldscreen,'4eb9')
 // XGM2: a resume order not yet obeyed also counts as playing, or the end of a pause would skip the song.
 // XG2 samples may be anywhere in the ROM (share-pcm.js): the site checks the table, the player only counts it.
 patch(0x3ec58,'bc836500001a','600000224e71');patch(0x3ec8c,'4a8667000016','6000002c4e71')
 patch(0x36f36,'02400010e948','02400018eb48');for(const p of [0x3f46e,0x3f548])patch(p,'203c00000110','203c00000310')
 // Loop switch, FM volume and help (tool/extra.s).
 jump(0x3a2e6,'4ef90003fc60',SKIN_ENTRY.started)
 jump(0x3a86c,'7000303900fffa04',SKIN_ENTRY.next)
 jump(0x330ca,'527900fffa04',SKIN_ENTRY.midinext)
 jump(0x39e54,'4a806600000a',SKIN_ENTRY.midipad)
 // Controller: also the six-button one.
 jump(0x390b0,'48e7200013fc000000a10003',0x17a00)
 text(0x39358,'C   PAUSE       START   LIST','C   PAUSE       START   HELP')
 text(0x3a994,'START   BACK TO PLAYLIST','START HELP  C+B PLAYLIST')
 jump(0x39cc0,'48e73000362f000e',SKIN_ENTRY.control)
 jump(0x39cdc,'70003002c0bc00000080',SKIN_ENTRY.buttons)
 for(const p of [0x3306c,0x3a12e,0x3a3fa])jump(p,'33fc816400c00004',SKIN_ENTRY.enable,'4eb9')
 // Two versions of a song: loader, A button and format line.
 jump(0x39f4c,'2f5500542f6d000400582f6d0008005c',SKIN_ENTRY.load,'4eb9')
 jump(0x39dfe,'33f900fffa0c00fffa04',SKIN_ENTRY.aplay,'4eb9')
 jump(0x39fd8,'45f90003a950',SKIN_ENTRY.chiptext3,'4eb9')
 jump(0x39fce,'45f90003a930',SKIN_ENTRY.chiptext,'4eb9')
 jump(0x3943c,'48e73e003a2f001a',SKIN_ENTRY.panel)
 jump(0x39d0e,'33c000c00004',SKIN_ENTRY.toggle,'4eb9')
 jump(0x3fe08,'4eb90003fdd0',SKIN_ENTRY.selectplane,'4eb9')
 // Old palette and old static text are no longer drawn before the skin.
 patch(0x39b40,'4eb9000395f4','4e714e714e71')
 for(const p of [0x39b82,0x39b9a,0x39bc0,0x39bd8,0x39bfc,0x39c14])nop(p)
 // MOD levels update in playlist view, at original 8-frame cadence.
 patch(0x3a5c6,'6700001e','4e714e71')
 jump(0x3a5de,'4eb900039a80',SKIN_ENTRY.meter,'4eb9')
 // 14 entries, 37 characters plus cursor, no scrollbar.
 patch(0x394ce,'5b82','5f82')
 patch(0x394d0,'700b','700e')
 patch(0x394ec,'94bc0000000b','94bc0000000e')
 patch(0x395e0,'b67c000b','b67c000e')
 patch(0x395c6,'203c0000201f','203c0000032e')
 jump(0x3950e,'70016000001a',SKIN_ENTRY.selected)
 patch(0x39568,'3003ef48323c644c','defc000c60000032')
 patch(0x395a4,'323c6402','323c6482')
 const tile=(n,pixel,base=0x16800)=>{let a=base+32*n;for(let y=0;y<8;y++)for(let x=0;x<8;x+=2)rom[a++]=(pixel(x,y)<<4)|pixel(x+1,y)}
 // Recessed progress strip; preserve all bevel pixels from the SGDK tiles.
 tile(5,(x,y)=>[4,6,5,2,2,4,5,x===0||x===7?4:9][y])
 tile(6,(x,y)=>[4,6,5,2,2,4,5,4][y])
 tile(3,(x,y)=>[x===0||x===7?4:9,5,6,2,2,2,2,2][y])
 tile(4,(x,y)=>[4,5,6,2,2,2,2,2][y])
 for(let h=0;h<=4;h++)tile(8+h,(x,y)=>x===0||x===7||y<8-h*2?4:y===8-h*2?9:3)
 const bit=(c,x,y)=>(rom[0x3acf8+(c-32)*8+y]&(128>>x))!==0
 for(let i=0;i<96;i++){
  tile(16+i,(x,y)=>bit(i+32,x,y)?1:9)
  tile(i,(x,y)=>bit(i+32,x,y)?1:2,0x13010)
 }
}
// A cycles through these while the song plays.
// Leaves out the enhanced versions that the user does not want in the ROM. keep: {fm, sn1, sn2}.
function pickVersions(t,keep){
 if(!t.alts?.length)return t
 const names=versionNames(t),on=t.alts.map((x,i)=>t.chip?.startsWith('SN76489')?i?keep.sn2:keep.sn1:keep.fm)
 if(on.every(Boolean))return t
 return {...t,duration:trackDuration(t),alts:t.alts.filter((x,i)=>on[i]),names:names.filter((x,i)=>!i||on[i-1])}
}
// The song as a console of 50 Hz plays it: each frame lasts 20% longer and the samples keep their pitch. Only songs written frame by
// frame for a console: MIDI and modules have a tempo of their own, and a recording in pieces would be left with gaps.
// slow: the song as it was, for the Master System, which converts that one and stretches the result.
const slowed=new WeakMap()
function at50(t){
 if(t.kind!==2&&t.kind!==3||t.recorded||t.raw)return t
 const i=t.kind===3?1:255;if(t.bytes[i]&1)return t
 const mark=b=>{let x=slowed.get(b);if(!x){x=b.slice();x[i]|=1;slowed.set(b,x)}return x},d=trackDuration(t)
 return {...t,names:versionNames(t),slow:t,bytes:mark(t.bytes),alts:(t.alts||[]).map(mark),duration:d.ms===null?d:{...d,ms:Math.round(d.ms*1.2)}}
}
function versionNames(t){
 if(t.names)return t.alts?.length?t.names:[]
 const n=t.alts?.length||0
 if(n&&t.few)return ['ORIGINAL (A)','ENHANCED FM+PSG (A)']
 return !n?[]:t.chip?.startsWith('SN76489')?['SN7 ORIGINAL (A)',n>1?'SN7 ENHANCED 1 (A)':'SN7 ENHANCED (A)','SN7 ENHANCED 2 (A)'].slice(0,n+1):['FM (A)','FM ENHANCED (A)']
}
function skinTitleSize(list){
 const covers=new Set(list.map(t=>t.album?.cover).filter(Boolean))
 return covers.size*832+list.reduce((n,t)=>n+align(88+Math.max(64,clean(t.name).length+sourceFormat(t).length+10),2)+(t.alts?.length?4+16*t.alts.length+4:4),0)+224
}
function skinTitles(list,rom,table,start,end){
 const v=new DataView(rom.buffer)
 let pos=start
 function alloc(size){
  if(pos+size>end&&start===0x6e000&&end===0x80000){pos=SKIN_TITLE_FREE;end=SKIN_TITLE_END}
  if(pos+size>end)throw Error('ROM cheia: metadados e capas')
  const p=pos;pos=align(pos+size,2);return p
 }
 // Version names, 18 characters for the footer and 31 for the detailed player.
 const names=new Map(),name=x=>{if(!names.has(x)){const p=alloc(32);rom.set(enc.encode(x.padEnd(31)),p);names.set(x,p)}return names.get(x)}
 const covers=new Map()
 for(const t of list){
  const cover=t.album?.cover
  if(!cover||covers.has(cover))continue
  if(cover.length!==832)throw Error('Capa inválida')
  const p=alloc(832);rom.set(cover,p);covers.set(cover,p)
 }
 list.forEach((t,i)=>{
  const prefix=String(i+1).padStart(list.length>=100?3:2,'0')+' '+sourceFormat(t)+' '
  const title=prefix+clean(t.name)
  // Two lines of 32: broken at a space when both halves fit; longer names scroll.
  const cut=title.length>32?title.lastIndexOf(' ',32):-1,ring=title.length>64?title+'    ':cut>8&&title.length-cut-1<=32?title.slice(0,cut).padEnd(32)+title.slice(cut+1):title
  const txt=enc.encode(ring.padEnd(64))
  if(ring.length>32767)throw Error('Nome excede limite')
  const p=alloc(88+txt.length)
  v.setUint32(table+i*64+52,p)
  v.setUint16(p,txt.length);v.setUint16(p+2,Math.ceil((i+1)*28/list.length))
  const count='TRACK '+(i+1)+'/'+list.length
  const label=versionNames(t),footer=x=>enc.encode((sourceFormat(t).padEnd(t.alts?.length?3:0)+'  '+x).slice(0,37-count.length-1).padEnd(37-count.length)+count)
  rom.set(footer(label.length>1?label[0]:t.kind<4&&t.chip&&!/^(YM2612|SN76489)/.test(t.chip)?(t.chip.includes('+')?t.chip:t.chip+' / YM2612'):t.kind===7?t.chip.replace(' · ',' '):t.kind===4?'4 CH':t.kind===5?'PCM MONO':'FM / PSG / PCM'),p+4)
  if(label.length>1){ // song+8 -> name 0, then address, size and name of each enhanced version
   const q=alloc(4+12*(label.length-1));v.setUint32(table+i*64+8,q);rom[table+i*64+61]=label.length-1
   label.forEach((x,j)=>{
    v.setUint32(q+12*j,name(x));if(j){v.setUint32(q+12*j-8,t.placed[j-1][0]);v.setUint32(q+12*j-4,t.placed[j-1][1])}
   })
  }
  const tail=durationText(trackDuration(t))
  rom.set(enc.encode(title.slice(0,36-tail.length).trimEnd().padEnd(37-tail.length,' ')+tail),p+42)
  v.setUint32(p+80,covers.get(t.album?.cover)||0)
  rom.set(txt,p+88)
 })
 return pos
}

// 05ED: native approved artwork A and custom Studio header, with exact tile data.
const SKIN_TITLE_FREE=0x1bc00,SKIN_TITLE_END=0x20000
function installSkin(rom,table){
 const b=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),v=new DataView(rom.buffer)
 const patch=(p,old,hex)=>{if(!b(old).every((x,i)=>rom[p+i]===x))throw Error('Núcleo incompatível com interface gráfica: '+p.toString(16));rom.set(b(hex),p)}
 const jump=(p,old,addr,op='4ef9')=>patch(p,old,op+addr.toString(16).padStart(8,'0')+'4e71'.repeat((old.length/2-6)/2))
 const nop=p=>patch(p,'4eb90003943c','4e714e714e71')
 if([[0x16000,0x17600],[0x13010,0x13c10],[0x19400,SKIN_TITLE_FREE]].some(([a,z])=>rom.subarray(a,z).some(x=>x)))throw Error('Área gráfica ocupada no stub')
 rom.set(b(SKIN_CODE),0x16000);v.setUint32(0x11008,table)
 if(SKIN_ART.tileCount!==226||b(SKIN_ART.tiles).length!==0x1c40)throw Error('Arte incompatível')
 rom.set(b(SKIN_ART.tiles),0x19400);rom.set(b(SKIN_ART.map),0x1b040)
 rom.set(b(SKIN_ART.palette),0x1b900);rom.set(b(SKIN_ART.detail),0x1b980)
 jump(0x39bde,'4eb900039664',SKIN_ENTRY.init,'4eb9')
 jump(0x3fdae,'4eb900039188',SKIN_ENTRY.coldscreen,'4eb9')
 jump(0x39cc0,'48e73000362f000e',SKIN_ENTRY.control)
 jump(0x3943c,'48e73e003a2f001a',SKIN_ENTRY.panel)
 jump(0x39d0e,'33c000c00004',SKIN_ENTRY.toggle,'4eb9')
 jump(0x3fe08,'4eb90003fdd0',SKIN_ENTRY.selectplane,'4eb9')
 // Old palette and old static text are no longer drawn before the skin.
 patch(0x39b40,'4eb9000395f4','4e714e714e71')
 for(const p of [0x39b82,0x39b9a,0x39bc0,0x39bd8,0x39bfc,0x39c14])nop(p)
 // MOD levels update in playlist view, at original 8-frame cadence.
 patch(0x3a5c6,'6700001e','4e714e71')
 jump(0x3a5de,'4eb900039a80',SKIN_ENTRY.meter,'4eb9')
 // 14 entries, 36 characters plus cursor and scrollbar.
 patch(0x394ce,'5b82','5f82')
 patch(0x394d0,'700b','700e')
 patch(0x394ec,'94bc0000000b','94bc0000000e')
 patch(0x395e0,'b67c000b','b67c000e')
 patch(0x395c6,'203c0000201f','203c0000032e')
 const tile=(n,pixel,base=0x16800)=>{let a=base+32*n;for(let y=0;y<8;y++)for(let x=0;x<8;x+=2)rom[a++]=(pixel(x,y)<<4)|pixel(x+1,y)}
 // Progress cells match the recessed bar at y=34..39.
 tile(5,(x,y)=>y<2?2:x===0||x===7||y===7?0:y===2?14:y===6?10:12)
 tile(6,(x,y)=>y<2?2:x===0||x===7||y===7?0:y===2?3:7)
 for(let h=0;h<=4;h++)tile(8+h,(x,y)=>x===0||x===7||y<8-h*2?0:y===8-h*2?15:13)
 const bit=(c,x,y)=>(rom[0x3acf8+(c-32)*8+y]&(128>>x))!==0
 for(let i=0;i<96;i++){
  tile(16+i,(x,y)=>bit(i+32,x,y)?1:11)
  tile(i,(x,y)=>bit(i+32,x,y)?1:y===7?7:2,0x13010)
 }
}
function skinTitleSize(list){return list.reduce((n,t)=>n+align(40+Math.max(24,clean(t.name).length+sourceFormat(t).length+9),2),0)}
function skinTitles(list,rom,table,start,end){
 const v=new DataView(rom.buffer)
 let pos=start
 list.forEach((t,i)=>{
  const prefix=String(i+1).padStart(list.length>=100?3:2,'0')+' '+sourceFormat(t)+' '
  const title=prefix+clean(t.name),ring=title.length>24?title+'    ':title
  const txt=enc.encode(ring.padEnd(24))
  if(pos+40+txt.length>end&&start===0x6e000&&end===0x80000){pos=SKIN_TITLE_FREE;end=SKIN_TITLE_END}
  if(ring.length>32767||pos+40+txt.length>end)throw Error('ROM cheia: nomes completos')
  v.setUint32(table+i*64+52,pos)
  v.setUint16(pos,txt.length);v.setUint16(pos+2,Math.ceil((i+1)*24/list.length))
  const count='TRACK '+(i+1)+'/'+list.length
  const format=sourceFormat(t)+'  '+(t.kind===4?'4 CH':t.kind===5?'PCM MONO':'FM / PSG / PCM')
  rom.set(enc.encode(format.slice(0,36-count.length-1).padEnd(36-count.length)+count),pos+4)
  rom.set(txt,pos+40);pos=align(pos+40+txt.length,2)
 })
 return pos
}

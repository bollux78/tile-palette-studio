// 05EC: original 16-bit red/charcoal skin drawn with hardware tiles.
function installSkin(rom,table){
 const b=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),v=new DataView(rom.buffer)
 const patch=(p,old,hex)=>{if(!b(old).every((x,i)=>rom[p+i]===x))throw Error('Núcleo incompatível com interface gráfica: '+p.toString(16));rom.set(b(hex),p)}
 const jump=(p,old,addr,op='4ef9')=>patch(p,old,op+addr.toString(16).padStart(8,'0')+'4e71'.repeat((old.length/2-6)/2))
 if(rom.subarray(0x16000,0x17e00).some(x=>x)||rom.subarray(0x13010,0x13c10).some(x=>x))throw Error('Área gráfica ocupada no stub')
 rom.set(b(SKIN_CODE),0x16000);v.setUint32(0x11008,table)
 jump(0x39bde,'4eb900039664',SKIN_ENTRY.init,'4eb9')
 jump(0x3fdae,'4eb900039188',SKIN_ENTRY.coldscreen,'4eb9')
 jump(0x39cc0,'48e73000362f000e',SKIN_ENTRY.control)
 jump(0x39490,'7000300290bc0000001f',SKIN_ENTRY.glyph)
 // MOD levels also update in playlist view, at the original 8-frame cadence.
 patch(0x3a5c6,'6700001e','4e714e71')
 jump(0x3a5de,'4eb900039a80',SKIN_ENTRY.meter,'4eb9')
 // 14 visible entries, centered on the selected entry.
 patch(0x394ce,'5b82','5f82')
 patch(0x394d0,'700b','700e')
 patch(0x394ec,'94bc0000000b','94bc0000000e')
 patch(0x395e0,'b67c000b','b67c000e')
 patch(0x395c6,'203c0000201f','203c0000036e')
 // The existing two control lines move below the extended playlist.
 patch(0x39bf6,'2f3c00000016','2f3c00000019')
 patch(0x39c0e,'2f3c00000018','2f3c0000001a')
 for(const p of [0x39c4c,0x39ed0,0x39edc,0x3a8ac,0x3a8b8])patch(p,'20','7f')
 // Palette indices 7..15: dark gray, gray, highlight, dark red, red, bright red, white, charcoal, black-red.
 const tile=(n,pixel,base=0x16800)=>{let a=base+32*n;for(let y=0;y<8;y++)for(let x=0;x<8;x+=2)rom[a++]=(pixel(x,y)<<4)|pixel(x+1,y)}
 tile(0,(x,y)=>14)
 tile(1,(x,y)=>y===0?9:y===1?8:y===2?7:14)
 tile(2,(x,y)=>y===7?9:y===6?8:y===5?7:14)
 tile(3,(x,y)=>x===0?9:x===1?8:x===2?7:14)
 tile(4,(x,y)=>x===7?9:x===6?8:x===5?7:14)
 tile(5,(x,y)=>x===0||x===7||y===0||y===7?15:y===1?12:y===6?10:11)
 tile(6,(x,y)=>x===0||x===7||y===0||y===7?15:y===1?8:14)
 tile(7,(x,y)=>(x+y)%7<3?10:15)
 const font=0x3acf8
 const bit=(c,x,y)=>(rom[font+(c.charCodeAt(0)-32)*8+y]&(128>>x))!==0
 const header='/// MDMUSIC          ////  MD / 05  '.slice(0,36).padEnd(36)
 for(let r=0;r<2;r++)for(let i=0;i<36;i++)tile(8+r*36+i,(x,y)=>{
  const Y=y+r*8,c=header[i],left=i<13,right=i>=21
  const base=left||right?(Y===0||Y===15?12:Y>12?10:11):((x+Y+i)%3===0?7:14)
  if(i>=13&&i<21){
   const X=(i-13)*8+x,dx=X-32,dy=Y-8,d=dx*dx+4*dy*dy
   if(d<185&&d>125)return 11
   if(d<=125)return Y>=6&&Y<=8&&Math.abs(dx)<9?15:8
   return X%4===0||Y%3===0?7:14
  }
  if(Y>=1&&Y<=14&&bit(c,x,Math.floor((Y-1)/2)))return Y<7?13:9
  return base
 })
 for(let i=0;i<96;i++){tile(80+i,(x,y)=>bit(String.fromCharCode(i+32),x,y)?13:y===0?12:10);tile(i,(x,y)=>bit(String.fromCharCode(i+32),x,y)?13:14,0x13010)}
 tile(95,(x,y)=>{
  if(x===0||x===7||y===0||y===7)return 9
  const d=(x-3.5)**2+(y-5)**2
  return y===2&&(x===3||x===4)?13:d<3?13:d<7?8:15
 },0x13010)
}
function skinTitleSize(list){return list.reduce((n,t)=>n+align(40+Math.max(36,clean(t.name).length+sourceFormat(t).length+9),2),0)}
function skinTitles(list,rom,table,start,end){
 const v=new DataView(rom.buffer)
 let pos=start
 list.forEach((t,i)=>{
  const prefix=String(i+1).padStart(list.length>=100?3:2,'0')+' '+sourceFormat(t)+' '
  const title=prefix+clean(t.name),ring=title.length>36?title+'    ':title
  const txt=enc.encode(ring.padEnd(36))
  if(pos+40+txt.length>end&&start===0x6e000&&end===0x80000){pos=0x19400;end=0x20000}
  if(ring.length>65535||pos+40+txt.length>end)throw Error('ROM cheia: nomes completos')
  v.setUint32(table+i*64+52,pos)
  v.setUint16(pos,txt.length);v.setUint16(pos+2,Math.ceil((i+1)*36/list.length))
  const count='TRACK '+(i+1)+'/'+list.length
  const format=sourceFormat(t)+'  '+(t.kind===4?'4 CH':t.kind===5?'PCM MONO':'FM / PSG / PCM')
  rom.set(enc.encode(format.slice(0,36-count.length-1).padEnd(36-count.length)+count),pos+4)
  rom.set(txt,pos+40);pos=align(pos+40+txt.length,2)
 })
 return pos
}

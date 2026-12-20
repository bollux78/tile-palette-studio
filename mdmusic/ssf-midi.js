// MDMusic 06E SSF. Bank 0 is fixed; each MIDI group is mapped into
// slots 1..7, so the original 68k and Z80 drivers never see >4 MiB.
const MIDI_SSF={page:0x80000,sourceBase:0x40000,base:0x88000,delta:0x48000,windowLimit:0x3b8000}
function midiGroupBytes(group){return group.rom.length-MIDI_SSF.sourceBase+0x8000}
function installMidiSSFCode(rom,coreLength,engine=6,table=0x11010){
 const v=new DataView(rom.buffer)
 const patch=(p,old,value)=>{if(v.getUint32(p)!==old)throw Error('Player 06E incompatível com SSF');v.setUint32(p,value)}
 if(engine===4){
  // Read the selected SMF's exact virtual end from persistent RAM.
  if(v.getUint16(0xc20)!==0x01a4)throw Error('Player 04G incompatível com SSF')
  v.setUint16(0xc20,0xfa18)
  patch(0xc2e,0xfff00000,0xfff80000);patch(0xc3a,0x300000,0x380000)
 }else{
 // PCM cursors, program masks and titles are in the mapped group.
 for(const p of [0x582,0xda4])patch(p,0x18000,0x82000)
 patch(0x590,0x18004,0x82004);patch(0x46c,0x18008,0x82008)
 patch(0x14de,0x10100,0x80100)
 patch(0x97a,0x40000,MIDI_SSF.base)
 patch(0x962,0xfffc0000,0xfff78000)
 patch(0x96e,0x3c0000,0x378000)
 }
 // Core _midi() has stopped the prior driver and disabled IRQs. Map
 // the selected group's physical pages before entering the MIDI boot.
 if(coreLength>0xcf00||v.getUint16(0x33066)!==0x4ef9||v.getUint32(0x33068)!==0x200)throw Error('Núcleo incompatível com SSF MIDI')
 v.setUint32(0x33068,0x3ff00)
 // move.w SEL,d0; lsl.w #6,d0; lea SONG.rate+2,a0; adda.w d0,a0
 // moveq #0,d0; move.b (a0)+,d0; subq.w #1,d0
 // moveq #0,d1; move.b (a0),d1; lea $a130f3,a0
 // loop: move.b d1,(a0); addq.b #1,d1; addq.l #2,a0; dbra d0,loop
 // jmp $200
 const hex32=n=>n.toString(16).padStart(8,'0')
 const map='7000 1018 5340 7200 1210 41f900a130f3 1081 5201 5488 51c8fff8 4ef900000200'
 const code='303900fffa04 ed48 41f9'+hex32(table+(engine===4?0:10))+' d0c0 '+(engine===4?
  // Translate physical address to slot 1, set inclusive end for scan.
  '2410 02820007ffff 068200080000 23c200fffa08 d4a80004 5382 23c200fffa18 41e8000a ':'')+map
 rom.set(Uint8Array.from(code.replace(/ /g,'').match(/../g),x=>parseInt(x,16)),0x3ff00)
 rom[0x11003]=1
}
function installMidiSSFGroup(rom,group,physical){
 const {page,sourceBase,delta}=MIDI_SSF,len=midiGroupBytes(group),count=Math.ceil(len/page)
 if(physical%page||physical<page||count>7||physical+len>rom.length)throw Error('ROM cheia')
 const source=group.rom,sv=new DataView(source.buffer,source.byteOffset,source.byteLength),v=new DataView(rom.buffer)
 rom.set(source.subarray(0x10100,0x10d00),physical+0x100)
 rom.set(source.subarray(0x18000,0x19400),physical+0x2000)
 rom.set(source.subarray(sourceBase),physical+0x8000)
 let addr=physical+0x8000
 return group.tracks.map((t,id)=>{
  const from=0x18000+40*id,to=physical+0x2000+40*id
  const seg=sv.getUint32(from),n=sv.getUint16(from+4)
  v.setUint32(to,seg+delta)
  for(let j=0;j<n;j++){
   const loc=physical+0x8000+seg-sourceBase+8*j+6
   rom[loc]+=delta/32768
   if(rom[loc]>=128)throw Error('Banco PCM fora da janela SSF')
  }
  const entry={t,addr,id,rate:(count<<8)|(physical/page)}
  addr+=t.bytes.length
  return entry
 })
}

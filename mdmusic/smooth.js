// MDMusic 05EA -> seamless view transitions. Installed in every generated ROM,
// leaving public/private MIDI stub files and audio drivers unchanged.
// $fffa1c = last format (word); VIEW $fffa0e survives the MIDI RAM reset.
// Hooks $3fd90..$3fe69 are between the wide-playlist LUT and SSF mapper.
function installSmoothViews(rom,engine,hasMidi){
 const bytes=s=>Uint8Array.from(s.replace(/\s/g,'').match(/../g),x=>parseInt(x,16))
 const check=(p,s)=>{if(!bytes(s).every((x,i)=>rom[p+i]===x))throw Error('Player incompatível com transição suave: '+p.toString(16))}
 function patch(p,old,code){check(p,old);if(bytes(old).length!==bytes(code).length)throw Error('Patch de vídeo inválido');rom.set(bytes(code),p)}
 const code=`
  427900fffa04427900fffa1c423900ff
  fa0e4e754a7900fffa1c660000224eb9
  0003918823fc4000001000c0000433fc
  000000c0000033fc000000c000004e75
  4a3900fffa0e6700000c33fc823000c0
  00044e7533fc822800c000044e75302d
  000cb07900fffa1c6700003e33c000ff
  fa1c423900fffa0e4eb90003fdd023fc
  4000000300c00004303c07ff33fc0000
  00c0000051c8fff60c6d0001000c6700
  00084eb90003fe604eb900039b3c13fc
  000100fffa120c6d0001000c66000010
  588f4eb9000331444ef90003a0424e75
  48e73e004ef9000392ca
 `
 const hooks=bytes(code)
 if(hooks.length!==218||rom.subarray(0x3fd90,0x3fd90+hooks.length).some(x=>x!==0))throw Error('Área de vídeo ocupada')
 rom.set(hooks,0x3fd90)
 patch(0x33018,'427900fffa04','4eb90003fd90') // initialize view/last format once
 patch(0x33044,'33fc810400c00004','4e714e714e714e71') // no display-off on restart
 patch(0x3919c,'33fc823000c00004','33fc822800c00004') // cold starts on playlist
 patch(0x39f26,'4eb900039188','4eb90003fda4') // screen() only on cold
 patch(0x39b46,'13fc000000fffa0e','4e714e714e714e71') // initlist keeps VIEW
 patch(0x39c1a,'33fc822800c00004','4eb90003fdd04e71') // select current plane
 patch(0x39f6a,'4eb900039b3c','4eb90003fdee') // clear hidden detail only on format change
 if(hasMidi){
  // Shared font, palette and VDP layout are initialized by the playlist core.
  // Bypass MIDI's full VRAM erase, blue backdrop, and early display enable.
  if(engine===4)patch(0x866,'41f900003d92','600000ee4e71')
  else patch(0x67c,'41f900003c3c','600000ee4e71')
 }
}

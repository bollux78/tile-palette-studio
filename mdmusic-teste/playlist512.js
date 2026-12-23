// Fixed bank-0 metadata for expanded playlists. The original layout stays
// untouched for <=128 tracks (and the standalone MIDI engines).
const PLAYLIST_MAX=512, SONG512=0x24000, ALBUM512=0x2c000
function fullStub(options){return (options.customStub?.[0x10004]||0)>3}
function playlistMax(options){return options.limit===4&&(options.engine===6||fullStub(options))?128:PLAYLIST_MAX}
function songTableBase(count,alternate=false){return count>128?(alternate?0x60000:SONG512):0x11010}
function installPlaylist512(rom,coreLength,alternate=false){
 const song=songTableBase(512,alternate),album=alternate?0x68000:ALBUM512
 const hex32=n=>n.toString(16).padStart(8,'0')
 const v=new DataView(rom.buffer)
 if(coreLength>0xcd00)throw Error('Núcleo incompatível com playlist de 512 faixas')
 function check(addr,old){if(v.getUint32(addr)!==old)throw Error('Núcleo incompatível com playlist de 512 faixas')}
 for(const p of [0x39542,0x39bb2,0x39f3e,0x39f82]){check(p,0x11010);v.setUint32(p,song)}
 // Full 16-bit playing index when stepping backwards in the detail view.
 check(0x3a42c,255);v.setUint32(0x3a42c,65535)
 // Use a 48-byte album record: four word destinations, 36-character label.
 const put=(p,hex)=>rom.set(Uint8Array.from(hex.replace(/ /g,'').match(/../g),s=>parseInt(s,16)),p)
 check(0x39d76,0x323900ff)
 put(0x39d76,'4ef90003fd00')
 // D0: mask, D1: cursor*48. LUT maps combinations to one of four words.
 put(0x3fd00,'323900fffa0c c2fc0030 41f9'+hex32(album)+' d0c1 43f90003fd80 10310000 32300000 33c100fffa0c 4ef900039dea')
 rom.set(Uint8Array.from({length:16},(_,m)=>(m&12?4:0)+(m&5?0:2)),0x3fd80)
 check(0x3fc0e,0x303900ff)
 put(0x3fc0e,'4ef90003fd40')
 // The original panel/list wrapper, with stride 48 and label at +8.
 put(0x3fd40,'303900fffa0c c0fc0030 41f9'+hex32(album+8)+' d0c0 48780001 2f08 48780006 4eb90003943c defc000c 4ef9000394c0')
 rom[0x11004]=1
}

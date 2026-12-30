// What a VGM really plays. Headers may declare chips that the song never uses.
function vgmLength(b,p){ // bytes of the command at p, 0 when unknown
 const o=b[p]
 if(o===0x66||o===0x62||o===0x63||o>=0x70&&o<0x90)return 1
 if(o===0x61||o>=0x40&&o<0x4f||o>=0x51&&o<=0x5f||o>=0xa0&&o<0xc0)return 3
 if(o===0x50||o===0x4f||o===0x94||o>=0x30&&o<0x40)return 2
 if(o===0x64||o>=0xc0&&o<0xe0)return 4
 if(o===0x90||o===0x91||o===0x95||o>=0xe0)return 5
 if(o===0x92)return 6
 if(o===0x93)return 11
 if(o===0x68)return 12
 if(o===0x67)return 7+(b[p+3]|b[p+4]<<8|b[p+5]<<16|(b[p+6]&127)<<24)
 return 0
}
function vgmScan(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),count=new Uint32Array(256)
 let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 while(p<b.length){const o=b[p],n=vgmLength(b,p);if(!n)break;count[o]++;if(o===0x66)break;p+=n}
 return count
}
// Clears the clock of a YM2612 or YM2413 that never gets a real write, so that the song goes to
// the converter of the chips it uses. Returns the same array when nothing has to change.
function vgmHonest(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),n=vgmScan(b),version=v.getUint32(8,true),drop=[]
 const md=n[0x52]+n[0x53]+[...Array(16).keys()].reduce((s,i)=>s+n[0x80+i],0)
 if(version>=0x110&&v.getUint32(44,true)&&!md&&n[0x50])drop.push(44)
 if(!drop.length)return b
 const x=b.slice(),w=new DataView(x.buffer);for(const p of drop)w.setUint32(p,0,true);return x
}
// Some games (Golden Axe III) leave bit 7 on in the levels of the YM2612. The chip has only seven bits there; the driver of the
// console takes the number as it is, finds it too soft and silences the voice.
function vgmLevels(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64,x=null
 while(p<b.length&&b[p]!==0x66){if((b[p]===0x52||b[p]===0x53)&&b[p+1]>>4===4&&b[p+2]&128)(x??=b.slice())[p+2]&=127;const n=vgmLength(b,p);if(!n)break;p+=n}
 return x||b
}
// Does it bring samples of its own: a ROM or a stream of any chip that plays them (the DAC of the YM2612 aside)?
function vgmSamples(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 while(p<b.length&&b[p]!==0x66){if(b[p]===0x67&&b[p+2]>0&&b[p+2]!==0x7f)return true;const n=vgmLength(b,p);if(!n)break;p+=n}
 return false
}
// The same song with some commands turned into waits of nothing, for converters that stumble over them.
function vgmWithout(b,...ops){
 const x=b.slice(),v=new DataView(x.buffer);let p=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
 while(p<x.length&&x[p]!==0x66){const n=vgmLength(x,p);if(!n)break;if(ops.includes(x[p])&&n===3)x.set([0x61,0,0],p);p+=n}
 return x
}
// SGDK fails on a PSG tone whose two bytes have a wait between them: write every tone whole.
function vgmTonePairs(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),s=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64,loop=v.getUint32(28,true)?28+v.getUint32(28,true):-1
 const parts=[b.subarray(0,s)],tone=[0,0,0];let size=s,p=s,from=s,l=-1,at=0
 const put=x=>{parts.push(x);size+=x.length},flush=()=>{if(p>from)put(b.subarray(from,p))}
 while(p<b.length){
  if(p===loop){flush();from=p;l=size}
  const n=vgmLength(b,p);if(!n||b[p]===0x66)break
  if(b[p]===0x50){
   const d=b[p+1];if(d&128)at=d>>4&7
   if(!(at&1)&&at<6){const c=at>>1;tone[c]=d&128?tone[c]&0x3f0|d&15:tone[c]&15|(d&63)<<4;flush();put([0x50,0x80|at<<4|tone[c]&15,0x50,tone[c]>>4]);from=p+n}
  }
  p+=n
 }
 flush();put([0x66]);const x=new Uint8Array(size),w=new DataView(x.buffer);let q=0;for(const y of parts){x.set(y,q);q+=y.length}
 w.setUint32(4,size-4,true);w.setUint32(20,0,true);if(l>=0)w.setUint32(28,l-28,true);return x
}
const VGM_COMMANDS={'SN76489':[0x50,0x30],'YM2413':[0x51,0xa1],'YM2612':[0x52,0x53],'YM2151':[0x54],'YM2203':[0x55],'YM2608':[0x56,0x57],'YM2610':[0x58,0x59],'YM3812':[0x5a],'YM3526':[0x5b],'Y8950':[0x5c],'YMZ280B':[0x5d],'YMF262':[0x5e,0x5f],'AY-3-8910':[0xa0],'RF5C68':[0xb0],'RF5C164':[0xb1],'PWM':[0xb2],'GAME BOY':[0xb3],'NES APU':[0xb4],'MULTIPCM':[0xb5],'UPD7759':[0xb6],'OKIM6258':[0xb7],'OKIM6295':[0xb8],'HUC6280':[0xb9],'K053260':[0xba],'POKEY':[0xbb],'WONDERSWAN':[0xbc],'SAA1099':[0xbd],'ES5506':[0xbe,0xd6],'GA20':[0xbf],'SEGA PCM':[0xc0],'QSOUND':[0xc4],'SCSP':[0xc5],'VSU':[0xc7],'X1-010':[0xc8],'BSMT2000':[0xc9],'YMF278B':[0xd0],'YMF271':[0xd1],'SCC':[0xd2],'K054539':[0xd3],'C140':[0xd4],'ES5503':[0xd5],'C352':[0xe1],'MIKEY':[0x40],'K007232':[0x41],'K005289':[0x42],'MSM5232':[0x43],'ICS2115':[0x44],'MSM5205':[0x32]}
const vgmNames=b=>{const n=vgmScan(b);return Object.entries(VGM_COMMANDS).filter(([,c])=>c.some(x=>n[x]>4)).map(([k])=>k).slice(0,3).join(' + ')}
// Chips written on the banner of the page: all of the above but those without an emulator.
const VGM_UNSUPPORTED=['ES5506'],VGM_SUPPORTED=Object.keys(VGM_COMMANDS).filter(k=>!VGM_UNSUPPORTED.includes(k))

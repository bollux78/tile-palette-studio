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

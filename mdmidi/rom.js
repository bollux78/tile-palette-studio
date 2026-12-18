(function(root){
const BASE=0x100000, LIMIT=0x400000, CFG=0x10000, MAX=128;
const ascii=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
const u16=(b,p)=>b[p]*256+b[p+1];
const u32=(b,p)=>b[p]*16777216+b[p+1]*65536+b[p+2]*256+b[p+3];
function midiInfo(b){
 if(b.length<14||ascii(b,0,4)!=='MThd')throw Error('Cabeçalho MIDI inválido.');
 const h=u32(b,4),f=u16(b,8),n=u16(b,10),div=u16(b,12);
 if(h<6||h>b.length-8||f>1||!n||n>32||(f===0&&n!==1)||!div)throw Error('Formato MIDI não suportado (0/1, até 32 trilhas).');
 let p=8+h;
 for(let i=0;i<n;i++){if(p+8>b.length||ascii(b,p,4)!=='MTrk')throw Error('Chunk MTrk ausente.');const len=u32(b,p+4);if(len>b.length-p-8)throw Error('MIDI truncado.');p+=8+len;}
 if(p!==b.length)throw Error('Dados extras após o último MTrk.');
 return {format:f,tracks:n};
}
function checkStub(b){if(b.length!==BASE||ascii(b,CFG,4)!=='MDMS'||b[CFG+4]<1||b[CFG+4]>18||b[CFG+5]<1||b[CFG+5]>16)throw Error('Stub incompatível com MDMidi Studio 04D.');}
function checksum(b){let c=0;for(let i=512;i<b.length;i+=2)c=(c+b[i]*256+(b[i+1]||0))&65535;new DataView(b.buffer).setUint16(398,c);}
function name(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').toUpperCase().slice(0,23);}
function generate(stub,tracks,settings){
 checkStub(stub);if(tracks.length>MAX)throw Error('Limite de 128 faixas.');let total=BASE;
 for(const t of tracks){midiInfo(t.bytes);total+=t.bytes.length;}
 if(total>LIMIT)throw Error('A ROM ultrapassa 4 MiB.');
 const b=new Uint8Array(total+(total&1));b.set(stub);b.fill(0,CFG+256,CFG+256+24*MAX);
 let p=BASE;
 tracks.forEach((t,i)=>{b.set(t.bytes,p);p+=t.bytes.length;b.set(new TextEncoder().encode(name(t.name.replace(/\.(mid|midi|smf)$/i,''))),CFG+256+24*i);});
 if(settings){b.set([settings.fm,settings.pcm,settings.fv/5,settings.pv/5,settings.mode],CFG+6);}
 new DataView(b.buffer).setUint32(420,b.length-1);checksum(b);return b;
}
function crc32(bytes){let c=0xffffffff;for(const x of bytes){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function banks(b,kind){const fm=kind==='fm',size=fm?4128:32768,base=fm?0x20000:0x40000;return Array.from({length:b[CFG+(fm?4:5)]},(_,i)=>ascii(b,base+i*size+(fm?4:6),fm?20:18).split('\0')[0]);}
function install(b,data,slot){checkStub(b);const fm=data.length===4128&&ascii(data,0,4)==='MDF1',pcm=data.length===32768&&ascii(data,1,4)==='MDP1'&&data[0]===0;if(!fm&&!pcm)throw Error('Banco MDF1/MDP1 inválido.');if(crc32(data.subarray(32))!==u32(data,24))throw Error('CRC inválido no banco.');
 if(pcm){if(data[5]>127&&data[5]!==255)throw Error('Programa PCM inválido.');for(let i=32;i<544;i+=2){const a=u16(data,i);if(a&&(a<33312||!data[a-32768]||data.indexOf(0,a-32768)<0))throw Error('Endereço de amostra inválido.');}}
 const c=CFG+(fm?4:5),max=fm?18:16;if(slot==null)slot=b[c];if(slot<0||slot>b[c]||slot>=max)throw Error('Não há slots disponíveis.');b.set(data,(fm?0x20000:0x40000)+slot*data.length);if(slot===b[c])b[c]++;return fm?'fm':'pcm';}
root.MDMidi={BASE,LIMIT,MAX,CFG,midiInfo,checkStub,generate,banks,install};
})(typeof globalThis==='object'?globalThis:this);

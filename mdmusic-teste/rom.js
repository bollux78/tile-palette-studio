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
function variant(b){const v=ascii(b,CFG,4);return v==='MDHQ'&&b.length===0x40000&&ascii(b,288,48).includes('06E PLANNED PCM')?6:v==='MDMS'&&b.length===BASE?4:v==='MDHQ'&&b.length===2*BASE?5:0;}
function validPCM2(d){if(ascii(d,1,4)!=='MDP2'||d[0]!==0||d.length<1056||u32(d,24)!==d.length||d[28]>1||(d[5]>127&&d[5]!==255))throw Error('Banco MDP2 inválido.');for(let i=32;i<1056;i+=4){const a=u32(d,i);if(!a)continue;if(a<1060||a>=d.length)throw Error('Endereço PCM inválido.');const n=u16(d,a-4);if(!n||a+n>d.length||d[a+n-1]!==0||d.subarray(a,a+n-1).includes(0))throw Error('Amostra MDP2 inválida.');}}
function version(b){return variant(b)===6?'06E':variant(b)===4?'04E':ascii(b,288,48).includes('MULTI 06B')?'06B':ascii(b,288,48).includes('MULTI 06A')?'06A':ascii(b,288,48).includes('05C')?'05C':'05B';}
function bankEnd(b){return version(b).startsWith('06')?0x1a0000:0x1f0000;}
function slots(b){return variant(b)===6?1:version(b)==='04E'?16:version(b)==='05C'?48:32;}
function checkRate(b,d){if(version(b)!=='05C'&&d[28])throw Error('14,7 kHz requer 05C.');}
function checkStub(b){const v=variant(b);if(!v||b[CFG+4]<1||b[CFG+4]>18||b[CFG+5]<1||b[CFG+5]>(slots(b)))throw Error('Stub incompatível com MDMidi Studio 04/05.');if(v===6){for(let i=0;i<b[CFG+4];i++)if(ascii(b,0x20000+i*4128,4)!=='MDF1')throw Error('Banco FM inválido.');return v;}if(v===5)for(let i=0;i<b[CFG+5];i++){const p=u32(b,CFG+64+4*i);if(p<0x40000||p+1056>bankEnd(b))throw Error('Endereço de banco inválido.');const n=u32(b,p+24);if(n<1056||p+n>bankEnd(b))throw Error('Tamanho de banco inválido.');validPCM2(b.subarray(p,p+n));checkRate(b,b.subarray(p));}return v;}
function baseOf(b){return b.length;}
function checksum(b){let c=0;for(let i=512;i<b.length;i+=2)c=(c+b[i]*256+(b[i+1]||0))&65535;new DataView(b.buffer).setUint16(398,c);}
function name(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').toUpperCase().slice(0,23);}
function generate(stub,tracks,settings){
 checkStub(stub);if(variant(stub)===6&&tracks.length)throw Error('06E requer planejamento PCM.');if(tracks.length>MAX)throw Error('Limite de 128 faixas.');let total=baseOf(stub);
 for(const t of tracks){midiInfo(t.bytes);total+=t.bytes.length;}
 if(total+(total&1)>LIMIT)throw Error('A ROM ultrapassa 4 MiB.');
 const b=new Uint8Array(total+(total&1));b.set(stub);b.fill(0,CFG+256,CFG+256+24*MAX);
 let p=baseOf(stub);
 tracks.forEach((t,i)=>{b.set(t.bytes,p);p+=t.bytes.length;b.set(new TextEncoder().encode(name(t.name.replace(/\.(mid|midi|smf)$/i,''))),CFG+256+24*i);});
 if(settings){b.set([settings.fm,settings.pcm,settings.fv/5,settings.pv/5,settings.mode],CFG+6);}
 new DataView(b.buffer).setUint32(420,b.length-1);checksum(b);return b;
}
function crc32(bytes){let c=0xffffffff;for(const x of bytes){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function banks(b,kind){const fm=kind==='fm';if(!fm&&variant(b)===6)return ['SF2 LOCAL · 13.983 Hz'];return Array.from({length:b[CFG+(fm?4:5)]},(_,i)=>{const p=fm?0x20000+i*4128:variant(b)===5?u32(b,CFG+64+4*i):0x40000+i*32768;const n=ascii(b,p+(fm?4:6),fm?20:18).split('\0')[0];return !fm&&variant(b)===5?n+' · '+(b[p+28]?'14.7':'7.35')+' kHz':n;});}
function install(b,data,slot){const v=checkStub(b);const fm=data.length===4128&&ascii(data,0,4)==='MDF1',pcm=data.length===32768&&ascii(data,1,4)==='MDP1'&&data[0]===0,pcm2=ascii(data,1,4)==='MDP2';if(v===6&&!fm)throw Error('06E usa SF2 original, não MDP.');if(!fm&&!pcm&&!pcm2)throw Error('Banco MDF1/MDP1/MDP2 inválido.');
 if(fm||pcm){if(crc32(data.subarray(32))!==u32(data,24))throw Error('CRC inválido no banco.');}
 if(pcm){if(v===5)throw Error('Use banco MDP2 no motor 05, ou MDP1 no motor 04.');if(data[5]>127&&data[5]!==255)throw Error('Programa PCM inválido.');for(let i=32;i<544;i+=2){const a=u16(data,i);if(a&&(a<33312||!data[a-32768]||data.indexOf(0,a-32768)<0))throw Error('Endereço de amostra inválido.');}}
 if(pcm2){if(v!==5)throw Error('MDP2 requer motor 05.');validPCM2(data);checkRate(b,data);}
 const c=CFG+(fm?4:5),max=fm?18:slots(b);if(slot==null)slot=b[c];if(slot<0||slot>b[c]||slot>=max)throw Error('Não há slots disponíveis.');
 if(pcm2){const list=Array.from({length:b[c]},(_,i)=>{const p=u32(b,CFG+64+4*i);return b.slice(p,p+u32(b,p+24));});list[slot]=data;let p=0x40000;for(const d of list)p+=d.length;if(p>bankEnd(b))throw Error('Não há espaço para este banco PCM.');b.fill(0,0x40000,bankEnd(b));p=0x40000;const view=new DataView(b.buffer,b.byteOffset,b.byteLength);list.forEach((d,i)=>{view.setUint32(CFG+64+4*i,p);b.set(d,p);p+=d.length;});}
 else b.set(data,(fm?0x20000:0x40000)+slot*data.length);if(slot===b[c])b[c]++;return fm?'fm':'pcm';}
root.MDMidi={BASE,LIMIT,MAX,CFG,version,slots,variant,baseOf,midiInfo,checkStub,generate,banks,install};
})(typeof globalThis==='object'?globalThis:this);


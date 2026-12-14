/* MDread ROM Studio A1 — classic Doom/Heretic map inspection, no uploads. */
(function(root){
'use strict';
const marker=/^(E\d+M\d+|MAP\d\d)$/;
const required={THINGS:10,LINEDEFS:14,SIDEDEFS:30,VERTEXES:4,SECTORS:26};
const mapLumps=new Set([...Object.keys(required),'SEGS','SSECTORS','NODES','REJECT','BLOCKMAP','BEHAVIOR','SCRIPTS','TEXTMAP','ENDMAP']);
const name=(a,p,n=8)=>String.fromCharCode(...a.subarray(p,p+n)).split('\0')[0].toUpperCase();
const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
function requireThat(ok,msg){if(!ok)throw Error(msg)}
function directory(input){
 const a=input instanceof Uint8Array?input:new Uint8Array(input);
 requireThat(a.length>=12,'Cabeçalho WAD truncado');
 const d=view(a),kind=name(a,0,4),n=d.getUint32(4,true),off=d.getUint32(8,true);
 requireThat(kind==='IWAD'||kind==='PWAD','Formato WAD inválido');
 requireThat(off<=a.length&&n<=Math.floor((a.length-off)/16),'Diretório WAD inválido');
 const dir=[];
 for(let i=0;i<n;i++){const o=off+16*i,p=d.getUint32(o,true),s=d.getUint32(o+4,true),k=name(a,o+8);
  requireThat(p<=a.length&&s<=a.length-p,'Lump fora do arquivo: '+k);dir.push({k,bytes:a.subarray(p,p+s)})}
 return {kind,dir};
}
function records(a,size,read,k){
 requireThat(a&&a.length%size===0,'Lump ausente ou truncado: '+k);
 const d=view(a);return Array.from({length:a.length/size},(_,i)=>read(d,i*size,a));
}
function parseMap(lumps){
 if(lumps.has('TEXTMAP')||lumps.has('BEHAVIOR'))throw Error('UDMF/Hexen não suportado nesta versão');
 for(const k of Object.keys(required))requireThat(lumps.has(k),'Lump ausente: '+k);
 const get=(k,read)=>records(lumps.get(k),required[k],read,k);
 const vertices=get('VERTEXES',(d,o)=>[d.getInt16(o,true),d.getInt16(o+2,true)]);
 const lines=get('LINEDEFS',(d,o)=>({a:d.getUint16(o,true),b:d.getUint16(o+2,true),flags:d.getUint16(o+4,true),special:d.getUint16(o+6,true),tag:d.getUint16(o+8,true),right:d.getUint16(o+10,true),left:d.getUint16(o+12,true)}));
 const sides=get('SIDEDEFS',(d,o,a)=>({upper:name(a,o+4),lower:name(a,o+12),middle:name(a,o+20),sector:d.getUint16(o+28,true)}));
 const sectors=get('SECTORS',(d,o,a)=>({floor:d.getInt16(o,true),ceiling:d.getInt16(o+2,true),floorTex:name(a,o+4),ceilTex:name(a,o+12),light:d.getInt16(o+20,true),special:d.getUint16(o+22,true),tag:d.getUint16(o+24,true)}));
 const things=get('THINGS',(d,o)=>({x:d.getInt16(o,true),y:d.getInt16(o+2,true),angle:d.getUint16(o+4,true),type:d.getUint16(o+6,true),flags:d.getUint16(o+8,true)}));
 const warnings=[],warn=(code,message,where={})=>warnings.push({code,message,...where});
 const textures=new Set,flats=new Set,types=new Set;
 const allowed=new Set([0,1,11,26,27,28,31,32,33,34,51]);
 for(let i=0;i<lines.length;i++){const l=lines[i];
  if(l.a>=vertices.length||l.b>=vertices.length)warn('reference','Vértice inválido',{line:i});
  if(l.right===65535)warn('reference','Linedef sem lado direito',{line:i});
  for(const j of [l.right,l.left])if(j!==65535){const s=sides[j];if(!s){warn('reference','Sidedef inválido',{line:i});continue}
   if(s.sector>=sectors.length)warn('reference','Setor inválido',{line:i});
   for(const n of [s.upper,s.lower,s.middle])if(n&&n!=='-')textures.add(n);
  }
  if(!allowed.has(l.special))warn('special','Linedef especial '+l.special+' — suporte não confirmado',{line:i});
 }
 for(const s of sectors)for(const n of [s.floorTex,s.ceilTex])if(n&&n!=='-'&&n!=='F_SKY1')flats.add(n);
 for(const t of things)types.add(t.type);
 if(!types.has(1))warn('player','Sem Player 1 start');
 if(!lines.some(l=>l.special===11||l.special===51))warn('exit','Sem saída 11/51 reconhecida');
 if(vertices.length>4000||lines.length>6000||sectors.length>2000)warn('size','Acima dos limites iniciais do planejador');
 return {vertices,lines,sides,sectors,things,textures:[...textures].sort(),flats:[...flats].sort(),thingTypes:[...types].sort((a,b)=>a-b),warnings};
}
function inspect(input){
 const {kind,dir}=directory(input),maps=[];
 for(let i=0;i<dir.length;i++){const {k}=dir[i];if(!marker.test(k))continue;
  const lumps=new Map;let j=i+1;
  while(j<dir.length&&mapLumps.has(dir[j].k)){lumps.set(dir[j].k,dir[j].bytes);j++}
  try{maps.push({id:i,name:k,...parseMap(lumps)})}catch(e){maps.push({id:i,name:k,error:e.message})}
 }
 return {kind,maps};
}
function inventory(maps){
 const union=k=>[...new Set(maps.filter(m=>!m.error).flatMap(m=>m[k]))].sort(k==='thingTypes'?(a,b)=>a-b:undefined);
 return {textures:union('textures'),flats:union('flats'),thingTypes:union('thingTypes')};
}
function project({hash,kind,maps,game='doom'}){
 requireThat(/^[0-9a-f]{64}$/i.test(hash),'SHA-256 obrigatório');
 requireThat(['doom','heretic'].includes(game),'Jogo-base inválido');
 requireThat(maps.length&&maps.every(m=>!m.error),'Selecione fases válidas');
 return {format:'mdread-rom-project',version:1,stage:'map-inspection',wad:{sha256:hash,kind},game,levels:maps.map(m=>({name:m.name,directoryIndex:m.id})),inventory:inventory(maps)};
}
const api={directory,inspect,inventory,project};
if(typeof module==='object'&&module.exports)module.exports=api;else root.MDreadMaps=api;
})(globalThis);

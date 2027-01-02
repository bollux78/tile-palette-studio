'use strict';
// ZIP com qualquer pasta, ZIP dentro de ZIP, vários jogos, PWAD e arquivos que faltam. Sem dados de jogos.
const assert=require('node:assert/strict'),zlib=require('node:zlib');require('../mdread/jogos-py.js');const J=require('../mdread/jogos.js');
function zip(l,modo=8){const p=[],c=[];let o=0;for(const [n,b] of l){const nb=Buffer.from(n),d=modo?zlib.deflateRawSync(b):b,h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(modo,8);h.writeUInt32LE(d.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(nb.length,26);
 const e=Buffer.alloc(46);e.writeUInt32LE(0x02014b50);e.writeUInt16LE(modo,10);e.writeUInt32LE(d.length,20);e.writeUInt32LE(b.length,24);e.writeUInt16LE(nb.length,28);e.writeUInt32LE(o,42);p.push(h,nb,d);c.push(e,nb);o+=30+nb.length+d.length}
 const cd=Buffer.concat(c),f=Buffer.alloc(22);f.writeUInt32LE(0x06054b50);f.writeUInt16LE(l.length,8);f.writeUInt16LE(l.length,10);f.writeUInt32LE(cd.length,12);f.writeUInt32LE(o,16);return Buffer.concat([...p,cd,f])}
function wad(...n){const b=Buffer.alloc(12+16*n.length);b.write('IWAD');b.writeUInt32LE(n.length,4);b.writeUInt32LE(12,8);n.forEach((k,i)=>b.write(k,12+16*i+8));return b}
const f=(name,b)=>({name,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}),x=Buffer.from('x'.repeat(500)),doom=wad('PLAYPAL','COLORMAP');
const wolf=(p,e)=>['VSWAP','MAPHEAD','GAMEMAPS','VGAHEAD','AUDIOT'].map(n=>[p+n+'.'+e,x]);
(async()=>{let r=await J.procura([f('qualquer.zip',zip([['leia.txt',x],['a/b c/Doom.wad',doom]]))]);assert.deepEqual(r.jogos.map(j=>[j.tipo,j.nome]),[['wad','Doom.wad']]);assert.equal(Buffer.compare(Buffer.from(await r.jogos[0].arquivos[0].arrayBuffer()),doom),0);
 r=await J.procura([f('guardado.zip',zip([['Doom.wad',doom]],0))]);assert.equal(r.jogos.length,1);
 r=await J.procura([f('fora.zip',zip([['x/dentro.zip',zip(wolf('jogos/wolf/','WL6'))]]))]);assert.equal(r.jogos[0].nome,'Wolfenstein 3D');assert.equal(r.jogos[0].arquivos.length,4);assert.equal(Buffer.from(await r.jogos[0].arquivos[0].arrayBuffer()).length,500);
 r=await J.procura([f('tudo.zip',zip([...wolf('W/','wl6'),...wolf('S/','sod'),['R/HUNTBGIN.WAD',x],['R/HUNTBGIN.RTL',x],['D/DOOM2.WAD',doom]]))]);assert.deepEqual(r.jogos.map(j=>j.nome),['Wolfenstein 3D','Spear of Destiny','Rise of the Triad','DOOM2.WAD']);
 const pk=f('cu.zip',zip([['pacote/PLAYPAL',x],['pacote/xlat/ws4.txt',x]]));r=await J.procura([f('w.zip',zip(wolf('','WL6'))),pk]);assert.ok(r.jogos[0].arquivos.some(a=>a.name==='cu.pk3'));
 r=await J.procura([pk]);assert.match(r.falta[0],/junto com VSWAP/);r=await J.procura([f('m.zip',zip([['mod.wad',wad('MAP01')]]))]);assert.match(r.falta[0],/não é o WAD principal/);
 r=await J.procura([f('w.zip',zip(wolf('','WL6').slice(0,2)))]);assert.match(r.falta[0],/GAMEMAPS/);r=await J.procura([f('jogo.rar',x)]);assert.match(r.falta[0],/use ZIP/);await assert.rejects(J.procura([f('ruim.zip',x)]),/danificado/);
 console.log('MDread ZIP search PASS')})();

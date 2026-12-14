'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const api=require('../wad-maps.js');
function bytes(n,fn){const a=new Uint8Array(n),d=new DataView(a.buffer);if(fn)fn(d,a);return a}
function wad(lumps){const size=12+lumps.reduce((n,x)=>n+x[1].length,0),a=new Uint8Array(size+16*lumps.length),d=new DataView(a.buffer);a.set([80,87,65,68]);d.setUint32(4,lumps.length,true);d.setUint32(8,size,true);let p=12;for(let i=0;i<lumps.length;i++){const [k,b]=lumps[i],o=size+16*i;d.setUint32(o,p,true);d.setUint32(o+4,b.length,true);a.set([...k].map(c=>c.charCodeAt(0)),o+8);a.set(b,p);p+=b.length}return a}
function map(name='E1M1',special=11,player=1){return [[name,bytes(0)],['THINGS',bytes(10,d=>d.setUint16(6,player,true))],['LINEDEFS',bytes(14,d=>{d.setUint16(2,1,true);d.setUint16(6,special,true);d.setUint16(12,65535,true)})],['SIDEDEFS',bytes(30,(d,a)=>a.set([87,65,76,76],20))],['VERTEXES',bytes(8,d=>d.setInt16(4,-128,true))],['SECTORS',bytes(26,(d,a)=>a.set([70,76,79,79,82],4))]]}
test('classic PWAD, signed coordinates and inventory',()=>{const {kind,maps:[m]}=api.inspect(wad(map()));assert.equal(kind,'PWAD');assert.deepEqual(m.vertices,[[0,0],[-128,0]]);assert.deepEqual(api.inventory([m]),{textures:['WALL'],flats:['FLOOR'],thingTypes:[1]});assert.equal(m.warnings.length,0)});
test('warnings identify unsupported line and missing player/exit',()=>{const m=api.inspect(wad(map('MAP01',999,3001))).maps[0];assert.deepEqual(m.warnings.map(w=>w.code),['special','player','exit']);assert.equal(m.warnings[0].line,0)});
test('duplicate names retain distinct directory IDs and boundaries',()=>{const {maps}=api.inspect(wad([...map(),...map()]));assert.equal(maps.length,2);assert.notEqual(maps[0].id,maps[1].id)});
test('missing map lumps and Hexen data are reported per map',()=>{const {maps}=api.inspect(wad([['MAP01',bytes(0)],['THINGS',bytes(1)],...map('MAP02'),['BEHAVIOR',bytes(4)]]));assert.match(maps[0].error,/ausente/);assert.match(maps[1].error,/Hexen/)});
test('reject malformed directory and out-of-bounds lump',()=>{assert.throws(()=>api.inspect(bytes(4)),/truncado/);const a=wad(map());const d=new DataView(a.buffer);d.setUint32(d.getUint32(8,true),a.length+1,true);assert.throws(()=>api.inspect(a),/fora do arquivo/)});
test('project requires valid hash and selection',()=>{const {maps}=api.inspect(wad(map()));assert.throws(()=>api.project({hash:'bad',kind:'PWAD',maps}));assert.throws(()=>api.project({hash:'a'.repeat(64),kind:'PWAD',maps:[]}));assert.equal(api.project({hash:'a'.repeat(64),kind:'PWAD',maps}).levels[0].name,'E1M1')});

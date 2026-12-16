'use strict';
// Synthetic map: only textures/flats/lights/sprites used by the map enter its inventory.
const assert=require('node:assert/strict');const M=require('../mdread/maps.js');
const b=(n,f)=>{const x=Buffer.alloc(n);f(x);return x};const put=(x,o,s)=>x.write(s,o);
const sectors=b(52,x=>{put(x,4,'FLOOR1');put(x,12,'F_SKY1');x.writeInt16LE(160,20);put(x,30,'FLOOR2');put(x,38,'CEIL1');x.writeInt16LE(255,46)});
const sides=b(60,x=>{put(x,4,'-');put(x,12,'-');put(x,20,'WALLA');x.writeUInt16LE(0,28);put(x,34,'WALLB');put(x,42,'-');put(x,50,'WALLA');x.writeUInt16LE(1,58)});
const things=b(30,x=>{x.writeUInt16LE(3001,6);x.writeUInt16LE(2011,16);x.writeUInt16LE(3005,26);x.writeUInt16LE(16,28)});
const e=(k,bytes=Buffer.alloc(0))=>({k,bytes});
const w={dir:[e('E1M1'),e('THINGS',things),e('LINEDEFS'),e('SIDEDEFS',sides),e('VERTEXES'),e('SEGS'),e('SSECTORS'),e('NODES'),e('SECTORS',sectors),e('E1M2'),e('THINGS'),e('LINEDEFS'),e('SIDEDEFS'),e('SECTORS')],
 defs:new Map([['WALLA',{}],['WALLB',{}],['UNUSED',{}]]),flats:new Set(['FLOOR1','FLOOR2','CEIL1','F_SKY1','UNUSEDF']),lumps:new Map(),
 sprites:['TROOA1','BAL1A0','STIMA0','HEADA1','PUFFA0','SARGA1']};
assert.deepEqual(M.list(w),['E1M1','E1M2']);
const inv=M.inventory(w,'E1M1');
assert.deepEqual(inv.walls,[['WALLA',160],['WALLA',255],['WALLB',255]]);
assert.deepEqual(inv.flats,[['CEIL1',255],['FLOOR1',160],['FLOOR2',255]]);
assert.deepEqual(inv.lights,[160,255]);
assert.deepEqual(M.sprites(w,inv),['TROOA1','BAL1A0','STIMA0','PUFFA0']);
console.log('MDread per-map inventory: textures, flats, sector lights, sprites and multiplayer-only things PASS');

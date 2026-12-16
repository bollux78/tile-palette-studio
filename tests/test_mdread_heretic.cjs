'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../mdread/index.html'),'utf8'),core=html.split('<script>')[1].split('const reference=')[0];
const ctx=vm.createContext({document:{getElementById(){}},console,Uint8Array,Uint32Array,Int16Array,DataView,Buffer});
vm.runInContext(core+html.slice(html.indexOf('function srcRGB('),html.indexOf('function mixStats('))+';globalThis.api={Wad,inventory,quantGrid,orderedPlan,codebook,orient,unpack,preparedColors,imageAdjust,rgbPage};',ctx);
const api=ctx.api;
function patch(){const a=Buffer.alloc(30);a.writeInt16LE(2);a.writeInt16LE(2,2);a.writeUInt32LE(16,8);a.writeUInt32LE(23,12);for(const p of [16,23]){a[p]=0;a[p+1]=2;a[p+3]=64;a[p+4]=128;a[p+6]=255}return a}
function fixture(){
 const lumps=[],add=(name,data=Buffer.alloc(0))=>lumps.push([name,data]);
 const pp=Buffer.alloc(768);for(let i=0;i<256;i++){pp[i*3]=i;pp[i*3+1]=255-i;pp[i*3+2]=i}add('PLAYPAL',pp);add('COLORMAP',Buffer.from(Array.from({length:8192},(_,i)=>i%256)));const pn=Buffer.alloc(12);pn.writeUInt32LE(1);pn.write('WALLPTCH',4);add('PNAMES',pn);add('WALLPTCH',patch());
 const tx=Buffer.alloc(40);tx.writeUInt32LE(1);tx.writeUInt32LE(8,4);tx.write('WALL1',8);tx.writeInt16LE(128,20);tx.writeInt16LE(128,22);tx.writeInt16LE(1,28);add('TEXTURE1',tx);
 add('S_START');add('IMPXA1',patch());add('MUMMA2A8',patch());add('S1_START');add('WIZRA0',patch());add('S1_END');add('KNIGZ5',patch());add('BADPATCH',Buffer.alloc(12,2));add('S_END');add('SS_START');add('AMMOA0',patch());add('SS_END');
 add('F_START');add('FLAT1',Buffer.alloc(4096,64));add('F1_START');add('FLTLAVA1',Buffer.concat([Buffer.alloc(4096,128),Buffer.alloc(64,255)]));add('F1_END');add('LASTFLAT',Buffer.alloc(4096,32));add('F_SKY1',Buffer.alloc(4));add('F_END');
 add('WEAPONA0',patch());add('BARBACK',patch());add('TITLE',Buffer.alloc(64000,64));add('AUTOPAGE',Buffer.alloc(320*158,128));add('LOADING',Buffer.alloc(4000,2));add('SFXDATA',Buffer.alloc(64000,2));
 let offset=12;const entries=lumps.map(([name,data])=>{const entry={name,data,offset};offset+=data.length;return entry}),b=Buffer.alloc(offset+16*entries.length);b.write('IWAD');b.writeUInt32LE(entries.length,4);b.writeUInt32LE(offset,8);entries.forEach((e,i)=>{e.data.copy(b,e.offset);b.writeUInt32LE(e.offset,offset+16*i);b.writeUInt32LE(e.data.length,offset+16*i+4);b.write(e.name,offset+16*i+8)});return b;
}
const array=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const wad=new api.Wad(array(fixture()));
assert.deepEqual(Array.from(wad.sprites),['AMMOA0','IMPXA1','KNIGZ5','MUMMA2A8','WIZRA0']);assert.equal(wad.assetWarnings.length,1);
assert.deepEqual(Array.from(api.inventory(wad).flats,x=>x[0]),['FLAT1','FLTLAVA1','LASTFLAT']);assert.equal(wad.flat('FLTLAVA1').pix.length,4096);assert.equal(wad.flat('FLTLAVA1').pix[0],128);
for(const n of ['BARBACK','WEAPONA0','TITLE','AUTOPAGE'])assert.ok(wad.graphics.includes(n));for(const n of ['SFXDATA','LOADING','IMPXA1'])assert.ok(!wad.graphics.includes(n));assert.equal(wad.graphic('AUTOPAGE').h,158);
const original=JSON.stringify(wad.rgb);assert.equal(api.preparedColors(wad),wad.rgb);api.imageAdjust.brightness=150;assert.ok(api.preparedColors(wad)[64][0]>wad.rgb[64][0]);api.imageAdjust.contrast=0;assert.deepEqual(Array.from(api.preparedColors(wad)[64]),[128,128,128]);assert.equal(JSON.stringify(wad.rgb),original);Object.assign(api.imageAdjust,{brightness:100,contrast:100});assert.equal(api.preparedColors(wad),wad.rgb);
const pal=Array.from({length:16},(_,i)=>[Math.min(i,7),Math.min(i,7),Math.min(i,7)]),baseCfg={mix:100,max:7,order:'stripe',amount:100};
for(const dither of ['bayer2','bayer4']){
 const c={...baseCfg,dither},book=api.codebook(pal,c);
 for(let tone=0;tone<=224;tone+=4){const t=[tone,tone,tone],plan=api.orderedPlan(book,t,c,t,t,0,0),a=api.orient(plan.base,c,t,t),b=api.orient(plan.alternate,c,t,t);assert.ok(a[0]===b[0]||a[1]===b[1]);assert.ok(Number.isFinite(plan.ratio));assert.ok(plan.ratio>=0&&plan.ratio<=1);assert.equal(plan.ratio*(dither==='bayer2'?4:16),Math.round(plan.ratio*(dither==='bayer2'?4:16)))}
 const exact=[112,112,112],p=api.orderedPlan(book,exact,c,exact,exact,0,0);assert.equal(p.ratio,0);
 const target=(x,y)=>x===1&&y===1?null:[[70,70,70],[70,70,70],[70,70,70]];
 const zero=api.quantGrid(8,8,target,pal,{...c,amount:0}),off=api.quantGrid(8,8,target,pal,{...c,dither:'none'});assert.deepEqual(Array.from(zero),Array.from(off));assert.equal(zero[1*8+1],-1);
}
// Byte compatibility for the three unchanged conversion paths, neutral image.
const hashes={none:'8eb2a2f5d3858902729db1a1cf727bfb5c175a386398909ec07cb11246dd2679',fs:'90cb7452498723d1e385fae0e703948c4fe5444c877f62f1f79d401a78217dd8',dbs:'3c271248de8c9705b4d138425e90dee6d042b82e89992fb557d97a9136e83b20'};
const compatibilityPalette=Array.from({length:16},(_,i)=>[i%8,(i*3)%8,(i*5)%8]),compatibilityTarget=(x,y)=>x===2&&y===3?null:[[x*29+y*3,y*23+x*2,(x+y)*13],[x*27,y*25,(x+y)*12],[x*31,y*21,(x+y)*14]];
for(const [dither,hash] of Object.entries(hashes)){const out=api.quantGrid(8,8,compatibilityTarget,compatibilityPalette,{mix:75,max:5,dither,amount:65,order:'stripe',passes:2});assert.equal(require('node:crypto').createHash('sha256').update(Buffer.from(out.buffer)).digest('hex'),hash)}
const stripeTexture={w:8,h:8,pix:Int16Array.from({length:64},(_,i)=>i%2?255:0)},stripeWad={rgb:Array.from({length:256},(_,i)=>[i,i,i]),cm:Uint8Array.from({length:8192},(_,i)=>i%256),texture:()=>stripeTexture};
for(const dither of ['none','fs','bayer2','bayer4','dbs']){const out=api.rgbPage(stripeWad,'test',255,pal,8,8,{dither,amount:100,passes:2});for(const v of out){const [a,b]=api.unpack(v);assert.equal(pal[a][0],0);assert.equal(pal[b][0],7)}}
if(process.env.HERETIC_TEST_WAD){const actual=new api.Wad(array(fs.readFileSync(process.env.HERETIC_TEST_WAD)));assert.equal(actual.sprites.length,791);assert.equal(api.inventory(actual).flats.length,42);assert.equal(actual.defs.size,58);assert.equal(actual.graphics.length,316);assert.equal(actual.assetWarnings.length,0);for(const n of [...actual.sprites,...actual.graphics]){const t=actual.graphic(n);assert.equal(t.pix.length,t.w*t.h)}console.log('Real Heretic1: 791 sprites / 42 flats / 58 textures / 316 graphics decoded')}
console.log('Heretic namespaces, padded flats, graphics, brightness/contrast, pair-aware Bayer passed');
module.exports={fixture};
if(process.env.CORE_ONLY==='1')return;
const {chromium}=require('playwright'),{createServer}=require('node:http');
const server=createServer((req,res)=>{const pn=new URL(req.url,'http://local').pathname;if(pn.endsWith('/presets.js')||pn.endsWith('/maps.js')){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(__dirname,'../mdread/'+pn.split('/').pop())))}else{res.setHeader('Content-Type','text/html');res.end(html)}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
 const file=process.env.HERETIC_TEST_WAD;await page.locator('#wad').setInputFiles(file||{name:'heretic-fixture.wad',mimeType:'application/octet-stream',buffer:fixture()});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('sprites'));
 const settle=async()=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.waitForFunction(()=>document.querySelector('#cards').dataset.rendering==='false',null,{timeout:180000})};await settle();
 await page.click('[data-tab=sprites]');await settle();assert.match(await page.locator('#tabs [data-tab=sprites]').innerText(),file?/791/:/5/);assert.equal(await page.locator('#cards .card').count(),file?48:5);
 if(file){await page.locator('#cards .load-more').click();await settle();assert.equal(await page.locator('#cards .card').count(),96)}
 await page.fill('#search','MUMMA2A8');await settle();assert.equal(await page.locator('#cards .card').count(),1);assert.match(await page.locator('#cards').innerText(),/MUMMA2A8/);
 const before=await page.locator('#cards canvas').last().evaluate(c=>c.toDataURL());await page.locator('#brightness').fill('150');await settle();const after=await page.locator('#cards canvas').last().evaluate(c=>c.toDataURL());assert.notEqual(before,after);assert.equal(await page.locator('#brightnessvalue').innerText(),'150%');assert.match(await page.locator('#export').inputValue(),/"brightness":150/);
 await page.locator('#contrast').fill('135');await settle();assert.match(await page.locator('#export').inputValue(),/"contrast":135/);await page.click('#resetImage');await settle();assert.equal(await page.locator('#brightness').inputValue(),'100');assert.equal(await page.locator('#contrast').inputValue(),'100');assert.ok((await page.locator('#cards canvas').last().evaluate(c=>c.toDataURL()))===before,'Reset must reproduce the original converted pixels');
 await page.selectOption('#mixcontrols [data-group=sprite] [data-param=dither]','bayer4');await settle();assert.match(await page.locator('#export').inputValue(),/"orderedPairs":2/);await page.locator('#mixcontrols [data-group=sprite] [data-param=amount]').fill('0');await settle();assert.ok((await page.locator('#cards canvas').last().evaluate(c=>c.toDataURL()))===before,'Zero Bayer strength must reproduce None');
 await page.click('[data-tab=graphics]');await page.fill('#search','TITLE');await settle();assert.match(await page.locator('#cards').innerText(),/TITLE · 320×200/);
 await page.click('[data-tab=flats]');await page.fill('#search','FLTLAVA1');await settle();assert.equal(await page.locator('#cards .card').count(),1);
 await page.selectOption('#profile','rgb');await settle();assert.match(await page.locator('#export').inputValue(),/\"profile\":\"rgb\"/);await page.click('[data-tab=walls]');await page.fill('#search','WALL1');await settle();await page.selectOption('#mixcontrols [data-group=wall] [data-param=dither]','bayer4');await settle();assert.equal(await page.locator('#profile').inputValue(),'rgb');assert.deepEqual(errors,[]);const out=process.env.WAD_ARTIFACTS||'/tmp/wad-artifacts';fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'heretic-assets.png')});console.log('Browser: complete sprite search, lazy batches, extra graphics, padded flats and adjustments passed');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

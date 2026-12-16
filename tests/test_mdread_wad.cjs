'use strict';
// Synthetic IWAD: no copyrighted assets. TEXTURE2 and flats unused in E1M1
// must remain visible. Also covers WADs with no E1M1 and absent sky textures.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../mdread/index.html'),'utf8');
const source=html.split('<script>')[1].split('</script>')[0];
const core=source.slice(0,source.indexOf('const reference='));
function fixture(withSky=true){
 const lumps=[];const add=(name,bytes=Buffer.alloc(0))=>lumps.push({name,bytes});
 const pp=Buffer.alloc(768);for(let i=0;i<256;i++){pp[i*3]=i;pp[i*3+1]=255-i;pp[i*3+2]=(i*3)%256}add('PLAYPAL',pp);
 const cm=Buffer.alloc(8192);for(let i=0;i<8192;i++)cm[i]=i%256;add('COLORMAP',cm);
 const pn=Buffer.alloc(12);pn.writeUInt32LE(1);pn.write('PATCH',4);add('PNAMES',pn);
 const patch=Buffer.alloc(30);patch.writeInt16LE(2);patch.writeInt16LE(2,2);patch.writeUInt32LE(16,8);patch.writeUInt32LE(23,12);
 for(const o of [16,23]){patch[o]=0;patch[o+1]=2;patch[o+3]=64;patch[o+4]=128;patch[o+6]=255}add('PATCH',patch);
 function textures(names){const b=Buffer.alloc(4+4*names.length+32*names.length);b.writeUInt32LE(names.length);names.forEach((n,i)=>{const o=4+4*names.length+i*32;b.writeUInt32LE(o,4+i*4);b.write(n,o);b.writeInt16LE(128,o+12);b.writeInt16LE(128,o+14);b.writeInt16LE(1,o+20)});return b}
 add('TEXTURE1',textures(['WALL1',...(withSky?['SKY1']:[])]));add('TEXTURE2',textures(['EP2WALL',...(withSky?['SKY2','SKY3']:[])]));
 add('F_START');add('FLAT1',Buffer.alloc(4096,64));add('F1_START');add('EP2FLOOR',Buffer.alloc(4096,128));add('F1_END');add('F_SKY1',Buffer.alloc(4096,0));add('F_END');
 add('NOTFLAT',Buffer.alloc(4096,50));
 let offset=12;for(const l of lumps){l.offset=offset;offset+=l.bytes.length}const b=Buffer.alloc(offset+16*lumps.length);b.write('IWAD');b.writeUInt32LE(lumps.length,4);b.writeUInt32LE(offset,8);
 lumps.forEach((l,i)=>{l.bytes.copy(b,l.offset);b.writeUInt32LE(l.offset,offset+i*16);b.writeUInt32LE(l.bytes.length,offset+i*16+4);b.write(l.name,offset+i*16+8)});return b;
}
const context=vm.createContext({document:{getElementById(){}},console,Uint8Array,Uint32Array,Int16Array,DataView,Buffer});
vm.runInContext(core+';globalThis.api={Wad,inventory,skies,paletteFor};',context);
for(const sky of [true,false]){const b=fixture(sky),w=new context.api.Wad(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));const inv=context.api.inventory(w);assert.deepEqual(Array.from(inv.walls,x=>x[0]),['EP2WALL','WALL1']);assert.deepEqual(Array.from(inv.flats,x=>x[0]),['EP2FLOOR','FLAT1']);assert.equal(context.api.skies(w).length,sky?3:0);assert.equal(context.api.paletteFor(w,inv.walls,inv.flats).length,16);assert.equal(w.texture('EP2WALL').pix[0],64)}
console.log('WAD parser/inventory: TEXTURE2, complete flat namespace, no E1M1, sky/no sky passed');
if(process.env.CORE_ONLY)process.exit(0);
const {chromium}=require('playwright');const {createServer}=require('node:http');
const server=createServer((req,res)=>{const pn=new URL(req.url,'http://local').pathname;if(pn.endsWith('/presets.js')||pn.endsWith('/maps.js')){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(__dirname,'../mdread/'+pn.split('/').pop())))}else{res.setHeader('Content-Type','text/html');res.end(html)}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.selectOption('#lights','representative');
 const upload=async sky=>{await page.locator('#wad').setInputFiles({name:'doom-registered-fixture.wad',mimeType:'application/octet-stream',buffer:fixture(sky)});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('2 paredes'));};
 await upload(true);await page.waitForFunction(()=>document.querySelectorAll('#cards .card').length===2);assert.match(await page.locator('[data-tab=walls]').innerText(),/\(2\)/);assert.match(await page.locator('#cards').innerText(),/EP2WALL/);
 await page.click('[data-tab=flats]');await page.waitForFunction(()=>document.querySelector('#cards').textContent.includes('EP2FLOOR'));assert.equal(await page.locator('#cards .card').count(),2);assert.match(await page.locator('[data-tab=flats]').innerText(),/\(2\)/);
 const out=process.env.WAD_ARTIFACTS||'/tmp/wad-artifacts';fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'registered-flats.png')});
 await page.click('[data-tab=sky]');await page.waitForFunction(()=>document.querySelectorAll('#cards .card').length===3);await page.screenshot({path:path.join(out,'registered-skies.png')});await page.fill('#search','SKY3');await page.waitForFunction(()=>document.querySelectorAll('#cards .card').length===1);
 await upload(false);await page.waitForFunction(()=>document.querySelectorAll('#cards .card').length===2);assert.equal(await page.locator('#search').inputValue(),'');assert.equal(await page.locator('[data-tab=walls]').getAttribute('aria-pressed'),'true');await page.screenshot({path:path.join(out,'registered-walls.png')});await page.click('[data-tab=sky]');await page.waitForFunction(()=>document.querySelector('#cards').textContent.includes('Nenhum material'));assert.deepEqual(errors,[]);console.log('Browser: walls, floors, 3 skies, search, reload reset and no-sky passed');}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

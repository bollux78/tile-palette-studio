'use strict';
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.INTERLACE_ARTIFACTS||'/tmp/interlace-artifacts';fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,p)));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route(/https:\/\//,r=>r.abort());await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('JavaScript pronto'));
 for(const width of [256,320]){
  const data=await page.evaluate(async width=>{
   const height=448,data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    // Odd/even lines and upper/lower halves deliberately differ. Asymmetric borders detect flips.
    const index=(y%16===0||x%8===0)?3:1+((y&1)+(Math.floor(x/8)+Math.floor(y/16))%3)%3;data.set([[0,0,0,255],[238,0,0,255],[0,238,0,255],[0,0,238,255]][index],(y*width+x)*4);
   }
   const image={width,height,data},cfg={interlace:true,palettes:1,colors:4,iterations:2,dither:'off',palette_locks:{'0:1':'#ee0000','0:2':'#00ee00','0:3':'#0000ee'}};
   const r=StudioCore.quantize(image,cfg,'md');for(let y=0;y<56;y+=2)for(let x=0;x<width/8;x++)if(r.tilePalettes[y*width/8+x]!==r.tilePalettes[(y+1)*width/8+x])throw Error('Palette mismatch between 8x16 halves');
   const roms={};for(const compression of ['off','auto']){const a=await StudioROM.build(r,{compression});roms[compression]={bytes:Array.from(a.bytes),info:a.info};}
   let rejected=false;try{await StudioROM.build(r,{mode:'scroll'})}catch{rejected=true;}if(!rejected)throw Error('Interlaced scroll must reject');
   const files=await StudioAssets.exportFiles(r,'test','md');if(!files['test.tiles8x16.4bpp.bin']||!files['test.json'].includes('interlace2'))throw Error('Invalid 8x16 export');
   return {roms,preview:Array.from(await StudioImage.png({width,height,data:r.preview})),png:Array.from(await StudioImage.png(image)),tiles:r.optimized.unique_count};
  },width);
  for(const [compression,r] of Object.entries(data.roms)){assert(r.info.interlace);fs.writeFileSync(path.join(out,`${width}-${compression}.bin`),Uint8Array.from(r.bytes));}
  fs.writeFileSync(path.join(out,`${width}-expected.png`),Uint8Array.from(data.preview));assert(data.tiles<767);assert(data.tiles>1);
  await page.locator('#file').setInputFiles({name:'interlace.png',mimeType:'image/png',buffer:Buffer.from(data.png)});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('interlace.png'));await page.evaluate(()=>{document.querySelector('#aspect').checked=false;document.querySelector('#ratio').checked=false;});await page.selectOption('#preset',width+'x448i');assert(await page.locator('#aspect').isChecked());assert(await page.locator('#ratio').isChecked());
  assert.equal(await page.locator('#height').inputValue(),'448');assert.equal(await page.locator('#videomode').inputValue(),'interlace');
  await page.evaluate(()=>{document.querySelector('#iterations').value=2;});await page.click('#quant');await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:120000});
  const geometry=await page.evaluate(()=>{const data=new Uint8ClampedArray(100*100*4).fill(255),image=StudioImage.resize({width:100,height:100,data},{...resizeOptions(),background:'#000000',resize:'NEAREST'});let x0=image.width,y0=image.height,x1=0,y1=0;for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++)if(image.data[(y*image.width+x)*4]>200){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}return {physicalWidth:(x1-x0+1)*pixelAspect(),height:y1-y0+1};});assert(Math.abs(geometry.physicalWidth/geometry.height-1)<.015,'A square must remain square in TV coordinates');
  const info=await page.evaluate(()=>({interlace:StudioNativeState.getResult().settings.interlace,par:pixelAspect()}));assert(info.interlace);assert(info.par>1.5);
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#rom')]);assert(download.suggestedFilename().includes('448i'));
  console.log('INTERLACE PASS',width,'x448; 8x16 palettes, PNG, ROM raw/compressed, UI, aspect, exports');
 }
 await page.selectOption('#videomode','progressive');await page.evaluate(()=>{document.querySelector('#aspect').checked=false;document.querySelector('#ratio').checked=false;});await page.selectOption('#videomode','interlace');assert(await page.locator('#aspect').isChecked());assert(await page.locator('#ratio').isChecked());
 // Flips operate on the full 16 rows, not two separate 8-row tiles; lossy path also supports 128 pixels.
 const tile=await page.evaluate(()=>{const a=Uint8Array.from({length:128},(_,i)=>i%15+1),raster=new Uint8Array(256);for(let y=0;y<16;y++){raster.set(a.slice(y*8,y*8+8),y*16);for(let x=0;x<8;x++)raster[y*16+8+x]=a[(15-y)*8+x];}const o=StudioTiles.optimize(raster,new Uint8Array(2),16,16,{tile_height:16});return {n:o.unique_count,flips:Array.from(o.flips)};});assert.equal(tile.n,1);assert.equal(tile.flips[1],0x1000);
 const lossy=await page.evaluate(()=>{const indices=Uint8Array.from({length:32*16},(_,i)=>1+((i%32)+(i>>5)*((i%32>>3)+1))%3),pids=new Uint8Array(4),pal=new Uint8Array([0,0,0,238,0,0,0,238,0,0,0,238]);const o=StudioTiles.optimize(indices,pids,32,16,{tile_height:16,budget:1,allow_lossy:true,palettes_rgb:pal,palettes:1,colors:4,reserve_zero:false});return {n:o.unique_count,merges:o.lossy_merges,size:o.tiles.length};});assert.equal(lossy.n,1);assert(lossy.merges>0);assert.equal(lossy.size,128);
 const overflow=await page.evaluate(async()=>{let seed=123;const indices=Uint8Array.from({length:256*448},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return 1+(seed>>>16)%15;}),r={width:256,height:448,pw:256,ph:448,indices,tilePalettes:new Uint16Array(32*56),palettes:new Uint8Array(48),settings:{interlace:true,colors:16,palettes:1,vram_budget_tiles:767}};try{await StudioROM.build(r);return false;}catch(e){return e.message.includes('767');}});assert(overflow,'VRAM overflow must reject, never wrap into tables');
 assert.deepEqual(errors,[]);await page.close();
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

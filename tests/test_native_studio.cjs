'use strict';
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),server=http.createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});try{
 for(const route of ['/','/master-system/']){
  const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[],requests=[],workers=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));page.on('worker',w=>workers.push(w));
  await page.route('**/cholirede.png*',r=>r.fulfill({status:404,body:''}));await page.route(/https:\/\//,r=>r.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+route);await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('JavaScript pronto'));
  assert.equal(requests.some(s=>/pyodide|\.py(?:\?|$)|\.wasm/.test(s)),false);assert.equal(await page.evaluate(()=>typeof loadPyodide),'undefined');
  const png=await page.evaluate(async()=>{const w=40,h=48,data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;data.set([x*6,y*5,(x+y)*2,(x<3&&y<3)?0:255],i);}const bytes=await StudioImage.png({width:w,height:h,data});return Array.from(bytes);});
  await page.evaluate(async bytes=>{const slow=new File([Uint8Array.from(bytes)],'slow.png',{type:'image/png'}),fast=new File([Uint8Array.from(bytes)],'fast.png',{type:'image/png'}),read=slow.arrayBuffer.bind(slow);slow.arrayBuffer=async()=>{await new Promise(r=>setTimeout(r,60));return read();};await Promise.all([loadFile(slow),loadFile(fast)]);if(!document.querySelector('#fileinfo').textContent.includes('fast.png'))throw Error('Stale decode overwrote the newest source');},png);
  await page.locator('#file').setInputFiles({name:'native.png',mimeType:'image/png',buffer:Buffer.from(png)});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('native.png'));
  await page.evaluate(()=>{document.querySelector('#ratio').checked=false;document.querySelector('#width').value=64;document.querySelector('#height').value=64;document.querySelector('#iterations').value=2;document.querySelector('#transparent').checked=true;});
  const modes=await page.locator('#dither option').evaluateAll(options=>options.map(o=>o.value));assert.equal(modes.length,13);
  for(const conversion of ['original','pairs'])for(const mode of modes){
   await page.selectOption('#conversion',conversion);await page.selectOption('#dither',mode);await page.click('#quant');await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:120000});
   const summary=await page.evaluate(()=>{const r=StudioNativeState.getResult(),step=r.platform==='md'?34:85;return {mode:r.settings.dither,conversion:r.settings.conversion,grid:Array.from(r.palettes).every(v=>v%step===0),max:Math.max(...r.indices),size:[r.width,r.height],alpha:r.preview[3],mse:r.mean_squared_error};});
   assert.equal(summary.mode,mode);assert.equal(summary.conversion,conversion);assert(summary.grid&&summary.max<16&&Number.isFinite(summary.mse));assert.deepEqual(summary.size,[64,64]);assert.equal(summary.alpha,0);
  }
  assert(workers.length>=1,'Quantization uses a worker');
  await page.context().setOffline(true);
  // Prepared-image controls are shared by preview/export and quantization.
  await page.evaluate(()=>{for(const [id,value] of Object.entries({brightness:115,contrast:90,sharpness:150})){document.getElementById(id).value=value;}document.getElementById('jpegcleanup').checked=true;});
  await page.click('#previewEdits');await page.waitForFunction(()=>!document.querySelector('#previewEdits').disabled&&document.querySelector('#status').textContent.includes('Prévia preparada'));
  const [resized]=await Promise.all([page.waitForEvent('download'),page.click('#resized')]);assert(fs.readFileSync(await resized.path()).subarray(1,4).equals(Buffer.from('PNG')));
  await page.click('#resetEdits');await page.selectOption('#preset',route==='/'?'320x224':'256x192');await page.check('#centerCanvas');await page.selectOption('#dither','floyd');await page.click('#quant');await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'));
  const [image]=await Promise.all([page.waitForEvent('download'),page.click('#png')]);assert(fs.readFileSync(await image.path()).subarray(1,4).equals(Buffer.from('PNG')));
  for(const compact of [false,true]){await page.locator('#rommode').evaluate(el=>el.closest('details').open=true);await page.locator('#romcompress').setChecked(compact);const [rom]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.click('#rom')]);const b=fs.readFileSync(await rom.path());assert(route==='/'?b.subarray(0x100,0x104).toString()==='SEGA':[0x1ff0,0x3ff0,0x7ff0].some(i=>b.subarray(i,i+8).toString()==='TMR SEGA'));}
  const [pack]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);const zip=fs.readFileSync(await pack.path());assert.equal(zip.subarray(0,2).toString(),'PK');
  const output=process.env.PALETTE_ARTIFACTS||'/tmp/native-studio-artifacts';fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,route==='/'?'native-md.zip':'native-sms.zip'),zip);await page.screenshot({path:path.join(output,route==='/'?'native-md.png':'native-sms.png'),fullPage:true});
  await page.getByRole('button',{name:'English',exact:true}).click();assert.match(await page.locator('#engine').innerText(),/JavaScript ready/);
  assert.equal(requests.some(s=>/pyodide|\.py(?:\?|$)|\.wasm/.test(s)),false);assert.deepEqual(errors,[]);console.log('NATIVE PASS',route,'26 modes + edits + PNG + ZIP + raw/compressed ROM; no Python/WASM/external requests');await page.close();
 }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

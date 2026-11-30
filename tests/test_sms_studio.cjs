'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.env.PALETTE_ARTIFACTS||'/tmp/sms-studio-artifacts';fs.mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/master-system/');
 await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('Python pronto'),{timeout:120000});
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=16;const x=c.getContext('2d');x.fillStyle='#55AAFF';x.fillRect(0,0,32,16);x.fillStyle='#FF5500';x.fillRect(0,0,4,1);x.clearRect(0,0,1,1);return c.toDataURL().split(',')[1]});
 await page.locator('#file').setInputFiles({name:'sms-fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('sms-fixture.png'));
 assert.equal(await page.locator('#dither').inputValue(),'diagonal2');assert.equal(await page.locator('#dither option[value^=horizontal]').count(),0);
 await page.selectOption('#dither','dbs');await page.click('#quant');
 const ready=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),{timeout:120000});await ready();
 assert.equal(await page.locator('.palette-row').count(),2);assert.equal(await page.locator('.palette-cell').count(),32);
 const color=(p,i)=>page.locator('input[type=color][data-palette="'+p+'"][data-index="'+i+'"]');
 assert.equal(await color(0,0).isDisabled(),false);assert.equal(await color(1,15).isDisabled(),true);
 await color(0,0).evaluate(el=>{el.value='#ff5500';el.dispatchEvent(new Event('change',{bubbles:true}))});
 await color(1,1).evaluate(el=>{el.value='#0055ff';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal(await page.locator('#png').isDisabled(),true);await page.click('#quant');await ready();
 assert.match(await page.locator('.palette-row').nth(0).locator('.palette-cell button').nth(0).getAttribute('title'),/#FF5500.*CRAM 0x07/);
 assert.match(await page.locator('.palette-row').nth(1).locator('.palette-cell button').nth(1).getAttribute('title'),/#0055FF.*CRAM 0x34/);
 const locks=await page.evaluate(()=>JSON.parse(localStorage.getItem('sms-palette-locks')));assert.equal(locks['0:0'],'#FF5500');assert.equal(locks['1:1'],'#0055FF');
 const pngBefore=await page.evaluate(()=>py.globals.get('preview_b64'));await page.check('#smoothing');await page.selectOption('#smoothmode','pair');
 await page.waitForFunction(()=>document.querySelector('#smoothed-preview').hidden===false);
 assert.equal(await page.evaluate(()=>py.globals.get('preview_b64')),pngBefore);assert.equal(await page.locator('#png').isDisabled(),false);
 await page.check('#show-palette-map');
 for(const [width,height] of [[3840,2160],[1920,1080],[1280,720],[390,844]]){await page.setViewportSize({width,height});await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width+1);if(width>1000)assert.ok(await page.locator('#rom').evaluate(el=>el.getBoundingClientRect().bottom)<=height);await page.screenshot({path:path.join(out,'sms-studio-'+width+'.png'),fullPage:true})}
 await page.setViewportSize({width:1920,height:1080});await page.click('#unlock-colors');await page.check('#transparent');await page.click('#quant');await ready();assert.equal(await color(0,0).isDisabled(),true);assert.equal(await color(1,15).isDisabled(),true);
 const alpha=await page.evaluate(()=>new Promise(resolve=>{const im=new Image;im.onload=()=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);resolve(x.getImageData(0,0,1,1).data[3])};im.src=document.querySelector('#after').src}));assert.equal(alpha,0);
 
 await page.evaluate(async()=>{await py.runPythonAsync("import sms_rom\ndef _notice_budget_fixture(*args,**kwargs):\n    raise ValueError('671 tiles únicos excedem o orçamento de 448. Ative a substituição de tiles similares.')\nsms_rom.build_test_rom=_notice_budget_fixture");document.querySelector('#rommode').value='static'});
 await page.click('#rom');await page.waitForFunction(()=>document.querySelector('#status').classList.contains('warning'));
 const notice=await page.locator('#status').innerText();assert.match(notice,/671.*448/);assert.match(notice,/quantize novamente/);assert.doesNotMatch(notice,/Traceback|ValueError|_pyodide|File "/);
 assert.equal(await page.locator('#png').isDisabled(),false);
assert.deepEqual(errors,[]);console.log('SMS actual Pyodide: 64-color grid, opaque zero, CRAM, locks, reserved border, DBS, smoothing, transparency and compact layout passed');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

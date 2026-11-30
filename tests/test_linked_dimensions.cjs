'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{for(const studio of ['','master-system/']){
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/pyodide.js',r=>r.fulfill({contentType:'text/javascript',body:'window.loadPyodide=async()=>({FS:{writeFile(){}},loadPackage:async()=>{},runPythonAsync:async()=>{},globals:{set(){},get(){}}});'}));
 await page.route('**/cholirede.png*',r=>r.fulfill({status:404,body:''}));await page.goto('http://127.0.0.1:'+server.address().port+'/'+studio);
 await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('Python pronto'));
 await page.locator('#width').fill('256'); // Safe before loading an image.
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;c.getContext('2d').fillRect(0,0,400,300);return c.toDataURL().split(',')[1]});
 await page.locator('#file').setInputFiles({name:'ratio.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('ratio.png'));await page.check('#ratio');
 async function dims(w,h){assert.equal(await page.locator('#width').inputValue(),String(w));assert.equal(await page.locator('#height').inputValue(),String(h))}
 await page.locator('#width').fill('256');await dims(256,192); // Immediate, without blur.
 await page.locator('#height').fill('150');await dims(200,150);
 await page.locator('#height').fill('224');await dims(299,224);
 await page.locator('#width').fill('256');await dims(256,192); // No cumulative rounding drift.
 await page.locator('#width').fill('');assert.equal(await page.locator('#height').inputValue(),'192');
 await page.locator('#width').fill('0');assert.equal(await page.locator('#height').inputValue(),'192');
 await page.locator('#width').fill('256');await dims(256,192);
 await page.uncheck('#ratio');await page.locator('#width').fill('300');await dims(300,192);await page.locator('#height').fill('123');await dims(300,123);
 await page.check('#ratio');
 // Fixed presets keep their explicit canvas dimensions even with ratio enabled.
 await page.selectOption('#preset',studio?'256x192':'320x224');await dims(studio?256:320,studio?192:224);
 await page.locator('#width').fill('256');await dims(256,192);
 // Crop dimensions, rather than the full source, become the ratio reference.
 await page.evaluate(()=>{document.querySelector('#cropw').value=300;document.querySelector('#croph').value=200;document.querySelector('#crop').checked=true;document.querySelector('#crop').dispatchEvent(new Event('change',{bubbles:true}))});
 await page.locator('#width').fill('256');await dims(256,171);await page.locator('#height').fill('100');await dims(150,100);
 await page.uncheck('#crop');await page.locator('#width').fill('256');await dims(256,192);
 // Every manual resize invalidates an existing export immediately.
 await page.evaluate(()=>{result=true;enable()});assert.equal(await page.locator('#png').isDisabled(),false);
 await page.locator('#width').fill('128');await dims(128,96);assert.equal(await page.locator('#png').isDisabled(),true);
 await page.locator('[data-language=en]').click();await page.locator('#height').fill('192');await dims(256,192);
 assert.deepEqual(errors,[]);await page.close();console.log('Linked dimensions passed:',studio||'Mega Drive');
 }}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

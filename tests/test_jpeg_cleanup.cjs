'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
for(const route of ['/','/master-system/']){
 const page=await browser.newPage({viewport:{width:1600,height:1000}});await page.route('**/cholirede.png*',r=>r.fulfill({status:404,body:''}));await page.goto('http://127.0.0.1:'+server.address().port+route);
 await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('JavaScript pronto'),null,{timeout:120000});
 assert.equal(await page.locator('#jpegstrength').isDisabled(),true);
 const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;const ctx=c.getContext('2d');for(let y=0;y<32;y++)for(let x=0;x<32;x++){const d=((x*17+y*13)%19)-9;ctx.fillStyle=`rgb(${216+d},${155+d},${119+d})`;ctx.fillRect(x,y,1,1)}return c.toDataURL('image/jpeg',.5).split(',')[1]});
 await page.locator('#file').setInputFiles({name:'skin.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('skin.jpg'));
 await page.check('#jpegcleanup');assert.equal(await page.locator('#jpegstrength').isDisabled(),false);await page.locator('#jpegstrength').fill('85');assert.equal((await page.evaluate(()=>editOptions())).jpeg_cleanup,.85);
 await page.click('#previewEdits');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Prévia preparada'),null,{timeout:120000});
 const b64=await page.evaluate(()=>Array.from(StudioNativeState.getPrepared().data));assert.ok(b64.length>100);
 await page.click('#quant');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:120000});assert.equal(await page.locator('#png').isDisabled(),false);
 await page.locator('#jpegstrength').fill('60');assert.equal(await page.locator('#png').isDisabled(),true);
 await page.getByRole('button',{name:'English',exact:true}).click();assert.match(await page.locator('label.check').filter({has:page.locator('#jpegcleanup')}).innerText(),/Reduce JPEG artifacts/);
 await page.locator('[data-help-for="jpegcleanup"]').hover();assert.match(await page.locator('#studio-help-popup').innerText(),/before resizing/);
 await page.click('#resetEdits');assert.equal(await page.locator('#jpegcleanup').isChecked(),false);assert.equal(await page.locator('#jpegstrength').isDisabled(),true);assert.equal((await page.evaluate(()=>editOptions())).jpeg_cleanup,0);
 console.log('Native JavaScript JPEG cleanup, preview, quantization, invalidation, reset and English help PASS:',route);await page.close();
}
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

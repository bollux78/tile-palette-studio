'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.env.PALETTE_ARTIFACTS||'/tmp/studio-help-artifacts';fs.mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});try{for(const studio of ['','master-system/']){
 const page=await browser.newPage({viewport:{width:1920,height:1080},hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));

 await page.route('**/cholirede.png*',route=>route.fulfill({status:404,body:''}));
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+studio);await page.waitForFunction(()=>document.getElementById('engine').textContent.includes('JavaScript pronto'));
 await page.waitForFunction(()=>document.querySelectorAll('.help-dot').length>=45);
 const missing=await page.evaluate(()=>[...document.querySelectorAll('input[id],select[id],button[id]')].filter(c=>!c.dataset.helpReady).map(c=>c.id));assert.deepEqual(missing,[],'Every named control needs help');
 const quantHelp=page.locator('[data-help-for=quant]');assert.equal(await page.locator('#quant').isDisabled(),true);
 await quantHelp.hover();await page.waitForFunction(()=>!document.querySelector('#studio-help-popup').hidden);assert.match(await page.locator('[role=tooltip]').innerText(),/Quantizar|Prepara/);
 await page.locator('[role=tooltip]').hover();assert.equal(await page.locator('[role=tooltip]').isVisible(),true);
 await page.locator('h1').hover();await page.waitForFunction(()=>document.querySelector('#studio-help-popup').hidden);
 await quantHelp.focus();assert.equal(await page.locator('[role=tooltip]').isVisible(),true);await page.keyboard.press('Escape');assert.equal(await page.locator('[role=tooltip]').isVisible(),false);
 const before=await page.locator('#transparent').isChecked();await page.locator('[data-help-for=transparent]').click();assert.equal(await page.locator('#transparent').isChecked(),before);await page.keyboard.press('Escape');
 const summary=page.locator('.control-group summary').first();await summary.locator('.help-dot').click();assert.equal(await summary.evaluate(s=>s.parentElement.open),true);await page.keyboard.press('Escape');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=16;c.getContext('2d').fillRect(0,0,32,16);return c.toDataURL().split(',')[1]});await page.locator('#file').setInputFiles({name:'help-test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('help-test.png'));
 await page.click('#openCrop');await page.locator('[data-help-for=applyCrop]').hover();assert.equal(await page.locator('dialog[open] [role=tooltip]').isVisible(),true);await page.keyboard.press('Escape');await page.locator('#cancelCrop').click().catch(()=>{});
 // Create the same dynamic palette UI used after quantization, without stubbing DOM methods.
 await page.evaluate(sms=>{const n=sms?2:4;paletteInspector.update({palettes:Array.from({length:n},()=>Array.from({length:16},(_,i)=>[i%4*(sms?85:34),Math.floor(i/4)*(sms?85:34),0])),tiles:[[0,1],[n===4?2:0,n===4?3:1]],width:16,height:16,indices:btoa(String.fromCharCode(...new Uint8Array(256))),usage:Array.from({length:n},()=>Array(16).fill(0))})},!!studio);
 await page.waitForFunction(()=>document.querySelectorAll('.help-palette-legend').length>0);
 assert.equal(await page.locator('.help-palette-legend').count(),studio?2:4);
 await page.getByRole('button',{name:'Travar paleta 0',exact:true}).click();await page.waitForTimeout(100);assert.equal(await page.locator('.help-palette-legend').count(),studio?2:4,'No duplicate help after a palette rerender');
 const [manual]=await Promise.all([page.waitForEvent('popup'),page.locator('.manual-link').click()]);await manual.waitForLoadState();assert.match(await manual.title(),/Ajuda/);assert.equal(await manual.locator('h1').innerText(),'Como usar o Tile Palette Studio');assert.ok(await manual.locator('section').count()>=13);
 const broken=await manual.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].map(a=>a.getAttribute('href').slice(1)).filter(id=>!document.getElementById(id)));assert.deepEqual(broken,[]);await manual.close();assert.match(await page.locator('#fileinfo').innerText(),/help-test.png/);
 for(const [width,height] of [[3840,2160],[1920,1080],[1280,720],[390,844]]){await page.setViewportSize({width,height});await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width+1,'horizontal overflow '+width);if(width>1000)assert.ok(await page.locator('#rom').evaluate(el=>el.getBoundingClientRect().bottom)<=height);await page.screenshot({path:path.join(out,'help-'+(studio?'sms':'md')+'-'+width+'.png'),fullPage:true})}
 await quantHelp.tap();assert.equal(await page.locator('[role=tooltip]').isVisible(),true);const r=await page.locator('[role=tooltip]').boundingBox();assert.ok(r.x>=0&&r.x+r.width<=390&&r.y>=0&&r.y+r.height<=844);await page.keyboard.press('Escape');assert.deepEqual(errors,[]);await page.close();
 console.log('Studio help passed:',studio||'Mega Drive','all controls, hover, keyboard, touch, disabled controls, crop dialog, dynamic palettes, manual links and responsive layout');
 }}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

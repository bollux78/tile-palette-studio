'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.env.PALETTE_ARTIFACTS||'/tmp/studio-language-artifacts';fs.mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{for(const studio of ['','master-system/']){
 const context=await browser.newContext({hasTouch:true,viewport:{width:1920,height:1080}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/pyodide.js',r=>r.fulfill({contentType:'text/javascript',body:'window.loadPyodide=async()=>({FS:{writeFile(){}},loadPackage:async()=>{},runPythonAsync:async()=>{},globals:{set(){},get(){}}});'}));
 await page.route('**/cholirede.png*',r=>r.fulfill({status:404,body:''}));
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+studio);await page.waitForFunction(()=>window.studioLanguage);
 const pt=await page.locator('main').innerText();await page.locator('[data-language=en]').click();await page.waitForFunction(()=>document.documentElement.lang==='en');
 assert.equal(await page.locator('#quant').innerText(),'Quantize image');assert.equal(await page.locator('.manual-link').innerText(),'Help');
 assert.match(await page.locator('#engine').innerText(),/Python ready/);
 await page.locator('[data-help-for=quant]').hover();assert.match(await page.locator('[role=tooltip]').innerText(),/Prepares the image/);await page.keyboard.press('Escape');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=16;c.getContext('2d').fillRect(0,0,32,16);return c.toDataURL().split(',')[1]});
 await page.locator('#file').setInputFiles({name:'Imagem-original.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('Imagem-original.png'));
 await page.locator('#brightness').fill('115');await page.locator('#brightness').dispatchEvent('input');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Settings changed'));
 const sourceBefore=await page.locator('#before').getAttribute('src');await page.locator('[data-language=pt]').click();
 assert.equal(await page.locator('#brightness').inputValue(),'115');assert.equal(await page.locator('#before').getAttribute('src'),sourceBefore);assert.match(await page.locator('#fileinfo').innerText(),/Imagem-original.png/);assert.equal(await page.locator('#quant').innerText(),'Quantizar imagem');
 await page.locator('[data-language=en]').click();await page.evaluate(sms=>paletteInspector.update({palettes:Array.from({length:sms?2:4},()=>Array.from({length:16},(_,i)=>[i%4*(sms?85:34),Math.floor(i/4)*(sms?85:34),0])),tiles:[[0,1],[0,1]],width:16,height:16,indices:btoa(String.fromCharCode(...new Uint8Array(256))),usage:Array.from({length:sms?2:4},()=>Array(16).fill(0))}),!!studio);
 await page.waitForFunction(()=>document.querySelector('.palette-row h4').textContent.includes('Palette'));assert.match(await page.locator('.palette-row h4').first().innerText(),/entries/);
 await page.locator('[data-help-for=freeze-palette]').first().hover();assert.match(await page.locator('[role=tooltip]').innerText(),/Locks all editable/);await page.keyboard.press('Escape');
 await page.evaluate(()=>{document.querySelector('#status').textContent=describeStudioError(new Error('ValueError: 900 tiles únicos excedem o orçamento de 448'),{action:'rom'}).message});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('The ROM could not'));
 const [manual]=await Promise.all([page.waitForEvent('popup'),page.locator('.manual-link').click()]);await manual.waitForLoadState();await manual.waitForFunction(()=>window.studioLanguage?.current==='en');
 assert.equal(await manual.locator('h1').innerText(),'How to use Tile Palette Studio');assert.equal(await manual.locator('section').count(),13);
 assert.deepEqual(await manual.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].map(a=>a.hash.slice(1)).filter(id=>!document.getElementById(id))),[]);
 await manual.locator('[data-language=pt]').click();await page.waitForFunction(()=>window.studioLanguage.current==='pt');assert.equal(await manual.locator('h1').innerText(),'Como usar o Tile Palette Studio');
 await manual.locator('[data-language=en]').click();await page.waitForFunction(()=>window.studioLanguage.current==='en');await manual.close();
 for(const [width,height] of [[3840,2160],[1920,1080],[1280,720],[390,844]]){await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width+1,'overflow '+width);await page.screenshot({path:path.join(out,'language-'+(studio?'sms':'md')+'-'+width+'.png'),fullPage:true})}
 await page.locator('[data-help-for=quant]').tap();await page.waitForFunction(()=>!document.querySelector('#studio-help-popup').hidden);
 const tooltip=await page.locator('[role=tooltip]').boundingBox();assert.ok(tooltip.x>=0&&tooltip.x+tooltip.width<=391&&tooltip.y>=0&&tooltip.y+tooltip.height<=845);await page.keyboard.press('Escape');
 await page.reload();await page.waitForFunction(()=>window.studioLanguage?.current==='en');assert.equal(await page.locator('#quant').innerText(),'Quantize image');assert.deepEqual(errors,[]);await context.close();console.log('Language switching passed:',studio||'Mega Drive');
 }
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

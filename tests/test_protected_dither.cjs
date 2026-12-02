'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
for(const route of ['/','/master-system/']){
 const page=await browser.newPage();await page.route('**/pyodide.js',r=>r.abort());await page.goto('http://127.0.0.1:'+server.address().port+route);
 await page.waitForSelector('#priority-no-dither');await page.locator('#priority-color').fill('#aa5500');await page.check('#priority-no-dither');await page.click('#add-priority');
 assert.equal(await page.locator('.priority-entry input').isChecked(),true);
 let options=await page.evaluate(()=>validate());assert.equal(options.no_dither_colors.length,1);assert.deepEqual(options.no_dither_colors,options.priority_colors);
 await page.locator('.priority-entry input').uncheck();assert.deepEqual((await page.evaluate(()=>validate())).no_dither_colors,[]);assert.equal(await page.locator('#priority-no-dither').isChecked(),false);
 await page.locator('.priority-entry input').check();await page.reload();await page.waitForSelector('.priority-entry input');assert.equal(await page.locator('.priority-entry input').isChecked(),true);
 await page.getByRole('button',{name:'English',exact:true}).click();assert.match(await page.locator('.priority-entry label').innerText(),/Avoid dithering/);
 await page.locator('[data-help-for="priority-no-dither"]').hover();assert.match(await page.locator('#studio-help-popup').innerText(),/nearby shades/);
 await page.locator('#priority-swatches .color-swatch').click();assert.deepEqual((await page.evaluate(()=>validate())).no_dither_colors,[]);
 await page.locator('#priority-color').fill('#aa5500');await page.check('#priority-no-dither');await page.click('#add-priority');await page.click('#clear-priorities');assert.deepEqual((await page.evaluate(()=>validate())).no_dither_colors,[]);
 await page.close();
}
console.log('Protected colour UI, persistence, options, removal and English help: PASS (MD + SMS)');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

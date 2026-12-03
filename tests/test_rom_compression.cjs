'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
for(const route of ['/','/master-system/']){
 const sms=route!=='/',page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/cholirede.png*',r=>r.fulfill({status:404,body:''}));await page.goto('http://127.0.0.1:'+server.address().port+route,{timeout:180000});await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('Python pronto'),null,{timeout:180000});
 const input=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=320;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,320,320);g.addColorStop(0,'#ff6633');g.addColorStop(1,'#3366cc');x.fillStyle=g;x.fillRect(0,0,320,320);return c.toDataURL().split(',')[1]});await page.locator('#file').setInputFiles({name:'compression.png',mimeType:'image/png',buffer:Buffer.from(input,'base64')});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('compression.png'));await page.evaluate(()=>{document.getElementById('aspect').checked=false;document.getElementById('ratio').checked=false;document.getElementById('rommode').closest('details').open=true});
 assert.equal(await page.locator('#romcompress').isChecked(),true);
 for(const scroll of [false,true]){
  await page.fill('#width',sms?'256':'320');await page.fill('#height',scroll?'320':sms?'192':'224');await page.locator('#iterations').fill('3');if(sms)await page.check('#lossytiles');await page.selectOption('#rommode',scroll?'scroll':'static');await page.click('#quant');await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:180000});
  const preview=await page.locator('#after').getAttribute('src');let baseline;
  for(const compact of [false,true]){
   await page.locator('#romcompress').setChecked(compact);const [download]=await Promise.all([page.waitForEvent('download',{timeout:180000}),page.click('#rom')]);const bytes=fs.readFileSync(await download.path());const info=await page.evaluate(()=>JSON.parse(py.globals.get('rom_info_json')));
   if(sms){const h=bytes.length===8192?0x1ff0:bytes.length===16384?0x3ff0:0x7ff0;assert.equal(bytes.subarray(h,h+8).toString(),'TMR SEGA')}else assert.equal(bytes.subarray(0x100,0x104).toString(),'SEGA');
   if(!compact)baseline=bytes.length;else{assert.ok(bytes.length<=baseline);assert.equal(info.rom_bytes,bytes.length);console.log(route,scroll?'scroll':'static',baseline,'->',bytes.length,info.compression)}
   assert.equal(await page.locator('#after').getAttribute('src'),preview);
  }
 }
 await page.getByRole('button',{name:'English',exact:true}).click();await page.locator('[data-help-for=romcompress]').hover();assert.match(await page.locator('#studio-help-popup').innerText(),/Decompression|decompression/);assert.deepEqual(errors,[]);await page.close();
}
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

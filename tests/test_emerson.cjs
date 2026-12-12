'use strict';
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),server=http.createServer((req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=path.join(root,p.endsWith('/')?p+'index.html':p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});try{
for(const route of ['/','/master-system/']){
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+route);await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('JavaScript pronto'));
 await page.selectOption('#conversion','emerson');assert(await page.locator('#emersoncontrols').isVisible());assert(await page.locator('#dither').isDisabled());
 const result=await page.evaluate(async()=>{
  const w=32,h=16,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++)data.set([110+(i%8)*8,90,80,i===0?0:255],i*4);
  const image={width:w,height:h,data},cfg={conversion:'emerson',palettes:2,colors:8,iterations:2,transparent:true,dither_strength:.8,emerson_flat:false};
  const platform=location.pathname.includes('master')?'sms':'md';let r=StudioCore.quantize(image,cfg,platform),again=StudioCore.quantize(image,cfg,platform);
  const repeat=Array.from(r.preview).every((v,i)=>v===again.preview[i]);
  const quarters=StudioCore.quantize(image,{...cfg,emerson_pattern:'quarters'},platform);
  return {repeat,alpha:r.preview[3],indices:Array.from(r.indices),pal:Array.from(r.palettes),grid:platform==='md'?34:85,quarters:quarters.preview.length};
 });assert(result.repeat);assert.equal(result.alpha,0);assert(result.indices.every(v=>v<8));assert(result.pal.every(v=>v%result.grid===0));assert.equal(result.quarters,32*16*4);
 await page.selectOption('#conversion','original');assert(await page.locator('#dither').isEnabled());assert.deepEqual(errors,[]);
 if(process.env.EMERSON_SOURCE){
  await page.locator('#file').setInputFiles(process.env.EMERSON_SOURCE);await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('stage1_original'));
  await page.evaluate(()=>{document.querySelector('#ratio').checked=false;document.querySelector('#width').value=1296;document.querySelector('#height').value=240;document.querySelector('#iterations').value=3;document.querySelector('#strength').value=.8;});
  await page.selectOption('#conversion','emerson');await page.click('#quant');await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:120000});
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#png')]);fs.mkdirSync('/tmp/emerson-artifacts',{recursive:true});await download.saveAs('/tmp/emerson-artifacts/'+(route==='/'?'mega':'master')+'.png');
  console.log('SCENARIO',route,await page.locator('#stats').innerText());
 }
 console.log('EMERSON PASS',route);await page.close();
}
// Flat protection and 50% pattern, with a minimal fixed palette.
const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');
const values=await page.evaluate(()=>{const rgb=new Float32Array(8*8*3).fill(180),valid=new Uint8Array(64).fill(1),pids=new Int32Array(64),pal=new Float32Array([0,0,0,255,255,255]),ids=new Uint8Array(64),out=new Uint8Array(256);StudioPixels.emersonKernel(rgb,valid,pids,pal,ids,out,8,8,1,2,0,1,false,false);const mixed=Array.from(ids);StudioPixels.emersonKernel(rgb,valid,pids,pal,ids,out,8,8,1,2,0,1,false,true);return {mixed,flat:Array.from(ids)};});assert.equal(values.mixed.filter(v=>v===1).length,32);assert.equal(new Set(values.flat).size,1);await page.close();
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

'use strict';
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),{execFile}=require('child_process'),{promisify}=require('util');
const run=promisify(execFile),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});try{
 const page=await browser.newPage();
 await page.route('https://cdn.jsdelivr.net/**',async route=>{const url=route.request().url(),file='/tmp/studio-cdn-'+path.basename(new URL(url).pathname);if(!fs.existsSync(file))await run('curl',['-fLsS','--max-time','90','--retry','2',url,'-o',file]);await route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':'application/octet-stream'});});
 for(const route of ['/','/master-system/']){
  await page.goto('http://127.0.0.1:'+server.address().port+route);
  await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('Python pronto'),null,{timeout:240000});
  const results=await page.evaluate(async(route)=>JSON.parse(await py.runPythonAsync(`
import numpy as np,json,time,js_pixels
from mdread_pairs import render
from ${route==='/'?'quantizer':'sms_quantizer'} import _floyd_steinberg
rng=np.random.default_rng(17)
h,w=224,320
step=${route==='/'?34:85}
rgb=rng.integers(0,256,(h,w,3)).astype(np.float32)
valid=rng.random((h,w))>.03
pids=np.repeat(np.repeat(rng.integers(0,2,(28,40)),8,0),8,1).astype(np.int32)
pal=rng.integers(0,256//step,(2,16,3)).astype(np.float32)*step
engine=js_pixels._engine
measure=[]
for kind in ('pairs-off','pairs-floyd','floyd'):
    outputs=[];times=[]
    for native in (True,False):
        js_pixels._engine=None if native else engine
        ind=np.zeros((h,w),np.uint8);out=np.full((h,w,4),255,np.uint8)
        start=time.perf_counter()
        if kind=='floyd':_floyd_steinberg(rgb,valid,pids,pal/step,True,.78,ind,out)
        else:render(rgb,valid,pids,pal,ind,out,1.,7 if step==34 else 3,'stripe',kind.split('-')[1],.78,step,1)
        times.append((time.perf_counter()-start)*1000);outputs.append((ind.copy(),out.copy()))
    assert np.array_equal(outputs[0][0],outputs[1][0]),kind+' indices differ'
    assert np.array_equal(outputs[0][1],outputs[1][1]),kind+' preview differs'
    measure.append(dict(kernel=kind,python_ms=round(times[0],1),javascript_ms=round(times[1],1)))
js_pixels._engine=engine
json.dumps(measure)
`)),route);
  console.log(route,JSON.stringify(results));

  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,32,32);g.addColorStop(0,'#202040');g.addColorStop(1,'#f0b088');ctx.fillStyle=g;ctx.fillRect(0,0,32,32);return c.toDataURL().split(',')[1];});
  await page.locator('#file').setInputFiles({name:'kernel-test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('kernel-test.png'));
  await page.evaluate(()=>{document.querySelector('#ratio').checked=false;document.querySelector('#width').value=64;document.querySelector('#height').value=64;document.querySelector('#iterations').value=1;});
  for(const conversion of ['original','pairs']){
    await page.selectOption('#conversion',conversion);await page.selectOption('#dither','floyd');await page.click('#quant');
    await page.waitForFunction(()=>!document.querySelector('#quant').disabled&&document.querySelector('#status').textContent.includes('Quantização concluída'),null,{timeout:120000});
    const equality=await page.evaluate(async()=>await py.runPythonAsync("saved_engine=js_pixels._engine\njs_pixels._engine=None\nreference=quantize(resized,config)\njs_pixels._engine=saved_engine\nbool(np.array_equal(result.indices,reference.indices) and np.array_equal(np.asarray(result.preview),np.asarray(reference.preview)))"));
    assert.equal(equality,true,'full quantization '+route+' '+conversion);
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#png')]);assert(fs.readFileSync(await download.path()).length>100);
  }
  console.log(route,'full UI and PNG exact');
 }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

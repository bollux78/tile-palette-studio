/* Browser-level ingestion checks; the Python engine is mocked because the
   feature under test is native browser clipboard/File/bitmap integration. */
'use strict';
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {mkdirSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const artifact=process.env.CLIPBOARD_ARTIFACTS||'/tmp/clipboard-artifacts';
mkdirSync(artifact,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.png':'image/png','.py':'text/plain','.b64':'text/plain'};
const server=createServer(async(req,res)=>{
  try{
    let rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(rel.endsWith('/'))rel+='index.html';
    const filename=path.resolve(root,'.'+rel);
    if(!filename.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
    const bytes=await readFile(filename);
    res.setHeader('Content-Type',mime[path.extname(filename)]||'application/octet-stream');
    res.end(bytes);
  }catch{res.writeHead(404);res.end()}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  try{
    for(const studio of ['','master-system/']){
      const context=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width:1440,height:1000}});
      const page=await context.newPage();const errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.message)});
      page.on('requestfailed',r=>console.error('REQUEST FAILED:',r.url(),r.failure()));
      await page.route('**/pyodide.js',route=>route.fulfill({contentType:'text/javascript',body:`window.loadPyodide=async()=>({FS:{writeFile(){}},loadPackage:async()=>{},runPythonAsync:async()=>{},globals:{set(){},get(){}}});`}));
      await page.route('**/cholirede.png*',route=>route.fulfill({status:404,body:''}));
      await page.goto(origin+'/'+studio);
      await page.waitForFunction(()=>document.getElementById('engine').textContent.includes('Python pronto')).catch(async e=>{await page.screenshot({path:path.join(artifact,'failure.png'),fullPage:true});throw Error(e.message+'; engine='+await page.locator('#engine').innerText()+'; status='+await page.locator('#status').innerText()+'; errors='+errors.join(','))});
      console.log('Engine ready',studio);
      assert.match(await page.locator('#fileinfo').innerText(),/Nenhuma imagem/);
      // Create native PNG pixels in the browser, not a linked URL or HTML image.
      await page.evaluate(async()=>{
        const c=document.createElement('canvas');c.width=270;c.height=180;
        const ctx=c.getContext('2d');ctx.fillStyle='#357ac9';ctx.fillRect(0,0,270,180);
        ctx.fillStyle='#ffca43';ctx.fillRect(25,30,75,80);
        const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
        window.fixtureBlob=blob;
        await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
      });
      await page.keyboard.press('Control+v');
      await page.waitForFunction(()=>document.getElementById('before').naturalWidth===270);
      assert.match(await page.locator('#fileinfo').innerText(),/colado_.*270 × 180/);
      assert.equal(await page.locator('#width').inputValue(),'270');
      assert.equal(await page.locator('#height').inputValue(),'180');
      assert.equal(await page.locator('#memorial').isVisible(),false);
      assert.equal(await page.locator('#quant').isEnabled(),true);
      // New image resets source edits and invalidates any old conversion.
      await page.locator('#brightness').fill('130');
      await page.locator('#brightness').dispatchEvent('input');
      await page.evaluate(()=>{result=true;enable()});
      await page.locator('#paste').click();
      await page.waitForFunction(()=>document.getElementById('brightness').value==='100');
      assert.equal(await page.locator('#export').isDisabled(),true);
      // Plain text still pastes into ordinary form controls.
      await page.evaluate(()=>navigator.clipboard.writeText('144'));
      await page.locator('#width').focus();
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+v');
      assert.equal(await page.locator('#width').inputValue(),'144');
      assert.equal(await page.locator('#before').evaluate(im=>im.naturalWidth),270);
      // Button on a text-only clipboard reports the issue without losing source.
      await page.locator('#paste').click();
      await page.waitForFunction(()=>document.getElementById('status').textContent.includes('não contém uma imagem'));
      assert.equal(await page.locator('#before').evaluate(im=>im.naturalWidth),270);
      // Permission denial offers Ctrl+V and leaves the button usable.
      await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'read',{configurable:true,value:async()=>{throw new DOMException('denied','NotAllowedError')}}));
      await page.locator('#paste').click();
      await page.waitForFunction(()=>document.getElementById('status').textContent.includes('bloqueou'));
      assert.match(await page.locator('#status').innerText(),/Ctrl\+V/);
      assert.equal(await page.locator('#paste').isEnabled(),true);
      // Paste event does not use navigator.clipboard.read or its permission.
      await page.evaluate(()=>{
        const d=new DataTransfer();d.items.add(new File([fixtureBlob],'screenshot.png',{type:'image/png'}));
        document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));
      });
      await page.waitForFunction(()=>document.getElementById('width').value==='270');
      await page.waitForFunction(()=>!document.getElementById('paste').disabled);
      // Busy processing blocks image replacement, but does not block text paste.
      const prevented=await page.evaluate(()=>{
        busy=true;enable();
        const d=new DataTransfer();d.items.add(new File([fixtureBlob],'image.png',{type:'image/png'}));
        const e=new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true});document.dispatchEvent(e);
        busy=false;enable();return e.defaultPrevented;
      });
      assert.equal(prevented,true);
      assert.match(await page.locator('#status').innerText(),/Aguarde/);
      // SVG/HTML/address-only paste is not interpreted as raster pixels.
      const textPrevented=await page.evaluate(()=>{
        const d=new DataTransfer();d.setData('text/plain','https://example.com/image.png');
        const e=new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true});document.dispatchEvent(e);return e.defaultPrevented;
      });
      assert.equal(textPrevented,false);
      // Test fallback in browsers without an asynchronous read API.
      await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'read',{configurable:true,value:undefined}));
      await page.locator('#paste').click();
      assert.match(await page.locator('#status').innerText(),/Ctrl\+V/);
      await page.locator('#openCrop').click();
      await page.waitForFunction(()=>document.getElementById('cropDialog').open);
      assert.equal(await page.locator('#cropCanvas').evaluate(c=>c.width),270);
      await page.locator('#cancelCrop').click();
      await page.screenshot({path:path.join(artifact,(studio?'master-system':'megadrive')+'.png'),fullPage:true});
      assert.deepEqual(errors,[]);
      console.log((studio||'Mega Drive')+': Ctrl+V, button, decoder, text, permissions, fallback, busy state and crop passed');
      await context.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>server.close());

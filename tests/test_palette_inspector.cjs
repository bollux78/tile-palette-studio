'use strict';
const {chromium}=require('playwright'),{createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.env.PALETTE_ARTIFACTS||'/tmp/palette-artifacts';fs.mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{const page=await browser.newPage({viewport:{width:1920,height:1200}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>document.querySelector('#engine').textContent.includes('Python pronto'),{timeout:120000});
 // Exercise the actual Pyodide engine, not a stub.
 const png=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=32;c.height=16;const x=c.getContext('2d');x.fillStyle='#224466';x.fillRect(0,0,32,16);x.fillStyle='#ee2222';x.fillRect(0,0,4,1);return c.toDataURL().split(',')[1]});await page.locator('#file').setInputFiles({name:'rare-red.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.waitForFunction(()=>document.querySelector('#fileinfo').textContent.includes('rare-red.png'));
 assert.equal(await page.locator('#dither').inputValue(),'diagonal2');assert.equal(await page.locator('#dither option[value^=horizontal]').count(),0);await page.locator('#aspect').evaluate(el=>{el.closest('details').open=true});await page.uncheck('#aspect');
 await page.fill('#palettes','1');await page.fill('#colors','3');await page.selectOption('#dither','off');await page.click('#pick-color');await page.locator('#before').click({position:{x:2,y:1}});await page.waitForFunction(()=>document.querySelector('#priority-swatches').textContent.includes('1 / 2'));await page.click('#quant');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),{timeout:120000});assert.equal(await page.locator('.palette-row').count(),1);assert.equal(await page.locator('.palette-cell').count(),3);assert.match(await page.locator('.palette-cell button').nth(1).getAttribute('title'),/#EE2222/);
 await page.locator('#after').hover({position:{x:2,y:1}});assert.match(await page.locator('#color-readout').innerText(),/paleta 0 · índice 1/);await page.check('#show-palette-map');assert.equal(await page.locator('#palette-map').isVisible(),true);await page.locator('.color-workbench').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'palette-inspector.png'),fullPage:true});

 const lock1=page.locator('input[type=checkbox][data-palette="0"][data-index="1"]');
 const lock2=page.locator('input[type=checkbox][data-palette="0"][data-index="2"]');
 const edit2=page.locator('input[type=color][data-palette="0"][data-index="2"]');
 assert.equal(await page.locator('input[type=color][data-index="0"]').isDisabled(),true);
 await edit2.evaluate(el=>{el.value='#00ee00';el.dispatchEvent(new Event('change',{bubbles:true}))});assert.equal(await lock2.isChecked(),true);
 await lock1.check();assert.equal(await page.locator('.palette-row').count(),1);
 assert.equal(await page.locator('#png').isDisabled(),true);
 assert.equal(await page.locator('#copy-palette').isDisabled(),true);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('tps-palette-locks')));
 assert.equal(saved['0:2'],'#00EE00');assert.equal(saved['0:1'],'#EE2222');
 await page.click('#quant');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),{timeout:120000});
 assert.match(await page.locator('.palette-cell button').nth(1).getAttribute('title'),/#EE2222/);
 assert.match(await page.locator('.palette-cell button').nth(2).getAttribute('title'),/#00EE00/);
 assert.equal(await lock1.isChecked(),true);assert.equal(await lock2.isChecked(),true);
 await page.screenshot({path:path.join(out,'palette-locks.png'),fullPage:true});
 await lock1.uncheck();await page.getByRole('button',{name:'Travar paleta 0',exact:true}).click();
 assert.equal(await lock1.isChecked(),true);assert.equal(await lock2.isChecked(),true);
 await page.click('#unlock-colors');assert.equal(await lock1.isChecked(),false);assert.equal(await lock2.isChecked(),false);
 assert.equal(await page.locator('.palette-row').count(),1);

 await page.selectOption('#dither','dbs');
 await page.click('#quant');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),{timeout:120000});
 await page.waitForFunction(()=>document.querySelector('#after').complete&&document.querySelector('#after').naturalWidth>0);
 const imgSource=await page.locator('#after').getAttribute('src');
 const pngBefore=await page.evaluate(()=>py.globals.get('preview_b64'));
 await page.check('#smoothing');await page.selectOption('#smoothmode','linear');
 await page.locator('#smoothstrength').evaluate(el=>{el.value='75';el.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.equal(await page.locator('#smoothed-preview').isVisible(),true);
 assert.equal(await page.locator('#smoothvalue').innerText(),'75%');
 assert.equal(await page.locator('#after').getAttribute('src'),imgSource);
 assert.equal(await page.evaluate(()=>py.globals.get('preview_b64')),pngBefore);
 assert.equal(await page.locator('#png').isDisabled(),false);
 await page.selectOption('#smoothmode','pair');
 const alpha=await page.evaluate(()=>{const raw=new Uint8ClampedArray([255,0,0,255,0,0,255,0,0,255,0,255]);return [Array.from(smoothPixels(raw,3,1,'pair',100)),Array.from(smoothPixels(raw,3,1,'linear',100))]});
 for(const a of alpha){assert.equal(a[3],255);assert.equal(a[7],0);assert.equal(a[11],255);assert.deepEqual(a.slice(0,3),[255,0,0]);assert.deepEqual(a.slice(8,11),[0,255,0])}

 const pairChecks=await page.evaluate(()=>{
   const rgba=values=>new Uint8ClampedArray(values.flatMap(v=>[v,v,v,255]));
   const gradient=rgba([20,40,120,140]),flat=rgba([100,100,100,100]),stripes=rgba([20,180,20,180]);
   const quant=rgba([0,60,100,160]),noisy=rgba([60,140,60,140]);
   return {
     gradient:Array.from(smoothPixels(quant,4,1,'pair',100,gradient)),
     flat:Array.from(smoothPixels(noisy,4,1,'pair',100,flat)),
     detail:Array.from(smoothPixels(stripes,4,1,'pair',100,stripes)),
     noGuide:Array.from(smoothPixels(stripes,4,1,'pair',100)),
     zero:Array.from(smoothPixels(quant,4,1,'pair',0,gradient)),
     odd:Array.from(smoothPixels(rgba([20,80,140]),3,1,'pair',100,rgba([50,50,140])))
   }
 });
 assert.deepEqual(pairChecks.flat.filter((_,i)=>i%4===0),[100,100,100,100]);
 assert.deepEqual(pairChecks.detail.filter((_,i)=>i%4===0),[20,180,20,180]);
 assert.deepEqual(pairChecks.noGuide,pairChecks.detail);
 assert.deepEqual(pairChecks.zero.filter((_,i)=>i%4===0),[0,60,100,160]);
 assert.deepEqual(pairChecks.odd.filter((_,i)=>i%4===0),[50,50,140]);
 assert.ok(pairChecks.gradient[4]-pairChecks.gradient[0]>=20);
 assert.ok(pairChecks.gradient[12]-pairChecks.gradient[8]>=20);

 await page.screenshot({path:path.join(out,'dbs-smoothing.png'),fullPage:true});
 await page.uncheck('#smoothing');assert.equal(await page.locator('#smoothed-preview').isVisible(),false);
 await page.click('#clear-priorities');assert.equal(await page.locator('.palette-row').count(),0);assert.equal(await page.locator('#png').isDisabled(),true);assert.equal(await page.locator('#copy-palette').isDisabled(),true);
 await page.fill('#palettes','4');await page.fill('#colors','16');await page.click('#quant');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Quantização concluída'),{timeout:120000});
 assert.equal(await page.locator('.palette-row').count(),4);
 await page.locator('#aspect').evaluate(el=>{el.closest('details').open=false});
 for(const [width,height] of [[3840,2160],[1920,1080],[1440,900],[1280,720],[900,800],[390,844]]){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(100);await page.evaluate(()=>{document.querySelector('.panel').scrollTop=0;document.querySelector('.aside-scroll').scrollTop=0});
  const layout=await page.evaluate(()=>{
   const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom}};
   const aside=document.querySelector('aside'),main=document.querySelector('main'),panel=document.querySelector('.panel');
   return {pageWidth:document.documentElement.scrollWidth,bodyHeight:document.body.scrollHeight,actions:['quant','export','rom','png','resized'].map(rect),mainBottom:main.getBoundingClientRect().bottom,asideHeight:aside.getBoundingClientRect().height,sideScroll:aside.querySelector('.aside-scroll').scrollHeight,sideVisible:aside.querySelector('.aside-scroll').clientHeight,panelOverflow:getComputedStyle(panel).overflowY,groups:document.querySelectorAll('.control-group').length,paletteRows:[...document.querySelectorAll('.palette-row')].map(el=>Math.round(el.getBoundingClientRect().top))}
  });
  assert.equal(layout.groups,5);if(width===3840)assert.equal(new Set(layout.paletteRows).size,1,'4K palettes should share a row');assert.ok(layout.pageWidth<=width+1,'horizontal page overflow '+width);
  if(width>1000){
   assert.ok(layout.bodyHeight<=height+1,'desktop page grows beyond viewport');
   for(const action of layout.actions){assert.ok(action.top>=0);assert.ok(action.bottom<=height,'action clipped at '+width)}
   assert.equal(layout.panelOverflow,'auto');
  }
  await page.screenshot({path:path.join(out,'layout-'+width+'x'+height+'.png'),fullPage:true});
 }

 await page.evaluate(async()=>{await py.runPythonAsync("import rom_test\ndef _notice_budget_fixture(*args,**kwargs):\n    raise ValueError('671 tiles únicos excedem o orçamento de 448. Ative a substituição de tiles similares.')\nrom_test.build_test_rom=_notice_budget_fixture");document.querySelector('#rommode').value='static'});
 await page.click('#rom');await page.waitForFunction(()=>document.querySelector('#status').classList.contains('warning'));
 const notice=await page.locator('#status').innerText();assert.match(notice,/671.*448/);assert.match(notice,/quantize novamente/);assert.doesNotMatch(notice,/Traceback|ValueError|_pyodide|File "/);
 assert.equal(await page.locator('#png').isDisabled(),false);
assert.deepEqual(errors,[]);console.log('Actual Pyodide conversion: rare priority preserved, palette usage, pixel indices, map and stale-data invalidation passed');}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

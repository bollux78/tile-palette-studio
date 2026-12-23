const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const root=path.resolve(__dirname,'..'),origin='https://example.github.io'
class El{
 constructor(){this.children=[];this.listeners={};this.isConnected=false}
 addEventListener(n,f){this.listeners[n]=f}
 replaceChildren(...els){for(const e of this.children)e.isConnected=false;this.children=els;for(const e of els)e.isConnected=true}
 showModal(){this.open=true}
 close(){this.open=false;this.listeners.close()}
 focus(){this.focused=true}
}
const els=Object.fromEntries(['romPreview','previewMount','previewClose','previewName'].map(n=>[n,new El()]))
const messages=[],window={}
const document={getElementById:n=>els[n],createElement:n=>Object.assign(new El(),n==='iframe'?{contentWindow:{postMessage:(data,target)=>messages.push({data,target})}}:{})}
vm.runInNewContext(fs.readFileSync(path.join(root,'rom-preview.js'),'utf8'),{window,document,location:{origin}})
assert.equal(els.previewMount.children.length,0)
const files=[new File([Uint8Array.of(1,2,3)],'part-01.bin'),new File([Uint8Array.of(4,5)],'part-02.bin')]
const buttons=files.map(window.makeRomTestButton)
for(let i=0;i<2;i++){
 buttons[i].onclick();assert.equal(els.romPreview.open,true);assert.equal(els.previewName.textContent,files[i].name)
 const frame=els.previewMount.children[0];assert.equal(frame.src,'rom-preview.html?v=2')
 frame.listeners.load();assert.equal(messages[i].data.file,files[i]);assert.equal(messages[i].target,origin)
 els.previewClose.onclick();assert.equal(els.previewMount.children.length,0);assert.equal(buttons[i].focused,true)
}
const parent={},status={hidden:false},scripts=[],listeners={}
const ctx={File,parent,location:{origin},document:{getElementById:()=>status,createElement:()=>({}),head:{appendChild:x=>scripts.push(x)}},setTimeout:()=>1,clearTimeout:()=>{}}
ctx.window=ctx;ctx.addEventListener=(n,f)=>listeners[n]=f
const source=fs.readFileSync(path.join(root,'rom-preview.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
vm.runInNewContext(source,ctx)
const event={source:parent,origin,data:messages[1].data}
listeners.message({...event,origin:'https://wrong.example'});assert.equal(scripts.length,0)
listeners.message(event);listeners.message(event);assert.equal(scripts.length,1)
assert.equal(ctx.EJS_gameUrl,files[1]);assert.equal(ctx.EJS_gameName,'part-02')
assert.equal(ctx.EJS_core,'segaMD');assert.equal(ctx.EJS_controlScheme,'segaCD');assert.equal(ctx.EJS_threads,false)
assert.equal(scripts[0].src,'https://cdn.emulatorjs.org/4.2.3/data/loader.js')
ctx.EJS_ready();assert.equal(status.hidden,true)
scripts[0].onerror();assert.equal(status.hidden,false);assert.match(status.textContent,/Não foi possível/)
console.log('PASS lazy preview, multipart ROM handoff, close/reopen, origin validation, File identity, pinned core loader and failure state')

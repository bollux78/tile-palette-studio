const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
class El {
 constructor(value=''){this.value=value;this.dataset={};this.style={};this.listeners={};this.classList={add(){},remove(){},toggle(){}};this.checked=false;this.disabled=false;this.hidden=false;this.textContent='';this.attrs={};}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f)}
 dispatchEvent(e){e.target??=this;this['on'+e.type]?.(e);for(const f of this.listeners[e.type]||[])f(e);return true}
 getContext(){return {}}
 closest(){return null}
 removeAttribute(a){delete this.attrs[a];if(a==='src')delete this.src}
 getAttribute(a){return this.attrs[a]??null}
}
const html=fs.readFileSync('index.html','utf8'),els={};
for(const m of html.matchAll(/<(input|select|button|span|div|img|canvas|dialog|output|p|small)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const [tag,kind,id]=m,e=els[id]=new El(tag.match(/\bvalue="([^"]*)"/)?.[1]??'');e.checked=/\bchecked\b/.test(tag);e.disabled=/\bdisabled\b/.test(tag);e.min=tag.match(/\bmin="([^"]*)"/)?.[1];e.max=tag.match(/\bmax="([^"]*)"/)?.[1];if(kind==='select'){const opts=html.slice(m.index+tag.length).split('</select>')[0];e.value=(opts.match(/<option[^>]*value="([^"]+)"[^>]*selected/)||opts.match(/<option[^>]*value="([^"]+)"/)||[])[1]??'';}}
const events=new El();global.window=global;global.document={getElementById:id=>{if(!els[id])els[id]=new El();return els[id]},querySelectorAll:()=>[],currentScript:{src:'http://localhost/native-ui.js'},addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events)};global.addEventListener=()=>{};global.dispatchEvent=()=>{};global.requestAnimationFrame=f=>f();global.innerHeight=800;global.fetch=async()=>({ok:false});global.Event=class {constructor(type){this.type=type}preventDefault(){this.defaultPrevented=true}};global.CustomEvent=class extends Event{constructor(type,{detail}){super(type);this.detail=detail}};
let locks={},priorities=[];global.setupPaletteInspector=()=>({clear(){},update(){},locks:()=>locks,priorities:()=>priorities,noDitherColors:()=>[]});
let currentWorker;class TestWorker {constructor(){currentWorker=this;this.dead=false}postMessage({id,image,config,platform}){setImmediate(()=>{if(this.dead)return;if(TestWorker.crash){TestWorker.crash=false;this.onerror?.();return}try{const result=StudioCore.quantize(image,config,platform);delete result.prepared;this.onmessage({data:{id,result}})}catch(e){this.onmessage({data:{id,error:e.message}})}})}terminate(){this.dead=true}}global.Worker=TestWorker;
for(const f of ['pixel-renderer','studio-kernels','native-random','native-dither-tables','native-gamut','native-tiles','native-core','native-image','clipboard','studio-errors','native-ui','app'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'),{filename:f});
const make=async(w,h,k)=>{const data=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++)data.set([(i*3+k)%256,(i*7+k)%256,(i*13+k)%256,255],i*4);return new File([await StudioImage.png({width:w,height:h,data})],k+'.png',{type:'image/png'})};
const quant=async()=>{await els.quant.onclick();assert(!els.quant.disabled,els.status.textContent);assert(StudioNativeState.getResult(),els.status.textContent);return StudioNativeState.getResult()};
(async()=>{
 await loadFile(await make(844,311,1));els.width.value='304';els.height.value='112';els.centerCanvas.checked=true;els.ratio.checked=true;els.iterations.value='40';els.palettes.value='3';els.brightness.value='20';els.transparent.checked=true;els.strength.value='.68';els.background.value='#003300';
 const r=await quant();assert.equal(r.width,304);assert.equal(r.height,112);console.log('PASS exact screenshot settings, 40 iterations');
 let oldBytes=StudioNativeState.previewBase64();await loadFile(await make(48,32,2));assert(!StudioNativeState.getResult());assert.equal(StudioNativeState.previewBase64(),'');assert.equal(StudioNativeState.getPrepared(),null);assert.equal(els.stats.textContent,'');assert.equal(els.width.value,48);assert.equal(els.height.value,32);
 await quant();assert.notEqual(StudioNativeState.previewBase64(),oldBytes);console.log('PASS next image, no reload; stale caches cleared');
 const pasteEvent=new Event('paste');pasteEvent.clipboardData={items:[],files:[await make(64,32,3)]};document.dispatchEvent(pasteEvent);while(els.quant.disabled)await new Promise(r=>setTimeout(r,10));await quant();assert.equal(StudioNativeState.getResult().width,64);console.log('PASS new image via clipboard');
 const inputFile=await make(32,48,4);els.file.files=[inputFile];els.file.dispatchEvent(new Event('change'));while(els.quant.disabled)await new Promise(r=>setTimeout(r,10));await quant();assert.equal(StudioNativeState.getResult().height,48);console.log('PASS new image via file input');
 els.videomode.value='interlace';els.videomode.dispatchEvent(new Event('change'));assert.equal(els.width.value,320);assert.equal(els.height.value,448);await loadFile(await make(32,32,5));assert.equal(els.preset.value,'320x448i');assert.equal(els.height.value,448);els.iterations.value='1';await quant();console.log('PASS new image while in 448i');
 els.preset.value='original';els.preset.dispatchEvent(new Event('change'));assert.equal(els.videomode.value,'progressive');await quant();console.log('PASS Original leaves forced 448i dimensions');
 locks={'3:15':'#222222','0:1':'#444444'};priorities=['#222222','#444444','#666666'];els.palettes.value='1';els.colors.value='2';await quant();assert.deepEqual(Object.keys(StudioNativeState.getResult().settings.palette_locks),['0:1']);assert.equal(StudioNativeState.getResult().settings.priority_colors.length,1);console.log('PASS incompatible saved locks/priorities not sent in reduced palette');
 TestWorker.crash=true;await els.quant.onclick();assert(!els.quant.disabled);assert(!StudioNativeState.getResult());assert.match(els.status.textContent,/falhou/);await quant();console.log('PASS worker failure followed by retry without reload');
 // Same image picked again after input is cleared.
 els.file.files=[inputFile];els.file.dispatchEvent(new Event('change'));while(els.quant.disabled)await new Promise(r=>setTimeout(r,10));await quant();assert.equal(StudioNativeState.getResult().height,48);console.log('PASS same input can be chosen again');
})().catch(e=>{console.error(e);process.exitCode=1});

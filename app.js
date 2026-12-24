'use strict';
const $=id=>document.getElementById(id);let engineReady=false,source=null,sourceName='',result=false,busy=false,origW=0,origH=0,adjusting=false,loadRevision=0,loading=false;
const status=(s,kind='')=>{$('status').textContent=s;$('status').className='status '+kind};
const basename=s=>s.replace(/\.[^.]+$/,'').replace(/[^\w-]/g,'_')||'art';
function dataUrl(bytes,type='image/png'){const b=new Blob([bytes],{type});return URL.createObjectURL(b)}
function setImg(id,url){const img=$(id);if(img.dataset.url?.startsWith('blob:'))URL.revokeObjectURL(img.dataset.url);img.src=url;img.dataset.url=url;applyZoom()}
function applyZoom(){const z=Number($('zoom').value);$('zoomlabel').textContent=z+'×';for(const id of ['before','after']){const im=$(id),fieldScale=$('previewpixels').value==='native'?1:Number(im.dataset.fieldScale||1);im.style.width=im.dataset.w?Number(im.dataset.w)*z*fieldScale*($('previewpixels').value==='native'?1:Number(im.dataset.par||1))+'px':'auto';im.style.height=im.dataset.h?Number(im.dataset.h)*z*fieldScale+'px':'auto';const view=im.closest('.viewport');if(view){const imageHeight=Number(im.dataset.h)||224;view.style.height=Math.min(imageHeight*z*fieldScale,Math.max(240,Math.floor(window.innerHeight*.70)))+'px'}}window.dispatchEvent(new Event('preview-zoom'));}
$('previewpixels').onchange=()=>applyZoom();
// Both previews show the same image coordinates when zooming or panning.
const viewports=[...document.querySelectorAll('.viewport')];
let syncingScroll=false,previousZoom=Number($('zoom').value);
function syncViewport(origin){
  if(syncingScroll)return;
  syncingScroll=true;
  const maxX=Math.max(0,origin.scrollWidth-origin.clientWidth);
  const maxY=Math.max(0,origin.scrollHeight-origin.clientHeight);
  const rx=maxX?origin.scrollLeft/maxX:0,ry=maxY?origin.scrollTop/maxY:0;
  for(const other of viewports){
    if(other===origin)continue;
    other.scrollLeft=rx*Math.max(0,other.scrollWidth-other.clientWidth);
    other.scrollTop=ry*Math.max(0,other.scrollHeight-other.clientHeight);
  }
  requestAnimationFrame(()=>{syncingScroll=false});
}
function changeZoom(next,origin=viewports[0],anchorX=origin.clientWidth/2,anchorY=origin.clientHeight/2){
  const previous=previousZoom;
  next=Math.max(Number($('zoom').min),Math.min(Number($('zoom').max),next));
  if(next===previous)return;
  const x=origin.scrollLeft+anchorX,y=origin.scrollTop+anchorY;
  $('zoom').value=String(next);
  applyZoom();
  previousZoom=next;
  origin.scrollLeft=x*next/previous-anchorX;
  origin.scrollTop=y*next/previous-anchorY;
  syncViewport(origin);
}
$('zoom').oninput=()=>{
  const next=Number($('zoom').value);
  $('zoom').value=String(previousZoom);
  changeZoom(next);
};
window.addEventListener('resize',()=>{applyZoom();syncViewport(viewports[0])});
viewports.forEach(view=>{
  view.addEventListener('scroll',()=>syncViewport(view),{passive:true});
  view.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=view.getBoundingClientRect();
    changeZoom(previousZoom+(e.deltaY<0?1:-1),view,e.clientX-rect.left,e.clientY-rect.top);
  },{passive:false});
});
$('strength').oninput=()=>$('strengthlabel').textContent=$('strength').value;
$('iterations').oninput=()=>$('iterationslabel').textContent=$('iterations').value;
let cropBitmap=null,cropSelection=null,cropStart=null,cropPointer=null;
const cropCanvas=$('cropCanvas'),cropContext=cropCanvas.getContext('2d');
function cropPoint(e){const r=cropCanvas.getBoundingClientRect();return {x:Math.max(0,Math.min(origW,Math.round((e.clientX-r.left)*origW/r.width))),y:Math.max(0,Math.min(origH,Math.round((e.clientY-r.top)*origH/r.height)))}}
function drawCrop(){
  cropContext.clearRect(0,0,cropCanvas.width,cropCanvas.height);
  if(!cropBitmap)return;
  cropContext.drawImage(cropBitmap,0,0,cropCanvas.width,cropCanvas.height);
  const b=cropSelection,valid=b&&b[2]>b[0]&&b[3]>b[1];$('applyCrop').disabled=!valid;
  $('cropInfo').textContent=valid?`Área selecionada: ${b[2]-b[0]} × ${b[3]-b[1]} pixels`:'Arraste para selecionar uma área.';
  if(!valid)return;
  const sx=cropCanvas.width/origW,sy=cropCanvas.height/origH,x=b[0]*sx,y=b[1]*sy,w=(b[2]-b[0])*sx,h=(b[3]-b[1])*sy;
  cropContext.fillStyle='rgba(0,0,0,.55)';cropContext.beginPath();cropContext.rect(0,0,cropCanvas.width,cropCanvas.height);cropContext.rect(x,y,w,h);cropContext.fill('evenodd');
  cropContext.strokeStyle='#fff';cropContext.lineWidth=2;cropContext.strokeRect(x,y,w,h);
}
$('openCrop').onclick=async()=>{if(!source||busy)return;try{cropBitmap?.close();cropBitmap=await createImageBitmap(new Blob([source]));const scale=Math.min(1,1200/origW,800/origH);cropCanvas.width=Math.max(1,Math.round(origW*scale));cropCanvas.height=Math.max(1,Math.round(origH*scale));cropStart=null;cropPointer=null;try{cropSelection=editOptions().crop}catch{cropSelection=null}drawCrop();$('cropDialog').showModal()}catch(e){status('Não foi possível abrir o recorte: '+e.message,'error')}};
cropCanvas.onpointerdown=e=>{if(e.button!==0||cropPointer!==null)return;e.preventDefault();cropPointer=e.pointerId;cropStart=cropPoint(e);cropCanvas.setPointerCapture(e.pointerId);cropSelection=null;drawCrop()};
cropCanvas.onpointermove=e=>{if(cropPointer!==e.pointerId||!cropStart)return;const p=cropPoint(e);cropSelection=[Math.min(cropStart.x,p.x),Math.min(cropStart.y,p.y),Math.max(cropStart.x,p.x),Math.max(cropStart.y,p.y)];drawCrop()};
cropCanvas.onpointerup=e=>{if(cropPointer!==e.pointerId)return;cropCanvas.onpointermove(e);cropStart=null;cropPointer=null;if(cropCanvas.hasPointerCapture(e.pointerId))cropCanvas.releasePointerCapture(e.pointerId)};
cropCanvas.onpointercancel=()=>{cropStart=null;cropPointer=null;cropSelection=null;drawCrop()};
$('cancelCrop').onclick=()=>$('cropDialog').close();
$('cropDialog').addEventListener('close',()=>{cropBitmap?.close();cropBitmap=null;cropStart=null;cropPointer=null});
$('applyCrop').onclick=()=>{const b=cropSelection;if(!b||b[2]<=b[0]||b[3]<=b[1])return;$('cropx').value=b[0];$('cropy').value=b[1];$('cropw').value=b[2]-b[0];$('croph').value=b[3]-b[1];$('crop').checked=true;$('crop').onchange();$('cropDialog').close();if(engineReady)$('previewEdits').onclick()};
function pixelAspect(){
 if(!$('aspect').checked)return 1;
 const w=Number($('width').value),h=Number($('height').value),mode=$('rommode').value;const il=$('videomode').value==='interlace',native=[256,320].includes(w)&&(mode==='static'||(mode==='auto'&&h===(il?448:224)));const screenW=native?w:Number($('romscreen').value),screenH=il?448:224;
 const profile=$('aspectprofile').value;
 if(profile==='custom'){const par=Number($('parcustom').value);if(!Number.isFinite(par)||par<.25||par>4)throw Error('Aspecto personalizado: use um valor entre 0,25 e 4.');return par}
 return (4/3)*(profile==='active'?screenH:($('videomode').value==='interlace'?480:240))/screenW;
}
function resizeOptions(){return {interlace:$('videomode').value==='interlace',width:Number($('width').value),height:Number($('height').value),resize:$('resize').value,keep_aspect:$('ratio').checked,fit_mode:$('centerCanvas').checked?'canvas':$('fitmode').value,pixel_aspect:pixelAspect(),background:$('background').value,transparent:$('transparent').checked}}
function updateAspectControls(){
 $('aspectprofile').disabled=busy||loading||!$('aspect').checked;
 $('parcustom').disabled=busy||loading||!$('aspect').checked||$('aspectprofile').value!=='custom';
 $('fitmode').disabled=busy||loading||$('centerCanvas').checked||!$('ratio').checked;
 try{$('aspectinfo').textContent=$('aspect').checked?'Prévia de TV · pixel '+pixelAspect().toFixed(3)+' : 1 · PNG/ROM permanecem na resolução escolhida.':'Correção desligada · pixels quadrados.'}catch(e){$('aspectinfo').textContent=e.message}
}
$('aspect').onchange=()=>{if($('aspect').checked)$('ratio').checked=true;invalidateEdits()};
$('ratio').onchange=()=>{if(!$('ratio').checked)$('aspect').checked=false;invalidateEdits()};
for(const id of ['aspectprofile','parcustom','fitmode','resize','background','transparent'])$(id).addEventListener('change',()=>invalidateEdits());
function editOptions(){
  const crop=$('crop').checked;
  const x=Number($('cropx').value),y=Number($('cropy').value),w=Number($('cropw').value),h=Number($('croph').value);
  if(crop&&(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||x+w>origW||y+h>origH))throw Error('Recorte fora dos limites da imagem original.');
  return {jpeg_cleanup:$('jpegcleanup').checked?Number($('jpegstrength').value)/100:0,crop:crop?[x,y,x+w,y+h]:null,brightness:Number($('brightness').value)/100,contrast:Number($('contrast').value)/100,sharpness:Number($('sharpness').value)/100};
}
function clearResult(options={}){
 paletteInspector.clear(options);result=false;window.StudioNativeState?.clearResult?.();
 const after=$('after');if(after.dataset.url?.startsWith('blob:'))URL.revokeObjectURL(after.dataset.url);
 after.removeAttribute('src');delete after.dataset.url;delete after.dataset.w;delete after.dataset.h;$('stats').textContent='';
}
function invalidateEdits(options={}){clearResult(options);enable();status('Ajustes alterados. Atualize a prévia ou quantize novamente.');}
function resetEdits(){$('jpegcleanup').checked=false;$('jpegstrength').value=50;$('jpegstrengthlabel').textContent='50';$('jpegstrength').disabled=true;for(const id of ['brightness','contrast','sharpness']){$(id).value=100;$(id+'label').textContent='100'}$('crop').checked=false;$('cropx').value=0;$('cropy').value=0;$('cropw').value=origW||1;$('croph').value=origH||1;}
for(const id of ['brightness','contrast','sharpness'])$(id).oninput=()=>{$(id+'label').textContent=$(id).value;invalidateEdits()};
for(const id of ['crop','cropx','cropy','cropw','croph'])$(id).onchange=()=>{if($('preset').value==='original'&&source){try{const e=editOptions();setDims(e.crop?e.crop[2]-e.crop[0]:origW,e.crop?e.crop[3]-e.crop[1]:origH)}catch{}}invalidateEdits()};
$('jpegcleanup').onchange=()=>invalidateEdits();
$('jpegstrength').oninput=()=>{$('jpegstrengthlabel').textContent=$('jpegstrength').value;invalidateEdits()};
$('resetEdits').onclick=()=>{if(busy)return;resetEdits();if(source){if($('preset').value==='original')setDims(origW,origH);$('before').dataset.par=1;$('before').dataset.fieldScale=1;setImg('before',dataUrl(source));$('before').dataset.w=origW;$('before').dataset.h=origH;applyZoom();invalidateEdits()}};
function setDims(w,h){adjusting=true;$('width').value=w;$('height').value=h;adjusting=false}
// Manual dimensions follow the source/crop ratio, never the rounded output ratio.
function linkDimensions(changed){
 if(adjusting||!$('ratio').checked||!origW||!origH)return;
 const value=Number($(changed).value);
 if(!Number.isInteger(value)||value<1)return;
 let w=origW,h=origH;
 try{const crop=editOptions().crop;if(crop){w=crop[2]-crop[0];h=crop[3]-crop[1]}}catch{return}
 const other=changed==='width'?'height':'width';
 const computed=Math.max(1,Math.round(changed==='width'?value*h/w:value*w/h));
 if(!Number.isSafeInteger(computed))return;
 adjusting=true;$(other).value=computed;adjusting=false;
}
for(const id of ['width','height']){
 const change=()=>{if(adjusting)return;$('preset').value='original';linkDimensions(id);invalidateEdits()};
 $(id).oninput=change;$(id).onchange=change;
}
function enableInterlaceAspect(){if(!$('aspect').checked)$('aspectprofile').value='frame240';$('aspect').checked=true;$('ratio').checked=true;$('centerCanvas').checked=false;$('rommode').value='auto';}
$('preset').onchange=()=>{if(!origW)return;const v=$('preset').value;if(v==='original'){const e=editOptions();$('videomode').value='progressive';setDims(e.crop?e.crop[2]-e.crop[0]:origW,e.crop?e.crop[3]-e.crop[1]:origH)}else {const il=v.endsWith('i');$('videomode').value=il?'interlace':'progressive';const [w,h]=v.replace(/i$/,'').split('x').map(Number);if(il)enableInterlaceAspect();setDims(w,h)}};
$('videomode').onchange=()=>{const il=$('videomode').value==='interlace',current=Number($('width').value);if(il){const w=[256,320].includes(current)?current:320;setDims(w,448);$('preset').value=w+'x448i';enableInterlaceAspect();}else{if([256,320].includes(current))setDims(current,224);$('preset').value='original';}invalidateEdits();};
for(const id of ['preset','romscreen','rommode'])$(id).addEventListener('change',()=>invalidateEdits());
const enable=()=>{const locked=busy||loading;$('jpegcleanup').disabled=locked;$('jpegstrength').disabled=locked||!$('jpegcleanup').checked;$('paste').disabled=locked;$('quant').disabled=!engineReady||!source||locked;for(const id of ['export','png','rom'])$(id).disabled=!result||locked;$('resized').disabled=!source||!engineReady||locked;$('previewEdits').disabled=!source||!engineReady||locked;$('openCrop').disabled=!source||locked;for(const id of ['brightness','contrast','sharpness','crop','cropx','cropy','cropw','croph','resetEdits','aspect','ratio'])$(id).disabled=locked;for(const id of ['file','preset','videomode','width','height','centerCanvas','resize','background','transparent','palettes','colors','iterations','conversion','emersonpattern','emersonflat','dither','pairstrength','pairdistance','pairorder','strength','base','budget','lossytiles','rommode','romscreen','romcompress'])$(id).disabled=locked;$('dither').disabled=locked||$('conversion').value==='emerson';updateAspectControls()};
async function loadFile(file,isExample=false){
 if(!file||busy)return false;const ext=(file.name.split('.').pop()||'').toLowerCase();if(!['png','bmp','gif','webp','jpg','jpeg','avif'].includes(ext)){status('Formato não suportado.','error');return false;}
 const revision=++loadRevision;loading=true;enable();status('Carregando imagem…');
 try{const bytes=new Uint8Array(await file.arrayBuffer());if(revision!==loadRevision)return false;const decoded=await StudioImage.decode(bytes);if(revision!==loadRevision)return false;
 source=bytes;sourceName=basename(file.name);clearResult();$('memorial').hidden=!isExample;origW=decoded.width;origH=decoded.height;window.StudioNativeState?.setDecoded(source,decoded);resetEdits();
 const il=$('videomode').value==='interlace';
 if(il){const w=[256,320].includes(Number($('width').value))?Number($('width').value):320;setDims(w,448);$('preset').value=w+'x448i';}
 else {setDims(origW,origH);$('preset').value='original';}$('fileinfo').textContent=`${file.name} · ${origW} × ${origH} · ${(file.size/1024).toFixed(1)} KiB`;
 const url=URL.createObjectURL(file);$('before').dataset.par=1;$('before').dataset.fieldScale=1;setImg('before',url);$('before').dataset.w=origW;$('before').dataset.h=origH;$('after').removeAttribute('src');$('after').dataset.w='';$('after').dataset.h='';applyZoom();window.studioSourceFile=file;window.dispatchEvent(new CustomEvent('studio-source-loaded',{detail:{file,isExample}}));status('Imagem carregada. Ajuste as opções e clique em Quantizar.');enable();return true;
 }catch(e){if(revision!==loadRevision)return false;status('Não foi possível decodificar a imagem: '+e.message,'error');return false;}finally{if(revision===loadRevision){loading=false;enable();}}
}
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';loadFile(f)};const drop=$('drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');loadFile(e.dataTransfer.files[0])};
setupImageClipboard({button:$('paste'),onImage:file=>loadFile(file),isBusy:()=>busy||loading,onStatus:status});
async function loadExample(){try{const response=await fetch('cholirede.png?v=example-1',{cache:'no-store'});if(!response.ok)throw Error('imagem de exemplo não publicada');const blob=await response.blob();if(source||loading||loadRevision)return;const example=new File([blob],'cholirede.png',{type:'image/png'});if(!await loadFile(example,true)||window.studioSourceFile!==example)return;$('preset').value='320x224';setDims(320,224);$('fileinfo').textContent+=' · exemplo';}catch(e){console.info('Exemplo indisponível:',e.message)}}
function validate(){const w=Number($('width').value),h=Number($('height').value);if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>16000000)throw Error('Dimensões inválidas (máximo 8192 por eixo e 16 MP).');if($('videomode').value==='interlace'&&(![256,320].includes(w)||h!==448))throw Error('Entrelaçado requer Mega Drive 256×448 ou 320×448.');const base=Number($('base').value),budget=Number($('budget').value);if(base>=2048||budget<1)throw Error('Orçamento ou tile inicial inválido.');return {interlace:$('videomode').value==='interlace',palette_locks:Object.fromEntries(Object.entries(paletteInspector.locks()).filter(([key])=>{const [p,i]=key.split(':').map(Number);return p<Number($('palettes').value)&&i<Number($('colors').value)})),priority_colors:paletteInspector.priorities().slice(0,Math.max(0,Number($('colors').value)-1)),no_dither_colors:paletteInspector.noDitherColors(),edits:editOptions(),pixel_aspect:pixelAspect(),fit_mode:$('centerCanvas').checked?'canvas':$('fitmode').value,width:w,height:h,palettes:Number($('palettes').value),colors:Number($('colors').value),iterations:Number($('iterations').value),conversion:$('conversion').value,emerson_pattern:$('emersonpattern').value,emerson_flat:$('emersonflat').checked,pair_strength:Number($('pairstrength').value)/100,dither:$('dither').value,pair_distance:Number($('pairdistance').value),pair_order:$('pairorder').value,dither_strength:Number($('strength').value),transparent:$('transparent').checked,background:$('background').value,base_tile:base,vram_budget_tiles:budget,allow_lossy_tiles:$('lossytiles').checked,resize:$('resize').value,keep_aspect:$('ratio').checked}}
function download(bytes,name,mime){const url=dataUrl(bytes,mime);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function work(fn,action=''){if(busy||loading)return;busy=true;enable();await new Promise(r=>setTimeout(r,60));try{await fn()}catch(e){console.error(e);const notice=describeStudioError(e,{action,platform:'md'});status(notice.message,notice.kind)}finally{busy=false;enable()}}
const paletteInspector=setupPaletteInspector({onChange:options=>{if(source)invalidateEdits(options)},isBusy:()=>busy||loading,maxColors:()=>Number($('colors').value)-1});
loadExample();
setupNativeStudio('md');

$('conversion').addEventListener('change',()=>{$('paircontrols').hidden=$('conversion').value!=='pairs';$('emersoncontrols').hidden=$('conversion').value!=='emerson';$('dither').disabled=$('conversion').value==='emerson'});$('centerCanvas').addEventListener('change',()=>{if($('centerCanvas').checked)$('rommode').value='auto';invalidateEdits();});

$('pairstrength').oninput=()=>{$('pairmixvalue').textContent=$('pairstrength').value+'%'};$('pairdistance').oninput=()=>{$('pairdistancevalue').textContent=$('pairdistance').value};


for(const id of ['palettes','colors','iterations','conversion','emersonpattern','emersonflat','dither','pairstrength','pairdistance','pairorder','strength','base','budget','lossytiles'])$(id).addEventListener('change',()=>{if(source)invalidateEdits()});

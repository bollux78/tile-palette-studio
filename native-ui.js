/* Shared browser integration. Source images stay local; all computation is native JS. */
(function(root){'use strict';
const base=new URL('.',document.currentScript.src);
root.setupNativeStudio=function(platform){
 let decodedSource=null,decoded=null,preparedKey=null,prepared=null,previewPNG=null,worker=null,workerId=0;const pending=new Map();
 function stopWorker(error){
  worker?.terminate();worker=null;
  for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(error);}pending.clear();
 }
 function startWorker(){try{
  const current=new Worker(new URL('native-worker.js?v=interlace-20261213',base));worker=current;
  current.onmessage=({data})=>{if(worker!==current)return;const entry=pending.get(data.id);if(!entry)return;pending.delete(data.id);clearTimeout(entry.timer);data.error?entry.reject(Error(data.error)):entry.resolve(data.result);};
  current.onerror=()=>{if(worker===current)stopWorker(Error('O processamento em segundo plano falhou. Tente quantizar novamente.'));};
  current.onmessageerror=current.onerror;
 }catch{worker=null;}}
 startWorker();
 async function quantize(image,config){
  if(!worker)startWorker();
  if(!worker)return root.StudioCore.quantize(image,config,platform);
  return new Promise((resolve,reject)=>{
   const id=++workerId,timer=setTimeout(()=>stopWorker(Error('A quantização excedeu 3 minutos. Reduza a resolução ou as iterações e tente novamente.')),180000);
   pending.set(id,{resolve,reject,timer});
   try{worker.postMessage({id,image,config,platform});}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}
  });
 }
 async function prepareSource(options=resizeOptions(),edits=editOptions()){
  if(!source)throw Error('Carregue uma imagem.');const sourceAtStart=source;if(decodedSource!==sourceAtStart){const image=await root.StudioImage.decode(sourceAtStart);if(source!==sourceAtStart)throw Error('Imagem alterada. Atualize a prévia ou quantize novamente.');decoded=image;decodedSource=sourceAtStart;preparedKey=null;}
  const key=JSON.stringify([options,edits]);if(preparedKey!==key){prepared=root.StudioImage.resize(root.StudioImage.prepare(decoded,edits),options);preparedKey=key;}return prepared;
 }
 async function showPrepared(image,options){$('before').dataset.w=image.width;$('before').dataset.h=image.height;$('before').dataset.par=options.pixel_aspect;$('before').dataset.fieldScale=options.interlace?0.5:1;setImg('before',dataUrl(await root.StudioImage.png(image)));}
 function inspector(r){const p=r.settings.palettes,c=r.settings.colors,tx=r.pw/8,usage=Array.from({length:p},()=>Array(c).fill(0));for(let y=0;y<r.ph;y++)for(let x=0;x<r.pw;x++){const pal=r.tilePalettes[Math.floor(y/8)*tx+Math.floor(x/8)];usage[pal][r.indices[y*r.pw+x]]++;}
  let binary='';for(let i=0;i<r.indices.length;i+=8192)binary+=String.fromCharCode(...r.indices.subarray(i,i+8192));
  return {palettes:Array.from({length:p},(_,i)=>Array.from({length:c},(_,j)=>Array.from(r.palettes.subarray((i*c+j)*3,(i*c+j+1)*3)))),tiles:Array.from({length:r.ph/8},(_,y)=>Array.from(r.tilePalettes.subarray(y*tx,(y+1)*tx))),width:r.pw,height:r.ph,indices:btoa(binary),usage};
 }
 $('previewEdits').onclick=()=>work(async()=>{const options=resizeOptions(),image=await prepareSource(options);await showPrepared(image,options);status('Prévia preparada com os ajustes de imagem e aspecto. Quantize para atualizar o resultado.');});
 $('quant').onclick=()=>work(async()=>{if(!source)return;if(typeof clearResult==='function')clearResult();else {result=false;previewPNG=null;}const originalSource=source,options=validate();status('Processando imagem…');const image=await prepareSource(options,options.edits),start=performance.now(),r=await quantize(image,options);if(source!==originalSource)return;r.prepared=image;const encoded=await root.StudioImage.png({width:r.width,height:r.height,data:r.preview});if(source!==originalSource)return;result=r;previewPNG=encoded;paletteInspector.update(inspector(r));$('after').dataset.par=options.pixel_aspect;$('after').dataset.fieldScale=options.interlace?0.5:1;$('after').dataset.w=r.width;$('after').dataset.h=r.height;setImg('after',dataUrl(previewPNG));await showPrepared(image,options);applyZoom();
  const opt=r.optimized;$('stats').textContent=`${opt.original_positions} posições${r.settings.interlace?' · tiles 8×16 · 448i':''} · ${opt.unique_count} tiles únicos (${opt.lossless_unique} sem perda) · ${opt.lossy_merges} substituições · erro RGB² ${r.mean_squared_error.toFixed(2)}`;
  root.StudioNativeState.lastQuantizationMs=performance.now()-start;
  status(r.settings.interlace?(opt.fits_budget?'Quantização concluída · 448i. Pronto para ROM estática.':'Quantização concluída · 448i excede 767 tiles 8×16. Ative Substituir tiles similares e quantize novamente.') :opt.fits_budget?'Quantização concluída. Tilemap otimizado pronto para exportação.':platform==='sms'?'Quantização concluída. O pacote estático excede o orçamento. A ROM com rolagem verificará se cada região cabe na VRAM; se não couber, ative a substituição por similares e quantize novamente.':'Quantização concluída. O pacote SGDK excede o orçamento de tiles, mas a ROM de rolagem pode utilizar a imagem completa.','ok');
 });
 $('png').onclick=()=>{if(result&&previewPNG)download(previewPNG,sourceName+'_pal.png','image/png');};
 $('resized').onclick=()=>work(async()=>{const image=await prepareSource();download(await root.StudioImage.png(image),sourceName+'_resized.png','image/png');status('PNG preparado e redimensionado exportado.','ok');});
 $('export').onclick=()=>work(async()=>{if(!result)return;status(platform==='sms'?'Gerando arquivos Master System…':'Gerando arquivos SGDK…');const files=await root.StudioAssets.exportFiles(result,sourceName+'_pal',platform),bytes=await root.StudioZip.zip(files);download(bytes,sourceName+(platform==='sms'?'_sms.zip':'_sgdk.zip'),'application/zip');status(platform==='sms'?'Pacote Master System exportado com sucesso.':'Pacote SGDK exportado com sucesso.','ok');});
 $('rom').onclick=()=>work(async()=>{if(!result)return;status(platform==='sms'?'Gerando ROM de teste Master System…':'Gerando ROM de teste Mega Drive…');const {bytes,info}=await root.StudioROM.build(result,{platform,mode:$('rommode').value,screenWidth:platform==='md'?Number($('romscreen').value):256,compression:$('romcompress').checked?'auto':'off'});root.StudioNativeState.lastRomInfo=info;const scroll=info.mode==='scroll'||(platform==='md'&&info.image_size!==undefined);
  download(bytes,sourceName+(platform==='sms'?(scroll?'_master_system_scroll.sms':'_master_system.sms'):(info.interlace?'_megadrive_448i.bin':scroll?'_megadrive_scroll.bin':'_megadrive_test.bin')),'application/octet-stream');
  status(platform==='sms'?(scroll?'ROM com rolagem Master System gerada. Use o direcional para explorar a imagem.':'ROM estática Master System gerada · 256 × 192.'):(info.interlace?'ROM 448i gerada · Interlace Mode 2 · teste os dois campos na TV.':scroll?'ROM com rolagem gerada. Use o direcional para rolagem por hardware VDP (2 pixels por quadro).':'ROM estática gerada. Teste no BlastEm antes do hardware.'),'ok');status($('status').textContent+' '+bytes.length+' bytes.'+(info.saved_bytes?' Economia sem perda: '+info.saved_bytes+' bytes.':''),'ok');
 },'rom');
 root.StudioNativeState={getResult:()=>result,getPrepared:()=>prepared,prepareSource,lastQuantizationMs:0,lastRomInfo:null,previewBase64:()=>{let text='';if(previewPNG)for(let i=0;i<previewPNG.length;i+=8192)text+=String.fromCharCode(...previewPNG.subarray(i,i+8192));return btoa(text);},clearResult:()=>{previewPNG=null;},setDecoded:(bytes,image)=>{decodedSource=bytes;decoded=image;preparedKey=null;prepared=null;previewPNG=null;}};
 engineReady=true;$('engine').textContent=platform==='sms'?'JavaScript pronto · Master System · processamento local':'JavaScript pronto · processamento local';status(platform==='sms'?'Motor Master System pronto.':'Motor pronto. Carregue uma imagem para começar.','ok');enable();
};
})(globalThis);


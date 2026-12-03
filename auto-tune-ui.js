'use strict';
function setupStudioAutoTune({platform,work,getPy,getSource,readOptions,putInput,status,isBusy,invalidate}){
 const el=id=>document.getElementById(id),panel=el('auto-results'),cards=el('auto-candidates');
 let running=false,cancelled=false,snapshot=null,originalSource=null;
 const fingerprint=o=>{const c={...o};delete c.dither;delete c.dither_strength;delete c.iterations;return JSON.stringify(c)};
 function clear(){if(running)cancelled=true;panel.hidden=true;cards.replaceChildren();snapshot=null}
 function enable(){el('autoTune').disabled=isBusy()||!getPy()||!getSource();el('cancelAuto').hidden=!running;const cancelWrap=el('cancelAuto').closest('.help-action');if(cancelWrap)cancelWrap.hidden=!running;el('cancelAuto').disabled=!running||cancelled;for(const b of cards.querySelectorAll('button'))b.disabled=isBusy()}
 el('cancelAuto').onclick=()=>{cancelled=true;el('cancelAuto').disabled=true;status('Cancelando após a conversão atual…')};
 function display(data){
  cards.replaceChildren();panel.hidden=false;
  el('auto-summary').textContent='Busca concluída: '+data.evaluated+' combinações · '+data.elapsed_seconds.toFixed(2)+' s · referência '+data.reference_seconds.toFixed(2)+' s.';
  el('auto-single').hidden=data.candidates.length!==1;
  el('auto-reduced').hidden=!data.reduced;
  el('auto-lossy').hidden=!data.lossy_tiles_not_scored;
  for(const c of data.candidates){
   const card=document.createElement('article');card.className='auto-card';
   const h=document.createElement('h4');h.textContent={clean:'Mais limpa',balanced:'Equilibrada',detail:'Mais detalhes'}[c.profile]+(c.recommended?' · recomendada':'');
   const img=document.createElement('img');img.src='data:image/png;base64,'+c.png;img.alt=h.textContent;
   const detail=document.createElement('p');detail.textContent=c.dither+' · '+Math.round(c.strength*100)+'% · '+c.iterations+' iterações';
   const apply=document.createElement('button');apply.type='button';apply.className='secondary';apply.textContent='Usar estes ajustes';apply.setAttribute('aria-pressed','false');
   apply.onclick=()=>{
    if(isBusy())return;
    if(getSource()!==originalSource||fingerprint(readOptions())!==snapshot){clear();status('A imagem ou os ajustes mudaram. Execute Autoajustar novamente.');return}
    el('dither').value=c.dither;el('strength').value=c.strength;el('strengthlabel').textContent=String(c.strength);el('iterations').value=c.iterations;el('iterationslabel').textContent=String(c.iterations);
    for(const b of cards.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===apply));
    invalidate({preserveAuto:true});el('quant').click();
   };
   card.append(h,img,detail,apply);cards.append(card);
  }
  status('Autoajuste concluído. Compare as prévias e escolha os ajustes.','ok');
 }
 el('autoTune').onclick=()=>work(async()=>{
  if(!getPy()||!getSource())return;
  clear();const opts=readOptions();cancelled=false;running=true;enable();originalSource=getSource();snapshot=fingerprint(opts);
  // Freeze input controls during the search. Restore their exact prior state;
  // the Studio's enable() then reapplies normal busy/source rules.
  const controls=[...document.querySelectorAll('aside input,aside select,aside button,#palette-inspector input,#palette-inspector button')].filter(x=>x!==el('cancelAuto'));
  const disabled=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
  const py=getPy();
  try{
   putInput();py.globals.set('auto_opts_json',JSON.stringify(opts));
   py.globals.set('auto_progress',message=>status(String(message)));py.globals.set('auto_cancel_check',()=>cancelled);
   await py.runPythonAsync(`async def _studio_autotune():
    import json
    from PIL import Image
    from image_prepare import prepare_image, resize_image
    from auto_tune import auto_tune
    import ${platform==='sms'?'sms_quantizer':'quantizer'} as engine
    o=json.loads(auto_opts_json)
    im=prepare_image(Image.open('/tmp/source.img'),o.pop('edits'))
    w=o.pop('width');h=o.pop('height');resample=getattr(Image.Resampling,o.pop('resize'))
    im=resize_image(im,w,h,resample,keep_aspect=o.pop('keep_aspect',False),pixel_aspect=o.pop('pixel_aspect',1),fit=o.pop('fit_mode','contain'),background=o.get('background','#000000'),preserve_alpha=o.get('transparent',False))
    return json.dumps(await auto_tune(im,engine.Settings(**o),engine,on_progress=auto_progress,should_cancel=auto_cancel_check))
auto_tune_json=await _studio_autotune()`);
   if(cancelled){status('Busca cancelada. Seus ajustes foram mantidos.');return}
   if(getSource()!==originalSource||fingerprint(readOptions())!==snapshot){clear();status('A imagem ou os ajustes mudaram. Execute Autoajustar novamente.');return}
   display(JSON.parse(py.globals.get('auto_tune_json')));
  }catch(e){if(cancelled){status('Busca cancelada. Seus ajustes foram mantidos.')}else throw e}
  finally{running=false;controls.forEach((x,i)=>x.disabled=disabled[i]);enable()}
 },'auto');
 // Changing quantization settings invalidates previously ranked previews.
 for(const node of document.querySelectorAll('aside input,aside select'))for(const event of ['input','change'])node.addEventListener(event,()=>{if(!running)clear()});
 return {clear,enable};
}

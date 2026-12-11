'use strict';
(()=>{
 if(new URLSearchParams(location.search).has('embedded'))return;
 const script=document.currentScript,root=new URL('.',script.src),native=location.pathname.includes('/master-system/')?'sms':'md';
 const header=document.querySelector('header'),main=document.querySelector('main');if(!header||!main)return;
 const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:8px;margin:0;white-space:nowrap';label.append('Console');
 const picker=document.createElement('select');picker.id='console';picker.setAttribute('aria-label','Console');
 for(const [value,text] of [['md','Mega Drive'],['sms','Master System']]){const option=document.createElement('option');option.value=value;option.textContent=text;picker.append(option)}picker.value=native;label.append(picker);header.insertBefore(label,header.firstChild);
 const engine=header.querySelector('#engine'),peerEngine=document.createElement('small');peerEngine.hidden=true;peerEngine.textContent='Carregando motor…';header.append(peerEngine);
 const subtitle=header.querySelector('div > small');
 const frame=document.createElement('iframe');frame.title=native==='md'?'Master System Studio':'Mega Drive Studio';frame.className='studio-console-frame';frame.hidden=true;frame.setAttribute('allow','clipboard-read; clipboard-write');frame.style.cssText='width:100%;flex:1;min-height:0;border:0';main.after(frame);
 const style=document.createElement('style');style.textContent='.studio-console-frame[hidden],main[hidden]{display:none!important}';document.head.append(style);
 for(const a of header.querySelectorAll('.studio-header-links a')){const url=new URL(a.href,location.href);if(url.pathname===root.pathname||url.pathname===root.pathname+'master-system/')a.hidden=true}
 document.title='Tile Palette Studio';
 let ready=false,latest=window.studioSourceFile||null,revision=latest?1:0,nativeRevision=revision,otherRevision=0,active=native;
 function watch(win,isNative){win.addEventListener('studio-source-loaded',e=>{if(e.detail.isExample)return;const file=e.detail.file;if(file!==latest){latest=file;revision++}if(isNative)nativeRevision=revision;else otherRevision=revision;if((active===native)!==isNative)syncSource()})}
 watch(window,true);
 async function syncSource(){if(!latest)return;const isNative=active===native;if((isNative?nativeRevision:otherRevision)===revision)return;
  const win=isNative?window:frame.contentWindow;if(!isNative&&!ready)return;
  await win.loadFile(latest);if(isNative)nativeRevision=revision;else otherRevision=revision
 }
 function syncLanguage(){if(!ready)return;const language=header.querySelector('[data-language][aria-pressed="true"]')?.dataset.language;if(language)frame.contentDocument.querySelector('[data-language="'+language+'"]')?.click()}
 frame.addEventListener('load',async()=>{ready=true;const doc=frame.contentDocument;const css=doc.createElement('style');css.textContent='header{display:none!important}';doc.head.append(css);watch(frame.contentWindow,false);const childEngine=doc.getElementById('engine');const showEngine=()=>{peerEngine.textContent=childEngine.textContent};new MutationObserver(showEngine).observe(childEngine,{childList:true,subtree:true,characterData:true});showEngine();syncLanguage();await syncSource();if(active!==native)frame.contentWindow.focus()});
 header.addEventListener('click',e=>{if(e.target.closest('[data-language]'))setTimeout(syncLanguage,0)});
 picker.addEventListener('change',async()=>{active=picker.value;const other=active!==native;main.hidden=other;frame.hidden=!other;engine.hidden=other;peerEngine.hidden=!other;if(subtitle)subtitle.textContent=active==='sms'?'Quantização por tile · Master System · paletas de 64 cores':'Quantização por tile · Mega Drive / Genesis · SGDK';
  if(other&&!frame.src)frame.src=new URL((active==='sms'?'master-system/':'')+'?embedded=1',root).href;
  await syncSource();syncLanguage();if(other&&ready)frame.contentWindow.focus()
 });
})();

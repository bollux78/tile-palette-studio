'use strict';
(()=>{
 const copy=window.studioEnglish;if(!copy)return;
 const originalTitle=document.title, originals=new WeakMap(), attributes=new WeakMap();
 let language='pt';try{language=localStorage.getItem('studio-language')==='en'?'en':'pt'}catch{}
 const nav=document.querySelector('.studio-header-links')||document.querySelector('header nav');
 const picker=document.createElement('span');picker.className='language-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Idioma / Language');
 const flags={
 pt:'<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" fill="#009c3b"/><path d="M14 2 26 10 14 18 2 10Z" fill="#ffdf00"/><circle cx="14" cy="10" r="5" fill="#002776"/><path d="M9 8.7q5-1 10 3" fill="none" stroke="white" stroke-width="1.1"/></svg>',
 en:'<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" fill="#012169"/><path d="m0 0 28 20m0-20L0 20" stroke="white" stroke-width="4"/><path d="m0 0 28 20m0-20L0 20" stroke="#c8102e" stroke-width="1.6"/><path d="M14 0v20M0 10h28" stroke="white" stroke-width="7"/><path d="M14 0v20M0 10h28" stroke="#c8102e" stroke-width="4"/></svg>'};
 for(const [code,label] of [['pt','Português'],['en','English']]){
  const b=document.createElement('button');b.type='button';b.dataset.language=code;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=flags[code];b.onclick=()=>setLanguage(code);picker.append(b);
 }
 nav.append(picker);
 const style=document.createElement('style');style.textContent='.language-picker{display:inline-flex;gap:4px;align-items:center;flex-shrink:0}.language-picker button{display:inline-flex;align-items:center;justify-content:center;width:32px;height:26px;min-width:32px;padding:3px!important;background:transparent;border:1px solid transparent;border-radius:4px;cursor:pointer}.language-picker svg{display:block;width:25px;height:18px}.language-picker button[aria-pressed="true"]{border-color:#bacbff;background:#2b3d5d}.language-picker button:focus-visible{outline:2px solid #aebfff;outline-offset:2px}.studio-header-links{flex-wrap:wrap}';document.head.append(style);
 const dictionary=copy.strings;
 const escape=s=>s.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
 const keys=Object.keys(dictionary).sort((a,b)=>b.length-a.length);
 const pattern=new RegExp(keys.map(k=>(/^\p{L}/u.test(k)?'(?<![\\p{L}\\p{N}_])':'')+escape(k)+(/\p{L}$/u.test(k)?'(?![\\p{L}\\p{N}_])':'')).join('|'),'gu');
 function translate(s){if(Object.hasOwn(dictionary,s))return dictionary[s];const trimmed=s.trim();if(Object.hasOwn(dictionary,trimmed))return s.replace(trimmed,dictionary[trimmed]);return s.replace(pattern,k=>dictionary[k])}
 const manual=document.getElementById('manual'),portugueseManual=manual?.innerHTML;let manualLanguage='pt',observer;
 function ignored(el){return !el||el.closest('script,style,.language-picker,#manual')}
 function apply(){
  observer?.disconnect();
  document.documentElement.lang=language==='en'?'en':'pt-BR';document.title=language==='en'?translate(originalTitle):originalTitle;
  for(const b of picker.children)b.setAttribute('aria-pressed',String(b.dataset.language===language));
  if(manual&&manualLanguage!==language){manual.innerHTML=language==='en'?copy.manual:portugueseManual;manualLanguage=language}
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
  while(n=walker.nextNode()){
   if(ignored(n.parentElement))continue;
   // A user-supplied filename is data, not interface copy.
   if(n.parentElement.closest('#fileinfo')&&!['Nenhuma imagem carregada','No image loaded'].includes(n.nodeValue))continue;
   let record=originals.get(n);if(!record||n.nodeValue!==record.rendered){record={source:n.nodeValue,rendered:n.nodeValue};originals.set(n,record)}
   const value=language==='en'?translate(record.source):record.source;
   if(n.nodeValue!==value)n.nodeValue=value;record.rendered=value;
  }
  for(const el of document.querySelectorAll('[title],[aria-label],[alt],[placeholder]')){
   if(ignored(el))continue;let map=attributes.get(el);if(!map){map={};attributes.set(el,map)}
   for(const attr of ['title','aria-label','alt','placeholder']){
    if(!el.hasAttribute(attr))continue;const value=el.getAttribute(attr);
    if(!map[attr]||value!==map[attr].rendered)map[attr]={source:value,rendered:value};
    const record=map[attr],next=language==='en'?translate(record.source):record.source;
    if(next!==value)el.setAttribute(attr,next);record.rendered=next;
   }
  }
  const popup=document.getElementById('studio-help-popup');
  if(popup&&!popup.hidden){const r=popup.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(r.left,innerWidth-r.width-8))+'px';popup.style.top=Math.max(8,Math.min(r.top,innerHeight-r.height-8))+'px'}
  observer?.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','alt','placeholder']});
 }
 function setLanguage(code){language=code==='en'?'en':'pt';try{localStorage.setItem('studio-language',language)}catch{}apply();document.dispatchEvent(new CustomEvent('studio-language-change',{detail:{language}}))}
 observer=new MutationObserver(apply);
 window.addEventListener('storage',e=>{if(e.key==='studio-language'){language=e.newValue==='en'?'en':'pt';apply()}});
 window.studioLanguage={get current(){return language},translate,refresh:apply};
 apply();
})();
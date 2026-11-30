'use strict';
// Preview filtering only. The img source remains untouched for picking/exports.
function smoothPixels(raw,w,h,mode,strength,reference=null){
 const data=new Uint8ClampedArray(raw),t=strength/100;
 if(!t)return data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!raw[i+3])continue;
  if(mode==='pair'){
   const xx=x^1;if(xx>=w)continue;const j=(y*w+xx)*4;if(!raw[j+3])continue;
   // Native pixels are distinct samples, unlike MDREAD's encoded subpixel pairs.
   // Average quantization residuals, retaining the guide's local contrast.
   if(!reference||reference.length!==raw.length||!reference[i+3]||!reference[j+3])continue;
   const contrast=Math.sqrt((2*(reference[i]-reference[j])**2+4*(reference[i+1]-reference[j+1])**2+(reference[i+2]-reference[j+2])**2)/7);
   const edge=Math.max(0,Math.min(1,(40-contrast)/24));
   const blend=t*edge*edge*(3-2*edge);
   for(let k=0;k<3;k++)data[i+k]=Math.max(0,Math.min(255,Math.round(raw[i+k]+blend*((raw[j+k]-reference[j+k])-(raw[i+k]-reference[i+k]))/2)));
  }else{
   const l=x>0&&raw[i-1]?i-4:i,r=x+1<w&&raw[i+7]?i+4:i;
   for(let k=0;k<3;k++)data[i+k]=Math.round(raw[i+k]+t*(raw[l+k]+raw[r+k]-2*raw[i+k])/4);
  }
 }
 return data;
}
(()=>{
 const el=id=>document.getElementById(id),img=el('after'),view=img.closest('.viewport');
 view.style.position='relative';
 const canvas=document.createElement('canvas');canvas.id='smoothed-preview';canvas.hidden=true;
 canvas.setAttribute('aria-hidden','true');Object.assign(canvas.style,{position:'absolute',left:'0',top:'0',pointerEvents:'none',imageRendering:'pixelated'});
 view.append(canvas);let original=null,guide=null;
 const before=el('before');
 function readGuide(){if(!before.getAttribute('src')||!before.complete||before.naturalWidth!==img.naturalWidth||before.naturalHeight!==img.naturalHeight)return null;const source=document.createElement('canvas');source.width=before.naturalWidth;source.height=before.naturalHeight;const ctx=source.getContext('2d',{willReadFrequently:true});ctx.drawImage(before,0,0);return ctx.getImageData(0,0,source.width,source.height).data}
 before.addEventListener('load',()=>{guide=null;refresh()});
 new MutationObserver(()=>{guide=null;refresh()}).observe(before,{attributes:true,attributeFilter:['src']});
 function size(){canvas.style.width=img.style.width;canvas.style.height=img.style.height}
 function refresh(){
  const active=el('smoothing').checked;
  el('smoothmode').disabled=!active;el('smoothstrength').disabled=!active;
  el('smoothvalue').textContent=el('smoothstrength').value+'%';
  if(!active||!img.getAttribute('src')||!img.complete||!img.naturalWidth){canvas.hidden=true;img.style.opacity='';return}
  if(!original){const source=document.createElement('canvas');source.width=img.naturalWidth;source.height=img.naturalHeight;const ctx=source.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);original=ctx.getImageData(0,0,source.width,source.height)}
  canvas.width=original.width;canvas.height=original.height;
  if(!guide)guide=readGuide();
  const data=smoothPixels(original.data,original.width,original.height,el('smoothmode').value,+el('smoothstrength').value,guide);
  canvas.getContext('2d').putImageData(new ImageData(data,original.width,original.height),0,0);
  size();canvas.hidden=false;img.style.opacity='0';
 }
 new MutationObserver(()=>{original=null;canvas.hidden=true;img.style.opacity='';if(img.complete&&img.naturalWidth)refresh()}).observe(img,{attributes:true,attributeFilter:['src']});
 img.addEventListener('load',()=>{original=null;refresh()});
 img.addEventListener('error',()=>{original=null;canvas.hidden=true;img.style.opacity=''});
 for(const id of ['smoothing','smoothmode','smoothstrength'])el(id).addEventListener('input',refresh);
 window.addEventListener('preview-zoom',size);refresh();
})();

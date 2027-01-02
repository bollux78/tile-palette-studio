/* Portable MDread presets and palette recovery. Text is parsed, never executed. */
(function(root){'use strict';
const groups=['wall','flat','sky','sprite'],defaults={wall:{mix:100,max:7,dither:'none',amount:50,order:'stripe'},flat:{mix:100,max:7,dither:'none',amount:0,order:'stripe'},sky:{mix:100,max:7,dither:'none',amount:50,order:'stripe'},sprite:{mix:35,max:4,dither:'none',amount:50,order:'detail'}};
const copy=x=>JSON.parse(JSON.stringify(x));
function need(v,m){if(!v)throw Error(m);}
function range(v,lo,hi,name){need(Number.isInteger(v)&&v>=lo&&v<=hi,'Valor inválido: '+name);return v;}
function choice(v,values,name){need(values.includes(v),'Opção inválida: '+name);return v;}
function rgb3(c){return c.map(v=>{range(v,0,255,'RGB');const q=v*7/255,n=Math.floor(q),r=q-n;return r===.5?n+(n&1):Math.round(q);});}
function palette(colors,space='rgb3'){
 choice(space,['rgb3','rgb8'],'espaço de cores');
 need(Array.isArray(colors)&&colors.length===16,'A paleta deve conter exatamente 16 cores, na ordem dos índices.');
 const out=colors.map(c=>{if(typeof c==='string'){need(/^#?[0-9a-f]{6}$/i.test(c),'Cor hexadecimal inválida');const h=c.replace('#','');return rgb3([0,2,4].map(i=>parseInt(h.slice(i,i+2),16)));}need(Array.isArray(c)&&c.length===3,'Cor RGB inválida');c.forEach(v=>range(v,0,space==='rgb8'?255:7,'RGB'));return space==='rgb8'?rgb3(c):c.slice();});out[0]=[0,0,0];return out;
}
function settings(s){
 need(s&&typeof s==='object'&&!Array.isArray(s),'Configuração de conversão inválida');need(['profile','image',...groups].some(k=>Object.prototype.hasOwnProperty.call(s,k)),'Configuração sem parâmetros reconhecidos');const out={};
 if(s.profile!==undefined)out.profile=choice(s.profile,['mixed','rgb','legacy'],'perfil');
 for(const k of groups){const c=s[k]??(k==='sky'?s.wall:undefined);if(c===undefined)continue;need(c&&typeof c==='object'&&!Array.isArray(c),'Grupo inválido: '+k);const v={...defaults[k]};for(const key of ['mix','amount'])if(c[key]!==undefined)v[key]=range(c[key],0,100,k+'.'+key);if(c.max!==undefined)v.max=range(c.max,0,7,k+'.max');if(c.dither!==undefined)v.dither=choice(c.dither,['none','fs','bayer2','bayer4','dbs'],'dithering');if(c.order!==undefined)v.order=choice(c.order,['stripe','detail'],'ordem');if(c.passes!==undefined)v.passes=range(c.passes,1,6,'passadas');out[k]=v;}
 if(s.image!==undefined){need(s.image&&typeof s.image==='object','Ajustes de imagem inválidos');out.image={brightness:s.image.brightness??100,contrast:s.image.contrast??100};for(const k of ['brightness','contrast'])range(out.image[k],0,200,k);}
 else out.image={brightness:100,contrast:100};
 if(s.orderedPairs!==undefined)range(s.orderedPairs,1,2,'orderedPairs');return out;
}
function normalize(data,base){
 if(Array.isArray(data))return {palette:palette(data,data.every(c=>Array.isArray(c)&&c.every(v=>v<=7))?'rgb3':'rgb8')};
 need(data&&typeof data==='object','Arquivo de configuração inválido');
 if(data.format!==undefined){need(data.format==='mdread-studio-preset','Formato de preset desconhecido');need(data.version===1,'Versão de preset não suportada');}
 const out={};if(data.palette!==undefined)out.palette=palette(data.palette,data.colorSpace||'rgb3');
 if(data.settings!==undefined)out.settings=settings(data.settings);
 else if(data.profile!==undefined||groups.some(k=>data[k]!==undefined))out.settings=settings(data);
 if(data.wallres!==undefined)out.wallres=choice(data.wallres,['half','full-mean','full-point','wide'],'resolução das paredes');
 if(data.locks!==undefined){need(Array.isArray(data.locks)&&data.locks.length===16&&data.locks.every(v=>typeof v==='boolean'),'Cadeados inválidos');out.locks=data.locks.slice();out.locks[0]=true;}
 if(data.iterations!==undefined)out.iterations=range(data.iterations,1,20,'iterações');
 if(data.view!==undefined){need(data.view&&typeof data.view==='object','Visualização inválida');out.view={};const v=data.view;for(const [key,values] of Object.entries({zoom:['1','2','3','4'],lights:['cross','representative','all','full'],display:['pixel','tv','both'],smoothmode:['pair','linear'],tab:['walls','flats','sky','sprites','graphics'],inventory:['all','exp6']}))if(v[key]!==undefined)out.view[key]=choice(String(v[key]),values,key);for(const k of ['native','smoothing'])if(v[k]!==undefined){need(typeof v[k]==='boolean','Checkbox inválida: '+k);out.view[k]=v[k];}if(v.smoothstrength!==undefined)out.view.smoothstrength=range(Number(v.smoothstrength),0,100,'suavização');if(v.search!==undefined){need(typeof v.search==='string'&&v.search.length<=200,'Busca inválida');out.view.search=v.search;}}
 need(out.palette||out.settings,'Não foi encontrada uma paleta ou configuração MDread neste arquivo.');return out;
}
function parse(text,base){
 text=String(text).replace(/^\uFEFF/,'').trim();need(text.length&&text.length<=1048576,'Arquivo de texto vazio ou muito grande.');
 if(text[0]==='{'||text[0]==='[')return normalize(JSON.parse(text),base);
 if(/(?:^|\n)\s*(?:export\s+)?MDREAD_(?:PAL|QUANT|WALL_Y|WALL_SAMPLE)\s*=/.test(text)){
  const data={};for(const raw of text.split(/\r?\n/)){const match=/^\s*(?:export\s+)?(MDREAD_(?:PAL|QUANT|WALL_Y|WALL_SAMPLE))\s*=\s*(.*?)\s*$/.exec(raw);if(!match)continue;let v=match[2];if((v[0]==='"'&&v.at(-1)==='"')||(v[0]==="'"&&v.at(-1)==="'"))v=v.slice(1,-1);data[match[1]]=v;}
  const out={};if(data.MDREAD_PAL!==undefined){let p=base?palette(base):Array.from({length:16},()=>[0,0,0]);const seen=new Set();for(const entry of data.MDREAD_PAL.split(';').filter(s=>s.trim())){const m=/^\s*(\d+)\s*=\s*#?([0-9a-f]{6})\s*$/i.exec(entry);need(m,'MDREAD_PAL contém uma cor inválida');const i=range(Number(m[1]),0,15,'índice da cor');need(!seen.has(i),'Índice de cor repetido');seen.add(i);p[i]=rgb3([0,2,4].map(j=>parseInt(m[2].slice(j,j+2),16)));}need(seen.size>0,'MDREAD_PAL vazio');p[0]=[0,0,0];out.palette=p;}
  if(data.MDREAD_QUANT!==undefined)out.settings=settings(JSON.parse(data.MDREAD_QUANT));
  if(data.MDREAD_WALL_Y!==undefined)choice(data.MDREAD_WALL_Y,['half','full'],'MDREAD_WALL_Y');if(data.MDREAD_WALL_SAMPLE!==undefined)choice(data.MDREAD_WALL_SAMPLE,['point','mean'],'MDREAD_WALL_SAMPLE');
  if(data.MDREAD_WALL_Y||data.MDREAD_WALL_SAMPLE)out.wallres=String(data.TEX_LARGA)==='1'?'wide':data.MDREAD_WALL_Y==='half'?'half':data.MDREAD_WALL_SAMPLE==='point'?'full-point':'full-mean';
  need(out.palette||out.settings,'Nenhuma paleta/configuração MDread foi encontrada');return out;
 }
 if(/^GIMP Palette\b/.test(text)){
  const colors=text.split(/\r?\n/).flatMap(line=>{const m=/^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s|$)/.exec(line);return m?[[Number(m[1]),Number(m[2]),Number(m[3])]]:[];});return {palette:palette(colors,'rgb8')};
 }
 const tokens=text.split(/\r?\n/).filter(l=>!/^\s*(?:;|\/\/|$)/.test(l)).join(' ').match(/(?:#|0x)?[0-9a-f]{6}\b/gi)||[];
 need(tokens.length===16,'Use um preset JSON, MDREAD_PAL/.env, GPL ou lista HEX com 16 cores.');return {palette:palette(tokens.map(s=>s.replace(/^0x/i,'')))};
}
function fromPixels(image){
 const {width:w,height:h,data}=image;need(w>0&&h>0&&w*h<=2000000,'PNG de paleta muito grande');
 const cols=w>=h*4?16:h>=w*4?1:4,rows=16/cols;need(w>=cols&&h>=rows,'PNG pequeno demais para 16 cores');
 const colors=[];for(let i=0;i<16;i++){const x=Math.min(w-1,Math.floor((i%cols+.5)*w/cols)),y=Math.min(h-1,Math.floor((Math.floor(i/cols)+.5)*h/rows)),q=(y*w+x)*4;need(data[q+3]===255,'Amostra transparente no PNG de paleta');colors.push(Array.from(data.subarray(q,q+3)));}return {palette:palette(colors,'rgb8')};
}
async function readFile(file,base){need(file.size<=8388608,'Arquivo maior que 8 MiB. Abra uma paleta ou preset, não o WAD/ZIP.');if(/\.png$/i.test(file.name)){const bitmap=await createImageBitmap(file);try{need(bitmap.width*bitmap.height<=2000000,'PNG de paleta muito grande');const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);return fromPixels(ctx.getImageData(0,0,bitmap.width,bitmap.height));}finally{bitmap.close();}}return parse(await file.text(),base);}
root.MDreadPresets={parse,normalize,fromPixels,readFile};if(typeof module==='object')module.exports=root.MDreadPresets;
})(globalThis);

/* Native MD/SMS quantization pipeline. */
(function(root){'use strict';
const f=Math.fround,round=root.StudioPixels.roundEven,fsum=root.StudioRandom.sum;
const hex=s=>{if(!/^#[0-9a-f]{6}$/i.test(s))throw Error('A cor deve estar em hexadecimal #RRGGBB');return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16));};
const grid=(s,step,max)=>hex(s).map(v=>Math.min(max,Math.max(0,round(f(v/step)))));
const dist=(a,b)=>{const r=f(a[0]-b[0]),g=f(a[1]-b[1]),z=f(a[2]-b[2]);return f(f(f(r*r)+f(f(g*g)*f(1.28)))+f(f(z*z)*f(.72)));};
function seedGroups(features,n,k,rng){
 const labels=new Int16Array(n);if(n===1||k===1)return labels;k=Math.min(k,n);
 const centers=new Float32Array(k*64),d=new Float32Array(n),scratch=new Float32Array(64);
 let first=rng.integer(n);centers.set(features.subarray(first*64,(first+1)*64));
 function distance(i,j){for(let c=0;c<64;c++){const v=f(features[i*64+c]-centers[j*64+c]);scratch[c]=f(v*v);}return fsum(scratch);}
 for(let i=0;i<n;i++)d[i]=distance(i,0);
 for(let j=1;j<k;j++){const total=fsum(d),which=total<=0?rng.integer(n):rng.choice(Float32Array.from(d,v=>f(v/total)));centers.set(features.subarray(which*64,(which+1)*64),j*64);for(let i=0;i<n;i++)d[i]=Math.min(d[i],distance(i,j));}
 for(let iter=0;iter<22;iter++){
  let changed=false;const sums=new Float32Array(k*64),counts=new Int32Array(k),nearest=new Float32Array(n);
  for(let i=0;i<n;i++){let min=Infinity,best=0;for(let j=0;j<k;j++){const v=distance(i,j);if(v<min){min=v;best=j;}}nearest[i]=min;changed=changed||labels[i]!==best;labels[i]=best;counts[best]++;for(let c=0;c<64;c++)sums[best*64+c]=f(sums[best*64+c]+features[i*64+c]);}
  if(!changed&&iter>0)break;
  let far=0;for(let i=1;i<n;i++)if(nearest[i]>nearest[far])far=i;
  for(let j=0;j<k;j++)for(let c=0;c<64;c++)centers[j*64+c]=counts[j]?f(sums[j*64+c]/counts[j]):features[far*64+c];
 }return labels;
}
function fit(hist,nc,zero,rng,reserved,priorities,locks,step,max,all){
 const out=new Uint8Array(nc*3);out.set(zero);const entries=Object.entries(locks).map(([i,c])=>[Number(i),grid(c,step,max)]).sort((a,b)=>a[0]-b[0]);entries.forEach(([i,c])=>out.set(c,i*3));
 const codes=[];for(let c=0;c<hist.length;c++)if(hist[c])codes.push(c);if(!codes.length)return out;
 const weights=Float64Array.from(codes,c=>hist[c]),colors=new Float32Array(codes.length*3);codes.forEach((c,i)=>colors.set(all.subarray(c*3,c*3+3),i*3));
 const slots=nc-(reserved?1:0),fixed=entries.map(e=>e[1]);
 for(const color of priorities){const g=grid(color,step,max);if(fixed.some(v=>v.every((x,i)=>x===g[i])))continue;let count=0;for(let c=0;c<hist.length;c++)if(dist(all.subarray(c*3,c*3+3),g)<=2)count+=hist[c];if(count>=4)fixed.push(g);}
 fixed.length=Math.min(fixed.length,slots);const locked=fixed.length,centers=new Float32Array(slots*3);fixed.forEach((c,i)=>centers.set(c,i*3));
 if(!locked){const chosen=rng.choice(weights);centers.set(colors.subarray(chosen*3,chosen*3+3));}
 const best=new Float64Array(codes.length).fill(Infinity);for(let i=0;i<codes.length;i++)for(let j=0;j<Math.max(1,locked);j++)best[i]=Math.min(best[i],dist(colors.subarray(i*3,i*3+3),centers.subarray(j*3,j*3+3)));
 for(let j=Math.max(1,locked);j<slots;j++){const prob=Float64Array.from(weights,(v,i)=>v*Math.max(best[i],0));let sum=0;for(const v of prob)sum+=v;const chosen=rng.choice(sum<1e-12?weights:prob);centers.set(colors.subarray(chosen*3,chosen*3+3),j*3);for(let i=0;i<codes.length;i++)best[i]=Math.min(best[i],dist(colors.subarray(i*3,i*3+3),centers.subarray(j*3,j*3+3)));}
 root.StudioPixels.refineKernel(colors,weights,centers,codes.length,slots,locked);
 const picks=Array.from({length:slots},(_,j)=>Array.from(centers.subarray(j*3,j*3+3),v=>Math.min(max,Math.max(0,round(v))))),used=new Set(reserved?[zero.join(',')]:[]);
 for(let j=0;j<slots;j++){let key=picks[j].join(',');if(j>=locked&&used.has(key)){
   const occupied=[...used].map(v=>v.split(',').map(Number)),residual=codes.map((c,i)=>[Math.min(...occupied.map(v=>dist(colors.subarray(i*3,i*3+3),v)))*weights[i],i]).sort((a,b)=>b[0]-a[0]);
   for(const [,i] of residual){const c=Array.from(colors.subarray(i*3,i*3+3));if(!used.has(c.join(','))){picks[j]=c;key=c.join(',');break;}}
  }used.add(key);
 }
 entries.forEach(([i],j)=>out.set(picks[j],i*3));const reservedSlots=new Set(entries.map(e=>e[0]));let j=entries.length;for(let i=reserved?1:0;i<nc;i++)if(!reservedSlots.has(i))out.set(picks[j++],i*3);return out;
}
function advancedDiffuse(rgb,valid,pids,pal,indices,preview,h,w,np,nc,first,strength,zhou){
 const projected=rgb.slice(),tone=new Uint8Array(h*w),lum=c=>f(f(f(c[0]*f(.299))+f(c[1]*f(.587)))+f(c[2]*f(.114)));
 for(let p=0;p<np;p++){
  const colors=Array.from({length:nc-first},(_,j)=>Array.from(pal.subarray((p*nc+j+first)*3,(p*nc+j+first+1)*3))),model=root.StudioGamut.hull(colors),levels=colors.map(lum),low=Math.min(...levels),span=Math.max(f(Math.max(...levels)-low),1),cache=new Map();
  for(let i=0;i<h*w;i++)if(pids[i]===p){if(valid[i]){const code=rgb[i*3]*65536+rgb[i*3+1]*256+rgb[i*3+2];let q=cache.get(code);if(!q){q=root.StudioGamut.project(Array.from(rgb.subarray(i*3,i*3+3)),model);if(cache.size<8192)cache.set(code,q);}projected.set(q,i*3);}tone[i]=Math.min(255,Math.max(0,round(f(f(f(lum(projected.subarray(i*3,i*3+3))-low)*255)/span))));}
 }
 const tables=root.StudioDitherTables,coeff=zhou?tables.zhou:tables.ostro,weights=Float64Array.from(coeff.flatMap(row=>row.slice(0,3).map(v=>v/(row[0]+row[1]+row[2])))),random=zhou?new root.StudioRandom.Random().noise(h*w):new Uint8Array(h*w);
 root.StudioPixels.diffuseKernel(projected,valid,pids,pal,indices,preview,tone,random,weights,Float64Array.from(tables.modulation),h,w,np,nc,first,strength,zhou);
}
function quantize(image,options={},platform='md'){
 const sms=platform==='sms',max=sms?3:7,step=sms?85:34,limit=sms?448:2048;
 const cfg={palettes:sms?2:4,colors:16,iterations:10,dither:'diagonal2',conversion:'original',pair_strength:1,pair_distance:max,pair_order:'stripe',dither_strength:.35,transparent:false,alpha_threshold:128,background:'#000000',base_tile:0,seed:42,vram_budget_tiles:sms?448:1024,allow_lossy_tiles:false,priority_colors:[],no_dither_colors:[],palette_locks:{},rom_border:sms?'#000000':null,...options};
 for(const [key,lo,hi] of [['palettes',1,sms?2:4],['colors',2,16],['iterations',1,40],['base_tile',0,limit-1],['vram_budget_tiles',1,limit]])if(!Number.isInteger(cfg[key])||cfg[key]<lo||cfg[key]>hi)throw Error('Configuração inválida: '+key);
 if(!['original','pairs','emerson'].includes(cfg.conversion)||!['stripe','detail'].includes(cfg.pair_order)||!Number.isInteger(cfg.pair_distance)||cfg.pair_distance<0||cfg.pair_distance>max)throw Error('Conversão de cores inválida');
 if(!Number.isFinite(cfg.dither_strength)||cfg.dither_strength<0||cfg.dither_strength>1||!Number.isFinite(cfg.pair_strength)||cfg.pair_strength<0||cfg.pair_strength>1)throw Error('Intensidade inválida');
 const modes=['off','diagonal2','diagonal4','horizontal2','horizontal4','vertical2','vertical4','bayer2','bayer4','floyd','dbs','blue-noise','yliluoma','ostromoukhov','zhou-fang'];if(!modes.includes(cfg.dither))throw Error('Padrão de dithering inválido');
 const {width,height,data}=image;if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>8192||height>8192||width*height>16000000||data.length!==width*height*4)throw Error('Dimensões inválidas (máximo 8192 por eixo e 16 MP).');
 if(cfg.interlace!==undefined&&typeof cfg.interlace!=='boolean')throw Error('Modo de vídeo inválido');
 const il=cfg.interlace===true;if(il&&(sms||![256,320].includes(width)||height!==448))throw Error('Entrelaçado requer Mega Drive 256×448 ou 320×448.');const tileHeight=il?16:8;
 const first=sms?Number(cfg.transparent):1,reserved=Boolean(first),pw=(width+7)&~7,ph=(height+7)&~7,tw=pw/8,th=ph/tileHeight,nt=tw*th,ncodes=sms?64:512;
 if(cfg.priority_colors.length>cfg.colors-first)throw Error('Cores prioritárias excedem as vagas opacas por paleta');cfg.priority_colors.forEach(hex);cfg.no_dither_colors.forEach(hex);
 const locks=Array.from({length:cfg.palettes},()=>({}));for(const [key,c] of Object.entries(cfg.palette_locks)){const match=/^(\d+):(\d+)$/.exec(key);if(!match||key!==Number(match[1])+':'+Number(match[2])||Number(match[1])>=cfg.palettes||Number(match[2])<first||Number(match[2])>=cfg.colors)throw Error('Posição travada fora das paletas/cores selecionadas.');if(sms&&Number(match[1])===1&&Number(match[2])===15&&cfg.colors===16&&cfg.rom_border!==null)throw Error('Paleta 1, índice 15 está reservado à borda da ROM');hex(c);locks[Number(match[1])][Number(match[2])]=c;}
 const zero=grid(cfg.background,step,max),all=new Float32Array(ncodes*3);for(let code=0;code<ncodes;code++)all.set(sms?[(code>>4)&3,(code>>2)&3,code&3]:[(code>>6)&7,(code>>3)&7,code&7],code*3);
 const rgb=new Float32Array(pw*ph*3),valid=new Uint8Array(pw*ph),pids=new Int32Array(pw*ph),hist=new Uint8Array(nt*ncodes),active=new Uint8Array(nt),coarse=new Float32Array(nt*64),totals=new Float32Array(ncodes);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const src=(y*width+x)*4,i=y*pw+x,t=Math.floor(y/tileHeight)*tw+Math.floor(x/8);for(let c=0;c<3;c++)rgb[i*3+c]=data[src+c];if(cfg.transparent&&data[src+3]<cfg.alpha_threshold)continue;valid[i]=1;active[t]++;
  const r=Math.min(max,round(f(data[src]/step))),g=Math.min(max,round(f(data[src+1]/step))),b=Math.min(max,round(f(data[src+2]/step))),code=sms?(r<<4)|(g<<2)|b:(r<<6)|(g<<3)|b;hist[t*ncodes+code]++;totals[code]++;
 }
 for(let t=0;t<nt;t++){for(let c=0;c<ncodes;c++){const k=sms?c:(((c>>7)&3)*16+((c>>4)&3)*4+((c>>1)&3));coarse[t*64+k]+=hist[t*ncodes+c];}for(let c=0;c<64;c++)coarse[t*64+c]=f(Math.sqrt(f(coarse[t*64+c]/Math.max(1,active[t]))));}
 const rng=new root.StudioRandom.Random(cfg.seed);let assignments=seedGroups(coarse,nt,cfg.palettes,rng),pal=new Uint8Array(cfg.palettes*cfg.colors*3);const history=[];
 function fitAll(){for(let p=0;p<cfg.palettes;p++){
  let histogram=new Float32Array(ncodes);for(let t=0;t<nt;t++)if(assignments[t]===p)for(let c=0;c<ncodes;c++)histogram[c]+=hist[t*ncodes+c];if(!histogram.some(v=>v))histogram=totals;
  const border=sms&&p===1&&cfg.colors===16&&cfg.rom_border!==null;pal.set(fit(histogram,cfg.colors-(border?1:0),zero,rng,reserved,cfg.priority_colors,locks[p],step,max,all),p*cfg.colors*3);if(border)pal.set(grid(cfg.rom_border,step,max),(p*cfg.colors+15)*3);
 }}
 for(let iter=0;iter<cfg.iterations;iter++){
  fitAll();const costs=new Float32Array(ncodes*cfg.palettes);
  for(let c=0;c<ncodes;c++)for(let p=0;p<cfg.palettes;p++){let best=Infinity;for(let j=first;j<cfg.colors;j++)best=Math.min(best,dist(all.subarray(c*3,c*3+3),pal.subarray((p*cfg.colors+j)*3,(p*cfg.colors+j+1)*3)));costs[c*cfg.palettes+p]=best;}
  const next=new Int16Array(nt),errors=new Float32Array(nt);let changed=false;
  for(let t=0;t<nt;t++){let best=Infinity,choice=0;for(let p=0;p<cfg.palettes;p++){let error=0;for(let c=0;c<ncodes;c++)error+=hist[t*ncodes+c]*costs[c*cfg.palettes+p];error=f(error);if(error<best){best=error;choice=p;}}errors[t]=best;next[t]=choice;if(choice!==assignments[t])changed=true;}
  let count=0;for(const v of active)count+=v;history.push(fsum(errors)/Math.max(1,count));if(!changed)break;assignments=next;
 }fitAll();
 for(let y=0;y<ph;y++)for(let x=0;x<pw;x++)pids[y*pw+x]=assignments[Math.floor(y/tileHeight)*tw+Math.floor(x/8)];
 const palettes=Uint8Array.from(pal,v=>v*step),paletteFloat=Float32Array.from(palettes),protectedMask=new Uint8Array(pw*ph),ditherValid=valid.slice(),indices=new Uint8Array(pw*ph),previewFull=new Uint8Array(pw*ph*4);
 const protectedColors=cfg.no_dither_colors.map(c=>grid(c,step,max).map(v=>v*step));
 for(let i=0;i<pw*ph;i++){previewFull[i*4+3]=cfg.transparent&&!valid[i]?0:255;if(valid[i]&&protectedColors.some(c=>{let sum=0;for(let j=0;j<3;j++){const d=f(rgb[i*3+j]-c[j]);sum=f(sum+f(d*d));}return f(sum/3)<=step*step;})){protectedMask[i]=1;ditherValid[i]=0;}}
 const px=root.StudioPixels,args=[rgb,ditherValid,pids,paletteFloat,indices,previewFull,ph,pw,cfg.palettes,cfg.colors,first];
 if(cfg.conversion==='emerson')px.emersonKernel(...args,cfg.dither_strength,cfg.emerson_pattern==='quarters',cfg.emerson_flat!==false);
 else if(['blue-noise','yliluoma'].includes(cfg.dither)&&cfg.dither_strength>0)px.advancedOrderedKernel(...args,cfg.dither_strength,cfg.dither==='yliluoma');
 else if(['ostromoukhov','zhou-fang'].includes(cfg.dither)&&cfg.dither_strength>0)advancedDiffuse(rgb,ditherValid,pids,paletteFloat,indices,previewFull,ph,pw,cfg.palettes,cfg.colors,first,cfg.dither_strength,cfg.dither==='zhou-fang');
 else if(cfg.dither==='floyd'&&cfg.conversion!=='pairs')px.floydKernel(rgb,ditherValid,pids,paletteFloat,indices,previewFull,ph,pw,cfg.colors,first,cfg.dither_strength);
 else px.orderedKernel(rgb,valid,pids,paletteFloat,indices,previewFull,ph,pw,cfg.palettes,cfg.colors,first,cfg.dither,cfg.dither_strength);
 px.orderedKernel(rgb,protectedMask,pids,paletteFloat,indices,previewFull,ph,pw,cfg.palettes,cfg.colors,first,'off',0);
 if(cfg.conversion==='pairs')px.pairsKernel(rgb,ditherValid,pids,paletteFloat,indices,previewFull,ph,pw,cfg.palettes,cfg.colors,cfg.pair_strength,cfg.pair_distance,cfg.pair_order,cfg.dither,cfg.dither_strength,step,first);
 else if(cfg.conversion!=='emerson'&&cfg.dither==='dbs')px.dbsKernel(rgb,ditherValid,pids,Float32Array.from(pal),indices,previewFull,ph,pw,cfg.palettes,cfg.colors,first,cfg.dither_strength,step,3);
 const result={width,height,pw,ph,settings:cfg,palettes,tilePalettes:Uint16Array.from({length:tw*ph/8},(_,i)=>assignments[Math.floor(Math.floor(i/tw)*8/tileHeight)*tw+i%tw]),indices,history,prepared:image,platform};
 const optimized=root.StudioTiles.optimize(indices,il?assignments:result.tilePalettes,pw,ph,{tile_height:tileHeight,budget:il?Math.min(cfg.vram_budget_tiles,767):Math.min(cfg.vram_budget_tiles,limit-cfg.base_tile),allow_lossy:cfg.allow_lossy_tiles,palettes_rgb:palettes,palettes:cfg.palettes,colors:cfg.colors,reserve_zero:reserved});result.optimized=optimized;
 if(optimized.lossy_merges)for(let t=0;t<nt;t++)for(let k=0;k<8*tileHeight;k++){const y=Math.floor(t/tw)*tileHeight+(k>>3),x=(t%tw)*8+(k&7),i=y*pw+x,index=optimized.tiles[optimized.mapping[t]*8*tileHeight+root.StudioTiles.flipIndex(k,optimized.flips[t],tileHeight)];indices[i]=index;for(let c=0;c<3;c++)previewFull[i*4+c]=palettes[(pids[i]*cfg.colors+index)*3+c];}
 const preview=new Uint8ClampedArray(width*height*4);let error=0,visible=0;for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*pw+x,j=y*width+x;preview.set(previewFull.subarray(i*4,i*4+4),j*4);if(valid[i]){visible++;for(let c=0;c<3;c++)error+=(previewFull[i*4+c]-rgb[i*3+c])**2;}}
 result.preview=preview;result.mean_squared_error=visible?error/(visible*3):0;result.transparent_pixels=width*height-visible;return result;
}
root.StudioCore={quantize,seedGroups,fitPalette:fit,hex};if(typeof module==='object')module.exports=root.StudioCore;
})(globalThis);

/* Exact H/V deduplication and optional palette-aware weighted tile clustering. */
(function(root){'use strict';
const flips=[0,0x800,0x1000,0x1800];
const at=(i,b,height=8)=>((b&0x1000)?height-1-(i>>3):i>>3)*8+((b&0x800)?7-(i&7):i&7);
function optimize(indices,pids,pw,ph,options={}){
 const {budget=null,allow_lossy=false,palettes_rgb,palettes,colors,reserve_zero=true,tile_height=8}=options,tx=pw/8,ty=ph/tile_height,count=tx*ty,area=8*tile_height,rgbsize=area*3;
 if(![8,16].includes(tile_height))throw Error("Altura de tile inválida");
 const at=(i,b)=>root.StudioTiles.flipIndex(i,b,tile_height);
 if(!Number.isInteger(tx)||!Number.isInteger(ty)||indices.length!==pw*ph||pids.length!==count)throw Error('Dimensões de tiles e mapa incompatíveis');
 if(budget!==null&&budget<1)throw Error('Orçamento de tiles deve ser positivo');
 const lookup=new Map(),unique=[],mapping=new Uint32Array(count),bits=new Uint16Array(count);
 for(let k=0;k<count;k++){
  const tile=new Uint8Array(area),x=(k%tx)*8,y=Math.floor(k/tx)*tile_height;
  for(let j=0;j<area;j++)tile[j]=indices[(y+(j>>3))*pw+x+(j&7)];
  let found=false;
  for(const b of flips){let key='';for(let j=0;j<area;j++)key+=String.fromCharCode(tile[at(j,b)]);if(lookup.has(key)){mapping[k]=lookup.get(key);bits[k]=b;found=true;break;}}
  if(!found){mapping[k]=unique.length;unique.push(tile);lookup.set(String.fromCharCode(...tile),mapping[k]);}
 }
 const lossless=unique.length;let merges=0;
 if(allow_lossy&&budget!==null&&unique.length>budget){
  if(!palettes_rgb||!colors)throw Error('A redução perceptual requer as paletas RGB finais');
  const n=unique.length;if(n>4096)throw Error('A substituição visual aceita até 4096 tiles únicos por imagem. Reduza a resolução ou divida o mapa.');
  const counts=new Float64Array(n),uses=Array.from({length:n},()=>new Set());
  for(let i=0;i<count;i++){counts[mapping[i]]++;uses[mapping[i]].add(pids[i]);}
  const groups=new Int16Array(n).fill(-1),means=new Float64Array(n*rgbsize),active=new Uint8Array(n).fill(1),dist=new Float64Array(n*n).fill(Infinity),orient=new Uint16Array(n*n),weights=[.299,.587,.114];
  for(let i=0;i<n;i++)if(uses[i].size===1){groups[i]=[...uses[i]][0];for(let j=0;j<area;j++)for(let c=0;c<3;c++)means[i*rgbsize+j*3+c]=palettes_rgb[(groups[i]*colors+unique[i][j])*3+c];}
  function update(i,j){
   let best=Infinity,flip=0;
   for(const b of flips){let error=0,invalid=false;
    for(let k=0;k<area;k++){
     const other=at(k,b);if(reserve_zero&&((unique[i][k]===0)!==(unique[j][other]===0))){invalid=true;break;}
     for(let c=0;c<3;c++){const d=means[i*rgbsize+k*3+c]-means[j*rgbsize+other*3+c];error+=d*d*weights[c];}
    }
    if(!invalid&&error<best){best=error;flip=b;}
   }
   const cost=best*counts[i]*counts[j]/(counts[i]+counts[j]);dist[i*n+j]=dist[j*n+i]=cost;orient[i*n+j]=orient[j*n+i]=flip;
  }
  for(let i=0;i<n;i++)if(groups[i]>=0)for(let j=i+1;j<n;j++)if(groups[i]===groups[j])update(i,j);
  let remaining=n;
  while(remaining>budget){
   let min=Infinity,index=-1;for(let k=0;k<dist.length;k++)if(dist[k]<min){min=dist[k];index=k;}
   if(index<0)break;const i=Math.floor(index/n),j=index%n,b=orient[index],total=counts[i]+counts[j];
   for(let k=0;k<area;k++)for(let c=0;c<3;c++)means[i*rgbsize+k*3+c]=(means[i*rgbsize+k*3+c]*counts[i]+means[j*rgbsize+at(k,b)*3+c]*counts[j])/total;
   counts[i]=total;for(let k=0;k<count;k++)if(mapping[k]===j){mapping[k]=i;bits[k]^=b;}
   active[j]=0;remaining--;merges++;
   for(let k=0;k<n;k++)dist[j*n+k]=dist[k*n+j]=Infinity;
   for(let k=0;k<n;k++)if(active[k]&&k!==i&&groups[k]===groups[i])update(i,k);dist[i*n+i]=Infinity;
  }
  const retained=[],reindex=new Uint32Array(n);
  for(let i=0;i<n;i++)if(active[i]){
   reindex[i]=retained.length;
   if(groups[i]>=0){const tile=new Uint8Array(area);for(let k=0;k<area;k++){
    if(reserve_zero&&unique[i][k]===0){tile[k]=0;continue;}
    let best=reserve_zero?1:0,min=Infinity;
    for(let j=reserve_zero?1:0;j<colors;j++){let e=0;for(let c=0;c<3;c++){const d=means[i*rgbsize+k*3+c]-palettes_rgb[(groups[i]*colors+j)*3+c];e+=d*d*weights[c];}if(e<min){min=e;best=j;}}tile[k]=best;
   }unique[i]=tile;}
   retained.push(unique[i]);
  }
  unique.length=0;unique.push(...retained);for(let k=0;k<count;k++)mapping[k]=reindex[mapping[k]];
 }
 const tiles=new Uint8Array(unique.length*area);unique.forEach((t,i)=>tiles.set(t,i*area));
 return {tiles,mapping,flips:bits,original_positions:count,lossless_unique:lossless,unique_count:unique.length,lossy_merges:merges,fits_budget:budget===null||unique.length<=budget};
}
root.StudioTiles={optimize,flipIndex:at};if(typeof module==='object')module.exports=root.StudioTiles;
})(globalThis);

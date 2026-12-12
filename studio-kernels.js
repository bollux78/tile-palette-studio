/* Remaining shared pixel/optimization kernels. Hardware palettes stay authoritative. */
(function(root){
'use strict';
const api=root.StudioPixels||(typeof require==='function'?require('./pixel-renderer.js'):{});
const f=Math.fround, clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const round=x=>{const n=Math.floor(x),t=x-n;return t===.5?(n%2?n+1:n):Math.round(x);};
const sum3=(a,b,c)=>f(f(a+b)+c);
const wdist=(a,b,c)=>sum3(f(f(a*a)*2),f(f(b*b)*4),f(c*c));
const pdist=(a,b,c)=>sum3(f(a*a),f(f(b*b)*f(1.28)),f(f(c*c)*f(.72)));
const patterns={bayer2:[[0,2],[3,1]],bayer4:[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]],diagonal2:[[0,1],[1,0]],diagonal4:[[0,2],[3,1]],horizontal2:[[0,1],[0,1]],horizontal4:[[0,3],[1,2]],vertical2:[[0,0],[1,1]],vertical4:[[0,1],[3,2]]};
// Independent experimental reconstruction from the shared description, not the original program.
function emerson(rgb,valid,pids,pal,indices,out,h,w,np,nc,first,strength,quarters,protectFlat){
 const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
 const lab=v=>{const [r,g,b]=v,l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];};
 const distance=(a,b)=> (a[0]-b[0])**2+2*(a[1]-b[1])**2+2*(a[2]-b[2])**2;
 const candidates=[],caches=[];
 for(let p=0;p<np;p++){
  const colors=Array.from({length:nc},(_,j)=>Array.from(pal.slice((p*nc+j)*3,(p*nc+j+1)*3),linear)),labs=colors.map(lab),list=[];
  for(let a=first;a<nc;a++)list.push({a,b:a,t:0,lab:labs[a],cost:0});
  for(let a=first;a<nc;a++)for(let b=a+1;b<nc;b++){
   const delta=distance(labs[a],labs[b]);
   for(const t of quarters?[.25,.5,.75]:[.5])list.push({a,b,t,lab:lab(colors[a].map((v,c)=>v*(1-t)+colors[b][c]*t)),cost:delta*(.02+.3*(1-strength))*(t===.5?1:1.3)});
  }candidates.push(list);caches.push(new Map());
 }
 const bayer=[[0,2],[3,1]];
 for(let i=0;i<h*w;i++){
  if(!valid[i])continue;const p=pids[i],x=i%w,y=Math.floor(i/w),key=rgb[i*3]*65536+rgb[i*3+1]*256+rgb[i*3+2];
  let flat=protectFlat;
  if(flat){for(const j of [x?i-1:i,x+1<w?i+1:i,y?i-w:i,y+1<h?i+w:i]){if(!valid[j]||pids[j]!==p){flat=false;break;}for(let c=0;c<3;c++)if(Math.abs(rgb[i*3+c]-rgb[j*3+c])>4)flat=false;}}
  const cacheKey=key*2+Number(flat);let q=caches[p].get(cacheKey);
  if(!q){const target=lab([linear(rgb[i*3]),linear(rgb[i*3+1]),linear(rgb[i*3+2])]);let best=Infinity;
   for(const c of candidates[p]){if(c.t&&(flat||strength<=0))continue;const error=distance(target,c.lab)+c.cost;if(error<best){best=error;q=c;}}
   if(caches[p].size<32768)caches[p].set(cacheKey,q);
  }
  const index=q.t>(bayer[y&1][x&1]+.5)/4?q.b:q.a;indices[i]=index;
  for(let c=0;c<3;c++)out[i*4+c]=pal[(p*nc+index)*3+c];
 }
}
api.emersonKernel=emerson;
function borrow(arrays,types,fn){const leases=[];try{return fn(...arrays.map((a,i)=>{const b=a.getBuffer(types[i]);leases.push(b);return b.data;}));}finally{for(const b of leases)b.release();}}
function bind(name,fn,types){api[name+'Kernel']=fn;api[name]=(...args)=>borrow(args.slice(0,types.length),types,(...data)=>fn(...data,...args.slice(types.length)));}
function ordered(rgb,valid,pids,pal,indices,out,h,w,np,nc,first,mode,strength){
 const pattern=patterns[mode],n=pattern?Math.max(...pattern.flat())+1:0,s=f(strength);
 const cache=Array.from({length:np},()=>new Map());
 for(let i=0;i<h*w;i++){
  if(!valid[i])continue;
  const p=pids[i],po=p*nc*3,r=rgb[i*3],g=rgb[i*3+1],b=rgb[i*3+2],key=r*65536+g*256+b;
  let plan=cache[p].get(key);
  if(plan===undefined){
   let er=0,eg=0,eb=0;const lr=f(r*r),lg=f(g*g),lb=f(b*b);plan=[];
   for(let k=0;k<(n&&strength>0?n:1);k++){
    const rr=n&&strength>0?f(Math.sqrt(clamp(f(lr+f(er*s)),0,65025))):r;
    const gg=n&&strength>0?f(Math.sqrt(clamp(f(lg+f(eg*s)),0,65025))):g;
    const bb=n&&strength>0?f(Math.sqrt(clamp(f(lb+f(eb*s)),0,65025))):b;
    let best=first,min=Infinity;
    for(let j=first;j<nc;j++){const q=po+j*3,d=wdist(f(rr-pal[q]),f(gg-pal[q+1]),f(bb-pal[q+2]));if(d<min){min=d;best=j;}}
    const q=po+best*3;plan.push([best,sum3(f(pal[q]*pal[q]*f(.299)),f(pal[q+1]*pal[q+1]*f(.587)),f(pal[q+2]*pal[q+2]*f(.114)))]);
    er=f(er+f(lr-f(pal[q]*pal[q])));eg=f(eg+f(lg-f(pal[q+1]*pal[q+1])));eb=f(eb+f(lb-f(pal[q+2]*pal[q+2])));
   }
   if(n&&strength>0)plan.sort((a,b)=>a[1]-b[1]);if(cache[p].size<8192)cache[p].set(key,plan);
  }
  const x=i%w,y=Math.floor(i/w),j=plan[n&&strength>0?pattern[x%pattern.length][y%pattern[0].length]:0][0],q=po+j*3;
  indices[i]=j;for(let c=0;c<3;c++)out[i*4+c]=pal[q+c];
 }
}
function dbs(rgb,valid,pids,pal,indices,out,h,w,np,nc,first,strength,step,passes){
 if(strength<=0)return [];
 const ker=[1,2,1,2,4,2,1,2,1].map(x=>x/16),norm=.140625,colors=new Float32Array(pal.length),cur=new Float32Array(h*w*3),error=new Float32Array(cur.length),filtered=new Float32Array((h+2)*(w+2)*3),s=f(strength),factor=f(step/255);
 for(let i=0;i<pal.length;i++){const v=f(pal[i]*factor);colors[i]=f(v*v);}
 for(let i=0;i<h*w;i++)for(let c=0;c<3;c++){let v=f(out[i*4+c]/f(255));v=f(v*v);cur[i*3+c]=v;let src=f(rgb[i*3+c]/f(255));src=f(src*src);const target=f(v+f(s*f(src-v)));error[i*3+c]=valid[i]?f(v-target):0;}
 for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){const q=((y+dy)*(w+2)+x+dx)*3+c;filtered[q]=f(filtered[q]+f(ker[dy*3+dx]*error[(y*w+x)*3+c]));}
 const energies=[];
 function energy(){let total=0;for(let i=0;i<filtered.length;i++)total+=f(f(filtered[i]*filtered[i])*[1,f(1.28),f(.72)][i%3]);return total;}
 energies.push(energy());
 for(let pass=0;pass<passes;pass++){
  let changed=0;
  for(let phaseN=0;phaseN<9;phaseN++){
   const phase=pass%2?8-phaseN:phaseN,oy=Math.floor(phase/3),ox=phase%3;
   for(let y=oy;y<h;y+=3)for(let x=ox;x<w;x+=3){
    const i=y*w+x;if(!valid[i])continue;const po=pids[i]*nc*3,grad=[0,0,0];
    for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)for(let c=0;c<3;c++)grad[c]=f(grad[c]+f(ker[dy*3+dx]*filtered[((y+dy)*(w+2)+x+dx)*3+c]));
    let min=Infinity,best=first;
    for(let j=first;j<nc;j++){
     const q=po+j*3,dr=f(colors[q]-cur[i*3]),dg=f(colors[q+1]-cur[i*3+1]),db=f(colors[q+2]-cur[i*3+2]);
     const dot=sum3(f(dr*grad[0]),f(f(dg*grad[1])*f(1.28)),f(f(db*grad[2])*f(.72)));
     const cost=f(f(2*dot)+f(f(norm)*pdist(dr,dg,db)));
     if(cost<min){min=cost;best=j;}
    }
    if(min>=-1e-10)continue;
    changed++;const q=po+best*3,change=[f(colors[q]-cur[i*3]),f(colors[q+1]-cur[i*3+1]),f(colors[q+2]-cur[i*3+2])];indices[i]=best;
    for(let c=0;c<3;c++){cur[i*3+c]=colors[q+c];out[i*4+c]=pal[q+c]*step;}
    for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)for(let c=0;c<3;c++){const q=((y+dy)*(w+2)+x+dx)*3+c;filtered[q]=f(filtered[q]+f(ker[dy*3+dx]*change[c]));}
   }
  }
  energies.push(energy());if(!changed)break;
 }
 return energies;
}
function lookup(colors,first,nc){
 const table=new Uint8Array(32768);
 for(let code=0;code<32768;code++){
  const r=f((code>>10)*f(255/31)),g=f(((code>>5)&31)*f(255/31)),b=f((code&31)*f(255/31));let min=Infinity,best=first;
  for(let j=first;j<nc;j++){const q=j*3,d=wdist(f(r-colors[q]),f(g-colors[q+1]),f(b-colors[q+2]));if(d<min){min=d;best=j;}}table[code]=best;
 }
 return table;
}
function diffuse(rgb,valid,pids,pal,indices,out,tone,random,weights,mod,h,w,np,nc,first,strength,zhou){
 const bounds=[],tables=[];
 for(let p=0;p<np;p++){const colors=pal.subarray(p*nc*3,(p+1)*nc*3),lo=[255,255,255],hi=[0,0,0];for(let j=first;j<nc;j++)for(let c=0;c<3;c++){lo[c]=Math.min(lo[c],colors[j*3+c]);hi[c]=Math.max(hi[c],colors[j*3+c]);}bounds.push([lo,hi]);tables.push(lookup(colors,first,nc));}
 let curr=new Float32Array((w+2)*3),next=new Float32Array(curr.length);
 for(let y=0;y<h;y++){
  const dir=y%2?-1:1;
  for(let x=dir>0?0:w-1;x>=0&&x<w;x+=dir){
   const i=y*w+x;if(!valid[i])continue;const p=pids[i],e=(x+1)*3,[lo,hi]=bounds[p],level=tone[i],fold=Math.min(level,255-level);
   const rr=clamp(rgb[i*3]+curr[e],lo[0],hi[0]),gg=clamp(rgb[i*3+1]+curr[e+1],lo[1],hi[1]),bb=clamp(rgb[i*3+2]+curr[e+2],lo[2],hi[2]);let r=rr,g=gg,b=bb;
   if(zhou){const bias=random[i]*mod[fold]/25500*strength;r-=(hi[0]-lo[0])*bias;g-=(hi[1]-lo[1])*bias;b-=(hi[2]-lo[2])*bias;}
   const ri=Math.trunc(clamp(r*(31/255)+.5,0,31)),gi=Math.trunc(clamp(g*(31/255)+.5,0,31)),bi=Math.trunc(clamp(b*(31/255)+.5,0,31)),j=tables[p][(ri<<10)|(gi<<5)|bi],q=(p*nc+j)*3;
   indices[i]=j;for(let c=0;c<3;c++)out[i*4+c]=pal[q+c];
   const er=(rr-pal[q])*strength,eg=(gg-pal[q+1])*strength,eb=(bb-pal[q+2])*strength,k=(zhou?fold:level)*3;
   function add(row,xx,yy,weight){if(xx<0||xx>=w||!valid[yy*w+xx]||pids[yy*w+xx]!==p)return;const q=(xx+1)*3;row[q]+=er*weight;row[q+1]+=eg*weight;row[q+2]+=eb*weight;}
   add(curr,x+dir,y,weights[k]);if(y+1<h){add(next,x-dir,y+1,weights[k+1]);add(next,x,y+1,weights[k+2]);}
  }
  [curr,next]=[next,curr];next.fill(0);
 }
}
// Refine seeded centres. Random initialization and fixed-entry policy stay in Python.
function refine(colors,weights,centers,n,slots,locked){
 const dist=new Float32Array(n*slots),labels=new Int32Array(n);
 for(let iter=0;iter<15;iter++){
  for(let i=0;i<n;i++){let min=Infinity,best=0;for(let j=0;j<slots;j++){const d=pdist(f(colors[i*3]-centers[j*3]),f(colors[i*3+1]-centers[j*3+1]),f(colors[i*3+2]-centers[j*3+2]));dist[i*slots+j]=d;if(d<min){min=d;best=j;}}labels[i]=best;}
  let changed=false;
  for(let j=locked;j<slots;j++){
   const sum=[0,0,0];let weight=0;
   for(let i=0;i<n;i++)if(labels[i]===j){weight+=weights[i];for(let c=0;c<3;c++)sum[c]+=colors[i*3+c]*weights[i];}
   if(weight){for(let c=0;c<3;c++){const v=sum[c]/weight;if(Math.abs(v-centers[j*3+c])>.04)changed=true;centers[j*3+c]=v;}}
   else{let max=-Infinity,best=0;for(let i=0;i<n;i++){let d=Infinity;for(let k=0;k<slots;k++)d=Math.min(d,dist[i*slots+k]);const err=d*weights[i];if(err>max){max=err;best=i;}}for(let c=0;c<3;c++)centers[j*3+c]=colors[best*3+c];changed=true;}
  }
  if(!changed)break;
 }
}
const ranks=[[555,402,180,883,785,326,706,538,64,682,926,120,294,213,385,138,331,688,179,616,3,719,918,638,31,313,176,376,77,457,717,160],[91,959,734,62,256,1012,130,411,232,582,364,474,652,886,562,776,999,813,375,908,260,479,189,408,777,932,724,841,231,796,603,282],[830,490,644,382,585,463,637,779,954,836,8,736,948,89,452,29,230,519,101,573,758,851,75,987,536,132,436,567,952,11,406,914],[352,28,238,898,159,843,33,346,161,444,249,534,183,319,824,708,621,300,946,427,149,327,618,235,702,290,56,674,318,495,663,195],[569,791,988,533,750,301,971,530,722,613,1007,861,403,597,977,152,394,839,47,684,1003,522,783,386,888,486,979,201,875,136,1020,741],[446,287,126,428,88,669,206,808,70,292,122,769,42,685,258,473,902,735,205,588,262,97,913,14,167,577,802,400,760,537,259,92],[909,686,855,629,363,871,493,393,927,471,647,341,510,920,78,570,112,332,501,880,405,721,462,651,829,334,111,627,45,357,823,598],[371,177,516,227,945,6,590,137,701,832,224,981,164,743,381,805,1017,662,19,793,163,961,306,212,1010,725,245,925,472,699,956,30],[738,1002,60,794,308,720,1015,251,353,36,557,414,847,276,625,203,443,278,937,368,634,61,600,518,43,431,553,812,156,304,225,498],[605,275,458,666,540,171,450,849,610,963,762,109,671,4,492,864,145,581,730,218,475,868,742,354,939,639,93,370,995,636,873,129],[416,903,819,124,922,397,786,63,483,191,297,465,924,330,974,683,46,900,515,90,1001,264,114,834,172,286,896,745,0,545,345,770],[202,25,367,243,628,98,693,284,904,665,865,593,150,803,556,250,372,801,307,640,771,389,576,459,676,799,511,215,453,714,80,983],[672,580,716,965,512,347,990,547,128,377,26,732,237,409,71,752,468,985,168,422,15,915,192,967,37,407,121,607,934,270,845,513],[316,867,467,165,844,13,807,217,754,969,532,440,1008,645,874,181,612,105,690,884,496,703,329,624,848,309,1018,766,356,169,435,123],[940,254,51,753,298,667,401,470,633,315,184,795,103,335,517,935,291,833,543,210,280,818,83,514,228,711,559,73,869,691,575,781],[84,560,426,1023,595,182,953,94,854,59,928,599,257,821,12,707,441,81,380,943,591,140,994,384,919,143,425,244,499,22,975,373],[649,906,697,110,361,885,558,271,709,520,396,694,466,957,387,219,579,1016,788,34,718,451,659,764,9,825,668,955,615,296,728,222],[506,155,274,773,497,40,739,437,144,892,226,38,765,142,641,895,740,157,322,524,905,342,196,551,302,476,185,350,887,135,429,814],[324,842,412,972,229,831,333,992,592,800,344,1005,566,320,507,53,273,477,656,113,253,806,72,863,626,1004,737,96,792,489,998,50],[912,611,5,541,632,127,673,208,52,420,660,106,850,198,978,815,398,889,772,964,614,395,976,439,240,49,392,583,267,677,204,554],[99,704,197,923,374,870,456,768,293,949,488,246,723,442,687,131,604,214,2,447,175,733,529,139,678,879,523,942,27,857,359,756],[423,310,485,763,279,67,531,911,622,158,826,548,941,23,355,542,929,705,349,572,835,54,281,930,784,323,190,761,433,609,133,944],[234,993,837,141,650,1013,194,351,10,700,383,86,312,630,809,261,69,487,989,263,894,654,366,586,85,484,643,117,1009,295,504,657],[798,549,76,390,571,731,432,797,578,986,216,747,901,178,1014,424,748,170,790,107,503,220,1022,434,856,255,910,365,695,211,890,18],[448,174,679,960,252,41,897,266,125,469,840,415,587,502,108,648,881,321,606,399,698,39,767,166,715,7,552,787,57,565,746,348],[589,878,314,491,859,162,509,670,936,317,655,74,272,866,362,207,527,17,962,820,299,921,535,336,619,984,305,464,958,410,154,938],[265,712,32,789,417,617,339,822,66,550,173,997,727,35,778,951,689,445,236,563,153,449,862,104,421,186,828,119,239,846,646,68],[1019,521,209,947,102,744,1006,199,419,774,872,379,620,455,568,288,87,891,729,65,1000,653,242,749,917,661,505,726,601,311,482,780],[115,328,642,378,544,277,44,574,710,248,500,118,233,966,148,827,404,623,337,481,782,369,24,564,285,58,358,899,20,973,188,391],[584,907,759,151,838,680,876,360,970,21,916,675,817,325,713,528,193,980,116,853,200,594,950,460,775,1011,223,561,418,755,664,860],[241,461,1,982,413,221,480,147,631,454,340,539,82,438,16,931,268,757,546,283,681,95,816,146,388,696,100,810,269,134,508,48],[811,692,303,608,525,79,933,804,289,858,187,751,1021,602,852,658,478,55,882,430,991,343,526,247,877,596,494,968,635,893,338,996]];

const luma=[f(.299),f(.587),f(.114)];
function dotL(a,b,c){return sum3(f(a*luma[0]),f(b*luma[1]),f(c*luma[2]));}
function perceptual(a,b,c){const y=dotL(a,b,c);return f(f(f(.75)*dotL(f(a*a),f(b*b),f(c*c)))+f(y*y));}
const light=x=>f(Math.pow(x,f(2.2))),unlight=x=>f(Math.pow(Math.max(0,x),f(1/2.2)));
function advancedOrdered(rgb,valid,pids,pal,indices,out,h,w,np,nc,first,strength,exhaustive){
 const tables=[];
 for(let p=0;p<np;p++){
  const base=[],linear=[];
  for(let j=0;j<nc;j++){const c=Array.from(pal.subarray((p*nc+j)*3,(p*nc+j+1)*3),v=>f(v/f(255)));base.push(c);linear.push(c.map(light));}
  const pairs=[];
  if(exhaustive)for(let ai=first;ai<nc;ai++)for(let bi=ai+1;bi<nc;bi++){
   const dr=f(linear[bi][0]-linear[ai][0]),dg=f(linear[bi][1]-linear[ai][1]),db=f(linear[bi][2]-linear[ai][2]);
   pairs.push({ai,bi,dr,dg,db,den:dotL(f(dr*dr),f(dg*dg),f(db*db)),penalty:f(f(.1)*perceptual(...base[ai].map((v,c)=>f(v-base[bi][c])))),mixed:new Float32Array(1025*3),ready:new Uint8Array(1025)});
  }
  tables.push({base,linear,pairs,cache:new Map()});
 }
 for(let i=0;i<h*w;i++){
  if(!valid[i])continue;
  const p=pids[i],{base,linear,pairs,cache}=tables[p],r=Math.trunc(rgb[i*3]),g=Math.trunc(rgb[i*3+1]),blue=Math.trunc(rgb[i*3+2]),key=r*65536+g*256+blue;
  let plan=cache.get(key);
  if(plan===undefined){
   const target=[f(r/f(255)),f(g/f(255)),f(blue/f(255))],lit=target.map(light),dist=[];
   let nearest=first,min=Infinity;
   for(let j=first;j<nc;j++){const q=base[j],d=perceptual(f(target[0]-q[0]),f(target[1]-q[1]),f(target[2]-q[2]));dist[j]=d;if(d<min){min=d;nearest=j;}}
   let a=nearest,b=nearest,ratio=0;
   if(!exhaustive){
    const order=Array.from({length:nc-first},(_,j)=>j+first).sort((a,b)=>dist[a]-dist[b]);a=order[0];b=order[Math.min(1,order.length-1)];
    if(dotL(...base[a])>dotL(...base[b]))[a,b]=[b,a];
    const dr=f(linear[b][0]-linear[a][0]),dg=f(linear[b][1]-linear[a][1]),db=f(linear[b][2]-linear[a][2]),den=dotL(f(dr*dr),f(dg*dg),f(db*db));
    ratio=den>1e-12?clamp(f(dotL(f(f(lit[0]-linear[a][0])*dr),f(f(lit[1]-linear[a][1])*dg),f(f(lit[2]-linear[a][2])*db))/den)):0;
   }else{
    let best=Infinity;
    for(const pair of pairs){
     const {ai,bi,dr,dg,db,den,mixed,ready}=pair,al=linear[ai];
     let t=den>1e-12?clamp(f(dotL(f(f(lit[0]-al[0])*dr),f(f(lit[1]-al[1])*dg),f(f(lit[2]-al[2])*db))/den)):0;
     const rank=round(f(t*1024));t=f(rank/1024);const mi=rank*3;
     if(!ready[rank]){mixed[mi]=unlight(f(al[0]+f(t*dr)));mixed[mi+1]=unlight(f(al[1]+f(t*dg)));mixed[mi+2]=unlight(f(al[2]+f(t*db)));ready[rank]=1;}
     const d=perceptual(f(target[0]-mixed[mi]),f(target[1]-mixed[mi+1]),f(target[2]-mixed[mi+2]));
     const penalty=f(pair.penalty*f(f(Math.abs(f(t-f(.5))))+f(.5))),cost=f(d+penalty);
     if(cost<best){best=cost;a=ai;b=bi;ratio=t;}
    }
    if(!(best<f(min-f(1e-12)))){a=nearest;b=nearest;ratio=0;}
   }
   plan=[a,b,ratio,nearest];if(cache.size<16384)cache.set(key,plan);
  }
  const x=i%w,y=Math.floor(i/w),rank=(ranks[y%32][x%32]+.5)/1024;
  let chosen=rank<plan[2]?plan[1]:plan[0];
  if(strength<1&&(ranks[(y+11)%32][(x+23)%32]+.5)/1024>=strength)chosen=plan[3];
  indices[i]=chosen;const q=(p*nc+chosen)*3;for(let c=0;c<3;c++)out[i*4+c]=pal[q+c];
 }
}
bind('advancedOrdered',advancedOrdered,['f32','u8','i32','f32','u8','u8']);
function distance(codes,colors,out,n,m){
 for(let i=0;i<n;i++)for(let j=0;j<m;j++)out[i*m+j]=pdist(f(codes[i*3]-colors[j*3]),f(codes[i*3+1]-colors[j*3+1]),f(codes[i*3+2]-colors[j*3+2]));
}
bind('distance',distance,['f32','f32','f32']);
bind('ordered',ordered,['f32','u8','i32','f32','u8','u8']);
bind('dbs',dbs,['f32','u8','i32','f32','u8','u8']);
bind('diffuse',diffuse,['f32','u8','i32','f32','u8','u8','u8','u8','f64','f64']);
bind('refine',refine,['f32','f64','f32']);
api.patterns=patterns;api.roundEven=round;api.borrow=borrow;api.bind=bind;
root.StudioPixels=api;if(typeof module==='object')module.exports=api;
})(globalThis);

/* Shared MD/SMS pixel kernels. Pyodide buffers are borrowed, never retained. */
(function(root){
'use strict';
const f=Math.fround, clamp=(v,max)=>Math.min(max,Math.max(0,v));
function buffers(args, fn){
  const leases=[];
  try { const data=args.map(([a,t])=>{const b=a.getBuffer(t);leases.push(b);return b.data;});return fn(...data); }
  finally { for(const b of leases)b.release(); }
}
function floydKernel(rgb,valid,pids,pal,indices,preview,h,w,ncolors,first,strength){
  let curr=new Float32Array((w+2)*3),next=new Float32Array(curr.length);
  for(let y=0;y<h;y++){
    const dir=y%2?-1:1;
    for(let x=dir>0?0:w-1;x>=0&&x<w;x+=dir){
      const i=y*w+x;if(!valid[i])continue;
      const pid=pids[i],po=pid*ncolors*3, e=(x+1)*3;
      const r=clamp(rgb[i*3]+curr[e],255),g=clamp(rgb[i*3+1]+curr[e+1],255),b=clamp(rgb[i*3+2]+curr[e+2],255);
      let best=first,min=Infinity;
      for(let j=first;j<ncolors;j++){const q=po+j*3,dr=r-pal[q],dg=g-pal[q+1],db=b-pal[q+2],d=dr*dr+1.28*dg*dg+.72*db*db;if(d<min){min=d;best=j;}}
      const q=po+best*3;indices[i]=best;preview[i*4]=pal[q];preview[i*4+1]=pal[q+1];preview[i*4+2]=pal[q+2];
      if(strength<=0)continue;
      const er=(r-pal[q])*strength,eg=(g-pal[q+1])*strength,eb=(b-pal[q+2])*strength;
      function add(row,xx,yy,weight){if(xx<0||xx>=w||!valid[yy*w+xx]||pids[yy*w+xx]!==pid)return;const k=(xx+1)*3;row[k]+=er*weight;row[k+1]+=eg*weight;row[k+2]+=eb*weight;}
      add(curr,x+dir,y,7/16);
      if(y+1<h){add(next,x-dir,y+1,3/16);add(next,x,y+1,5/16);add(next,x+dir,y+1,1/16);}
    }
    [curr,next]=[next,curr];next.fill(0);
  }
}
function pairsKernel(rgb,valid,pids,pal,indices,preview,h,w,np,nc,strength,distance,order,dither,ds,step,first){
  const cols=Math.floor(w/2),max=step*(step===85?3:7);
  const masks={bayer2:[[0,2],[3,1]],bayer4:[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]],diagonal2:[[0,1],[1,0]],diagonal4:[[0,2],[3,1]],vertical2:[[0,0],[1,1]],vertical4:[[0,1],[3,2]]};
  const mask=masks[dither],n=mask?mask.length*mask[0].length:0,levels=mask?Math.max(...mask.flat())+1:0;
  const source=['blue-noise','yliluoma','ostromoukhov','zhou-fang'].includes(dither)&&ds?preview:null;
  for(let p=0;p<np;p++){
    const po=p*nc*3, pairs=[];
    for(let a=first;a<nc;a++)for(let b=a;b<nc;b++){
      const aa=po+a*3,bb=po+b*3,dr=pal[aa]-pal[bb],dg=pal[aa+1]-pal[bb+1],db=pal[aa+2]-pal[bb+2];
      if(a!==b&&!(strength>0&&Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db))<=distance*step))continue;
      pairs.push([a,b,(pal[aa]+pal[bb])/2,(pal[aa+1]+pal[bb+1])/2,(pal[aa+2]+pal[bb+2])/2,(dr*dr*2+dg*dg*4+db*db)*(1-strength)*.25]);
    }
    const eligible=new Uint8Array(h*cols);
    for(let y=0;y<h;y++)for(let x=0;x<cols;x++){const i=y*w+x*2;eligible[y*cols+x]=valid[i]&&valid[i+1]&&pids[i]===p&&pids[i+1]===p;}
    const chosen=new Uint8Array(h*cols),target=new Float32Array(h*cols*3),cache=new Map();
    let curr=new Float64Array((cols+2)*3),next=new Float64Array(curr.length);
    for(let y=0;y<h;y++){
      const dir=y%2?-1:1;
      for(let x=dir>0?0:cols-1;x>=0&&x<cols;x+=dir){
        if(!eligible[y*cols+x])continue;
        const i=y*w+x*2,e=(x+1)*3;
        // NumPy pair targets and Floyd feedback are float32; match its rounding.
        let r,g,b;
        if(source){r=f((source[i*4]+source[(i+1)*4])/2);g=f((source[i*4+1]+source[(i+1)*4+1])/2);b=f((source[i*4+2]+source[(i+1)*4+2])/2);}
        else {r=f(f(rgb[i*3]+rgb[(i+1)*3])/2);g=f(f(rgb[i*3+1]+rgb[(i+1)*3+1])/2);b=f(f(rgb[i*3+2]+rgb[(i+1)*3+2])/2);}
        const ti=(y*cols+x)*3;target[ti]=r;target[ti+1]=g;target[ti+2]=b;
        if(dither==='floyd'){r=clamp(f(r+curr[e]),max);g=clamp(f(g+curr[e+1]),max);b=clamp(f(b+curr[e+2]),max);}
        const key=mask&&ds?r+','+g+','+b:null;let plan=key===null?undefined:cache.get(key);
        if(plan===undefined){
         let best=0,min=Infinity;
         for(let j=0;j<pairs.length;j++){const q=pairs[j],dr=f(q[2]-r),dg=f(q[3]-g),db=f(q[4]-b),score=f(dr*dr)*2+f(dg*dg)*4+f(db*db)+q[5];if(score<min){min=score;best=j;}}
         let alt=best,ratio=0;
         if(mask&&ds){
          const base=pairs[best];
          function ordered(q){const aa=po+q[0]*3,bb=po+q[1]*3;return pal[aa]*2+pal[aa+1]*4+pal[aa+2]>pal[bb]*2+pal[bb+1]*4+pal[bb+2]?[q[1],q[0]]:[q[0],q[1]];}
          const bo=ordered(base);
          for(let j=0;j<pairs.length;j++){
           const q=pairs[j],jo=ordered(q);if(jo[0]!==bo[0]&&jo[1]!==bo[1])continue;
           const dr=f(q[2]-base[2]),dg=f(q[3]-base[3]),db=f(q[4]-base[4]),norm=f(dr*dr)*2+f(dg*dg)*4+f(db*db);if(!norm)continue;
           let t=clamp((f(f(r-base[2])*dr)*2+f(f(g-base[3])*dg)*4+f(f(b-base[4])*db))/norm,1)*ds;
           t=root.StudioPixels.roundEven(t*n)/n;
           const mr=f(base[2]+f(t*dr)),mg=f(base[3]+f(t*dg)),mb=f(base[4]+f(t*db)),er=f(mr-r),eg=f(mg-g),eb=f(mb-b);
           const score=f(er*er)*2+f(eg*eg)*4+f(eb*eb)+(1-t)*base[5]+t*q[5]+.06*t*(1-t)*norm;
           if(score<min){min=score;alt=j;ratio=t;}
          }
         }
         plan=[best,alt,ratio];if(key!==null&&cache.size<8192)cache.set(key,plan);
        }
        const best=mask&&plan[2]>(mask[y%mask.length][x%mask[0].length]+.5)/levels?plan[1]:plan[0];chosen[y*cols+x]=best;
        const q=pairs[best];let a=q[0],bidx=q[1],aa=po+a*3,bb=po+bidx*3;
        let swap=false;
        if(order==='stripe')swap=pal[aa]*2+pal[aa+1]*4+pal[aa+2]>pal[bb]*2+pal[bb+1]*4+pal[bb+2];
        else {
          let normal=0,reverse=0;
          for(let c=0;c<3;c++){const weight=c===0?2:c===1?4:1;
            const d1=f(rgb[i*3+c]-pal[aa+c]),d2=f(rgb[(i+1)*3+c]-pal[bb+c]),d3=f(rgb[i*3+c]-pal[bb+c]),d4=f(rgb[(i+1)*3+c]-pal[aa+c]);
            normal+=f(f(d1*d1)+f(d2*d2))*weight;reverse+=f(f(d3*d3)+f(d4*d4))*weight;
          }swap=reverse<normal;
        }
        if(swap){[a,bidx]=[bidx,a];[aa,bb]=[bb,aa];}
        indices[i]=a;indices[i+1]=bidx;
        for(let c=0;c<3;c++){preview[i*4+c]=pal[aa+c];preview[(i+1)*4+c]=pal[bb+c];}
        if(dither==='floyd'&&ds){
          const er=f(f(r-q[2])*ds),eg=f(f(g-q[3])*ds),eb=f(f(b-q[4])*ds);
          function add(row,xx,yy,n){if(xx<0||xx>=cols||!eligible[yy*cols+xx])return;const k=(xx+1)*3;row[k]+=f(f(er*n)/16);row[k+1]+=f(f(eg*n)/16);row[k+2]+=f(f(eb*n)/16);}
          add(curr,x+dir,y,7);if(y+1<h){add(next,x-dir,y+1,3);add(next,x,y+1,5);add(next,x+dir,y+1,1);}
        }
      }
      [curr,next]=[next,curr];next.fill(0);
    }
    if(dither==='dbs'&&ds){
      const nc2=pairs.length+1,virtual=new Float32Array(nc2*3),vi=new Uint8Array(h*cols),vp=new Uint8Array(h*cols*4);
      for(let j=0;j<pairs.length;j++)for(let c=0;c<3;c++)virtual[(j+1)*3+c]=pairs[j][2+c]/step;
      for(let i=0;i<chosen.length;i++){vi[i]=chosen[i]+1;for(let c=0;c<3;c++)vp[i*4+c]=pairs[chosen[i]][2+c];}
      root.StudioPixels.dbsKernel(target,eligible,new Int32Array(h*cols),virtual,vi,vp,h,cols,1,nc2,1,ds,step,3);
      for(let y=0;y<h;y++)for(let x=0;x<cols;x++){
       if(!eligible[y*cols+x])continue;
       const q=pairs[vi[y*cols+x]-1],i=y*w+x*2;let a=q[0],b=q[1],aa=po+a*3,bb=po+b*3;
       let swap=pal[aa]*2+pal[aa+1]*4+pal[aa+2]>pal[bb]*2+pal[bb+1]*4+pal[bb+2];
       if(order!=='stripe'){let normal=0,reverse=0;for(let c=0;c<3;c++){const weight=c===0?2:c===1?4:1,d1=f(rgb[i*3+c]-pal[aa+c]),d2=f(rgb[(i+1)*3+c]-pal[bb+c]),d3=f(rgb[i*3+c]-pal[bb+c]),d4=f(rgb[(i+1)*3+c]-pal[aa+c]);normal+=f(f(d1*d1)+f(d2*d2))*weight;reverse+=f(f(d3*d3)+f(d4*d4))*weight;}swap=reverse<normal;}
       if(swap){[a,b]=[b,a];[aa,bb]=[bb,aa];}indices[i]=a;indices[i+1]=b;for(let c=0;c<3;c++){preview[i*4+c]=pal[aa+c];preview[(i+1)*4+c]=pal[bb+c];}
      }
    }
  }
}
const api={floydKernel,pairsKernel,
 floyd:(rgb,v,p,pal,ind,out,h,w,nc,first,s)=>buffers([[rgb,'f32'],[v,'u8'],[p,'i32'],[pal,'f32'],[ind,'u8'],[out,'u8']],(...a)=>floydKernel(...a,h,w,nc,first,s)),
 pairs:(rgb,v,p,pal,ind,out,h,w,np,nc,s,d,o,mode,ds,step,first)=>buffers([[rgb,'f32'],[v,'u8'],[p,'i32'],[pal,'f32'],[ind,'u8'],[out,'u8']],(...a)=>pairsKernel(...a,h,w,np,nc,s,d,o,mode,ds,step,first))};
root.StudioPixels=api;if(typeof module==='object')module.exports=api;
})(globalThis);

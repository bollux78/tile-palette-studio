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
  for(let p=0;p<np;p++){
    const po=p*nc*3, pairs=[];
    for(let a=first;a<nc;a++)for(let b=a;b<nc;b++){
      const aa=po+a*3,bb=po+b*3,dr=pal[aa]-pal[bb],dg=pal[aa+1]-pal[bb+1],db=pal[aa+2]-pal[bb+2];
      if(a!==b&&!(strength>0&&Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db))<=distance*step))continue;
      pairs.push([a,b,(pal[aa]+pal[bb])/2,(pal[aa+1]+pal[bb+1])/2,(pal[aa+2]+pal[bb+2])/2,(dr*dr*2+dg*dg*4+db*db)*(1-strength)*.25]);
    }
    const eligible=new Uint8Array(h*cols);
    for(let y=0;y<h;y++)for(let x=0;x<cols;x++){const i=y*w+x*2;eligible[y*cols+x]=valid[i]&&valid[i+1]&&pids[i]===p&&pids[i+1]===p;}
    let curr=new Float64Array((cols+2)*3),next=new Float64Array(curr.length);
    for(let y=0;y<h;y++){
      const dir=y%2?-1:1;
      for(let x=dir>0?0:cols-1;x>=0&&x<cols;x+=dir){
        if(!eligible[y*cols+x])continue;
        const i=y*w+x*2,e=(x+1)*3;
        // NumPy pair targets and Floyd feedback are float32; match its rounding.
        let r=f(f(rgb[i*3]+rgb[(i+1)*3])/2),g=f(f(rgb[i*3+1]+rgb[(i+1)*3+1])/2),b=f(f(rgb[i*3+2]+rgb[(i+1)*3+2])/2);
        if(dither==='floyd'){r=clamp(f(r+curr[e]),max);g=clamp(f(g+curr[e+1]),max);b=clamp(f(b+curr[e+2]),max);}
        let best=0,min=Infinity;
        for(let j=0;j<pairs.length;j++){const q=pairs[j],dr=f(q[2]-r),dg=f(q[3]-g),db=f(q[4]-b),score=f(dr*dr)*2+f(dg*dg)*4+f(db*db)+q[5];if(score<min){min=score;best=j;}}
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
  }
}
const api={floydKernel,pairsKernel,
 floyd:(rgb,v,p,pal,ind,out,h,w,nc,first,s)=>buffers([[rgb,'f32'],[v,'u8'],[p,'i32'],[pal,'f32'],[ind,'u8'],[out,'u8']],(...a)=>floydKernel(...a,h,w,nc,first,s)),
 pairs:(rgb,v,p,pal,ind,out,h,w,np,nc,s,d,o,mode,ds,step,first)=>buffers([[rgb,'f32'],[v,'u8'],[p,'i32'],[pal,'f32'],[ind,'u8'],[out,'u8']],(...a)=>pairsKernel(...a,h,w,np,nc,s,d,o,mode,ds,step,first))};
root.StudioPixels=api;if(typeof module==='object')module.exports=api;
})(globalThis);

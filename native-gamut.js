/* Weighted RGB convex-hull projection: preserves the anti-windup diffusion fix. */
(function(root){'use strict';
const f=Math.fround,round=root.StudioPixels.roundEven;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/Math.sqrt(dot(a,a))),clamp=x=>Math.max(0,Math.min(1,x));
const scale=[f(Math.sqrt(2)),2,1];
function polygon(points,ids,normal){const abs=normal.map(Math.abs),drop=abs.indexOf(Math.max(...abs)),axes=[0,1,2].filter(i=>i!==drop);ids=[...ids].sort((i,j)=>points[i][axes[0]]-points[j][axes[0]]||points[i][axes[1]]-points[j][axes[1]]);const turn=(o,a,b)=>(points[a][axes[0]]-points[o][axes[0]])*(points[b][axes[1]]-points[o][axes[1]])-(points[a][axes[1]]-points[o][axes[1]])*(points[b][axes[0]]-points[o][axes[0]]);function half(ids){const result=[];for(const i of ids){while(result.length>=2&&turn(result.at(-2),result.at(-1),i)<=1e-8)result.pop();result.push(i);}return result.slice(0,-1);}return [...half(ids),...half([...ids].reverse())];}
function hull(colors){
 const points=[...new Map(colors.map(c=>[c.join(','),c])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]).map(c=>c.map((v,i)=>v*scale[i])),planes=[],triangles=[],segments=[];if(points.length===1)return {points,planes,triangles,segments};
 let normal;outer:for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)for(let k=j+1;k<points.length;k++){const n=cross(sub(points[j],points[i]),sub(points[k],points[i]));if(Math.sqrt(dot(n,n))>1e-8){normal=unit(n);break outer;}}
 if(!normal){const d=sub(points.at(-1),points[0]),v=points.map(p=>dot(p,d));segments.push([v.indexOf(Math.min(...v)),v.indexOf(Math.max(...v))]);return {points,planes,triangles,segments};}
 function triangulate(ids,n){const poly=polygon(points,ids,n);for(let i=1;i<poly.length-1;i++)triangles.push([poly[0],poly[i],poly[i+1]]);}
 if(points.every(p=>Math.abs(dot(sub(p,points[0]),normal))<1e-6)){triangulate(points.map((_,i)=>i),normal);return {points,planes,triangles,segments};}
 const faces=new Map();
 for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)for(let k=j+1;k<points.length;k++){
  let n=cross(sub(points[j],points[i]),sub(points[k],points[i]));if(Math.sqrt(dot(n,n))<1e-8)continue;n=unit(n);let d=dot(points[i],n),s=points.map(p=>dot(p,n)-d);
  if(Math.max(...s)<=1e-6){}else if(Math.min(...s)>=-1e-6){n=mul(n,-1);d=-d;}else continue;
  const key=n.map(v=>round(v*1e7)/1e7).join(',')+','+round(d*1e5)/1e5,ids=points.map((p,i)=>Math.abs(dot(p,n)-d)<1e-5?i:-1).filter(i=>i>=0);faces.set(key,[n,d,ids]);
 }
 for(const [n,d,ids] of faces.values()){planes.push([n,d]);triangulate(ids,n);}return {points,planes,triangles,segments};
}
function project(v,h){
 const p=v.map((x,i)=>x*scale[i]);if(h.planes.length&&h.planes.every(([n,d])=>dot(p,n)-d<=1e-6))return v;
 let best=Infinity,nearest=h.points[0];function keep(q){const d=sub(p,q),cost=dot(d,d);if(cost<best){best=cost;nearest=q;}}
 if(h.points.length===1)keep(h.points[0]);function edge(a,b){const dir=sub(b,a),t=clamp(dot(sub(p,a),dir)/dot(dir,dir));return add(a,mul(dir,t));}
 for(const [i,j] of h.segments)keep(edge(h.points[i],h.points[j]));
 for(const [i,j,k] of h.triangles){const [a,b,c]=[h.points[i],h.points[j],h.points[k]],u=sub(b,a),v=sub(c,a),n=unit(cross(u,v)),q=sub(p,mul(n,dot(sub(p,a),n))),uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),den=uu*vv-uv*uv,pu=dot(sub(q,a),u),pv=dot(sub(q,a),v),s=(vv*pu-uv*pv)/den,t=(uu*pv-uv*pu)/den;
  if(s>=-1e-8&&t>=-1e-8&&s+t<=1+1e-8)keep(q);else for(const [start,end] of [[a,b],[b,c],[c,a]])keep(edge(start,end));
 }return nearest.map((x,i)=>f(x/scale[i]));
}
root.StudioGamut={hull,project};if(typeof module==='object')module.exports=root.StudioGamut;
})(globalThis);

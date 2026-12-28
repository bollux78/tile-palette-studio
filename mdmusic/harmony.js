// The harmony of a song that has only a melody and a bass (SN76489: three voices). Finds the chord of each moment from
// the notes that are there, and writes the inner voices that the music asks for. For the free channels of the YM2413.
const CHORD_KINDS=[[0,4,7],[0,3,7],[0,3,6]] // major, minor, diminished
// notes: {k,a,z,w} (key, from, to, weight). Returns [{a,z,root,kind,set}], set = pitch classes, sure of the third or not.
function chordsOf(notes,end,step=6){
 const n=Math.ceil(end/step),H=Array.from({length:n},()=>new Float32Array(12)),low=new Array(n).fill(null),key=new Float32Array(12)
 for(const q of notes)for(let i=Math.floor(q.a/step);i<=Math.min(n-1,Math.floor((q.z-1)/step));i++){
  const t=Math.min(q.z,(i+1)*step)-Math.max(q.a,i*step);if(t<=0)continue
  const p=(q.k%12+12)%12;H[i][p]+=t*(q.w||1);key[p]+=t*(q.w||1);if(q.k<60&&(low[i]===null||q.k<low[i]))low[i]=q.k
 }
 // Best scale of the whole song: a chord outside it has to earn its place.
 let scale=null;for(let r=0;r<12;r++)for(const m of [[0,2,4,5,7,9,11],[0,2,3,5,7,8,11]]){const x=m.reduce((s,d)=>s+key[(r+d)%12],0);if(!scale||x>scale[0])scale=[x,m.map(d=>(r+d)%12)]}
 const K=[];for(let r=0;r<12;r++)CHORD_KINDS.forEach((c,kind)=>{const set=c.map(d=>(r+d)%12);K.push({root:r,kind,set,out:set.filter(p=>!scale[1].includes(p)).length})})
 // Viterbi: each moment prefers the chord that holds its notes and sits on its bass; changing costs, less where the bass moves.
 let cost=new Float64Array(K.length),back=[]
 for(let i=0;i<n;i++){
  const move=i>0&&low[i]!==null&&low[i]!==low[i-1],sum=H[i].reduce((a,b)=>a+b,0),turn=move?1.4:4.5
  let best=0;for(let c=1;c<K.length;c++)if(cost[c]<cost[best])best=c
  const now=new Float64Array(K.length),b=new Uint8Array(K.length)
  for(let c=0;c<K.length;c++){
   const stay=cost[c]<=cost[best]+turn;b[c]=stay?c:best;let v=stay?cost[c]:cost[best]+turn
   if(sum){const x=K[c],inside=x.set.reduce((s,p)=>s+H[i][p],0);v+=2.2*(1-inside/sum)+(low[i]!==null?(low[i]%12===x.root?0:x.set.includes(low[i]%12)?.35:.8):0)+.25*x.out+(x.kind===2?.35:0)}
   now[c]=v
  }
  cost=now;back.push(b)
 }
 let c=cost.indexOf(Math.min(...cost));const path=new Array(n);for(let i=n-1;i>=0;i--){path[i]=c;c=back[i][c]}
 const out=[];for(let i=0;i<n;i++){const l=out.at(-1);if(l&&l.c===path[i])l.z=Math.min(end,(i+1)*step);else out.push({c:path[i],a:i*step,z:Math.min(end,(i+1)*step)})}
 return out.map(x=>{
  const h=new Float32Array(12);let all=0,inside=0;for(let i=Math.floor(x.a/step);i<Math.ceil(x.z/step);i++)for(let p=0;p<12;p++){h[p]+=H[i][p];all+=H[i][p];if(K[x.c].set.includes(p))inside+=H[i][p]}
  const k=K[x.c],third=k.set[1],other=(k.root+(k.kind?4:3))%12
  // The third gives the chord its colour: it is played when the music has it, or when only one of the two fits the song.
  const heard=h[third]>all*.04&&h[third]>h[other]*1.5,sure=heard||h[other]<=all*.02&&scale[1].includes(third)&&!scale[1].includes(other)
  return {a:x.a,z:x.z,root:k.root,kind:k.kind,set:sure?k.set:[k.root,k.set[2]],fit:all?inside/all:0,sure}
 })
}
// Three inner voices for the chords, each moving as little as possible from one chord to the next.
function voiceChords(chords,{from=53,to=69,avoid=()=>false}={}){
 let last=null
 return chords.map(x=>{
  const pool=[];for(let k=from;k<=to;k++)if(x.set.includes(k%12))pool.push(k)
  let best=null
  for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)for(let l=j+1;l<=pool.length;l++){
   const v=l<pool.length?[pool[i],pool[j],pool[l]]:[pool[i],pool[j]],three=new Set(v.map(k=>k%12)).size
   let c=(x.set.length-three)*8+(v.length<3?5:0)+(v.at(-1)-v[0]>12?4:0)+(v.some((k,q)=>q&&k-v[q-1]<3)?4:0)+v.filter(k=>avoid(k,x)).length*2
   c+=last?v.reduce((s,k,q)=>s+Math.abs(k-(last[q]??last.at(-1))),0)*.8:Math.abs(v[0]-57)*.5
   if(!best||c<best[0])best=[c,v]
  }
  if(best)last=best[1];return {...x,keys:best?best[1]:[]}
 })
}
// Chord tones for the free channels of the YM2413. busy(c,a,z): is the channel taken there? level[f]: volume step (0 = loudest)
// of the strongest voice at that moment, or 99. hits: where the bass is struck. style 1: held strings; 2: struck with the bass.
// Returns [{c,k,a,z,i,v}], v = volume step for each moment.
function fillChords({notes,end,loop,level,hits,busy,channels,style,strict=false}){
 const on=[...new Set(notes.map(n=>n.a))].sort((a,b)=>a-b),near=f=>{let b=f,d=5;for(const x of on)if(Math.abs(x-f)<d){d=Math.abs(x-f);b=x}return b}
 let list=chordsOf(notes,end).filter(x=>x.z-x.a>=15||x.fit>.9);list.forEach((x,i)=>{x.a=i?near(x.a):x.a;if(i)list[i-1].z=x.a});list=list.filter(x=>x.z-x.a>8)
 const heard=(k,x)=>notes.some(n=>n.k===k&&Math.min(n.z,x.z)-Math.max(n.a,x.a)>.3*(x.z-x.a)),chords=voiceChords(list,{avoid:heard}),out=[],taken=Array.from({length:channels},()=>[])
 // strict: only tones that the song itself plays around there. For chips whose music already has its chords.
 if(strict)for(const x of chords){
  const h=new Array(12).fill(0);for(const n of notes){const d=Math.min(n.z,x.z+12)-Math.max(n.a,x.a-12);if(d>0)h[(n.k%12+12)%12]+=d}
  const m=Math.max(...h);x.keys=x.keys.filter(k=>h[(k%12+12)%12]>m*.15)
 }
 // It breathes with the song: silent where nothing plays for a while.
 const live=new Array(end).fill(99);{let last=-99,v=99;for(let f=0;f<end;f++){if(level[f]<99){last=f;v=level[f]}if(f-last<20)live[f]=v}}
 const free=(c,a,z)=>{const l=[];let from=-1;for(let f=a;f<=z;f++){const ok=f<z&&live[f]<99&&!busy(c,f)&&!taken[c].some(t=>f>=t[0]&&f<t[1]);if(ok&&from<0)from=f;if(!ok&&from>=0){if(f-from>=9)l.push([from,f-1]);from=-1}}return l}
 for(const x of chords){
  const cut=[x.a];if(style===2){for(const h of hits)if(h>x.a+7&&h<x.z-5&&h-cut.at(-1)>=11)cut.push(h)}else{for(let f=x.a+192;f<x.z-60;f+=192)cut.push(near(f))}
  if(loop>x.a&&loop<x.z&&!cut.includes(loop))cut.push(loop);cut.sort((a,b)=>a-b)
  cut.forEach((a,i)=>{const z=cut[i+1]??x.z
   for(const k of x.keys){
    let best=null;for(let c=0;c<channels;c++){const l=free(c,a,z),t=l.reduce((s,q)=>s+q[1]-q[0],0);if(t&&(!best||t>best[0]))best=[t,c,l]}
    if(!best||best[0]<(z-a)*.3)continue
    for(const [p,q] of best[2]){if(style===2&&p>a+3)continue;taken[best[1]].push([p,q+1]);out.push({c:best[1],k,a:p,z:q,i:style===2?2:1,v:f=>live[f]})}
   }
  })
 }
 out.chords=chords;return out
}

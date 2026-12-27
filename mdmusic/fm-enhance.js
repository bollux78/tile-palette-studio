// FM ENHANCED for Mega Drive VGMs: FM percussion found by fm-drums.js is muted and
// played with the Fluid drums on the DAC; every other channel is untouched.
// FM3 can tune its operators apart. When only drums used that, it becomes an ordinary channel.
function fmdPlan(b,kit){return fmdPlanWith(b,kit,true)||fmdPlanWith(b,kit,false)}
function fmdPlanWith(b,kit,free3){
 const info=fmdNotes(b);if(!info)return null
 // The song plays its own samples: its drums are there already, and what FM adds belongs to it.
 if(info.played>.15)return null
 const groups=fmdDetect(info).filter(g=>g.kind),drum=new Map(groups.flatMap(g=>g.notes.map(n=>[n,g])))
 if(drum.size<4)return null
 const tail=9000,apart=info.notes.some(n=>n.special),special=apart&&(!free3||info.notes.some(n=>n.special&&!drum.has(n))),all=[...drum.keys()]
 const own=info.notes.filter(n=>!drum.has(n)&&!n.muted),only=[0,1,2,3,4].filter(c=>!(c===2&&special)&&all.some(n=>n.c===c)&&!own.some(n=>n.c===c))
 // The DAC takes FM6. If some channel had nothing but drums, FM6 moves there for good;
 // otherwise its notes that meet a drum borrow whatever channel is idle at that moment.
 const move=own.some(n=>n.c===5)&&only.length?only[0]:-1
 let kept=new Set(),reloc=new Map()
 for(let pass=0;move<0&&pass<8;pass++){
  const six=own.filter(n=>n.c===5),hits=all.filter(n=>!kept.has(n)),busy=[...own.filter(n=>n.c!==5),...kept],before=kept.size;reloc=new Map()
  const lanes=[0,1,2,3,4].filter(c=>!(c===2&&special)).map(c=>({c,notes:busy.filter(n=>n.c===c).map(n=>[n.time,n.end])}))
  let was;for(const s of six){
   const met=hits.filter(h=>h.time<s.end+1100&&h.time+tail>s.time);if(!met.length)continue
   // Leave room for the release of the previous note and for the attack of the next one.
   // Notes that follow each other on FM6 may do the same on the borrowed channel.
   const l=lanes.filter(l=>l.notes.every(([x,z,lent])=>(lent?z:z+1500)<=s.time||x>=s.end+735)).sort((p,q)=>(q===was)-(p===was)||gap(q,s)-gap(p,s))[0]
   was=l
   if(l){l.notes.push([s.time,s.end,true]);reloc.set(s,l.c)}
   else for(const h of met)if(s.time<=h.time+2205&&h.c!==5)kept.add(h)
  }
  if(kept.size===before)break
 }
 if(!apart&&!free3||apart&&!special&&[...kept].some(n=>n.special))return null
 function gap(l,s){let g=1e9;for(const [,z] of l.notes)if(z<=s.time)g=Math.min(g,s.time-z);return g}
 const crash=groups.find(g=>g.kind==='crash')
 if(crash)kit={...kit,crash:fmdCrash(crash,kit)}
 const stay=move<0?own.filter(n=>n.c===5&&!reloc.has(n)):[],hits=[],muted=new Set()
 const toms=groups.filter(g=>g.kind==='tom').flatMap(g=>g.notes.map(n=>[n,g.f0*(n.trace[0]&2047)*2**(n.trace[0]>>11&7)/((g.e.trace[0]&2047)*2**(g.e.trace[0]>>11&7)||1)]))
 const size=fluidToms(toms.map(x=>x[1])),tom=new Map(toms.map(([n],i)=>[n,size[i]]))
 for(const g of groups){
  const e=g.notes[g.notes.length>>1],car=[[3],[3],[3],[3],[2,3],[1,2,3],[1,2,3],[0,1,2,3]][e.patch[28]&7],tl=n=>Math.min(...car.map(i=>n.patch[4+i]))
  const ref=drumRms(fmdRender(e.patch,e.trace,g.hold,e.mask,.2,e.free),FMD_FS)
  for(const n of g.notes){
   if(kept.has(n))continue
   const next=stay.find(m=>m.time>n.time),stop=next&&next.time<n.time+11025?next.time:undefined
   const kind=tom.get(n)||g.piece||g.kind,gain=ref*10**((tl(e)-tl(n))*.75/20)/kit[kind].rms
   muted.add(n);if(g.layer)continue
   hits.push({time:n.time,stop,kind,gain:Math.max(.2,Math.min(g.kind==='hat'?.8:1.3,gain*(g.kind==='kick'?1.2:1)))})
  }
 }
 // Two channels often share one tom a frame apart to make it fatter. One sample is enough.
 hits.sort((x,y)=>x.time-y.time)
 for(let i=hits.length-1;i>0;i--)for(let j=i-1;j>=0&&hits[i].time-hits[j].time<1500;j--)if(/^tom/.test(hits[i].kind)&&/^tom/.test(hits[j].kind)){hits[j].gain=Math.max(hits[j].gain,hits[i].gain);hits[j].kind=hits[i].kind<hits[j].kind?hits[i].kind:hits[j].kind;hits.splice(i,1);break}
 if(hits.length<4||muted.size<drum.size*.5)return null
 const quiet=[0,1,2,3,4,5].filter(c=>!(c===2&&special)&&all.some(n=>n.c===c)&&info.notes.every(n=>n.c!==c||muted.has(n))&&![...reloc.values()].includes(c))
 return {kit,vgm:fmdRewrite(b,new Set([...muted].map(n=>n.at)),new Set(quiet),move,new Map([...reloc].map(([n,c])=>[n.at,c])),apart&&!special),hits:hits.sort((x,y)=>x.time-y.time),info,move,
  moved:reloc.size,kept:kept.size,counts:Object.fromEntries(groups.map(g=>[g.kind,groups.filter(x=>x.kind===g.kind).reduce((s,x)=>s+x.notes.length,0)]))}
}
// The song's own cymbal as a 0.7 s sample, with the attack of the Fluid crash.
function fmdCrash(g,kit){
 const e=g.notes[g.notes.length>>1],w=fmdRender(e.patch,e.trace,Math.max(g.hold,4),e.mask,.7,e.free),n=Math.floor(w.length*13983/FMD_FS)-2,out=new Float32Array(n),step=FMD_FS/13983
 for(let i=0;i<n;i++){let s=0,a=Math.floor(i*step),b=Math.floor((i+1)*step);for(let j=a;j<b;j++)s+=w[j];out[i]=s/(b-a)*Math.min(1,(n-i)/2800)}
 const own=drumRms(out)||1,k=kit.crash,wave=out.map((x,i)=>x/own*.2+(k.wave[i]||0)*.2/k.rms*.6),peak=wave.reduce((m,x)=>Math.max(m,Math.abs(x)),0)
 const y=wave.map(x=>x/Math.max(1,peak));return {wave:y,rms:drumRms(y)}
}
// Copy a VGM without the replaced key-ons, without drum-only channels, and with FM6 moved
// for good (move) or note by note (reloc: position of the key-on -> borrowed channel).
function fmdRewrite(b,mute,quiet,move,reloc=new Map(),plain=false){ // plain: FM3 leaves its special mode
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true)
 let p=u(8)>=0x150&&u(52)?52+u(52):64;const loopAt=u(28)?28+u(28):-1,out=Array.from(b.subarray(0,p));let loop=0
 const code=c=>c>2?c+1:c,chip=Array.from({length:6},()=>new Int16Array(256).fill(-1)),put=(c,r,d)=>{if(r<0xa0||r>=0xb0){if(chip[c][r]===d)return;chip[c][r]=d}out.push(0x52+(c>2?1:0),r|c%3,d)},regs=Array.from({length:6},()=>new Int16Array(256).fill(-1))
 const held=new Array(6).fill(0) // 1: playing a borrowed note, 2: patch must be restored
 let target=-1
 function load(c,from){
  for(let r=0x30;r<0xa0;r+=4)if(regs[from][r]>=0)put(c,r,regs[from][r])
  for(const r of [0xb0,0xb4,0xa4,0xa0])if(regs[from][r]>=0)put(c,r,regs[from][r]|(c===5&&r===0xb4?0xc0:0))
 }
 // The DAC goes through the panning of FM6, whatever the song left there.
 out.push(0x53,0xb6,0xc0)
 const release=()=>{out.push(0x52,0x28,code(target));held[target]=2;target=-1}
 while(p<b.length){
  if(p===loopAt){loop=out.length;chip.forEach(x=>x.fill(-1))}
  const at=p,op=b[p];let n=1
  if(op===0x66){if(target>=0)release();held.forEach((h,c)=>h&&load(c,c));out.push(op);break}
  if(op===0x61)n=3
  else if(op===0x67)n=7+(u(p+3)&0x7fffffff)
  else if(op===0x50||op===0x4f||op>=0x30&&op<0x40)n=2
  else if(op>=0x90&&op<=0x95)n=op===0x92?6:op===0x93?11:op===0x94?2:5
  else if(op===0xe0||op>=0xe1)n=5
  else if(op>=0x40&&op<0x4f||op>=0x51&&op<0x60||op>=0xa0&&op<0xc0)n=3
  else if(op>=0xc0&&op<0xe0)n=4
  p+=n
  if(op===0x52||op===0x53){
   const q=op-0x52,r=b[at+1];let d=b[at+2]
   if(plain&&!q){if(r===0x27)d&=0x3f;if(r>=0xa8&&r<0xb0)continue;if(r===0x27){out.push(op,r,d);continue}}
   if(!q&&r===0x28&&(d&3)!==3){
    let c=(d&3)+(d&4?3:0)
    if(mute.has(at))d&=15
    if(c===5&&move<0&&(target>=0||reloc.has(at))){
     if(target>=0)release()
     if(reloc.has(at)){target=reloc.get(at);out.push(0x52,0x28,6,0x52,0x28,code(target));load(target,5);out.push(0x52,0x28,d&0xf0|code(target));held[target]=1;continue}
     if(!(d>>4)){out.push(op,r,d);continue}
    }
    if(move>=0&&c===5)c=move
    else if(quiet.has(c)||held[c]===1)continue
    if(held[c]===2&&d>>4){load(c,c);held[c]=0}
    out.push(op,r,d&0xf0|code(c));continue
   }
   if(r>=0x30&&(r&3)!==3&&!(q===0&&r>=0xa8&&r<0xb0)){
    let c=q*3+(r&3);const a=r&0xfc
    if(move>=0&&c===5)c=move
    else if(quiet.has(c))continue
    regs[c][a]=d
    if(c===5&&target>=0)put(target,a,d)
    if(!held[c])put(c,a,c===5&&a===0xb4?d|0xc0:d)
    continue
   }
  }
  for(let i=at;i<p;i++)out.push(b[i])
 }
 const x=Uint8Array.from(out),w=new DataView(x.buffer)
 w.setUint32(4,x.length-4,true);w.setUint32(20,0,true);w.setUint32(28,loop?loop-28:0,true);return x
}
// Songs the SGDK converter rejects (too many writes in one frame) still fit XGC when
// they have no samples: direct register stream without repeated writes.
function mdXGC(b,pcm){
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true),loopAt=u(28)?28+u(28):-1
 let p=u(8)>=0x150&&u(52)?52+u(52):64,time=0,loop=-1;const frames=[],seen=[new Int16Array(256).fill(-1),new Int16Array(256).fill(-1)],tick=t=>3+Math.round(t/735)
 const push=(...x)=>(frames[tick(time)]??=[]).push(x)
 while(p<b.length){
  if(p===loopAt){loop=tick(time);seen.forEach(s=>s.fill(-1))}
  const op=b[p++]
  if(op===0x66)break
  else if(op===0x61){time+=v.getUint16(p,true);p+=2}
  else if(op===0x62)time+=735
  else if(op===0x63)time+=882
  else if(op>=0x70&&op<0x80)time+=op-0x6f
  else if(op===0x50){const d=b[p++];push((d&0x90)===0x90?24:16,d)}
  else if(op===0x4f)p++
  else if(op===0x52||op===0x53){
   const q=op-0x52,r=b[p++],d=b[p++]
   if(!q&&r===0x28)push(64,d)
   else if(!q&&(r===0x2a||r===0x2b||r>=0x24&&r<0x27))continue
   else if(r>=0xa0&&r<0xb0||seen[q][r]!==d){seen[q][r]=d;push(q?48:32,r,d)}
  }else throw Error('comando VGM 0x'+op.toString(16)+' sem suporte')
 }
 return buildXGC(frames,Math.max(tick(time),loop+1),loop,pcm)
}
function xg2Unpack(b,a,packed,fm){
 // Raw commands of one XGM2 stream, with the loop target as an index of the result.
 const out=[];let p=a,lit=0,match=0,off=0,target=-1
 const at=[] // unpacked position of every packed block start
 const get=()=>{
  if(!packed){out.push(b[p]);return b[p++]}
  while(!lit&&!match){at.push([p-a,out.length]);const x=b[p++];lit=x>>5;match=x&31;if(match===1)match=0;off=0}
  let x;if(lit){x=b[p++];lit--}else{if(!off)off=256-b[p++];x=out[out.length-off];match--}
  out.push(x);return x
 }
 const cmds=[]
 for(;;){
  const pos=out.length,v=get(),x=v&15,hi=v>>4;let skip=0,wait=0,end=false
  if(fm){
   if(hi===0)wait=x<15?x+1:16+get()
   else if([1,9,10,12].includes(hi))skip=1
   else if(hi===2)skip=30
   else if(hi===3)skip=2
   else if(hi===8){skip=2;wait=1}
   else if(hi===11||hi===13){skip=1;wait=1}
   else if(hi===14)skip=2*((x&7)+1)
   else if(v===255)end=true
   else if(v===0xf8||v===0xf9)skip=1
  }else{
   if(hi===0){if(x===15)end=true;else wait=x<14?x+1:15+get()}
   else if(hi===1){skip=1;wait=x&1}
   else if(hi===2)skip=1
   else if(hi===3){skip=1;wait=1}
   else if(hi<8||hi>11)wait=x&8?1:0
  }
  if(end){
   const l=get()+256*get()+65536*get()
   if(l!==0xffffff)target=packed?at.find(e=>e[0]===l)?.[1]??-2:l
   cmds.push({pos,end:true});break
  }
  while(skip--)get()
  cmds.push({pos,wait,data:out.slice(pos)})
 }
 if(target===-2)throw Error('loop XGM2')
 return {cmds,target}
}
// The Z80 driver always unpacks. Same rules as SGDK's XGCPacker: blocks of 0-7 literals and
// a 2-31 byte match in a 256-byte window, never crossing a 256-byte page of the packed data;
// a zero ends every group of whole frames (32 to 255 bytes); history restarts at the loop.
function xg2Pack(cmds,target,fm){
 const out=[]
 function block(lit,len,off){
  const size=lit.length+(len?2:1),start=out.length
  if(start>>8!==start+size-1>>8){
   const room=256-(start&255)
   if(room>1){out.push((room-1)<<5|1,...lit.slice(0,room-1));lit=lit.slice(room-1)}else out.push(1)
  }
  if(len)out.push(lit.length<<5|len,...lit,-off&255)
  else if(lit.length)out.push(lit.length<<5,...lit)
 }
 function segment(list){
  const raw=[],ends=[]
  for(const c of list){for(const x of c.data)raw.push(x);if(c.wait||c===list.at(-1))ends.push(raw.length)}
  if(!raw.length)return
  let from=0,i=0
  while(from<raw.length){
   let to=0;while(i<ends.length&&(ends[i]-from<256)&&to-from<32)to=ends[i++]
   if(to<=from)throw Error('quadro XGM2 muito longo '+(ends[i]-from))
   let lit=[]
   for(let p=from;p<to;){
    let len=0,off=0
    for(let q=Math.max(0,p-256);q<p;q++){
     let k=0;while(k<31&&p+k<to&&raw[q+k]===raw[p+k])k++
     if(k>len){len=k;off=p-q;if(k===31)break}
    }
    if(len>2){block(lit,len,off);lit=[];p+=len}
    else{lit.push(raw[p++]);if(lit.length===7){block(lit,0,0);lit=[]}}
   }
   if(lit.length)block(lit,0,0)
   out.push(0);from=to
  }
 }
 const cut=target?cmds.indexOf(target):-1,body=cmds.filter(c=>!c.end)
 if(cut>0)segment(body.slice(0,cut))
 const loop=cut<0?0xffffff:out.length
 segment([...body.slice(Math.max(0,cut)),{wait:0,data:[fm?255:15,loop&255,loop>>8&255,loop>>16&255]}])
 while(out.length&255)out.push(255);return out
}
// Add drum samples to a converted song. plan.hits are in VGM time.
function xg2AddDrums(b,plan,kit=plan.kit){
 const le=i=>b[i]+256*b[i+1],s=le(2)*256,fmLen=le(4)*256,a=256+s,packed=!!(b[1]&8)
 const fm=xg2Unpack(b,a,packed,true),psg=xg2Unpack(b,a+fmLen,packed,false)
 const loopOf=x=>x.target<0?null:x.cmds.find(c=>c.pos===x.target)
 const fmLoop=loopOf(fm),psgLoop=loopOf(psg);if(fm.target>=0&&!fmLoop||psg.target>=0&&!psgLoop)throw Error('loop XGM2')
 // Which VGM instant is frame 0? Align key-ons.
 let f=0;const keys=new Set(),used=new Set()
 for(const c of fm.cmds){
  if(c.end)break
  const [v,d]=c.data,hi=v>>4;if(hi===1)used.add(v&3)
  if((hi===3||hi===8)&&d&128||hi===4&&v&8||hi===5||v===0xf8&&d>>4)keys.add(f)
  f+=c.wait
 }
 const total=f,notes=plan.info.notes;let best=-1,shift=0
 for(let k=-3*735;k<=3*735;k+=105){let n=0;for(const x of notes)if(keys.has(Math.floor((x.time+k)/735)))n++;if(n>best){best=n;shift=k}}
 const channel=[0,1,2].find(c=>!used.has(c))??2
 // The driver mixes the drums: up to 2.5% slower on dense songs, but a third less ROM than premixed ones.
 const free=[0,1,2].filter(c=>!used.has(c))
 const frameOf=t=>Math.max(0,Math.min(total-1,Math.floor((t+shift)/735)))
 const hits=plan.hits.map(h=>({...h,t:frameOf(h.time),stop:h.stop&&frameOf(h.stop)}))
 const ids=[];for(let i=0;i<124&&le(8+i*2)!==65535;i++)ids.push(le(8+i*2));if(!ids.length)ids.push(0)
 const bank=plan.track?{samples:plan.track.samples,plays:plan.track.plays.map(([t,id,c=channel])=>[frameOf(t),c,id])}:drumBank(hits,kit,{max:Math.min(62,123-ids.length),channels:free.length?free:[channel],rate:13300}),base=ids.length-1
 const at=new Map(),add=(t,x)=>{if(!at.has(t))at.set(t,[]);at.get(t).push(x)}
 // The driver turns the DAC on while a sample plays and gives FM6 back afterwards.
 // Half rate: the driver counts the output, twice the size of the sample, so each one has a start and an end of its own.
 const half=!!plan.track?.half;if(half&&ids.length+2*bank.samples.length>124)throw Error('samples demais para o driver XGM2')
 for(const [t,c,id] of bank.plays)add(t,[half?0x14|c:0x10|c,id?half?base+2*id-1:base+id:0])
 const out=[];f=0
 const flush=t=>{for(const x of at.get(t)||[])out.push({data:x,wait:0});at.delete(t)}
 let target=null
 for(const c of fm.cmds){
  if(c.end){out.push(c);break}
  if(c===fmLoop){target={data:[],wait:0};out.push(target)}
  if(at.has(f))flush(f)
  if(c.wait>1){
   let left=c.wait
   const wait=n=>{while(n>0){const k=Math.min(n,271);out.push({data:k<16?[k-1]:[15,k-16],wait:k});n-=k}}
   let run=0
   for(let i=0;i<c.wait;i++){if(i&&at.has(f+i)){wait(run);run=0;flush(f+i)}run++}
   wait(run);f+=left
  }else{out.push(c);f+=c.wait}
 }
 // The first frame loads every instrument and can pass the 255 bytes of a packed group: spread
 // it over two or three frames, delaying the PSG stream by the same amount.
 for(let from=0,again=true;again;){
  again=false
  for(let i=from,sum=0;i<out.length&&!out[i].end;i++){
   sum+=out[i].data.length
   if(sum>240){
    const inside=target&&out.indexOf(target)<i,k=psgLoop?psg.cmds.indexOf(psgLoop):0
    out.splice(i,0,{data:[0],wait:1});psg.cmds.splice(psgLoop&&inside?k+1:0,0,{data:[0],wait:1});from=i+1;again=true;break
   }
   if(out[i].wait)break
  }
 }
 const F=xg2Pack(out,target,true),P=xg2Pack(psg.cmds,psgLoop,false),extra=bank.samples.reduce((n,x)=>n+x.length,0),r=new Uint8Array(256+s+extra+F.length+P.length),w=new DataView(r.buffer)
 r.set(b.subarray(0,8));r[1]=b[1]&1|8;w.setUint16(2,(s+extra)/256,true);w.setUint16(4,F.length/256,true);w.setUint16(6,P.length/256,true)
 r.fill(255,8,256);let end=ids.at(-1)
 for(const x of bank.samples){if(half)ids.push(end+x.length/128);end+=x.length/256;ids.push(end)}
 ids.forEach((x,i)=>w.setUint16(8+i*2,x,true))
 r.set(b.subarray(256,256+s),256);let o=256+s
 // The table end must match the data: samples start right after the original block.
 if(ids[base]*256!==s)throw Error('amostras XGM2')
 for(const x of bank.samples){r.set(new Uint8Array(x.buffer,x.byteOffset,x.length),o);o+=x.length}
 r.set(F,o);r.set(P,o+F.length);if(r.length>0x1fff00)throw Error('XG2 acima do limite')
 xg2AddDrums.info={moved:plan.moved,kept:plan.kept,match:best/notes.length,shift,samples:bank.samples.length,plays:bank.plays.length,channel,total}
 return r
}

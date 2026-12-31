// Modules (XM, S3M, IT, MOD of any size) and songs of samples on the Mega Drive: one copy of each sample in the ROM, played at any
// pitch by the 68000, eight voices at once (tool/module). MDMusic, GPL-3.0-or-later.
// The score comes from master-samples.js. The player only mixes: every note, volume and turn of a loop is written here.
// smooth: a voice whose points between points are worked out, so that no noise comes with the change of pitch.
// slow, exact, room: what a voice costs to the 68000 for each output, at any pitch or at its own, and what there is for all of them.
const MD8={slow:48,exact:34,room:460,smooth:s=>s<=0xc000?112*s/65536+45:68*s/65536+42,rate:53267/5,run:16,voices:8,magic:0x4d445338}
// Whether a sample is so dull that half of its points are enough: each point is compared with the middle of its neighbors.
function moduleDull(x,f){
 const w=Math.max(1,f),at=i=>{const p=i*w,a=Math.floor(p),t=p-a;return (x.data[a]||0)*(1-t)+(x.data[a+1]||0)*t},n=Math.floor((x.end-2)/w)-2,step=Math.max(1,Math.floor(n/20000));let off=0,all=0
 for(let i=1;i<n;i+=step){const b=at(i);off+=(b-(at(i-1)+at(i+1))/2)**2;all+=b*b}
 return off<all*6e-4
}
// The copies of each sample. The 68000 has no time to smooth between two points of a sample: at any speed but its own, points are
// repeated or left out, and in long sounds that is heard as a crackle that never stops (Unreal, 28/12). So a copy is made for the
// very pitch of the notes that are heard the most, and it plays point by point; the others take the nearest copy.
// more: how many bytes these copies may add to the one that each sample needs. -> Map key -> copies
const MD8_CENTS=(a,b)=>Math.abs(1200*Math.log2(a/b))
function moduleWaves(notes,more=1){
 const RATE=MD8.rate,RUN=MD8.run,by=new Map(),waves=new Map(),want=[];for(const n of notes){if(!by.has(n.key))by.set(n.key,[]);by.get(n.key).push(n)}
 const far=(l,x)=>{if(x.loop>=0)return x.end;let m=0;for(const n of l)m=Math.max(m,n.from+(Math.min(n.off,n.end)-n.t+.02)*Math.max(...n.rate.map(q=>q[1])));let end=Math.min(x.end,Math.ceil(m)+8),peak=0;for(let i=0;i<end;i++)peak=Math.max(peak,Math.abs(x.data[i]));while(end>64&&Math.abs(x.data[end-1])<peak*.012)end--;return end} // without the silence at its end
 const sizeOf=(x,f,len)=>{if(x.loop<0)return Math.ceil(len/f);const n=x.end-x.loop,m=Math.max(1,Math.ceil(1200*f/n)),ll=Math.round(n*m/f);return Math.ceil(x.loop/f)+ll*Math.max(1,Math.ceil(2400/ll))}
 for(const [key,list] of by){
  const x=list[0].pcm,pitches=[];let sum=0;for(let i=0;i<x.end;i+=5)sum+=x.data[i]**2;const power=sum/(x.end/5)
  for(const n of list){
   // A note is as important as the energy that it brings, at each pitch that it holds.
   const stop=Math.min(n.off,n.end,x.loop>=0?1e9:n.t+(x.end-n.from)/n.rate[0][1]);let k=0
   for(let i=0;i<n.rate.length;i++){const a=n.rate[i][0],b=Math.min(stop,n.rate[i+1]?.[0]??1e9);if(b<=a)continue;while(k+1<n.vol.length&&n.vol[k+1][0]<=(a+b)/2)k++;const w=power*Math.max(n.vol[k][1],1e-4)**2*(b-a),r=n.rate[i][1];let q=pitches.find(q=>MD8_CENTS(q.r,r)<4);if(!q)pitches.push(q={r,w:0});q.w+=w}
  }
  if(!pitches.length)pitches.push({r:list[0].rate[0][1],w:0});pitches.sort((a,b)=>b.w-a.w)
  const len=far(list,x),top=Math.max(...pitches.map(q=>q.r))/RATE,copies=[];waves.set(key,copies)
  pitches.forEach((q,i)=>{const f=q.r/RATE;want.push({key,x,len,top,f:i?f:Math.max(.25,f),q,first:!i,size:sizeOf(x,Math.max(.12,f),len),copies})})
 }
 const base=want.filter(w=>w.first).reduce((a,w)=>a+w.size,0),all=want.reduce((a,w)=>a+w.q.w,0)||1;let left=more>1?Math.max(0,Math.min(Math.max(base*(more-1),150000),300000,1450000-base)):0 // a song must stay under 2 MB
 let dull=0;const chosen=want.filter(w=>w.first).concat(want.filter(w=>!w.first&&w.f>=.12&&w.q.w>all*2e-4).sort((a,b)=>b.q.w/b.size-a.q.w/a.size).filter(w=>w.size<=left&&(left-=w.size,true)))
 for(const {x,len,top,copies,first,...c} of chosen){
  let f=c.f,ls=0,turn=0
  // Large and dull: half of the points, and the 68000 works out the others.
  if(c.size>30000&&moduleDull(x,f)){f*=2;dull++}
  // The turn of the loop keeps a whole number of points: over 1200 of them the pitch moves less than a cent.
  if(x.loop>=0){const n=x.end-x.loop,m=Math.max(1,Math.ceil(1200*f/n)),ll=Math.max(2,Math.round(n*m/f));f=n*m/ll;ls=Math.ceil(x.loop/f);turn=ll*Math.max(1,Math.ceil(2400/ll))}
  const over=Math.ceil(Math.max(1,top/f)*RUN)+8,size=turn?ls+turn+over:Math.ceil(len/f)+over,w=sampleRead(x,f,size)
  let peak=0;for(const v of w)peak=Math.max(peak,Math.abs(v));if(peak<.002)continue
  const data=Int8Array.from(w,v=>Math.max(-127,Math.min(127,Math.round(v*127/peak))))
  // How loud each stretch is, to choose which notes give way when there are more than eight.
  const env=new Float32Array(Math.ceil(size/1024));for(let i=0;i<size;i++){const v=Math.abs(data[i])/127;if(v>env[i>>10])env[i>>10]=v}
  copies.push({f,peak,ls,turn,size:turn?ls+turn:Math.ceil(len/f),data,env})
 }
 for(const [k,c] of waves)if(!c.length)waves.delete(k)
 return waves
}
// The copy for a note: the one at its own pitch, or else the nearest, better a little higher than lower.
function moduleCopy(copies,n){
 let w=0,r=n.rate[0][1];for(let i=0;i<n.rate.length;i++){const l=Math.min(n.off,1e6,n.rate[i+1]?.[0]??1e6)-n.rate[i][0];if(l>w){w=l;r=n.rate[i][1]}}
 let best=null;for(const c of copies){const d=1200*Math.log2(r/MD8.rate/c.f),p=Math.abs(d)<4?0:d>0?d*1.3+100:100-d;if(!best||p<best[0])best=[p,c]}return best[1]
}
// The songs of a file: {songs: [{events(place of a wave), loop, scale, info}]}. fm: with the FM and the PSG.
// Notes that nobody hears (an echo at no volume, 46 dB under the loudest) would only take a voice, time and ROM.
function moduleHeard(s){
 const peak=new Map();for(const [k,x] of s.pcm){let m=0;for(let i=0;i<x.end;i++)m=Math.max(m,Math.abs(x.data[i]));peak.set(k,m)}
 const loud=n=>n.vol.reduce((m,q)=>Math.max(m,q[1]),0)*peak.get(n.key);let top=1e-9;for(const n of s.notes)top=Math.max(top,loud(n))
 return {...s,notes:s.notes.filter(n=>loud(n)>top*.005)}
}
function moduleGroup(scores,fm=false,more=1){
 scores=scores.map(moduleHeard)
 // The reader gives new names to the samples each time: the same sound gets one name.
 const ids=new Map(),keys=new Map(),name=(s,k)=>{const x=s.pcm.get(k);if(!keys.has(x)){let h=x.end*31+x.loop;for(let i=0;i<x.end;i+=7)h=(h*33+Math.round(x.data[i]*32767))|0;const id=x.end+'/'+x.loop+'/'+h;if(!ids.has(id))ids.set(id,x);keys.set(x,id)}return keys.get(x)}
 const list=scores.map(s=>{const chips=s.raw?moduleRaw(s):fm?moduleChips(s):null;return {s,chips,notes:(chips?chips.keep:s.notes).map(n=>({...n,key:name(s,n.key),end:s.end,pcm:null}))}})
 for(const x of list)for(const n of x.notes)n.pcm=ids.get(n.key)
 const waves=moduleWaves(list.flatMap(x=>x.notes),more)
 return {waves,scores,songs:list.map(x=>moduleSong(x.s,x.notes,waves,x.chips))}
}
// Some songs of a group as one block of the ROM: a header each, every 256 bytes, then the events, and the samples that they share.
function moduleImage(group,which){
 const songs=which.map(i=>group.songs[i]),head=songs.length>1?256*songs.length:16,use=new Set(songs.flatMap(x=>[...x.used]));let p=head
 const at=songs.map(x=>{const q=p;p+=x.bytes+(x.bytes&1);return q}),off=new Map();for(const w of use){off.set(w,p);p+=w.data.length+(w.data.length&1)}
 const bytes=new Uint8Array(p),v=new DataView(bytes.buffer);for(const w of use)bytes.set(new Uint8Array(w.data.buffer),off.get(w))
 songs.forEach((x,i)=>{const h=i*256,loop=x.write(v,at[i],w=>off.get(w)-h);v.setUint32(h,MD8.magic);v.setUint32(h+4,at[i]-h);v.setUint32(h+8,loop?loop-h:0);v.setUint16(h+12,x.fm?1:0);v.setUint16(h+14,x.scale)}) // fm: C with up and down has something to change
 return bytes
}
const moduleMega=(score,fm)=>{const g=moduleGroup([score],fm),bytes=moduleImage(g,[0]);return {bytes,info:g.songs[0].info,wave:()=>moduleSum(bytes,true).out}}
// Times in runs of 16 output samples (1.2 ms).
function moduleSong(score,notes,waves,chips){
 const RATE=MD8.rate,RUN=MD8.run,at=t=>2*Math.round(t*RATE/RUN/2),end=Math.max(2,at(score.end)),loop=score.loop>=0?Math.min(end-1,at(score.loop)):-1
 const waveOf=new Map();for(const n of notes){const c=waves.get(n.key);if(c)waveOf.set(n,moduleCopy(c,n))}
 let top=1e-9;for(const n of notes){const w=waveOf.get(n);if(w)for(const q of n.vol)top=Math.max(top,q[1]*w.peak)}
 const vol=(w,v)=>Math.min(64,Math.round(64*v*w.peak/top)),step=(w,r)=>MD8_CENTS(r/RATE,w.f)<4?65536:Math.min(0x1fffff,Math.round(r/RATE/w.f*65536)) // at its own pitch: point by point
 // What happens at each run.
 const marks=[];let count=0
 for(const n of notes){
  const w=waveOf.get(n),a=at(n.t);if(!w||a>=end||at(Math.min(n.off,score.end))<=a&&n.off<score.end)continue;count++
  const x={n,w,pos:Math.round(n.from/w.f)*65536,v:vol(w,n.vol[0][1]),s:step(w,n.rate[0][1]),voice:-1,heard:false,go:0};if(w.turn)while(x.pos>=(w.ls+w.turn)*65536)x.pos-=w.turn*65536
  if(n.join)x.pos=Math.max(0,Math.round((n.from+(a*RUN/RATE-n.t)*n.rate[0][1])/w.f))*65536 // it goes on from where the last one was
  marks.push([a,1,x]);if(n.off<score.end)marks.push([at(n.off),0,x])
  for(const q of n.vol.slice(1))marks.push([Math.max(a,at(q[0])),2,x,vol(w,q[1])]);for(const q of n.rate.slice(1))marks.push([Math.max(a,at(q[0])),3,x,step(w,q[1])])
 }
 marks.forEach((m,i)=>m.push(i));marks.sort((a,b)=>a[0]-b[0]||(a[1]?1:0)-(b[1]?1:0)||a.at(-1)-b.at(-1))
 const live=new Set(),voices=Array(MD8.voices).fill(null),ops=[],stops=[[0,[]]] // ops: [run, words...]; addresses are written last
 let hold=-1,mi=0,loopAt=-1,maxLive=0,cutTime=0,busy=0,rough=1e-9,soft=0,breaks=0,ROOM=score.room||MD8.room,room=ROOM;const broke=[],chipAt=chips?chips.writes(60,loop).slots:null // the writes of the FM and of the PSG break the work too
 const loud=x=>x.v*(x.w.env[Math.min(x.w.env.length-1,x.pos/65536>>10)]||0)
 for(let t=0;t<end;t++){
  const out=[],fresh=[]
  // Every change breaks the work in pieces, and each piece takes time of its own.
  if(chipAt?.[t]?.length)broke.push(t)
  while(broke.length&&broke[0]<t-64)broke.shift();breaks=Math.max(0,broke.length-4);room=ROOM-9*breaks
  // Changes come two runs apart at least: each one breaks the work of the 68000 in smaller pieces, which take longer.
  if(!(t&1))for(let i=0;i<voices.length;i++){const x=voices[i];if(x&&x.go){x.go--;x.now=Math.floor(x.now*.5);if(x.go&&x.now)out.push([3,i,x.now]);else{const y=x.next;voices[i]=null;if(y&&live.has(y)){voices[i]=y;y.voice=i;y.held=false;out.push([4,i,y])}else out.push([5,i])}}else if(x&&x.rise){x.rise=false;out.push([3,i,x.v])}}
  while(mi<marks.length&&marks[mi][0]<=t){
   const [,k,x,v]=marks[mi++]
   if(k===1&&x.n.join&&hold>=0){live.add(x);voices[hold]=x;x.voice=hold;x.heard=true;out.push([4,hold,x]);hold=-1}
   else if(k===1){live.add(x);fresh.push(x)}
   else if(k===0&&x.n.goes&&x.voice>=0){live.delete(x);hold=x.voice;voices[hold]=null;x.voice=-1}
   else if(k===0){live.delete(x);if(x.voice>=0){const i=x.voice;voices[i]={...x,go:4,now:x.v,next:null};x.voice=-1}} // a short fade: no click
   else if(k===2&&x.v!==v){x.v=v;if(x.voice>=0)out.push([3,x.voice,v])}
   else if(k===3&&x.s!==v){x.s=v;if(x.voice>=0)out.push([2,x.voice,v])}
  }
  const give=x=>{
   // Eight voices, if there is time for them: at the pitch of their copy they cost less.
   const cost=y=>y.s===65536?MD8.exact:MD8.slow;let spent=cost(x);for(const y of voices)if(y)spent+=cost(y.next||y)
   let i=spent>room?-1:voices.indexOf(null)
   if(i<0)i=voices.findIndex(y=>y?.go&&!y.next)
   if(i<0){let low=Infinity;voices.forEach((y,k)=>{if(!y||y.go)return;const l=loud(y)+(fresh.includes(y)?1e3:0);if(l<low){low=l;i=k}});if(i<0||low>=loud(x)*(fresh.includes(x)?1.5:.7))return;voices[i].voice=-1
    // The note that leaves fades in three steps, and the new one waits for it: a cut would be a click.
    if(loud(voices[i])>1){voices[i]={...voices[i],go:3,now:voices[i].v,next:x};x.voice=-2;x.held=fresh.includes(x);x.heard=true;return}}
   if(voices[i]?.go&&voices[i].now>4){voices[i].next=x;voices[i].go=Math.min(3,voices[i].go);x.voice=-2;x.held=fresh.includes(x);x.heard=true;return}
   voices[i]=x;x.voice=i;if(x.heard||!fresh.includes(x))x.rise=true;x.heard=true;for(let k=out.length;k--;)if(out[k][1]===i)out.splice(k,1);out.push([4,i,x])
  }
  for(const x of fresh)if(live.has(x)&&(x.v||loud(x)))give(x)
  // Notes that had to wait, or that begin in silence, come in where they are.
  if(live.size)for(const x of live)if(x.voice===-1&&x.v&&(!x.heard||t%32===0)&&loud(x)>.5)give(x)
  // A voice that leaves the pitch of its copy costs more: if there is no time for all, the softest one gives way.
  if(!(t&15)){let spent=0;for(const y of voices)if(y)spent+=(y.next||y).s===65536?MD8.exact:MD8.slow;if(spent>room+4){let low=Infinity,i=-1;voices.forEach((y,k)=>{if(y&&!y.go&&loud(y)<low){low=loud(y);i=k}});if(i>=0){const y=voices[i];y.voice=-1;y.heard=true;voices[i]={...y,go:3,now:y.v,next:null}}}}
  if(t===loop){loopAt=t;out.length=0;for(let i=0;i<voices.length;i++){const x=voices[i];if(x?.go){if(x.next){x.next.voice=-1;x.next.held=false}voices[i]=null;out.push([5,i])}else if(x){x.pos=Math.floor(x.pos/65536)*65536;out.push([4,i,x])}else out.push([5,i])}}
  // The time that is left smooths the voices that are away from the pitch of their sample, the ones that are heard most first.
  if(!(t&7)||out.some(o=>o[0]===2||o[0]===4)){
   let left=room;const list=[];for(const y of voices)if(y){left-=y.s===65536?MD8.exact:MD8.slow;if(y.s!==65536&&y.s<=131072)list.push([loud(y)**2/(MD8.smooth(y.s)-MD8.slow+8),y])}
   list.sort((a,b)=>b[0]-a[0]);const on=new Set();for(const [w,y] of list){const c=MD8.smooth(y.s)-MD8.slow;if(w>0&&c<=left){left-=c;on.add(y)}}
   voices.forEach((y,i)=>{if(!y||!!y.smooth===on.has(y))return;y.smooth=on.has(y);if(!out.some(o=>o[1]===i&&(o[0]===3||o[0]===4)))out.push([3,i,y.go?y.now:y.rise?Math.ceil(y.v/2):y.v])})
   for(const y of voices)if(y&&y.s!==65536){rough+=loud(y);if(y.smooth)soft+=loud(y)}
  }
  // The addresses and the state, as they are now.
  if(out.length&&broke.at(-1)!==t)broke.push(t)
  if(out.length)ops.push([t,out.map(o=>o[0]===4?[4,o[1],o[2].w,Math.floor(o[2].pos/65536),o[2].s,(o[2].rise?Math.ceil(o[2].v/2):o[2].v)|(o[2].smooth?128:0)]:o[0]===3?[3,o[1],o[2]|(voices[o[1]]?.smooth?128:0)]:o)])
  maxLive=Math.max(maxLive,live.size);let waiting=0;for(const x of live)if(x.voice<0&&loud(x)>1)waiting++;cutTime+=waiting;busy+=voices.filter(Boolean).length
  // One run ahead: turns of the loops, and samples that end.
  const next=[];const go=x=>{x.pos+=x.s*RUN;const w=x.w;if(w.turn){let k=0;while(x.pos>=(w.ls+w.turn)*65536){x.pos-=w.turn*65536;k++}return k}return x.pos>=w.size*65536?-1:0}
  for(const x of [...live]){if(x.held)continue;const k=go(x);if(k<0){live.delete(x);if(x.voice>=0){next.push([5,x.voice]);voices[x.voice]=null;x.voice=-1}}else if(k&&x.voice>=0)next.push([1,x.voice,k*x.w.turn])}
  for(let i=0;i<voices.length;i++){const x=voices[i];if(x?.go){const k=go(x);if(k<0){if(x.next){x.s=0;x.pos=0}else{voices[i]=null;next.push([5,i])}}else if(k)next.push([1,i,k*x.w.turn])}}
  if(next.length){ops.push([t+1,next]);broke.push(t+1)}
 }
 // Runs that share a time become one list; the loop starts its own.
 const lists=new Map();for(const [t,l] of ops)if(t<end){if(!lists.has(t))lists.set(t,[]);lists.get(t).push(...(t===loopAt&&l[0]?.[0]===1?[]:l))}
 if(loopAt>=0){const l=lists.get(loopAt)||[],k=l.findIndex(o=>o[0]===4||o[0]===5);lists.set(loopAt,l.slice(Math.max(0,l.length-MD8.voices)))}
 const SIZE={1:6,2:6,3:2,4:10,5:2},used=new Set();for(const l of lists.values())for(const o of l)if(o[0]===4)used.add(o[2])
 const song={used,bytes:0,scale:1,write:null,info:null}
 const pack=slots=>{
  if(slots)slots.forEach((w,t)=>{if(!w.length)return;if(!lists.has(t))lists.set(t,[]);const o=lists.get(t);for(let i=0;i<w.length;){let j=i;while(j<w.length&&w[j][1]===w[i][1])j++;o.push([w[i][1]===0?6:w[i][1]===2?7:8,0,w.slice(i,j).map(x=>x[2]<<8|x[3])]);i=j}})
  const times=[...new Set([0,...lists.keys(),...(loopAt>=0?[loopAt]:[])])].sort((a,b)=>a-b)
  song.bytes=2;for(let i=0;i<times.length;i++){const d=(times[i+1]??end)-times[i];for(const o of lists.get(times[i])||[])song.bytes+=SIZE[o[0]]||2+2*o[2].length;song.bytes+=2*Math.ceil(d/4095)}
  song.write=(v,q,place)=>{
   let loopPos=0
   for(let i=0;i<times.length;i++){
    const t=times[i];if(t===loopAt)loopPos=q
    for(const o of lists.get(t)||[]){
     const [k,c]=o,put=w=>{v.setUint16(q,k<<12|c<<8|w);q+=2},long=x=>{v.setUint32(q,x>>>0);q+=4}
     if(k===1){put(0);long(o[2])}else if(k===2){put(0);long(o[2])}else if(k===3)put(o[2]);else if(k>5){put(o[2].length);for(const w of o[2]){v.setUint16(q,w);q+=2}}else if(k===4){put(o[5]);long(place(o[2])+o[3]);long(o[4])}else put(0)
    }
    let d=(times[i+1]??end)-t;while(d>0){const n=Math.min(4095,d);v.setUint16(q,n);q+=2;d-=n}
   }
   v.setUint16(q,0xf000);return loopPos
  }
 }
 // The sum of the voices, as the player makes it, says how far the volume can go.
 pack(null)
 const {sums}=moduleSum(moduleImage({songs:[song]},[0]),false),hist=new Uint32Array(1025);for(const s of sums)hist[Math.min(1024,Math.abs(s))]++
 let over=sums.length*.00004,peak=1024;while(peak>1&&(over-=hist[peak])>=0)peak--
 let scale=Math.min(1024,127*256/peak),made=null
 if(chips){
  // One gain for the three: the loudest carrier of the FM at full level, or the samples at the full scale of the DAC, whichever comes first.
  let gain=Math.min(used.size?127/top*scale/256:Infinity,chips.need>1e-6?118/chips.need:Infinity);if(chips.snap)gain=chips.snap(gain);scale=Math.min(1024,gain*top*256/127)
  made=chips.writes(gain,loopAt);pack(made.slots)
 }
 song.scale=Math.max(1,Math.round(scale));song.fm=!!made
 song.info={notes:count,cut:+(cutTime*RUN/RATE).toFixed(1),smooth:Math.round(100*soft/rough),busy:+(busy/end).toFixed(1),most:maxLive,seconds:+(end*RUN/RATE).toFixed(1),events:song.bytes,peak,scale:Math.round(scale),...(made?{chips:{...chips.info,lost:made.lost,late:made.late,writes:made.count}}:{})}
 return song
}
// What the player does with those bytes (tool/module/module.c), one pass.
function moduleSum(bytes,sound){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),d=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),V=Array.from({length:8},()=>({on:false,src:0,pos:0,step:0,vol:0})),sums=[];let p=v.getUint32(4)
 for(;;){
  const c=v.getUint16(p),k=c>>12,x=V[c>>8&7];p+=2
  if(k===0){
   const n=c*MD8.run,s=new Int16Array(n);for(const y of V)if(y.on){let q=y.pos;
    if(y.smooth&&y.step!==65536&&y.step<=131072){
     const at=j=>d[y.src+j]*y.vol+32>>6,four=y.step<=0xc000;let base=0
     for(let i=0;i<n;i++){const j=Math.floor(q/65536),a=at(j),b=at(j+1),f=q%65536;s[i]+=four?a+(b-a>>2)*(f>>>14):f>=32768?a+b>>1:a;q+=y.step}
     y.src+=Math.floor(q/65536);y.pos=q%65536;continue}
    for(let i=0;i<n;i++){s[i]+=d[y.src+(q>>>16)]*y.vol+32>>6;q+=y.step;if(q>=0x40000000){y.src+=q>>>16;q&=65535}}y.src+=q>>>16;y.pos=q&65535}
   sums.push(s)
  }else if(k===1){x.src-=v.getUint32(p);p+=4}
  else if(k===2){x.step=v.getUint32(p);p+=4}
  else if(k===3){x.vol=c&127;x.smooth=c>>7&1}
  else if(k===4){x.src=v.getUint32(p);x.pos=0;x.step=v.getUint32(p+4);x.vol=c&127;x.smooth=c>>7&1;x.on=true;p+=8}
  else if(k===5)x.on=false
  else if(k>5&&k<9)p+=2*(c&255)
  else break
 }
 const all=new Int16Array(sums.reduce((n,s)=>n+s.length,0));let q=0;for(const s of sums){all.set(s,q);q+=s.length}
 const k=v.getUint16(14);let over=0
 return {sums:all,out:sound?Uint8Array.from(all,s=>{const i=s+over;let y=i*k+128>>8;if(y<-128||y>127){over=0;y=Math.max(-128,Math.min(127,y))}else{const a=(y<<8)-i*k,q=Math.round(Math.abs(a)/k);over=Math.min(126,q)*(a<0?1:-1)}return y+128}):null}
}
// Puts the mixer in the ROM and sends the four calls of the MOD player to it. The mixer gives way for a common MOD.
const MD8_CALLS=[[0x3a1e4,0x3e554,0],[0x3a20e,0x3b768,4],[0x3a23a,0x3e250,8],[0x3a7e4,0x3e250,8],[0x3a266,0x38efc,12],[0x3a514,0x3f5dc,16],[0x3a51e,0x3f910,20],[0x3a84e,0x330ea,24]]
// Where a recording can start again: a byte every two seconds. In the compressed ones the wave is at the middle there, as the decoder
// begins, and the place counts from the header of nine bytes.
function wavPlaces(t){
 const hq=t.hq,b=t.bytes,o=[0],step=t.rate*2*(hq?.5:1)
 const D=[[0,1,2,4,8,16,32,64,-128,-1,-2,-4,-8,-16,-32,-64],[-34,-21,-13,-8,-5,-3,-2,-1,0,1,2,3,5,8,13,21],[-20,-12,-8,-6,-4,-3,-2,-1,0,1,2,3,4,6,8,12]][hq?b[8]>>4:0]
 if(!hq){for(let i=step;i<b.length-t.rate;i+=step)o.push(i&~1);return o}
 let y=128,want=step,best=-1,far=1e9
 for(let i=9;i<b.length-t.rate/2;i++){
  const p=i-9
  if(p>=want-step/4&&!(p&1)){const d=Math.abs(y-128)*1e4+Math.abs(p-want);if(d<far){far=d;best=p}}
  if(p>=want+step/4){o.push(best);want+=step;far=1e9}
  y+=D[b[i]>>4]+D[b[i]&15]
 }
 return o
}
// The places of a song for tool/module/other.c, or null: of a recording, and of a common MOD, whose player starts there and is gone through.
function songPlaces(t){
 if(t.kind===5){const o=wavPlaces(t),b=new Uint8Array(4+o.length*4),w=new DataView(b.buffer);w.setUint32(0,o.length);if(t.hq)b[0]=t.bytes[8];o.forEach((x,i)=>w.setUint32(4+i*4,x));return b}
 if(t.kind!==4)return null
 const m=[];try{durationMOD(t.bytes,m)}catch(e){return null}
 const b=new Uint8Array(4+m.length*8),w=new DataView(b.buffer);w.setUint32(0,m.length);m.forEach(([ms,...x],i)=>{w.setUint32(4+i*8,Math.round(ms*13.317));b.set(x,8+i*8)});return b
}
function installModules(rom,engine,at){
 const v=new DataView(rom.buffer,rom.byteOffset);if(rom.subarray(at,at+engine.length).some(x=>x))throw Error('Espaço do leitor de módulos ocupado')
 for(const [p,was,to] of MD8_CALLS){if(v.getUint16(p)!==0x4eb9||v.getUint32(p+2)!==was)throw Error('Núcleo incompatível com módulos');v.setUint32(p+2,at+to)}
 rom.set(engine,at)
 // C with left and right goes through a module, as it does in a MIDI: the buttons pass through the mixer first (tool/module/mix.s).
 const p=0x1bd7c;if(v.getUint32(p)!==0x61000284||v.getUint16(p+4)!==0x3802||v.getUint32(0x1c19c)!==0xb23900ff||v.getUint32(0x1c1be)!==0x23c800ff)throw Error('Núcleo incompatível com módulos')
 v.setUint16(p,0x4ef9);v.setUint32(p+2,at+28)
 // Every song starts through fresh, and every turn of the main loop through tick: C with the sides in the other players (tool/module/other.c).
 if(v.getUint16(0x3fc68)!==0x4ef9||v.getUint32(0x3fc6a)!==0x3a2ee||v.getUint16(0x3a3d4)!==0x4eb9||v.getUint32(0x3a3d6)!==0x39cc0)throw Error('Núcleo incompatível com módulos')
 v.setUint32(0x3fc6a,at+32);v.setUint32(0x3a3d6,at+36)
 if(v.getUint16(0x39f5c)!==0x4eb9||v.getUint32(0x39f5e)!==0x39378)throw Error('Núcleo incompatível com módulos')
 v.setUint32(0x39f5e,at+44)
 const q=0x1bcbe;if(v.getUint16(q)!==0x2039||v.getUint32(q+2)!==0x1100c)throw Error('Núcleo incompatível com módulos')
 v.setUint16(q,0x4eb9);v.setUint32(q+2,at+40)
 // C with up and down: the FM of a module too, and a word when a song has none. In a MIDI it is the level of the FM, as in the other songs (B is the one of the PCM).
 const put=(p,was,...now)=>{if(was.some((x,i)=>v.getUint16(p+2*i)!==x))throw Error('Núcleo incompatível com módulos');now.forEach((x,i)=>v.setUint16(p+2*i,x))},to=n=>[at+n>>>16,at+n&65535],kind=[0x0c79,3,0xff,0xfa58]
 for(const p of [0x1c00a,0x1c24a])put(p,kind,0x4eb9,...to(48),0x4e71)
 put(0x1c292,[0x48e7,0xe000,0x343c,400],0x4ef9,...to(52),0x4e71)
 put(0x1c276,[0x41fa,0x0571,0x6000],0x4ef9,...to(56));put(0x1c48e,kind,0x4eb9,...to(60),0x600c)
 put(0x1c3bc,[0x4eb9,1,0x6742],0x4ef9,...to(64)) // the footer: version, time and track together
 put(0x1c380,[0x0041,0x0010],0x0041,0x0040)
}

// The enhanced version for the other chips with few voices (AY-3-8910, NES, Game Boy, PC Engine, SCC, POKEY...): their
// voices become the lead, the bass and the third tone of a song like those of the SN76489, and sn7-enhance.js does the rest:
// synth, bass and echo on the YM2612, drums of the Fluid bank, and the tones on the PSG under the FM. MDMusic, GPL-3.0-or-later.
const FEW_PSG=3579545/32
// b: VGM without FM chips. Returns XGC, or null when it is not such a song.
// beat: gives drums that follow the song, for one that has none at all.
function fewEnhanced(b,kit,beat=null){
 const names=ymChips(b);if(!names||names.length)return null
 const S=[];let count=0
 const r=ymTranslate(b,kit,{watch(t,list){count=list.length;S[3+Math.round(t/735)]=list.map(q=>({on:q.tone&&q.att<40&&q.hz>20&&q.hz<14000,noise:q.noise&&q.att<40,hz:q.hz,att:q.att,nhz:q.nhz}))}})
 if(!r||!count||count>12)return null
 const first=3,last=3+Math.round(r.total/735),n=last+1,loop=r.loop>=0?3+Math.round(r.loop/735):-1
 for(let t=first;t<n;t++)S[t]??=S[t-1]||Array.from({length:count},()=>({}))
 // What each voice does in the song. The bass is the lowest one that plays enough; the lead, the busiest of the others.
 let top=99;const stat=Array.from({length:count},(_,c)=>{const k=[];for(let t=first;t<n;t++){const q=S[t][c];if(q.on)k.push(Math.log2(q.hz));if(q.on||q.noise)top=Math.min(top,q.att)}k.sort((x,y)=>x-y);return {c,n:k.length,mid:k[k.length>>1]||0}})
 const live=stat.filter(x=>x.n>8).sort((x,y)=>y.n-x.n).slice(0,6);if(!live.length)return null
 const most=live[0].n,low=live.filter(x=>x.n>most*.2).sort((x,y)=>x.mid-y.mid)[0],bass=live.length>1||low.mid<Math.log2(180)?low:null
 // Lead: high and busy.
 const rest=live.filter(x=>x!==bass).sort((x,y)=>y.n/most+y.mid*.35-x.n/most-x.mid*.35),lead=rest.shift()||null
 const quiet=Math.max(-2,Math.min(14,top))
 // The bass voice sounds two octaves under what is written, as the SN76489 cannot go low. Songs of chips that can are
 // written up first, all by the same octaves, so that the bass ends near 55 Hz.
 const lift=x=>x.mid<Math.log2(180)?Math.max(0,Math.min(3,Math.round(Math.log2(220)-x.mid))):0
 const tone=x=>{
  const q={vol:new Uint8Array(n).fill(15),per:new Uint16Array(n),low:new Uint8Array(n),hit:new Uint8Array(n)};if(!x)return q
  const deep=x===bass||x.low,up=deep?2**lift(x):1
  for(let t=first;t<n;t++){
   const s=S[t][x.c];if(!s.on)continue
   let p=FEW_PSG/s.hz/up,o=0;while(p>1023){p/=2;o++}
   q.per[t]=Math.max(5,Math.round(p));q.low[t]=deep?0:o;q.vol[t]=Math.max(0,Math.min(14,Math.round((s.att-quiet)/2)));q.hit[t]=q.vol[t]+2<q.vol[t-1]
  }
  return q
 }
 // The third tone of the PSG goes to the busiest of what is left; the others get FM channels.
 rest.sort((x,y)=>y.n-x.n)
 const T=[lead,bass,rest.shift()].map(tone),voices=rest.slice(0,3).map(x=>{x.low=x.mid<Math.log2(130);return {...tone(x),bass:x.low}})
 const frames=[],nhz=new Float32Array(n),was=[[-1,-1],[-1,-1],[-1,-1]];let nv=-1,nr=-1
 for(let t=first;t<n;t++){
  const f=[];if(t===loop){was.forEach(x=>x.fill(-1));nv=nr=-1}
  T.forEach((q,c)=>{const v=q.vol[t],p=q.per[t];if(v<15&&p!==was[c][0]){was[c][0]=p;f.push([16,0x80|c<<5|p&15],[16,p>>4])}if(v!==was[c][1]){was[c][1]=v;f.push([24,0x90|c<<5|v])}})
  let att=99,hz=0;for(const s of S[t])if(s.noise&&s.att<att){att=s.att;hz=s.nhz}
  const v=att<40?Math.max(0,Math.min(14,Math.round((att-quiet)/2))):15;nhz[t]=hz
  if(v<15){const m=hz>5000?4:hz>2500?5:6;if(m!==nr||nv===15||v+2<nv){nr=m;f.push([24,0xe0|m])}}
  if(v!==nv){nv=v;f.push([24,0xf0|v])}
  if(f.length)frames[t]=f
 }
 const silent=!r.hits.length&&!S.some(l=>l?.some(s=>s.noise)),own=silent&&beat?.(r.vgm)||r.hits
 const hits=own.map(h=>({t:3+Math.round(h.time/735),kind:h.kind,gain:h.gain}))
 const x=enhanceSN7(frames,first,last,loop,3579545,r.kit,{low:T.map(q=>q.low),nhz,hits:hits.length?hits:null,voices,echo:voices.length>2?0:voices.length>1?1:2})
 fewEnhanced.states=S;fewEnhanced.info=x&&{lead:lead?.c,bass:bass?.c,voices:live.length,drums:x.hits,hits:hits.length}
 return x&&buildXGC(frames,last,loop,x.pcm)
}

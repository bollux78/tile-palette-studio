// Enhanced mode for SN76489 songs, after the "Enhance PSG" option of Dega:
// tone 1 becomes a bright synth, tone 2 a Moog-like bass, both with a 93 ms echo;
// tone 3 and the noise generator stay on the real PSG of the Mega Drive.
// Dega plays samples for this. Here the YM2612 plays patches of the MDMusic FM banks
// chosen by spectral distance to those timbres: DMXOPN2 2 and Wohlstand XG 39, with
// the carrier envelope left to the volume writes of the song.
// Kicks and toms move to FM; snares get an FM body under the original noise.
// Patch bytes: B0, then DT/MUL TL RS/AR AM/D1R D2R SL/RR for S1 S3 S2 S4.
const SN7_VOICES=[
 {tone:0,ch:0,echo:3,db:-4.6,ratio:1,p:'3901255e05021133269e0502117a2ed608051171009f00000c'},
 {tone:1,ch:1,echo:4,db:-4.2,ratio:.5,p:'203619df07072030139f0906173537df06061631009f00000c'}
]
const SN7_ECHO={frames:6,db:-8.5}
const NOISE_KIT={
 kick:{ch:2,db:0,hold:5,hz:[210,120,78,60,52,48],p:'3902121f000d0700231e00140700081f02120800001e000e0a'},
 tom:{ch:2,db:-4,hold:9,hz:[1.5,1.25,1.1,1.03,1],p:'3902121f000d0700231e00140700081f02120800001e000e08'},
 snare:{ch:5,db:-6,hold:4,hz:[290,215,185],p:'3902121f000d0700231e00140700081f02120800001e000e0c'}
}
// Many songs use one noise for the whole kit, or no kick at all. The rhythm still says where it
// goes: find the beat, find the side of it where the snares fall, and put kicks on the other
// one, together with a hit or with a bass note. list: drum groups; returns [[t, hit or null]].
function sn7Groove(list,frames,first,last){
 const n=last+1,on=[[],[],[]],st=on.map(()=>[15,0]),old=on.map(()=>[15,0]);let latch=0
 for(let t=0;t<n;t++){
  for(const [,d] of frames[t]||[]){
   if(d&128)latch=d>>4&7
   const c=latch>>1;if(c>2)continue
   if(latch&1)st[c][0]=d&15;else st[c][1]=d&128?(st[c][1]&0x3f0)|(d&15):(st[c][1]&15)|(d&63)<<4
  }
  if(t>=first)st.forEach(([v,p],c)=>{const [w,q]=old[c];if(v<15&&p>4&&(w===15||v+2<w||Math.abs(Math.log2(p/Math.max(1,q)))>.07))on[c].push([t,p,v])})
  st.forEach((x,c)=>{old[c]=[...x]})
 }
 const mid=a=>{const x=a.map(y=>y[1]).sort((p,q)=>p-q);return x[x.length>>1]||0}
 const bass=on.filter(a=>a.length>=16).sort((p,q)=>mid(q)-mid(p))[0]||[]
 const hits=list.filter(g=>g.kind!=='crash').flatMap(g=>g.a.map(h=>({t:h.t,k:g.kind,w:(g.kind==='hat'?.4:1)*10**(-h.a/10)})))
 const old_=hits.filter(h=>h.k==='kick').length
 if(hits.length<16)return []
 const ev=[...hits.map(h=>[h.t,h.w]),...bass.map(([t])=>[t,.5])]
 const wave=(e,p)=>{let x=0,y=0,s=0;for(const [t,w] of e){const a=2*Math.PI*t/p;x+=w*Math.cos(a);y+=w*Math.sin(a);s+=w}return [Math.hypot(x,y)/(s||1),(Math.atan2(y,x)/2/Math.PI+1)%1*p]}
 // Beat of 0.33 to 0.7 s: the beat, its half and its quarter all line up with events.
 const part=ev.filter(([t])=>t<first+2400);let beat=0,top=0
 for(let p=20;p<=42;p+=.05){const s=(wave(part,p)[0]+wave(part,p/2)[0]*1.2+wave(part,p/4)[0]*.6)*(1-Math.abs(Math.log2(p/29))*.35);if(s>top){top=s;beat=p}}
 const near=(set,t)=>[0,1,-1].map(d=>set.get(t+d)).find(Boolean),at=new Map(hits.map(h=>[h.t,h])),low=new Map(bass.map(b=>[b[0],b])),out=[]
 // Short windows follow tempo rounding, pauses and loops.
 let side=0
 for(let a=first;a<n;a+=480){
  const z=Math.min(n,a+480),e=ev.filter(([t])=>t>=a-120&&t<z+120);if(e.length<6)continue
  const [,phase]=wave(e,beat/2),score=[0,0];let pull=[0,0],grid=[]
  for(let k=Math.ceil((a-phase)/(beat/2));;k++){const t=phase+k*beat/2;if(t>=z)break;grid.push([Math.round(t),k])}
  // Which of the four half beats of a kick-snare pair is the backbeat?
  const q=[0,0,0,0]
  for(const [t,k] of grid){const h=near(at,t),b=near(low,t),i=(k%4+4)%4;if(h)q[i]+=h.k==='snare'?h.w*2:h.k==='kick'?-h.w*2:h.w*.3;if(b)q[i]-=.25}
  const best=[0,1,2,3].map(i=>[q[i]-q[(i+2)%4],i]).sort((x,y)=>y[0]-x[0])[0]
  const down=(best[1]+2)%4,strong=grid.filter(([,k])=>(k%4+4)%4===down)
  for(const [t] of strong){const h=near(at,t),b=near(low,t);if(h||b)out.push([h?h.t:b[0],h||null])}
  // The bass often pushes the kick half a beat before or after the strong beat.
  for(const [t,k] of grid)if(((k%4+4)%4-down+4)%4===3||((k%4+4)%4-down+4)%4===1){const b=near(low,t),h=near(at,t);if(b&&h&&h.k!=='snare'&&h.k!=='kick'&&h.w>.5)out.push([h.t,h])}
 }
 sn7Groove.info={beat,old:old_,out:out.length}
 return out
}
// Kicks of a song whose noise has clear snares and lighter hits but no low sound. The snares are
// never touched. Two loudness levels of the same light sound are kick and hi-hat (E-SWAT); with
// one level the kick is the hit closest to the middle between two snares (Astro Warrior).
// Returns null when the song has no such snares, else the times of the hits that are kicks.
function sn7Kicks(list){
 const of=(...k)=>list.filter(g=>k.includes(g.kind)).flatMap(g=>g.a).sort((a,b)=>a.t-b.t)
 const snare=of('snare'),light=of('hat','open'),out=new Set()
 if(snare.length<4||light.length<snare.length*.25)return null
 const lo=Math.min(...light.map(h=>h.a)),loud=light.filter(h=>h.a<=lo+1),soft=light.length-loud.length
 const level=snare.map(h=>h.a).sort((a,b)=>a-b)[snare.length>>1],two=soft>=light.length*.15&&light.filter(h=>h.a<=lo+1).length&&lo<=level+3
 if(two)for(const h of loud)out.add(h.t)
 if(!two||loud.length<light.length*.15)for(let i=0;i+1<snare.length;i++){
  const a=snare[i].t,z=snare[i+1].t,mid=(a+z)/2,inside=light.filter(h=>h.t>a&&h.t<z)
  if(z-a<18||!inside.length||inside.some(h=>out.has(h.t)))continue
  if(z-a>84)for(const m of [(3*a+z)/4,(a+3*z)/4]){const h=inside.find(h=>Math.abs(h.t-m)<=2);if(h&&z-a>150)out.add(h.t)}
  out.add(inside.reduce((p,h)=>Math.abs(h.t-mid)<Math.abs(p.t-mid)-.6?h:p).t)
 }
 return out
}
// The kick is what the noise plays louder. Two loudness levels of the light noise: the loud one is the kick,
// the soft one the hi-hat. One level only, with a snare on every beat and three or more hits in between
// (E-SWAT, final boss: three kicks and a snare): there is no room for a hi-hat part, all of them are kicks.
// Returns the times of the kicks, or null when the noise does not say.
function sn7Loud(list){
 const of=(...k)=>list.filter(g=>k.includes(g.kind)).flatMap(g=>g.a).sort((a,b)=>a.t-b.t),S=of('snare'),light=of('hat','open')
 if(S.length<4||light.length<S.length*.25)return null
 const count=new Array(16).fill(0);for(const h of light)count[h.a]++
 const used=[...count.keys()].filter(a=>count[a]>=light.length*.05);let cut=-1,gap=1
 for(let i=1;i<used.length;i++)if(used[i]-used[i-1]>gap){gap=used[i]-used[i-1];cut=used[i]}
 if(cut>0){const loud=light.filter(h=>h.a<cut);if(loud.length>=light.length*.12&&loud.length<=light.length*.88&&loud.length>=S.length*.5)return new Set(loud.map(h=>h.t))}
 const mid=a=>a.sort((p,q)=>p-q)[a.length>>1],beat=mid(S.slice(1).map((h,i)=>h.t-S[i].t)),between=mid(S.slice(1).map((h,i)=>light.filter(x=>x.t>S[i].t&&x.t<h.t).length))
 return cut<0&&beat>=20&&beat<=40&&between>=3?new Set(light.map(h=>h.t)):null
}
// The 4/4 of a song whose noise has snares and hi-hats but no low sound: follow the snares with
// a beat tracker, put the kick halfway between them, and leave only fills away from the beat.
// Asked for by ear on Astro Warrior and E-SWAT, where the accents of the noise follow the bass.
// Returns null, or {kick:[t], drop:Set of snare times that become hi-hat accents or kicks}.
function sn7Backbeat(list,last){
 const of=(...k)=>list.filter(g=>k.includes(g.kind)).flatMap(g=>g.a.map(h=>h.t)).sort((a,b)=>a-b)
 const S=of('snare'),light=of('hat','open'),hits=[...S,...light].sort((a,b)=>a-b)
 if(S.length<8||light.length<S.length*.25)return null
 // Light hits 10 dB apart are two real pieces, kick and hi-hat (Double Dragon, against its FM version).
 const v=list.filter(g=>['hat','open'].includes(g.kind)&&g.n>=light.length*.1).map(g=>g.v);if(Math.max(...v)-Math.min(...v)>=5)return null
 const on=new Float32Array(last+4);for(const t of S)for(const [d,w] of [[-2,.5],[-1,.9],[0,1],[1,.9],[2,.5]])if(t+d>=0)on[t+d]=Math.max(on[t+d],w)
 // Follow one spacing: small steps around it are cheap, any other jump costs two and a half snares.
 function follow(B){
  const n=last+1,sum=new Float32Array(n),from=new Int32Array(n).fill(-1);let far=0,farAt=-1,best=0
  for(let t=0;t<n;t++){
   let s=0,f=-1
   const q=t-Math.round(B*.6);if(q>=0&&sum[q]-2.5>far){far=sum[q]-2.5;farAt=q}
   if(far>s){s=far;f=farAt}
   for(let d=-2;d<=2;d++){const p=t-Math.round(B)-d;if(p>=0&&sum[p]-Math.abs(d)*.08>s){s=sum[p]-Math.abs(d)*.08;f=p}}
   sum[t]=s+(on[t]||-.35);from[t]=f;if(sum[t]>sum[best])best=t
  }
  const at=[];for(let t=best;t>=0;t=from[t])at.push(t);return at.reverse()
 }
 let top=null
 for(let B=28;B<=88;B++){
  const at=follow(B),good=at.filter(t=>on[t]>=.5).length,score=good/(S.length**.35*at.length**.65)*(1-Math.abs(Math.log2(B/52))*.12)
  if(!top||score>top.score)top={B,at,good,score}
 }
 if(top.good<S.length*.4||top.good<top.at.length*.5)return null
 const near=(a,t,w)=>a.reduce((p,x)=>Math.abs(x-t)<=w&&(p===null||Math.abs(x-t)<Math.abs(p-t))?x:p,null)
 const at=top.at.map(t=>near(S,t,2)??t),gap=at.slice(1).map((t,i)=>t-at[i]).sort((a,b)=>a-b),B=gap[gap.length>>1]
 const kick=new Set(),beat=new Set(at.map(t=>near(S,t,2)).filter(t=>t!==null)),drop=new Set(),fill=new Set()
 for(let i=0,j;i<S.length;i=j){for(j=i+1;j<S.length&&S[j]-S[j-1]<=B*.3;)j++;if(j-i>=3)for(let k=i;k<j;k++)fill.add(S[k])}
 // Four or more snares in a row at twice the pace: the song goes double time there, they all stay.
 for(let i=0,j;i<S.length;i=j){for(j=i+1;j<S.length&&Math.abs(S[j]-S[j-1]-B/2)<=B*.08;)j++;if(j-i>=4)for(let k=i;k<j;k++)fill.add(S[k])}
 const mids=[];if(on[at[0]]>=.5)mids.push(at[0]-B/2)
 at.forEach((t,i)=>{const z=at[i+1];if(z&&Math.abs(z-t-B)<=B*.15)mids.push((t+z)/2);else if(z){mids.push(t+B/2);if(z-B/2>t+B*.75)mids.push(z-B/2)}else mids.push(t+B/2)})
 for(const m of mids){
  if(m<-3||m>last-3)continue
  const h=near(hits,m,Math.max(2,B*.07))
  if(h!==null){if(!fill.has(h))kick.add(h);continue}
  // Nothing sounds there: only inside the rhythm, never in a pause.
  if(near(hits,m-B/4,B/3)!==null&&near(hits,m+B/4,B/3)!==null)kick.add(Math.max(0,Math.round(m)))
 }
 for(const t of S)if(!beat.has(t)&&!fill.has(t))drop.add(t)
 // Between the beats a player adds kicks on the eighth notes (a human arrangement of Astro
 // Warrior does so nearly everywhere): the accents of the song that fall there, or, in a song
 // without accents, the hit after every second kick.
 const all=list.filter(g=>['hat','open'].includes(g.kind)).flatMap(g=>g.a),lo=Math.min(...all.map(h=>h.a)),loud=all.filter(h=>h.a<=lo+1).map(h=>h.t),light2=new Set()
 const eighth=t=>{const i=at.findLastIndex(x=>x<=t+2),k=i<0?at[0]-B:at[i],q=(t-k)/(B/4);return Math.abs(q-Math.round(q))*B/4<=2&&Math.round(q)%2===1}
 const accents=loud.length>=all.length*.15&&loud.length<=all.length*.75
 for(const t of [...accents?loud:[],...drop])if(!kick.has(t)&&!beat.has(t)&&!fill.has(t)&&eighth(t))light2.add(t)
 if(!accents)[...kick].sort((a,b)=>a-b).forEach((k,i)=>{if(i&1){const h=near(hits,k+B/4,2);if(h!==null&&!kick.has(h)&&!beat.has(h)&&!fill.has(h))light2.add(h)}})
 return {kick:[...kick].sort((a,b)=>a-b),extra:[...light2],drop,B,score:top.score}
}
// frames[tick] = [[type,data...]] with type 16 tone / 24 volume; edited in place.
// kit: second level, every drum from the Fluid bank (crashes keep the noise tail).
// more (few-enhance.js, other chips): low[c][t] octaves below the period of tone c, nhz[t] rate of the noise in Hz, hits: recorded
// drums [{t,kind,gain}] of the song, voices: tones beyond the three, [{vol,per,low,hit,bass}], echo: how many voices keep one.
function enhanceSN7(frames,first,last,loop=-1,clock=3579545,kit=null,more=null){
 const n=last+1,vol=new Uint8Array(n).fill(15),reg=new Int8Array(n).fill(-1),per=new Uint16Array(n),wrote=new Uint8Array(n)
 let latch=0,v=15,r=-1,p3=0
 for(let t=0;t<n;t++){
  for(const [,d] of frames[t]||[]){
   if(d&128)latch=d>>4&7
   if(latch===7)v=d&15
   else if(latch===6){r=d&7;wrote[t]=1}
   else if(latch===4)p3=d&128?(p3&0x3f0)|(d&15):(p3&15)|(d&63)<<4
  }
  vol[t]=v;reg[t]=r;per[t]=p3
 }
 // 1. Hits: silence -> sound, a jump of 6 dB, or a retrigger well after the last one.
 // over: a soft hit over the tail of a louder one, as the hi-hat after each snare of Astro Warrior. It does not take part in
 // finding the kit.
 const hits=[],over=[]
 for(let t=first;t<n;t++){
  const old=t?vol[t-1]:15,h=hits.at(-1)
  if(vol[t]===15||reg[t]<0)continue
  if(old===15||vol[t]+3<=old||(wrote[t]&&vol[t]<=old&&vol[t]<=(h?.first??15)&&t-(h?.t??-9)>4))hits.push({t,first:vol[t]})
  else if(h&&vol[t]<old&&old>=h.first+3&&t-Math.max(h.t,over.at(-1)?.t??0)>5&&vol.slice(t+1,t+5).includes(15))over.push({t,a:vol[t]})
 }
 hits.forEach((h,i)=>{
  const stop=Math.min(n,hits[i+1]?.t??n);let z=h.t;while(z<stop&&vol[z]<15)z++
  h.end=z;h.a=Math.min(...vol.slice(h.t,Math.min(z,h.t+3)))
  let d=h.t;while(d<z&&vol[d]<h.a+6)d++
  h.d=Math.max(1,d-h.t);h.len=z-h.t;h.cut=d===z&&z===hits[i+1]?.t
  // Brightness: shift rate of the noise register during the loud part.
  let s=0,w=0,tonal=0;const rates=[]
  for(let t=h.t;t<h.t+Math.min(h.len,5);t++){
   const k=reg[t]&3,f=more?.nhz?.[t]||(k<3?clock/512/2**k:clock/32/Math.max(1,per[t])),g=2**(-vol[t]/3)
   s+=Math.log2(f)*g;w+=g;rates.push(f);if(!(reg[t]&4))tonal+=g
  }
  h.f=2**(s/w);h.periodic=tonal>w/2
  h.sweep=rates.length>1&&rates[0]/rates.at(-1)>1.4
  h.keep=h.periodic||h.d>45 // tonal bass and ambience are not drums
 })
 const drums=hits.filter(h=>!h.keep)
 // 2. Classify by groups of the same sound, relative to what the song uses.
 const groups=new Map()
 for(const h of drums){
  const len=h.d<=3?0:h.d<=7?1:h.d<=14?2:3
  const key=[Math.round(Math.log2(h.f)*2),len,+h.sweep].join();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(h)
 }
 const avg=(a,f)=>a.reduce((s,x)=>s+f(x),0)/a.length
 const list=[...groups.values()].map(a=>({a,n:a.length,f:2**avg(a,h=>Math.log2(h.f)),d:avg(a,h=>h.d),v:avg(a,h=>h.a),sweep:a[0].sweep,kind:''}))
 // A deep and a bright noise, equally long and loud: kick and snare, there is no hi-hat.
 let split=false
 {
  const big=a=>a.filter(g=>g.n>=drums.length*.08&&g.d<=20),deep=big(list.filter(g=>g.f<2500)),bright=big(list.filter(g=>g.f>=5000)),sum=a=>a.reduce((s,g)=>s+g.n,0)
  const d=Math.max(0,...bright.map(g=>g.d)),v=Math.min(99,...bright.map(g=>g.v))
  if(deep.length&&bright.length&&sum(deep)>=drums.length*.2&&sum(bright)<=drums.length*.65&&d>=4&&d>=Math.max(...deep.map(g=>g.d))*.7&&v<=Math.min(...deep.map(g=>g.v))+1){
   split=true;for(const g of list)if(g.f<2500&&g.d<=20)g.kind='kick';else if(g.f>=5000&&g.d<=20)g.kind=g.d<d*.45?'hat':'snare'
  }
 }
 for(const g of list)if(g.kind)continue;else if(g.d>20)g.kind='crash';else if(g.f>=5000)g.kind=g.d>7?'open':'hat'
 const low=list.filter(g=>!g.kind),strong=low.filter(g=>g.n>=Math.max(2,drums.length*.04)).sort((a,b)=>a.f*Math.sqrt(a.d)-b.f*Math.sqrt(b.d))
 for(const g of low)g.kind=g.sweep||g.f<1200?(g.f>1500?'tom':'kick'):'snare'
 if(strong.length>1&&!low.some(g=>g.kind==='kick')){
  for(const g of low)if(g===strong[0]||Math.abs(Math.log2(g.f/strong[0].f))<.3&&g.d<=strong[0].d+1)g.kind='kick'
 }
 // Everything bright. One kind of sound is a snare, louder on the accents (checked against
 // the FM Unit rhythm of the same songs in Golvellius); otherwise the longest one is.
 if(!low.length&&!split){
  const s=list.filter(g=>g.n>=drums.length*.08&&g.kind!=='crash').sort((a,b)=>b.d*2-b.v-(a.d*2-a.v)),d=s.map(g=>g.d)
  if(s.length&&Math.max(...d)<Math.min(...d)*1.8){if(Math.min(...d)>=4)for(const g of list)if(g.kind!=='crash')g.kind='snare'}
  else if(s.length>1)s[0].kind='snare'
 }
 // The same short bright noise plays kick (louder) and hi-hat (softer). Checked against the FM
 // versions of Space Harrier 3-D and Phantasy Star, where this holds for nearly every hit.
 if(kit)for(const g of [...list]){
  if(g.kind!=='kick'||g.f<2500||g.sweep)continue
  const lo=Math.min(...g.a.map(h=>h.a)),soft=g.a.filter(h=>h.a>=lo+2),loud=g.a.filter(h=>h.a<lo+2)
  if(soft.length<g.n*.05||loud.length<4)continue
  list.push({...g,a:soft,n:soft.length,v:avg(soft,h=>h.a),kind:'hat'});Object.assign(g,{a:loud,n:loud.length,v:avg(loud,h=>h.a)})
 }
 const before=kit?frames.map(f=>f&&f.slice()):null
 // 3. Tone generators 1 and 2: state and note starts of every frame.
 const tones=SN7_VOICES.map(()=>({vol:new Uint8Array(n).fill(15),per:new Uint16Array(n),hit:new Uint8Array(n)}))
 const cur=tones.map(()=>[15,0]);latch=0
 for(let t=0;t<n;t++){
  for(const [,d] of frames[t]||[]){
   if(d&128)latch=d>>4&7
   const c=latch>>1;if(c>=tones.length)continue
   if(latch&1){if((d&15)+2<cur[c][0])tones[c].hit[t]=1;cur[c][0]=d&15} // louder: a new note
   else cur[c][1]=d&128?(cur[c][1]&0x3f0)|(d&15):(cur[c][1]&15)|(d&63)<<4
  }
  tones.forEach((q,c)=>{q.vol[t]=cur[c][0];q.per[t]=cur[c][1]})
 }
 const playing=(q,t)=>t>=0&&q.vol[t]<15&&q.per[t]>4
 const used=tones.map(q=>q.vol.some((x,t)=>playing(q,t)))
 if(kit&&!drums.length&&!more)return null
 const fm=kit?[]:list.filter(g=>NOISE_KIT[g.kind])
 if(!used.some(Boolean)&&!fm.length&&!kit)return null
 // 4. PSG keeps tone 3 and the noise. Kicks and toms leave one frame of it as attack.
 const skip=new Uint8Array(n),count={}
 if(kit)for(const g of list)if(g.kind!=='crash')for(const h of g.a)for(let t=h.t;t<h.end;t++)skip[t]=1
 for(const g of fm)if(g.kind!=='snare')for(const h of g.a)for(let t=h.t+1;t<h.end;t++)skip[t]=1
 latch=0;let sent=15
 for(let t=0;t<n;t++){
  const f=frames[t]||[],q=[]
  for(const o of f){
   if(o[1]&128)latch=o[1]>>4&7
   if(latch===4||latch===5||latch===6)q.push(kit&&latch===5&&o[1]&128&&(o[1]&15)<15?[o[0],Math.min(15,(o[1]&15)+1)|o[1]&0xf0]:o)
   // Second level: tones 1 and 2 keep playing on the PSG too, 4 dB softer, under their FM voices (asked for by ear).
   else if(kit&&latch<4)q.push(latch&1&&(o[1]&15)<15?[o[0],Math.min(14,(o[1]&15)+2)|o[1]&0xf0]:o)
  }
  if(t===first)q[kit?'unshift':'push']([24,0x9f],[24,0xbf])
  const x=skip[t]?15:vol[t]
  if(x!==sent||t===first){q.push([24,0xf0|x]);sent=x}
  if(q.length||f.length)frames[t]=q
 }
 // 5. FM events. Setup goes to frame 2, before any loop point.
 const at=t=>frames[t]??=[],port=c=>c>2?48:32,key=c=>c>2?c+1:c,bytes=k=>k.p.match(/../g).map(x=>parseInt(x,16))
 const carriers=b=>[[3],[3],[3],[3],[2,3],[1,2,3],[1,2,3],[0,1,2,3]][b[0]&7]
 function patch(t,ch,b){
  const q=at(t),c=ch%3
  for(let i=0;i<4;i++)for(let j=0;j<6;j++)q.push([port(ch),0x30+j*16+i*4+c,b[1+i*6+j]])
  q.push([port(ch),0xb0+c,b[0]],[port(ch),0xb4+c,0xc0])
 }
 function level(t,ch,b,att){for(const s of carriers(b))at(t).push([port(ch),0x40+s*4+ch%3,Math.min(127,Math.round(b[2+s*6]+att/.75))])}
 function pitch(t,ch,hz){
  let f=hz*2097152/(7670454/144),bl=0;while(f>1290&&bl<7){f/=2;bl++}
  f=Math.min(2047,Math.round(f));at(t).push([port(ch),0xa4+ch%3,bl<<3|f>>8],[port(ch),0xa0+ch%3,f&255])
 }
 at(2).unshift([32,0x22,0],[32,0x27,0],[32,0x2b,0],[48,0xb6,0xc0])
 SN7_VOICES.forEach((k,c)=>{
  if(!used[c])return
  const q=tones[c],b=bytes(k)
  for(const [ch,delay,db] of [[k.ch,0,k.db],[k.echo,SN7_ECHO.frames,k.db+SN7_ECHO.db]]){
   if(delay&&more&&c>=more.echo)continue
   patch(2,ch,b);let on=false,v=-1,p=-1
   for(let t=first;t<n;t++){
    const s=t-delay,active=playing(q,s),force=t===loop // the jump expects a complete state
    if(!active){if(on||force)at(t).push([64,key(ch)]);on=false;continue}
    const start=!on||q.hit[s]
    if(start&&on)at(t).push([64,key(ch)])
    if(start||force||q.per[s]!==p){p=q.per[s];pitch(t,ch,clock/32/p*k.ratio/2**(more?.low?.[c]?.[s]||0))}
    if(start||force||q.vol[s]!==v){v=q.vol[s];level(t,ch,b,v*2-db+(kit?3:0))} // Enhanced 2 leaves room for the samples: FM 3 dB lower
    if(start||force)at(t).push([64,0xf0|key(ch)])
    on=true
   }
  }
 })
 // Tones that the PSG has no room for: the free channel, then those of the echoes.
 for(const [i,q] of (more?.voices||[]).entries()){
  const ch=[2,4,3][i];if(ch===undefined)break
  const k=SN7_VOICES[q.bass?1:0],b=bytes(k);patch(2,ch,b);let on=false,v=-1,p=-1
  for(let t=first;t<n;t++){
   const active=playing(q,t),force=t===loop
   if(!active){if(on||force)at(t).push([64,key(ch)]);on=false;continue}
   const start=!on||q.hit[t],x=q.per[t]*2**q.low[t]
   if(start&&on)at(t).push([64,key(ch)])
   if(start||force||x!==p){p=x;pitch(t,ch,clock/32/p*k.ratio)}
   if(start||force||q.vol[t]!==v){v=q.vol[t];level(t,ch,b,v*2-k.db+6)}
   if(start||force)at(t).push([64,0xf0|key(ch)])
   on=true
  }
 }
 const play=[],loaded={}
 for(const g of list){count[g.kind]=(count[g.kind]||0)+g.n;if(!kit&&NOISE_KIT[g.kind])for(const h of g.a)play.push([h.t,g.kind,h])}
 play.sort((a,b)=>a[0]-b[0])
 const nextOn={};let looped=loop<0
 for(let i=play.length-1;i>=0;i--){const c=NOISE_KIT[play[i][1]].ch;play[i][3]=nextOn[c]??n;nextOn[c]=play[i][0]}
 for(const [,k] of play){const c=NOISE_KIT[k].ch;if(!loaded[c]){loaded[c]=k;patch(2,c,bytes(NOISE_KIT[k]))}}
 for(const [t,name,h,next] of play){
  const k=NOISE_KIT[name],b=bytes(k)
  if(!looped&&t>=loop){looped=true;for(const c in loaded)loaded[c]=''}
  at(t).push([64,key(k.ch)])
  if(loaded[k.ch]!==name){loaded[k.ch]=name;patch(t,k.ch,b)}
  level(t,k.ch,b,h.a*2-k.db)
  const root=name==='tom'?Math.max(80,Math.min(220,h.f/14)):1
  pitch(t,k.ch,k.hz[0]*root);at(t).push([64,0xf0|key(k.ch)])
  for(let j=1;j<k.hz.length&&t+j<Math.min(next,n);j++)pitch(t+j,k.ch,k.hz[j]*root)
  const off=t+k.hold;if(off<Math.min(next,last))at(off).push([64,key(k.ch)])
 }
 // Fluid level: the loudness of each piece follows its own accents. The chip volume says little
 // about the piece: a quiet low noise is still the kick of the song.
 const db={kick:0,snare:-1,tom:-2,hat:-10,open:-9,crash:-7},typical={}
 const body=list.filter(g=>g.kind==='snare'||g.kind==='kick').flatMap(g=>g.a.map(h=>h.a)).sort((a,b)=>a-b),whole=-2 // the drums at full level, whatever the noise of the chip did
 for(const k in db){const a=list.filter(g=>g.kind===k).flatMap(g=>g.a.map(h=>h.a)).sort((a,b)=>a-b);typical[k]=a[a.length>>2]}
 const loudness=(k,a)=>10**((db[k]-whole-Math.max(-3,(a-(typical[k]??a))*1.4))/20)
 const all=list.flatMap(g=>g.a.map(h=>({t:h.t,f:h.f,kind:g.kind,gain:loudness(g.kind,h.a)})))
 if(kit){
  const toms=all.filter(h=>h.kind==='tom'),size=fluidToms(toms.map(h=>h.f/14));toms.forEach((h,i)=>h.kind=size[i])
  const kicks=all.filter(h=>h.kind==='kick').length,plain=kicks<drums.length*.04,strong=plain?sn7Loud(list):null,four=plain&&!strong?sn7Backbeat(list,last):null,clear=strong||(plain&&!four?sn7Kicks(list):null),loud=loudness('kick',0)
  if(four){
   for(const h of all)if(h.kind==='snare'&&four.drop.has(h.t)){h.kind='hat';h.gain=loudness('hat',typical.hat??typical.open??0)*1.25}
   for(const t of four.kick){all.push({t,kind:'kick',gain:loud});count.kick=(count.kick||0)+1}
   for(const t of four.extra){all.push({t,kind:'kick',gain:loud*.75});count.kick++}
  }
  else if(clear)for(const t of clear){all.push({t,kind:'kick',gain:loud});count.kick=(count.kick||0)+1}
  else{
   const groove=sn7Groove(list,before,first,last)
   if(kicks<groove.length*.5)for(const [t] of groove){
    const h=all.find(h=>h.t===t&&h.kind!=='crash')
    if(h?.kind==='kick')continue
    if(h?.kind==='snare'){h.kind='kick';h.gain=loud;continue}
    all.push({t,kind:'kick',gain:loud*.8});count.kick=(count.kick||0)+1
   }
  }
 }
 if(kit&&typical.hat!==undefined)for(const h of over)if(Math.abs(h.a-typical.hat)<3&&!all.some(x=>Math.abs(x.t-h.t)<4)){all.push({t:h.t,kind:'hat',gain:loudness('hat',h.a)});count.hat=(count.hat||0)+1}
 if(kit&&more?.hits)all.push(...more.hits)
 const pcm=kit&&(all.length||!more)?drumBank(all,kit):undefined
 return {pcm,tones:used.filter(Boolean).length,hits:drums.length,...count,kept:hits.length-drums.length}
}

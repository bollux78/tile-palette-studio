// Songs as projects of Furnace (.fur), to be edited there: notes, instruments and samples, never one recording. MDMusic, GPL-3.0-or-later.
// The writer is rg-furnace.js, of Chiptune Studio by Luc Niemann (GPL-3.0-or-later, https://github.com/LucNiemann/registro-gamer), unchanged.
// Here each song becomes what that writer reads: the notes of RGVGM.parse. The samples that a VGM has no notes for (the PCM channels of
// the SGDK drivers, samples on the SN76489) go as notes too, to an ES5506, the chip that the writer uses for modules. So the
// project opens in the Furnace of tildearrow and in the one of Luc.
let furWriter=null
const loadFurnace=()=>furWriter??=(async()=>{await loadSampleReader();if(typeof RGFUR!=='undefined')return;for(let k=0;;k++)try{return await new Promise((ok,no)=>{const s=document.createElement('script');s.src='rg-furnace.js?v=1'+(k?'&t='+k:'');s.onload=ok;s.onerror=()=>no(Error('o conversor para o Furnace não carregou'));document.head.append(s)})}catch(e){if(k>3)throw e;await new Promise(r=>setTimeout(r,400*2**k))}})().catch(e=>{furWriter=null;throw e})
const furParse=(b,name)=>RGVGM.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),{events:true,pcm:true,name})
// The DAC of a song is one stream, cut by dacNotes anywhere and in pieces of milliseconds. A tracker starts sounds at its ticks: each run is
// put together and cut again, at the ticks nearest to where something new begins. A little is left after each cut, until the next one enters.
function furStream({notes,pcm},hz){
 const l=notes.filter(n=>n.key==='dac').sort((a,b)=>a.t-b.t);if(!l.length)return {notes,pcm}
 const x=pcm.get('dac').data,out=notes.filter(n=>n.key!=='dac'),all=new Map(pcm);all.delete('dac')
 for(let i=0;i<l.length;){
  let k=i+1;while(k<l.length&&l[k].t-l[k-1].off<.002)k++
  const run=l.slice(i,k),rate=run[0].rate[0][1],t0=run[0].t,end=run.at(-1).off,wave=new Float32Array(Math.max(1,Math.ceil((end-t0)*rate)));i=k
  run.forEach((n,j)=>{const a=Math.round((n.t-t0)*rate),z=Math.min(wave.length,j+1<run.length?Math.round((run[j+1].t-t0)*rate):wave.length);for(let p=a;p<z;p++)wave[p]=x[n.from+p-a]||0})
  const cuts=[t0];for(const n of run.slice(1)){const c=Math.round(n.t*hz)/hz;if(c-cuts.at(-1)>=.25&&end-c>=.05)cuts.push(c)}
  cuts.forEach((c,j)=>{const off=cuts[j+1]??end,a=Math.round((c-t0)*rate),d=wave.slice(a,Math.min(wave.length,Math.ceil((off-t0+.04)*rate)));let key
   for(const [q,y] of all)if(String(q).startsWith('dac')&&Math.abs(y.end-d.length)<8){let e=0,p=0;for(let m=0;m<Math.min(y.end,d.length);m+=3){e+=(y.data[m]-d[m])**2;p+=d[m]**2}if(e<=p*.01){key=q;break}}
   if(!key){key='dac'+all.size;all.set(key,{data:d,end:d.length,loop:-1})}
   out.push({t:c,off,key,j:4,from:0,rate:[[c,rate]],vol:[[c,run[0].vol[0][1]]]})})
 }
 return {notes:out,pcm:all}
}
// Score of samples (sampleScore, stream-psg.js) -> events. Each channel plays one note at a time.
function furNotes(res,score,own,level=1){
 const {notes,pcm}=furStream(score,res.rateHz===50?50:60)
 const names=new Map(),lanes=[],used=new Map(),T=t=>Math.round(t*44100),ev=res.midi.events
 for(const n of [...notes].sort((a,b)=>a.t-b.t)){
  const x=pcm.get(n.key);if(!x)continue
  const off=Math.min(n.off,res.totalSamples/44100),group=String(n.key).startsWith('dac')?'DAC':'PCM';let c=lanes.findIndex(l=>l.group===group&&l.off<=n.t+1e-4&&l.j===n.j);if(c<0)c=lanes.findIndex(l=>l.group===group&&l.off<=n.t+1e-4)
  if(c<0){c=lanes.length;lanes.push({group,no:lanes.filter(l=>l.group===group).length+1})}
  const lane=lanes[c],id='PCM · '+group+' '+lane.no;lane.off=off;lane.j=n.j;names.set(id,(names.get(id)||0)+1)
  const key='md/'+n.key;if(!used.has(key)){
   const d=x.data.subarray?x.data.subarray(0,x.end):Float32Array.from(x.data).subarray(0,x.end),loop=x.loop>=0?x.loop:-1;let len=d.length,data=d
   if(loop>=0&&len-loop<512){const m=Math.ceil(512/(len-loop));data=new Float32Array(loop+(len-loop)*m);data.set(d.subarray(0,loop));for(let i=0;i<m;i++)data.set(d.subarray(loop),loop+i*(len-loop));len=data.length}
   const rate=Math.max(1000,Math.min(96000,Math.round(n.rate[0][1])));own.set(key,data);used.set(key,{type:'pcm',pcmId:key,rate,len,loop,base:60,drum:null,tune:0,name:group+' '+(used.size+1),refRate:rate,chip:'PCM'})
  }
  const tb=used.get(key),note=r=>60+12*Math.log2(r/tb.rate),vol=v=>Math.max(0,Math.min(1,v*level)),start=T(n.t)
  ev.push({c:id,t:start,k:'on',n:note(n.rate[0][1]),v:vol(n.vol[0][1]),pan:64,tb})
  for(const [t,v] of n.vol.slice(1))if(t<off)ev.push({c:id,t:T(t),k:'vol',v:vol(v)})
  for(const [t,r] of n.rate.slice(1))if(t<off)ev.push({c:id,t:T(t),k:'pitch',n:note(r)})
  ev.push({c:id,t:Math.max(start+1,T(off)),k:'off'})
 }
 const rank={off:0,on:1};res.midi.events=ev.map((e,i)=>[e,i]).sort((a,b)=>a[0].t-b[0].t||(rank[a[0].k]??2)-(rank[b[0].k]??2)||a[1]-b[1]).map(x=>x[0])
 for(const [id,notes] of [...names].sort())res.midi.chans.push({id,chip:'PCM',label:id.slice(6),kind:'psg',notes})
 return res
}
// Without the DAC: its sounds come as notes.
function furDry(res){const dac=new Set(res.midi.chans.filter(c=>/DAC/.test(c.label)).map(c=>c.id));res.midi.chans=res.midi.chans.filter(c=>!dac.has(c.id));res.midi.events=res.midi.events.filter(e=>!dac.has(e.c)&&e.k!=='hit');res.dacHits=res.dacCut=null;res.pcm={};return res}
// A song as devkit.js has it, for the Mega Drive: FM and PSG by a VGM without samples, and the plays of the PCM channels.
function furOfSong(s,name,own){
 const res=furDry(furParse(songVGM({...s,plays:[]},{title:name}),name+'.vgm')),per=(s.hz===50?882:735)/44100,end=s.end*per,pcm=new Map(),notes=[],now=[null,null,null,null]
 for(const [f,c,id,half] of [...s.plays].sort((a,b)=>a[0]-b[0])){
  const t=f*per;if(now[c])now[c].off=Math.min(now[c].off,t);now[c]=null
  const x=id?s.samples[id-1]:null;if(!x?.length)continue
  if(!pcm.has(id)){let n=x.length;while(n>16&&!x[n-1])n--;pcm.set(id,{data:Float32Array.from(x.subarray(0,n),v=>v/128),end:n,loop:-1})}
  const rate=s.rate/(half?2:1);notes.push(now[c]={t,off:Math.min(end,t+pcm.get(id).end/rate),key:id,j:c,from:0,rate:[[t,rate]],vol:[[t,1]]})
 }
 return furNotes(res,{notes,pcm},own)
}
// t: a song of the playlist. song: the version for the Mega Drive ({frames, samples, plays...}), or null for the song as it was written.
// {bytes, info}
async function songFUR(t,song=null,tags={}){
 await loadFurnace();const own=new Map(),name=tags.title||t.name.replace(/\.[^.]+$/,'');let res
 if(song)res=furOfSong(song,name,own)
 else if(t.master)res=furParse(t.master,name+'.vgm')
 else if(t.kind===7&&t.raw&&(t.smp?.sn7||t.smp?.raw))res=furNotes(furDry(furParse(t.raw,name+'.vgm')),t.smp,own)
 else if(t.kind===7&&t.raw||t.kind===4)res=furParse(moduleInside(t.raw||t.bytes),t.name)
 else throw Error('é uma gravação, sem notas para o Furnace')
 res.info={...res.info,title:name,game:tags.game||res.info?.game||'',author:tags.author||res.info?.author||''}
 const read=RGVGM.pcmData;RGVGM.pcmData=id=>own.get(id)||read(id)
 let o;try{o=RGFUR.build(res,{lang:language==='en'?'en':'pt'})}finally{RGVGM.pcmData=read}
 return {bytes:o.bytes,info:{channels:o.channels,instruments:o.instruments,samples:o.samples,vols:o.sysVols}}
}

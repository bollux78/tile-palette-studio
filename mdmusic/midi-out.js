// Any song of the playlist as a Standard MIDI File, for keyboards, sound modules and music editors (the idea of the MIDI-PAC of the MSX).
// The notes are the ones that master-any.js reads from the chips. MDMusic, GPL-3.0-or-later.
// The fixed voices of the YM2413, which opnPatch compares each FM sound to, as programs of General MIDI (from 0).
const GM_OF_OPLL=[80,40,24,0,73,71,68,56,19,60,81,6,11,38,33,27]
// The noise of a PSG song as drums: a hit where it starts or jumps in volume; short is a hi-hat, long is a snare.
function noiseHits(noise,end){
 const hits=[];let start=-1,top=15,last=15
 const close=f=>{if(start<0)return;const len=f-start;hits.push({c:9,k:len<=5?42:len<=24?38:49,a:start,z:start+2,V:[[0,10**(-2*top/26)]],v:127,s:0});start=-1}
 for(let f=0;f<=end;f++){const n=f<end&&noise[f];if(!n){close(f);last=15;continue}if(start<0||last-n.v>=3){close(f);start=f;top=n.v}top=Math.min(top,n.v);last=n.v}
 return hits
}
// {notes, end, loop} in 60ths of a second. Channels: 1-6 FM, 7-9 PSG, 10 drums, 11-16, 7 and 8 the voices of the sample chip of the Mega CD.
function midiNotes(t,kit){
 if(t.slow){ // 50 Hz: at50 in skin.js
  const x=midiNotes(t.slow,kit),g=f=>Math.round(f*1.2),l=q=>q.map(([f,...r])=>[g(f),...r])
  return {notes:x.notes.map(n=>({...n,a:g(n.a),z:g(n.z),V:l(n.V),...(n.B&&{B:l(n.B)})})),end:g(x.end),loop:x.loop>=0?g(x.loop):x.loop}
 }
 const main=notesOfSong(masterSource(t),kit),s=main.sn7,own=t.master&&smsSong(t.master),late=own?.fm?own.loop>=0&&s.loop>=0?s.loop-own.loop:s.end-own.end:0,ym=own?.fm?rhythmHits(own).map(h=>({...h,a:h.a+late,z:h.z+late})):[];let hits=s.notes.filter(n=>n.c===9)
 // Drums that the page has already recognised, in the enhanced version, are better than a guess here.
 if(!ym.length&&!hits.length)for(const b of [...t.alts||[]].reverse())try{const x=notesOfSong((b[0]===88&&b[1]===71&&b[2]===77&&b[3]===50||t.kind===3?songOfXG2:songOfXGC)(b),kit).sn7;hits=x.notes.filter(n=>n.c===9).map(n=>({...n,a:Math.round(n.a*s.end/x.end)}));if(hits.length)break}catch{}
 if(ym.length)hits=ym;else if(!hits.length&&s.noise)hits=noiseHits(s.noise,s.end)
 return {notes:[...s.notes.filter(n=>n.c!==9),...hits].filter(n=>n.a<s.end),end:s.end,loop:s.loop}
}
// The enhanced version of a song as notes: every channel of the YM2413 and the tones of the SN76489 beside it, read from what the console plays
// (melody, echo, chords, drums). Channels 40-48 are the FM ones, 50-52 the PSG. song: {frames, end, loop} of masterVersions.
function opllNotes(song){
 const reg=new Uint8Array(64),val=new Uint8Array(8).fill(15),fm=Array.from({length:9},()=>null),sn=[null,null,null],notes=[],X=d=>10**(-d/26),key=hz=>69+12*Math.log2(hz/440),per=[0,0,0];let latch=0
 const own=new Map(OPLL_BANK.flatMap((b,i)=>b?[[b.r.join(),i]]:[]))
 const close=(l,c,f)=>{const n=l[c];if(n){n.z=Math.max(n.a+1,f);notes.push(n);l[c]=null}}
 const open=(c,k0,db,f,p)=>{const k=Math.round(k0);return {c,k,v:127,a:f,z:1e9,gm:p,V:[[f,X(db)]],B:[[f,k0-k]],s:0}}
 const move=(n,k0,db,f)=>{const b=k0-n.k,v=X(db);if(Math.abs(n.B.at(-1)[1]-b)>.02)n.B.at(-1)[0]===f?n.B.at(-1)[1]=b:n.B.push([f,b]);if(n.V.at(-1)[1]!==v)n.V.at(-1)[0]===f?n.V.at(-1)[1]=v:n.V.push([f,v])}
 for(let f=0;f<song.end;f++){
  for(const x of song.frames[f]?.order||[]){
   if(x.kind==='fm')for(let i=0;i<x.bytes.length;i+=2){const r=x.bytes[i],v=x.bytes[i+1],c=r-0x20;if(c>=0&&c<9){if(!(v&16)||!(reg[r]&16)){close(fm,c,f)}}reg[r]=v}
   else if(x.kind==='psg')for(const d of x.bytes){if(d&128)latch=d>>4&7;const c=latch>>1;if(latch&1)val[c]=d&15;else if(c<3)per[c]=d&128?per[c]&0x3f0|d&15:per[c]&15|(d&63)<<4}
  }
  for(let c=0;c<(reg[14]&32?6:9);c++){
   if(!(reg[0x20+c]&16)){close(fm,c,f);continue}
   const n=(reg[0x20+c]&1)<<8|reg[0x10+c],hz=n*49716*2**((reg[0x20+c]>>1&7)-19),i=reg[0x30+c]>>4,at=reg[0x30+c]&15;if(hz<8||at>14&&!fm[c])continue
   const g=i?-1:own.get([...reg.subarray(0,8)].join())??-1,B=OPLL_BANK[g],db=3*Math.max(0,at-(i?OPLL_LEVEL[i]:B?B.v:0)),k=key(hz)-12*(B?B.o:0) // some voices of the bank are written an octave away
   if(!fm[c])fm[c]=open(40+c,k,db,f,i?GM_OF_OPLL[i]:B?g:80);else move(fm[c],k,at>14?60:db,f)
  }
  for(let c=0;c<3;c++){
   if(val[c]>14||per[c]<6){close(sn,c,f);continue}
   const k=key(3579545/32/per[c]),db=4+2*val[c],n=sn[c]
   if(n&&(Math.abs(k-n.k-n.B.at(-1)[1])>.8||n.V.at(-1)[1]&&X(db)>n.V.at(-1)[1]*1.65))close(sn,c,f)
   if(!sn[c])sn[c]=open(50+c,k,db,f,80);else move(sn[c],k,db,f)
  }
 }
 for(let c=0;c<9;c++)close(fm,c,song.end);for(let c=0;c<3;c++)close(sn,c,song.end)
 return {notes:[...notes,...rhythmHits(song)].filter(n=>n.a<song.end),end:song.end,loop:song.loop}
}
function songMIDI({notes,end,loop},title=''){
 const DIV=480,TICK=16,RANGE=12,tracks=[],text=x=>[...unescape(encodeURIComponent(x))].map(c=>c.charCodeAt(0)&127) // 120 beats per minute: a 60th of a second is 16 ticks
 const vl=n=>{const o=[n&127];while(n>>=7)o.unshift(n&127|128);return o},limit=(x,a,b)=>Math.max(a,Math.min(b,Math.round(x)))
 const write=ev=>{ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const o=[];let at=0;for(const [f,,...b] of ev){const p=f*TICK;o.push(...vl(p-at),...b);at=p}o.push(...vl(Math.max(0,end*TICK-at)),255,47,0);tracks.push(o)}
 const name=text(title.slice(0,100)),mark=(f,s)=>[f,0,255,6,s.length,...text(s)]
 write([[0,0,255,3,...vl(name.length),...name],[0,0,255,81,3,7,161,32],[0,0,255,88,4,4,2,24,8],...(loop>=0?[mark(loop,'loopStart'),mark(end,'loopEnd')]:[])])
 const db=x=>x>0?-26*Math.log10(x):60,gm=d=>127*10**(-d/40) // the volume of General MIDI is a square law
 for(const c of [...new Set(notes.map(n=>n.c))].sort((a,b)=>a-b)){
  const ch=c>49?c-40:c>39?c-40:c<6?c:c===9?9:c>19?[10,11,12,13,14,15,6,7][c-20]:c-4,list=notes.filter(n=>n.c===c).sort((a,b)=>a.a-b.a),ev=[],label=text(c===9?'Drums':c>49?'SN7 '+(c-49):c>39?'YM2413 '+(c-39):c<6?'FM '+(c+1):c>19?'PCM '+(c-19):'PSG '+(c-9));let prog=-1,bend=8192,exp=127
  ev.push([0,0,255,3,label.length,...label]);if(c!==9)ev.push([0,1,176|ch,101,0],[0,1,176|ch,100,0],[0,1,176|ch,6,RANGE],[0,1,176|ch,38,0])
  list.forEach((n,i)=>{
   if(c===9){ev.push([n.a,5,0x99,n.k,limit(gm(db(n.V[0][1])),1,127)],[n.a+4,2,0x89,n.k,0]);return}
   const z=Math.min(n.z,end,list[i+1]?.a??end),k=limit(n.k,0,127);if(z<=n.a)return
   const p=n.gm!==undefined?n.gm:n.patch?GM_OF_OPLL[n.patch.fixed]||80:80;if(p!==prog){prog=p;ev.push([n.a,3,192|ch,p])}
   // The key gets the loudest point of the note; the rest of its curve goes in the expression.
   const V=n.V.filter(([f])=>f<z),top=Math.min(...V.map(([,x])=>db(x)))
   const curve=(l,f0,make,old,set)=>{for(const [f,x] of l){const at=Math.max(f0,f),y=make(x);if(at<z&&y!==old()){set(y);ev.push(at===f0?[at,4,...msg(y)]:[at,6,...msg(y)])}}};let msg
   msg=y=>[176|ch,11,y];curve(V,n.a,x=>limit(gm(db(x)-top),0,127),()=>exp,y=>exp=y)
   msg=y=>[224|ch,y&127,y>>7];curve(n.B.filter(([f])=>f<z),n.a,x=>limit(8192+x/RANGE*8192,0,16383),()=>bend,y=>bend=y)
   ev.push([n.a,5,144|ch,k,limit(gm(top),1,127)],[z,2,128|ch,k,0])
  })
  write(ev)
 }
 const n32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255]
 return new Uint8Array([77,84,104,100,0,0,0,6,0,1,0,tracks.length,DIV>>8,DIV&255,...tracks.flatMap(x=>[77,84,114,107,...n32(x.length),...x])])
}
const canMIDI=t=>t.kind>0&&t.kind<4
// Songs with a YM2413 version made here, or written for that chip.
const canMIDI2=t=>canMIDI(t)&&(!!t.few||!!t.master&&(!!t.alts?.length||!!smsSong(t.master)?.fm))
async function trackMIDI2(t,kit,title){
 const both=smsBoth;smsBoth=true;let v;try{v=await masterVersions(t,kit,false,true)}finally{smsBoth=both}
 if(!v.fm)throw Error('sem versão para o YM2413');return songMIDI(opllNotes(v.fm),title||t.name.replace(/\.[^.]+$/,'')+' (YM2413 + SN7)')
}
function trackMIDI(t,kit,title){return t.kind===1?t.bytes:songMIDI(midiNotes(t,kit),title||t.name.replace(/\.[^.]+$/,''))}
if(typeof module!=='undefined')module.exports={songMIDI,noiseHits}

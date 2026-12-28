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
 const main=notesOfSong(masterSource(t),kit),s=main.sn7,own=t.master&&smsSong(t.master),ym=own?.fm?rhythmHits(own):[];let hits=s.notes.filter(n=>n.c===9)
 // Drums that the page has already recognised, in the enhanced version, are better than a guess here.
 if(!ym.length&&!hits.length)for(const b of [...t.alts||[]].reverse())try{const x=notesOfSong((b[0]===88&&b[1]===71&&b[2]===77&&b[3]===50||t.kind===3?songOfXG2:songOfXGC)(b),kit).sn7;hits=x.notes.filter(n=>n.c===9).map(n=>({...n,a:Math.round(n.a*s.end/x.end)}));if(hits.length)break}catch{}
 if(ym.length)hits=ym;else if(!hits.length&&s.noise)hits=noiseHits(s.noise,s.end)
 return {notes:[...s.notes.filter(n=>n.c!==9),...hits].filter(n=>n.a<s.end),end:s.end,loop:s.loop}
}
function songMIDI({notes,end,loop},title=''){
 const DIV=480,TICK=16,RANGE=12,tracks=[],text=x=>[...unescape(encodeURIComponent(x))].map(c=>c.charCodeAt(0)&127) // 120 beats per minute: a 60th of a second is 16 ticks
 const vl=n=>{const o=[n&127];while(n>>=7)o.unshift(n&127|128);return o},limit=(x,a,b)=>Math.max(a,Math.min(b,Math.round(x)))
 const write=ev=>{ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const o=[];let at=0;for(const [f,,...b] of ev){const p=f*TICK;o.push(...vl(p-at),...b);at=p}o.push(...vl(Math.max(0,end*TICK-at)),255,47,0);tracks.push(o)}
 const name=text(title.slice(0,100)),mark=(f,s)=>[f,0,255,6,s.length,...text(s)]
 write([[0,0,255,3,...vl(name.length),...name],[0,0,255,81,3,7,161,32],[0,0,255,88,4,4,2,24,8],...(loop>=0?[mark(loop,'loopStart'),mark(end,'loopEnd')]:[])])
 const db=x=>x>0?-26*Math.log10(x):60,gm=d=>127*10**(-d/40) // the volume of General MIDI is a square law
 for(const c of [...new Set(notes.map(n=>n.c))].sort((a,b)=>a-b)){
  const ch=c<6?c:c===9?9:c>19?[10,11,12,13,14,15,6,7][c-20]:c-4,list=notes.filter(n=>n.c===c).sort((a,b)=>a.a-b.a),ev=[],label=text(c===9?'Drums':c<6?'FM '+(c+1):c>19?'PCM '+(c-19):'PSG '+(c-9));let prog=-1,bend=8192,exp=127
  ev.push([0,0,255,3,label.length,...label]);if(c!==9)ev.push([0,1,176|ch,101,0],[0,1,176|ch,100,0],[0,1,176|ch,6,RANGE],[0,1,176|ch,38,0])
  list.forEach((n,i)=>{
   if(c===9){ev.push([n.a,5,0x99,n.k,limit(gm(db(n.V[0][1])),1,127)],[n.a+4,2,0x89,n.k,0]);return}
   const z=Math.min(n.z,end,list[i+1]?.a??end),k=limit(n.k,0,127);if(z<=n.a)return
   const p=n.patch?GM_OF_OPLL[n.patch.fixed]||80:80;if(p!==prog){prog=p;ev.push([n.a,3,192|ch,p])}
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
function trackMIDI(t,kit,title){return t.kind===1?t.bytes:songMIDI(midiNotes(t,kit),title||t.name.replace(/\.[^.]+$/,''))}
if(typeof module!=='undefined')module.exports={songMIDI,noiseHits}

// Songs of the Sega Saturn (SSF, miniSSF with its ssflib) as notes and samples, the way of the modules. MDMusic, GPL-3.0-or-later.
// rg-rip.js, of Chiptune Studio by Luc Niemann, plays the file with Highly Theoretical (Neill Corlett, GPL-3.0) and gives what the sound
// program writes in the SCSP; RGVGM reads that. The effects of its DSP (echo, chorus) are not converted. 2 MB, fetched only for such a song.
const saturnName=n=>/\.(ssf|minissf)$/i.test(n),saturnLib=n=>/\.ssflib$/i.test(n),SATURN_SCRIPT='rg-rip.js?v=1',SATURN_MOST=300 // seconds
let saturnCore=null
const saturnText=(b,at)=>new TextDecoder().decode(b.subarray(at))
function saturnTags(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length);if(b.length<16||String.fromCharCode(b[0],b[1],b[2])!=='PSF'||b[3]!==0x11)throw Error('SSF inválido')
 const at=16+v.getUint32(4,true)+v.getUint32(8,true),o={};if(at+5<b.length&&saturnText(b.subarray(0,at+5),at)==='[TAG]')for(const l of saturnText(b,at+5).split(/\r?\n/)){const m=/^\s*([^=]+?)\s*=\s*(.*?)\s*$/.exec(l);if(m)o[m[1].toLowerCase()]??=m[2]}
 return o
}
// The libraries that a song asks for, and the ones that they ask for. find(name): its bytes, or nothing.
async function saturnFiles(bytes,find){
 const out={},walk=async(b,depth)=>{if(depth>9)return;for(const [k,name] of Object.entries(saturnTags(b)))if(/^_lib\d*$/.test(k)){const id=name.toLowerCase();if(out[id])continue;const lib=await find(id);if(!lib)throw Error('falta o arquivo '+name+' do mesmo jogo');out[id]=lib;await walk(lib,depth+1)}}
 await walk(bytes,0);return out
}
// Two slots often play the same note, for stereo or a chorus. Here there is one speaker and eight voices: one note, louder.
function saturnTwins(notes){
 const last=new Map(),out=[]
 for(const n of notes.sort((a,b)=>a.t-b.t)){
  const l=(last.get(n.key)||[]).filter(m=>n.t-m.t<.03),twin=l.find(m=>!m.twin&&Math.abs(m.rate[0][1]/n.rate[0][1]-1)<.012&&Math.abs(Math.min(m.off,1e6)-Math.min(n.off,1e6))<.15)
  if(twin){const a=Math.max(...twin.vol.map(v=>v[1]),1e-9),b=Math.max(...n.vol.map(v=>v[1])),[x,y]=a>=b?[twin,b/a]:[n,a/Math.max(b,1e-9)],g=Math.sqrt(1+y*y);const keep=x===n?{...n,t:twin.t}:twin;keep.vol=x.vol.map(([t,v])=>[t,v*g]);keep.vol[0][0]=twin.t;keep.rate=x.rate.map(q=>[...q]);keep.rate[0][0]=twin.t;Object.assign(twin,keep,{twin:true});continue}
  l.push(n);last.set(n.key,l);out.push(n)
 }
 for(const n of out)delete n.twin;return out
}
// A sound file has no loop mark: the song plays twice and fades. The distance at which its notes come again, all of them, is the loop.
function saturnLoop(s){
 const at=new Map(),id=n=>n.key+'/'+Math.round(24*Math.log2(n.rate[0][1])),near=n=>{const k=Math.round(24*Math.log2(n.rate[0][1]));return [k-1,k,k+1].flatMap(q=>at.get(n.key+'/'+q)||[])}
 const N=s.notes;if(N.length<60)return null;for(const n of N){const k=id(n);if(!at.has(k))at.set(k,[]);at.get(k).push(n.t)}
 const far=new Map();for(const l of at.values())for(let i=0;i<Math.min(l.length,600);i+=3)for(let j=i+1;j<l.length;j++){const d=l[j]-l[i];if(d>15){const k=Math.round(d*50);far.set(k,(far.get(k)||0)+1)}}
 const sum=k=>(far.get(k-1)||0)+(far.get(k)||0)+(far.get(k+1)||0),tries=[...far.keys()].map(k=>[sum(k),k]).sort((a,b)=>b[0]-a[0]).slice(0,60).map(x=>x[1]/50).sort((a,b)=>a-b)
 let best=null // the one that leaves the least before everything comes again: a part that is played twice in a row ends later
 for(const guess of tries){
  // Last note first: from where on does everything come again?
  const list=N.filter(n=>n.t<s.end-guess-.2),W=[];let good=0,all=0,start=-1,miss=0,shift=0
  if(list.length<40)continue
  for(let i=list.length;i--;){const n=list[i],d=near(n).map(t=>t-n.t-guess).filter(d=>Math.abs(d)<.03);all++;if(d.length){good++;shift+=d.reduce((a,x)=>Math.abs(x)<Math.abs(a)?x:a)}else miss++;if(miss>Math.max(2,all*.02)){break}start=n.t}
  if(good<60||s.end-guess-start<12||best&&start+guess>best.end-.5)continue
  const L=guess+shift/good
  // The jump goes where a note starts, a little after the point where the loop begins.
  const a=start<.5?Math.max(0,start):start,b=N.find(n=>n.t>=a);if(!b||b.t+L>s.end)continue
  best={loop:Math.max(0,b.t-.004),end:b.t-.004+L}
 }
 return best
}
async function saturnTrack(name,bytes,files){
 await loadSampleReader()
 if(typeof RGRIP==='undefined'){if(typeof importScripts==='function')importScripts(SATURN_SCRIPT);else await new Promise((ok,no)=>{const s=document.createElement('script');s.src=SATURN_SCRIPT;s.onload=ok;s.onerror=()=>no(Error('o leitor de Saturn não carregou'));document.head.append(s)})}
 const M=await(saturnCore??=RGRIP({print(){},printErr(){}})),inflate=async x=>new Uint8Array(await new Response(new Blob([x]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
 const d=await RGVGM.fmt.psfLoad(bytes,n=>Promise.resolve(files[n.toLowerCase()]),inflate)
 const play=secs=>{
  M._ssf_begin();for(const x of d.sections){const p=M._malloc(x.length);M.HEAPU8.set(x,p);M._ssf_section(p,x.length);M._free(p)}
  const n=M._ssf_run(secs),log=new Float64Array(M.HEAPF64.buffer,M._rip_log(),n*4).slice(),blob=M.HEAPU8.slice(M._rip_blob(),M._rip_blob()+M._rip_blob_size())
  return sampleScore(RGVGM.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{rip:{kind:'ssf',log,blob,info:{song:d.tags.title||name}},events:true,pcm:true,name}))
 }
 // The length in the file is two turns and a fade. The emulator is slow: one turn and a part of the next are enough to find the loop.
 const long=Math.min(SATURN_MOST,RGVGM.fmt.psfSecs(d.tags)||180),half=(long-10)/2+40;let s=play(half<long?half:long),back=s&&saturnLoop(s);if(!back&&half<long){s=play(long);back=s&&saturnLoop(s)}
 if(!s)throw Error('sem notas do Saturn')
 if(back){s.loop=back.loop;s.end=back.end;s.notes=s.notes.filter(x=>x.t<s.end-.001);for(const x of s.notes){x.vol=x.vol.filter((q,i)=>!i||q[0]<s.end);x.rate=x.rate.filter((q,i)=>!i||q[0]<s.end)}}
 s.notes=saturnTwins(s.notes);s.module=true
 return scoreTrack(name,bytes,s,'SCSP',{saturn:true,tags:{title:d.tags.title||'',game:d.tags.game||'',author:d.tags.artist||''}})
}
const saturnJob=(name,bytes,files)=>inWorker({task:'saturn',args:[name,bytes,files]},()=>saturnTrack(name,bytes,files))

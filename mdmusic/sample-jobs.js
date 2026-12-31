// The heavy part of the songs of samples in workers, one for each processor core but one. Where workers do not start, the page does it, as before.
// MDMusic, GPL-3.0-or-later.
const SAMPLE_SCRIPTS=['rf','duration','fm2413','psg','master','master-samples','saturn','module-md','module-fm','stream-psg','harmony','master-midi','master-any','master-rom']
const sampleWorkers=[],sampleQueue=[];let sampleJob=0,sampleOff=typeof Worker==='undefined'
const sampleScripts=()=>[...SAMPLE_SCRIPTS.map(n=>[...document.scripts].find(s=>new RegExp('(^|/)'+n+'\\.js').test(s.getAttribute('src')||'')).src),...RG_SCRIPTS.map(f=>new URL(f,document.baseURI).href)]
function nextSample(){
 while(sampleQueue.length){
  let w=sampleWorkers.find(w=>!w.job)
  if(!w){
   if(sampleWorkers.length>=CONVERTERS)return
   w={worker:new Worker('sample-worker.js?v=5'),job:null};sampleWorkers.push(w)
   w.worker.onmessage=({data})=>{const j=w.job;w.job=null;if(data.error)j.reject(Object.assign(Error(data.error),{inside:true,where:data.stack}));else j.resolve(data.out);nextSample()}
   w.worker.onerror=e=>{const j=w.job;w.worker.terminate();sampleWorkers.splice(sampleWorkers.indexOf(w),1);sampleOff=true;j?.reject(Error(e.message||'worker'));for(const q of sampleQueue.splice(0))q.reject(Error('worker'))}
  }
  const j=w.job=sampleQueue.shift();w.worker.postMessage({id:++sampleJob,scripts:sampleScripts(),...j.message})
 }
}
// The answer of the worker, or what here() gives when it cannot answer. The errors of the song itself come in the same words.
async function inWorker(message,here){
 if(sampleOff)return here()
 try{return await new Promise((resolve,reject)=>{sampleQueue.push({message,resolve,reject});nextSample()})}
 catch(e){if(e.inside&&!/is not (defined|a function)/.test(e.message))throw e;console.info('Sem worker · '+e.message);return here()}
}
const moduleJob=(name,bytes)=>inWorker({task:'module',args:[name,bytes]},()=>moduleTrack(name,bytes))
// The versions for the Master System are kept with the song, for the next ROM of the same choices.
async function versionsJob(t,own,fm){
 const key=JSON.stringify([!!fm,smpLean,smsBoth,opllSnare,opllKit,smsMix,t.voices||0,!!own]);if(t.smsMade?.key===key)return t.smsMade.out
 const lean={name:t.name,raw:t.raw,voices:t.voices,hadSmp:!!t.smp,smp:t.smp&&{...t.smp,made:undefined}}
 const out=await inWorker({task:'versions',args:[lean,own,fm],settings:[smpLean,smsBoth,opllSnare,smsMix,opllKit]},()=>sampleVersions(t,own,fm))
 if(out?.smp)t.smp??=out.smp
 Object.defineProperty(t,'smsMade',{value:{key,out},writable:true,configurable:true,enumerable:false});return out
}

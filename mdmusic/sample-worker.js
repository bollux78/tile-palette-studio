// Songs of samples, away from the page and several at a time (sample-jobs.js). The same scripts of the page, in a worker. MDMusic, GPL-3.0-or-later.
let ready=false
self.onmessage=async({data:{id,scripts,task,args,settings}})=>{
 try{
  if(!ready){importScripts(...scripts);ready=true}
  let out
  if(task==='module')out=await moduleTrack(...args)
  else if(task==='saturn')out=await saturnTrack(...args)
  else{
   [smpLean,smsBoth,opllSnare,smsMix,opllKit]=settings;out=await sampleVersions(...args)
   for(const x of [out?.psg,out?.fm])if(x)delete x.wave // functions stay here
   if(out)out.smp=args[0].smp&&!args[0].hadSmp?args[0].smp:null
  }
  const smp=task!=='versions'?out.smp:out?.smp;if(smp)delete smp.made
  postMessage({id,out})
 }catch(e){postMessage({id,error:e.message,stack:String(e.stack)})}
}

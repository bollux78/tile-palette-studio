importScripts('sgdk.js?v=02')
self.onmessage=({data})=>{
 self.input=data
 function done(e){
  if(e||!self.output?.length)postMessage({error:'SGDK não conseguiu converter este VGM. '+(e?.message||'')})
  else postMessage({out:output},[output.buffer])
 }
 try{self.main([],done)}catch(e){done(e)}
}

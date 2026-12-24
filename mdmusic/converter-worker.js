importScripts('sgdk.js?v=05t2')
self.onmessage=({data:[id,input]})=>{
 self.input=input;self.output=null
 function done(e){
  if(e||!self.output?.length)postMessage([id,'SGDK não conseguiu converter este VGM. '+(e?.message||'')])
  else postMessage([id,null,self.output],[self.output.buffer])
 }
 try{self.main([],done)}catch(e){done(e)}
}

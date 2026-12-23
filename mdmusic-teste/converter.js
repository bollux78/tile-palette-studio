function convertVGM(bytes){
 if(bytes.length<64||bytes.length>33554432||new DataView(bytes.buffer,bytes.byteOffset,4).getUint32(0)!==0x56676d20)
  throw Error('VGM inválido ou maior que 32 MiB.')
 return new Promise((resolve,reject)=>{
  // Each track gets an isolated SGDK runtime and a separate memory lifetime.
  const worker=new Worker('converter-worker.js?v=02')
  const finish=(error,out)=>{clearTimeout(timer);worker.terminate();if(error)reject(Error(error));else resolve(out)}
  const timer=setTimeout(()=>finish('O conversor excedeu 120 segundos.'),120000)
  worker.onerror=event=>finish(event.message||'Erro ao carregar o conversor.')
  worker.onmessage=({data})=>finish(data.error,data.out)
  worker.postMessage(bytes)
 })
}

// The SGDK converter runs in one worker per processor core. They stay open: once warm they are about
// three times faster. A song that hangs costs its worker, and another one takes the place.
const CONVERTERS=Math.max(1,Math.min(6,(navigator.hardwareConcurrency||2)-1)),converters=[],conversions=[];let conversionId=0
function nextConversion(){
 while(conversions.length){
  let w=converters.find(w=>!w.job)
  if(!w){if(converters.length>=CONVERTERS)return;w=openConverter()}
  const job=w.job=conversions.shift();job.id=++conversionId
  w.timer=setTimeout(()=>{dropConverter(w);job.reject(Error('O conversor excedeu 120 segundos.'));nextConversion()},120000)
  w.worker.postMessage([job.id,job.bytes])
 }
}
function openConverter(){
 const w={worker:new Worker('converter-worker.js?v=05t2'),job:null,timer:0};converters.push(w)
 const end=()=>{clearTimeout(w.timer);const j=w.job;w.job=null;return j}
 w.worker.onmessage=({data:[id,error,out]})=>{if(w.job?.id!==id)return;const j=end();if(error)j.reject(Error(error));else j.resolve(out);nextConversion()}
 w.worker.onerror=e=>{const j=end();dropConverter(w);j?.reject(Error(e.message||'Erro ao carregar o conversor.'));nextConversion()}
 return w
}
function dropConverter(w){clearTimeout(w.timer);w.worker.terminate();converters.splice(converters.indexOf(w),1)}
function convertVGM(bytes){
 if(bytes.length<64||bytes.length>33554432||new DataView(bytes.buffer,bytes.byteOffset,4).getUint32(0)!==0x56676d20)
  throw Error('VGM inválido ou maior que 32 MiB.')
 return new Promise((resolve,reject)=>{conversions.push({bytes,resolve,reject});nextConversion()})
}

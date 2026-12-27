importScripts('cpu.js?v=01')
self.onmessage=async({data})=>{
 try{const r=await runCPU(data,p=>postMessage({progress:p}));postMessage({result:r},[r.list.buffer])}
 catch(e){postMessage({error:e.message})}
}

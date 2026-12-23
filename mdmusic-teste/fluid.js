// FluidR3 GM (see credits.txt). Mono PCM at 13983 Hz, 128 note offsets + end.
async function defaultFluid(tracks,allowed){
 const available=new Set([128,0,14,24,25,29,30,45,47,55,106,107,116]), banks=new Map(),need=new Set();
 for(const t of tracks)for(const [,c,g] of MDMidi06.events(t.bytes).notes){
  if(c===9)need.add(128);
  else if(allowed.has(g))need.add(g<=2?0:g);
 }
 for(const g of need)if(!available.has(g))throw Error('Programa '+g+' fora da Fluid compacta. Retire-o da lista PCM ou use uma SF2 personalizada.');
 await Promise.all([...need].map(async g=>{
  const res=new Response(await loadAsset('fluid/'+g+'.pcm'));
  if(!res.ok)throw Error('Falha ao carregar Fluid '+g+'. Tente novamente.');
  const bytes=new Uint8Array(await res.arrayBuffer()),v=new DataView(bytes.buffer);
  if(bytes.length<516||v.getUint32(0)!==516||v.getUint32(512)!==bytes.length)throw Error('Banco Fluid inválido.');
  banks.set(g,{bytes,v});
 }));
 const cache=new Map();
 const sample=(g,n)=>{
  const key=g*128+n;if(cache.has(key))return cache.get(key);
  const {bytes,v}=banks.get(g),start=v.getUint32(n*4),end=v.getUint32(n*4+4);
  if(end<=start||end>bytes.length)throw Error('Fluid sem amostra para programa '+g+', nota '+n+'.');
  const y=Float32Array.from(bytes.subarray(start,end),x=>x-128);cache.set(key,y);return y;
 };
 sample.hasSample=(g,n)=>{
  const bank=banks.get(g);return !!bank&&bank.v.getUint32(n*4+4)>bank.v.getUint32(n*4);
 };
 return sample;
}

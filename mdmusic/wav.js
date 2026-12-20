// Mono PCM for MegaPCM. Windowed sinc at the selected output clock.
function wavPCM(b,rate){
 const v=new DataView(b.buffer,b.byteOffset,b.length)
 let fmt,channels,sr,bits,step,offset,len
 for(let p=12;p+8<=b.length;){
  const tag=v.getUint32(p),n=v.getUint32(p+4,true);p+=8
  if(n>b.length-p)throw Error('WAV truncado')
  if(tag===0x666d7420&&n>=16){
   fmt=v.getUint16(p,true);channels=v.getUint16(p+2,true);sr=v.getUint32(p+4,true)
   step=v.getUint16(p+12,true);bits=v.getUint16(p+14,true)
   if(fmt===65534&&n>=40)fmt=v.getUint16(p+24,true)
  }
  if(tag===0x64617461){offset=p;len=n}
  p+=n+(n&1)
 }
 if(!len||!(channels>=1&&channels<=8)||!(sr>=4000&&sr<=192000)||step!==channels*bits/8||!((fmt===1&&[8,16,24,32].includes(bits))||(fmt===3&&bits===32)))throw Error('Use WAV PCM de 8/16/24/32 bits ou float32')
 // Preserve input bytes when already in the MegaPCM format at the selected rate.
 if(fmt===1&&channels===1&&bits===8&&sr===rate){
  const out=new Uint8Array(align(len,2)).fill(128)
  out.set(b.subarray(offset,offset+len))
  return out
 }
 const frames=Math.floor(len/step),n=Math.floor(frames*rate/sr)
 if(n<2||n>15*MiB)throw Error('Duração WAV fora do limite')
 const src=new Float32Array(frames)
 for(let i=0,p=offset;i<frames;i++){
  let s=0
  for(let j=0;j<channels;j++,p+=bits/8)s+=fmt===3?v.getFloat32(p,true):bits===8?(b[p]-128)/128:bits===16?v.getInt16(p,true)/32768:bits===24?((b[p]<<8)|(b[p+1]<<16)|(b[p+2]<<24))/2147483648:v.getInt32(p,true)/2147483648
  src[i]=Number.isFinite(s)?s/channels:0
 }
 return monoPCM(src,sr,rate)
}
async function compressedPCM(bytes,rate){
 const ctx=new OfflineAudioContext(1,1,44100)
 let data
 try{data=await ctx.decodeAudioData(bytes.slice().buffer)}
 catch{throw Error('Áudio inválido ou codec não suportado pelo navegador')}
 if(data.duration*rate>15*MiB)throw Error('Áudio maior que 15 MiB após conversão')
 const src=new Float32Array(data.length)
 for(let c=0;c<data.numberOfChannels;c++){
  const channel=data.getChannelData(c)
  for(let i=0;i<src.length;i++)src[i]+=channel[i]/data.numberOfChannels
 }
 return monoPCM(src,data.sampleRate,rate)
}
function monoPCM(src,sr,rate){
 const frames=src.length,n=Math.floor(frames*rate/sr)
 if(n<2||n>15*MiB)throw Error('Duração de áudio fora do limite')
 const dst=new Uint8Array(align(n,2)).fill(128)
 const cutoff=.94*Math.min(1,rate/sr),radius=Math.min(96,Math.ceil(9/cutoff)),phases=[]
 for(let j=0;j<256;j++){
  const k=new Float32Array(radius*2);let sum=0
  for(let z=0;z<k.length;z++){
   const x=Math.PI*(z-radius+1-j/256)
   sum+=k[z]=(x===0?cutoff:Math.sin(cutoff*x)/x)*(.5+.5*Math.cos(x/radius))
  }
  for(let z=0;z<k.length;z++)k[z]/=sum
  phases.push(k)
 }
 let peak=.0001
 const tmp=new Float32Array(n)
 for(let i=0;i<n;i++){
  const x=i*sr/rate,a=Math.floor(x),start=a-radius+1,k=phases[Math.floor((x-a)*256)]
  let s=0
  for(let j=Math.max(0,-start),end=Math.min(k.length,frames-start);j<end;j++)s+=src[start+j]*k[j]
  tmp[i]=s;peak=Math.max(peak,Math.abs(s))
 }
 // src/tmp are normalized floats, whereas the DAC uses 128 +/- 127.
 // Limit amplification to 4x unity and leave peak headroom.
 const gain=Math.min(4*128,120/peak)
 for(let i=0;i<n;i++)dst[i]=128+Math.round(gain*tmp[i])
 return dst
}

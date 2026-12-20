const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const fn=vm.runInNewContext('const MiB=1048576,align=(n,k)=>Math.ceil(n/k)*k;'+fs.readFileSync(__dirname+'/../wav.js','utf8')+';wavPCM');
const wav=(rate,bits,amp=0.8)=>{
 const count=rate, data=Buffer.alloc(44+count*bits/8);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
 data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*bits/8,28);data.writeUInt16LE(bits/8,32);data.writeUInt16LE(bits,34);data.write('data',36);data.writeUInt32LE(data.length-44,40);
 for(let i=0;i<count;i++){
  const s=Math.sin(2*Math.PI*440*i/rate)*amp;
  if(bits===8)data[44+i]=128+Math.round(s*127);
  else data.writeInt16LE(Math.round(s*32767),44+i*2);
 }
 return data;
};
for(const rate of [13000,14700,22050,32000]){
 const a=wav(32000,8),b=fn(a,rate);
 if(rate===32000)assert.deepEqual(Buffer.from(b),a.subarray(44));
 const out=fn(wav(44100,16),rate),levels=new Set(out).size;
 const peak=Math.max(...out);
 assert(levels>100 && peak>=245 && peak<=248);
 console.log('WAV',rate,'Hz',levels,'levels, peak',peak,'8-bit source peak',Math.max(...b));
 if(rate===14700)fs.writeFileSync('wav-test-14700.pcm',out);
}

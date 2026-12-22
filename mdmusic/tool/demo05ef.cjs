const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve('mdmusic');
global.fetch=async name=>new Response(fs.readFileSync(path.resolve(root,name.split('?')[0])));
for(const name of ['rom','planner06','fluid','duration','cover','folders','playlist512','ssf-midi','smooth','skin-code','skin-art','skin','builder'])vm.runInThisContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),{filename:name});
function vlq(n){let a=[n&127];while(n>>=7)a.unshift((n&127)|128);return a}
function smf(k){
 const notes=[0,4,7,9,7,4,2,5,7,11,9,7,4,2,0,7],events=[];
 const ev=(time,...data)=>events.push({time,data});
 ev(0,0xff,0x51,3,0x07,0xa1,0x20);
 ev(0,0xc0,[0,4,10,16,24,48,56,73,80,81][k%10]);ev(0,0xc1,33);ev(0,0xc2,89);
 for(let i=0;i<32;i++){let t=i*48,n=60+(k%4)+notes[(i+k)%16];ev(t,0x90,n,92);ev(t+38,0x80,n,0);
  if(i%4===0){let b=36+(k%4)+[0,5,7,3][(i>>2)%4];ev(t,0x91,b,95);ev(t+155,0x81,b,0);ev(t,0x92,b+24,55);ev(t+150,0x82,b+24,0);}
  ev(t,0x99,i%4===0?36:i%4===2?38:42,85);ev(t+16,0x89,i%4===0?36:i%4===2?38:42,0);
 }
 ev(32*48,0xff,0x2f,0);events.sort((a,b)=>a.time-b.time);
 let last=0,bytes=[];for(const e of events){bytes.push(...vlq(e.time-last),...e.data);last=e.time;}
 let h=Buffer.from('4d546864000000060000000100604d54726b00000000','hex');h.writeUInt32BE(bytes.length,18);return Uint8Array.from(Buffer.concat([h,Buffer.from(bytes)]));
}
function mod(){
 let b=Buffer.alloc(1084+1024+64+256),name='MDMUSIC ORIGINAL DEMO';
 b.write(name,0,'ascii');
 function sample(i,name,length,volume,loop){let p=20+30*i;b.write(name,p,'ascii');b.writeUInt16BE(length/2,p+22);b[p+25]=volume;b.writeUInt16BE(0,p+26);b.writeUInt16BE(loop?length/2:1,p+28);}
 sample(0,'SINE',64,32,true);sample(1,'PERCUSSION',256,48,false);b[950]=1;b[951]=0x7f;b.write('M.K.',1080,'ascii');
 const per=[428,339,285,254,285,339,381,320,285,226,254,285,339,381,428,285];
 function note(row,ch,period,s){let off=1084+row*16+ch*4;b[off]=(s&0xf0)|(period>>8);b[off+1]=period&255;b[off+2]=(s&15)<<4;}
 for(let r=0;r<64;r+=4){note(r,0,per[r/4],1);note(r,1,per[(r/4+4)%16]*2,1);note(r,2,428,2);if(r%8===4)note(r,3,320,2);}
 for(let i=0;i<64;i++)b[2108+i]=Math.round(Math.sin(2*Math.PI*i/64)*100)&255;
 let seed=9;for(let i=0;i<256;i++){seed=(seed*1664525+1013904223)>>>0;b[2172+i]=Math.round((((seed>>>24)-128)*.7)*Math.exp(-i/50))&255;}
 return Uint8Array.from(b);
}
function pcm(k){let a=new Uint8Array(14700*5);for(let i=0;i<a.length;i++){let t=i/14700,n=[60,64,67,69,67,64,62,55][Math.floor(t*2)%8]+k;a[i]=128+Math.round(40*Math.sin(t*2*Math.PI*440*2**((n-69)/12))*Math.exp(-(t*2%1)*2));}return a;}
(async()=>{
 const alb={name:'MDMUSIC DEMO'},names=['Neon Highway','Red Skyline','Night Drive','Circuit City','Solar Wind','Signal Runner','Ocean of Stars','Pixel Parade','Digital Horizon','Midnight Blue','Cartridge Dreams'];
 const rgba=new Uint8Array(40*40*4)
 for(let y=0;y<40;y++)for(let x=0;x<40;x++){
  const i=(y*40+x)*4,rad=Math.hypot(x-19.5,y-19.5),sky=y<24
  const grid=(x+y*2)%11<2
  const c=rad<14&&rad>10?[255,182,36]:rad<8?[255,72,36]:sky?[x*5,36+y*4,182+grid*73]:[36+grid*72,72+grid*36,109+grid*36]
  rgba.set([...c,255],i)
 }
 const artAlbum={name:'RED SKYLINE',cover:packCover(rgba)}
 const wavAlbum={name:'WAVEFORM'}
 const tracks=[{name:'01 - Original four-channel MOD demonstration.mod',kind:4,bytes:mod(),album:alb},...names.map((n,i)=>({name:n+'.mid',kind:1,bytes:smf(i),album:artAlbum})),...['Synth tone','Waveform'].map((n,i)=>({name:n+'.wav',kind:5,rate:14700,bytes:pcm(i),album:wavAlbum}))];
 const {rom}=await build(tracks,{engine:Number(process.env.ENGINE||4),limit:4,fm:0,allowed:new Set(),name:'MDMUSIC 05EI GRAPHICS DEMO',compactLarge:true});
 assert.equal(new DataView(rom.buffer).getUint16(0x11000),14);
 fs.writeFileSync(process.env.OUTPUT||'/mnt/data/MDMusic-05EI-demo.bin',rom);
 console.log('DEMO',rom.length,tracks.length,'tracks');
})().catch(e=>{console.error(e);process.exitCode=1});

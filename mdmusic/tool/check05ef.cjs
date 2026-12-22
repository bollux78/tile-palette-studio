const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve('mdmusic');
global.fetch=async name=>new Response(fs.readFileSync(path.resolve(root,name.split('?')[0])));
for(const name of ['rom','planner06','fluid','duration','cover','folders','playlist512','ssf-midi','smooth','skin-code','skin-art','skin','builder'])vm.runInThisContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),{filename:name});
(async()=>{
 const pixels=new Uint8Array(6400);
 for(let i=0;i<1600;i++){pixels[i*4]=i%256;pixels[i*4+1]=i>>3;pixels[i*4+2]=255;pixels[i*4+3]=255;}
 const cover=packCover(pixels);assert.equal(cover.length,832);
 const album={name:'EXAMPLE',cover},noCover={name:'NO COVER'};
 const bytes=new Uint8Array(14700).fill(128);
 const list=Array.from({length:512},(_,i)=>({name:'SOUND '+i+'.wav',bytes,kind:5,rate:14700,album:i<256?album:noCover,duration:{ms:1000,loop:true}}));
 const {rom}=await build(list,{engine:4,limit:8,fm:0,allowed:new Set()});
 const v=new DataView(rom.buffer);assert.equal(v.getUint16(0x11000),512);
 let ptr0,ptr512;
 for(let i=0;i<512;i++){
  const p=0x24000+64*i,rec=v.getUint32(p+52),ptr=v.getUint32(rec+80);
  assert(rec>=0x6e000&&rec<0x80000||rec>=0x1bc00&&rec<0x20000);
  assert(!String.fromCharCode(...rom.slice(rec+42,rec+79)).includes('*'));
  assert.equal(!!ptr,i<256);
  if(i===0)ptr0=ptr;else if(i<256)assert.equal(ptr,ptr0);
  if(i===511)ptr512=rec;
 }
 assert.deepEqual(rom.slice(ptr0,ptr0+832),cover);
 console.log('PASS 512-track SSF, cover deduplication, metadata in fixed bank, no loop symbols',rom.length,ptr512.toString(16));
 const a={name:'FOLDER'},f={name:'folder.jpg',webkitRelativePath:'FOLDER/folder.jpg'},g={name:'track.wav',webkitRelativePath:'FOLDER/track.wav'},h={name:'image.png',webkitRelativePath:'FOLDER/image.png'};
 const selected=selectedFiles([h,g,f]);assert.equal(selected.length,1);assert.equal(selected[0].album.coverFile,f);
 console.log('PASS deterministic folder cover priority');
})().catch(e=>{console.error(e);process.exitCode=1});

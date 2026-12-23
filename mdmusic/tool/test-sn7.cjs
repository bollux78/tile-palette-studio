// YM2413/SN76489 conversion checks. Run from the repository root.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert')
const root=path.resolve(__dirname,'..')
global.fetch=async n=>new Response(fs.readFileSync(path.resolve(root,n.split('?')[0])))
for(const n of ['rom','planner06','fluid','wav','rf','sn7-enhance','psg','fm2413','duration','cover','folders','playlist512','ssf-midi','smooth','skin-code','skin-art','skin','builder'])vm.runInThisContext(fs.readFileSync(path.join(root,n+'.js'),'utf8'),{filename:n})
function vgm(commands,fm){
 const d=[];let loop=0
 for(const c of commands)if(c==='loop')loop=64+d.length;else d.push(...c)
 d.push(0x66)
 const b=new Uint8Array(64+d.length),v=new DataView(b.buffer);b.set([86,103,109,32]);v.setUint32(4,b.length-4,true);v.setUint32(8,0x150,true)
 v.setUint32(12,3579545,true);v.setUint32(16,fm,true);v.setUint32(52,12,true);if(loop)v.setUint32(28,loop-28,true);b[40]=9;b[42]=16;b.set(d,64);return b
}
const wait=n=>Array.from({length:n},()=>[0x62])
// Raw register writes of an XGC, by frame.
function decode(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),start=260+256*v.getUint16(252,true),out=[];let p=start,f=[]
 for(;;){
  const end=p+b[p];let q=p+1,more=false
  while(q<end){
   const op=b[q++]>>1,x=op&15,h=op>>4
   if(op===0x7d)more=true;else if(op===0x7e||op===0x7f){out.push(f);return out}
   else if(h===1){for(let i=0;i<=(x&8?x&3:x&7);i++)f.push(['psg',b[q++]])}
   else if(h===2||h===3)for(let i=0;i<=x;i++){f.push([h===2?'p0':'p1',b[q],b[q+1]]);q+=2}
   else if(h===4)for(let i=0;i<=x;i++)f.push(['key',b[q++]])
   else if(h===5)f.push(['pcm',x&3,b[q++]])
   else q+=2*(x+1)
  }
  p=end;if(!more){out.push(f);f=[]}
 }
}
(async()=>{
 // A 440 Hz guitar note: same pitch on the YM2612, key on then carrier key off.
 const fm=vgm([[0x51,0x30,0x20],[0x51,0x10,290&255],[0x51,0x20,0x10|4<<1|1],...wait(30),[0x51,0x20,4<<1|1],...wait(10)],3579545)
 const x=await parseFile('note.vgm',fm);assert.equal(x.chip,'YM2413');assert.equal(x.kind,2);assert.equal(x.enhanced,null)
 const w=decode(x.bytes).flat(),hi=w.find(a=>a[1]===0xa4),lo=w.find(a=>a[1]===0xa0)
 const hz=((hi[2]&7)<<8|lo[2])*2**(hi[2]>>3)*(7670454/144)/2**21
 assert(Math.abs(1200*Math.log2(hz/440))<3,'pitch '+hz)
 assert(w.some(a=>a[0]==='key'&&a[1]===0x30)&&w.some(a=>a[0]==='key'&&a[1]===0x10))
 // Six voices + rhythm: FM3 special mode and PCM, nothing lost.
 const c=[[0x51,14,0x20]];for(let k=0;k<6;k++)c.push([0x51,0x30+k,(k+1)<<4],[0x51,0x10+k,180+k*20],[0x51,0x20+k,0x18])
 c.push([0x51,14,0x3f],...wait(60))
 const six=segaFM(vgm(c,3579545)),s=decode(six).flat();assert(segaFM.info.dual&&segaFM.info.lost===0&&segaFM.info.rhythm===5)
 assert(s.some(a=>a[0]==='p0'&&a[1]===0x27&&a[2]===0x40));assert.equal(s.filter(a=>a[0]==='pcm').length,4) // XGM mixes 4 samples; the hi-hat yields
 assert.throws(()=>segaFM(vgm([[0x51,0x20,0x10]],3579545|0x80000000)),/VRC7/)
 // Noise drums: dull short / dull long / bright hits -> kick, snare, hat.
 const hit=(mode,vols)=>[[0x50,0xe4|mode],...vols.flatMap(q=>[[0x50,0xf0|q],[0x62]])],drums=['loop']
 for(let i=0;i<8;i++)drums.push(...hit(2,[0,5,10,15,15,15,15,15]),...hit(0,[2,8,15,15,15,15,15,15]),...hit(1,[0,1,2,3,4,5,6,7,8,15,15,15,15,15,15,15]))
 const t=await parseFile('drums.vgm',vgm([[0x50,0x9f],[0x50,0xbf],[0x50,0xdf],...drums],0))
 assert.equal(t.chip,'SN76489');assert(t.enhanced);assert.deepEqual([segaPSG.info.kick,segaPSG.info.hat,segaPSG.info.snare],[8,8,8])
 // Hats keep the real PSG noise; kicks use FM3 and leave a single frame of noise.
 const w2=decode(t.enhanced);assert.equal(w2.flat().filter(a=>a[0]==='key'&&a[1]===0xf2).length,8)
 assert(w2.flat().some(a=>a[0]==='psg'&&a[1]===0xf2))
 assert.equal(durationXGC(t.enhanced).ms,durationXGC(t.bytes).ms)
 const lead=await parseFile('lead.vgm',vgm([[0x50,0x8e],[0x50,15],[0x50,0x90],...wait(30),[0x50,0x9f],...wait(20)],0)) // period 254 = 440 Hz
 const l=decode(lead.enhanced),on=l.findIndex(f=>f.some(a=>a[0]==='key'&&a[1]===0xf0)),echo=l.findIndex(f=>f.some(a=>a[0]==='key'&&a[1]===0xf4))
 assert.equal(echo-on,6);assert(l.flat().filter(a=>a[0]==='psg'&&(a[1]&0xf0)===0x90).every(a=>a[1]===0x9f),'tone 1 leaves the PSG')
 const h2=l.flat().find(a=>a[0]==='p0'&&a[1]===0xa4),l2=l.flat().find(a=>a[0]==='p0'&&a[1]===0xa0)
 assert(Math.abs(1200*Math.log2(((h2[2]&7)<<8|l2[2])*2**(h2[2]>>3)*(7670454/144)/2**21/440))<5)
 // Tone 3 alone has nothing to enhance.
 const tone=await parseFile('tone.vgm',vgm([[0x50,0xc0],[0x50,16],[0x50,0xd0],...wait(30)],0));assert.equal(tone.enhanced,null)
 // ROM metadata, both cartridge layouts.
 for(const limit of [4,8]){
  const {rom}=await build([t,x,tone],{limit,engine:4,fm:0,allowed:new Set(),sn7:'original'}),v=new DataView(rom.buffer),r=0x11010
  assert.equal(rom[0x11006],0)
  const same=(a,b)=>b.every((y,i)=>rom[a+i]===y)
  assert(same(v.getUint32(r),t.bytes)&&same(v.getUint32(r+8),t.enhanced));assert.equal(v.getUint32(r+60)&0xffffff,t.enhanced.length);assert.equal(rom[r+60],1)
  assert.equal(v.getUint32(r+64+8),0);assert.equal(v.getUint32(r+128+8),0)
  const m=v.getUint32(r+52),text=a=>String.fromCharCode(...rom.subarray(a,a+37))
  assert.match(text(m+4),/SN7 ORIGINAL/);assert.match(text(m+84+v.getUint16(m)),/SN7 ENHANCED/)
 }
 console.log('PASS: YM2413 pitch, keys, FM3 pair, rhythm; Dega-style enhanced voices, echo, drums; two-version ROM')
})().catch(e=>{console.error(e);process.exitCode=1})

// ROMs for the Master System: SN76489 and YM2413 songs, register by register, for the player in tool/sms.
// MDMusic, GPL-3.0-or-later. Nothing is translated here: the chips are the ones the songs were written for.
const SMS_TICK=735,SMS_BANK=16384 // one step of the player: a 60th of a second in VGM samples
// VGM -> {fm, psg, end, loop, frames: [[bytes of one token], ...] by step}. Null when the song has other chips.
const SMS_EXTRA={noise:0xc1,few:0xc2,tom:0xc3} // commands of the player for bytes of the SN76489 that button 2 treats apart
function smsSong(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>p+4<=b.length?v.getUint32(p,true):0,version=u(8)
 let p=version>=0x150&&u(52)?52+u(52):64
 const loopAt=u(28)?28+u(28):-1,LEN=c=>c<0x40?1:c<0x4f?2:c<0x62?2:c>=0xe0?4:c>=0xc0?3:c>=0xa0?2:c===0x90||c===0x91||c===0x95?4:c===0x92?5:c===0x93?10:c===0x94?1:0
 const frames=[],reg=new Int16Array(64).fill(-1),val=new Int16Array(8).fill(-1);let t=0,loop=-1,latch=0,sn=0,opll=0,end=false
 const step=()=>Math.floor((t+7)/SMS_TICK),at=()=>frames[step()]??={psg:[],fm:[],order:[]}
 // Writes of one step in their order; runs of the same chip become one token.
 const put=(kind,...x)=>{const f=at();const last=f.order.at(-1);if(last?.kind===kind&&last.bytes.length/(kind==='fm'?2:1)+x.length/(kind==='fm'?2:1)<=64)last.bytes.push(...x);else f.order.push({kind,bytes:[...x]})}
 while(p<b.length&&!end){
  if(p===loopAt){loop=step();reg.fill(-1);val.fill(-1)} // on the second pass the registers may differ: everything is written again
  const c=b[p++]
  if(c===0x66)end=true
  else if(c===0x61){t+=v.getUint16(p,true);p+=2}
  else if(c===0x62)t+=735;else if(c===0x63)t+=882
  else if(c>=0x70&&c<0x80)t+=c-0x6f
  else if(c>=0x80&&c<0x90)t+=c-0x80
  else if(c===0x67)p+=6+u(p+2)
  else if(c===0x4f)p++
  else if(c===0x50){
   const d=b[p++];sn++
   if(d&0x80)latch=d>>4&7
   const old=val[latch];let n
   if(latch&1||latch===6)n=d&15
   else n=d&0x80?(old<0?0:old&0x3f0)|d&15:(old<0?0:old&15)|(d&63)<<4
   if(latch===6){val[6]=n;put('psg',0xe0|n)} // each write restarts the noise
   else if(n!==old){val[latch]=n;const head=0x80|latch<<4|n&15;if(latch&1||old>=0&&old>>4===n>>4&&d&0x80)put('psg',head);else put('psg',head,n>>4)}
  }else if(c===0x51){
   const r=b[p]&63,d=b[p+1];p+=2;opll++
   if(r<0x39&&reg[r]!==d){reg[r]=d;put('fm',r,d)}
  }else p+=LEN(c)
 }
 if(!sn&&!opll)return null
 const last=Math.max(step(),frames.length,loop+1)
 return {fm:opll>0,psg:sn>8,end:last,loop,frames}
}
const smsTokens=s=>{ // {bytes, mark: loop starts here}
 const o=[];let wait=0,open=false
 const flush=()=>{while(wait>0){const n=Math.min(64,wait);o.push({bytes:[n-1]});wait-=n}}
 for(let f=0;f<s.end;f++){
  if(f===s.loop){flush();o.push({mark:true})}
  if(s.frames[f]){flush();for(const x of s.frames[f].order)o.push({bytes:x.kind in SMS_EXTRA?[SMS_EXTRA[x.kind],x.bytes.length,...x.bytes]:[(x.kind==='psg'?0x3f:0x7f)+x.bytes.length/(x.kind==='fm'?2:1),...x.bytes]})}
  wait++
 }
 flush();o.push({bytes:[255],stop:true});return o
}
// songs: [{name, psg: song or null, fm: song or null}]. intro: up to 24 lines of 32 characters, or null.
// limit: MiB. An error for a full ROM says in .at which song did not fit.
function buildMaster(core,songs,{name='MDMUSIC',intro=null,limit=4}={}){
 if(!songs.length||songs.length>300)throw Error('Selecione de 1 a 300 músicas para o Master System')
 const banks=[],pool=new Map(),ids=new Map();let lit=[],where=new Map(),cur=null
 const open=()=>{cur=[];banks.push(cur);lit=[];where=new Map()}
 const id=x=>{const k=String.fromCharCode(...x);if(!ids.has(k))ids.set(k,ids.size);return ids.get(k)}
 const here=()=>[banks.length+1,0x8000+cur.length]
 open()
 // Literals of this bank by content. A run played before is called again with four bytes.
 const literal=(x,i)=>{if(!where.has(i))where.set(i,[]);where.get(i).push(lit.length);lit.push({id:i,at:cur.length,n:x.length});cur.push(...x)}
 function write(tokens){
  const list=tokens.map(t=>t.mark||t.stop?t:{...t,id:id(t.bytes)});let start=null,loop=[0,0]
  const need=n=>{if(cur.length+n+1>SMS_BANK){if(start&&cur.length)cur.push(254);const mid=!!start;open();if(!mid)return}}
  for(let i=0;i<list.length;){
   const t=list[i]
   if(t.mark){need(140);loop=here();if(!start)start=loop;i++;lit.push({id:-1});continue}
   need(Math.max(4,t.bytes.length));if(!start)start=here()
   if(t.stop){cur.push(255);lit.push({id:-1});i++;continue}
   let best=0,bytes=4,from=0;const all=where.get(t.id)||[]
   for(let q=all.length-1,tries=0;q>=0&&tries<400;q--,tries++){
    let k=all[q],n=0,size=0
    while(k+n<lit.length&&i+n<list.length&&lit[k+n].id===list[i+n].id&&lit[k+n].id>=0&&size+lit[k+n].n<256){size+=lit[k+n].n;n++}
    if(size>bytes){bytes=size;best=n;from=lit[k].at}
   }
   if(best){const a=0x8000+from;cur.push(0xc0,bytes,a&255,a>>8);lit.push({id:-1});i+=best}
   else{literal(t.bytes,t.id);i++}
  }
  return {start,loop}
 }
 const plain=(s,n)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').replace(/[`{|]/g,c=>({'`':"'",'{':'(','|':'/'})[c]).slice(0,n).padEnd(n)
 const table=new Uint8Array(SMS_BANK),w=new DataView(table.buffer);w.setUint16(0,songs.length,true);table[2]=intro?1:0
 const text=(p,s,n)=>{const x=plain(s,n);for(let i=0;i<n;i++)table[p+i]=x.charCodeAt(i)}
 text(4,name,28)
 // Names longer than the 28 letters of an entry go by on the console: after the entries a word a song, 0 or where the whole name is.
 {const base=64+48*songs.length,end=intro?0x3a00:SMS_BANK;let at=base+2*songs.length
  if(at<=end){table[3]=1;songs.forEach((s,i)=>{const x=plain(s.name.trim(),120).trimEnd();if(x.length<=28||at+x.length+1>end)return;w.setUint16(base+2*i,0x4000+at,true);text(at,x,x.length);at+=x.length+1})}}
 songs.forEach((s,i)=>{
  const p=64+48*i;text(p,s.name,28)
  for(const [key,q,sec] of [['psg',32,28],['fm',38,30]]){
   const x=s[key];if(!x)continue
   let start,loop;const pass=x.end/60
   if(x.samples){ // samples on the SN76489 (master-samples.js): banks of their own
    const s=samplesPlace(x)(banks.length+2,pool);if(banks.length+s.banks.length>Math.min(250,limit*64-2))throw Object.assign(Error('ROM de Master System cheia'),{at:i})
    banks.push(...s.banks);({start,loop}=s);open()
   }else ({start,loop}=write(smsTokens(x)))
   if(banks.length>Math.min(250,limit*64-2))throw Object.assign(Error('ROM de Master System cheia'),{at:i})
   w.setUint16(p+sec,Math.min(5999,Math.round(pass)),true);table[p+q]=start[0];w.setUint16(p+q+1,start[1],true)
   if(x.loop>=0){table[p+q+3]=loop[0];w.setUint16(p+q+4,loop[1],true)}
   if(key==='fm'&&x.duo)table[p+47]=1 // the console begins with the YM2413 alone, and button 2 brings the SN76489 in
   if(key==='fm'){table[p+45]=x.down||0;table[p+46]=x.samples?x.drums:0} // attenuation of the YM2413 to begin with, 3 dB a step
   if(key==='fm')table[p+44]|=x.samples?67|(x.voices===3?16:0):x.both?131|(x.noise?4:0):x.psg?3:1 // bit 7: button 2 can turn the tones of the SN76489 off. Bit 6: samples
   else if(x.samples)table[p+44]|=32|(x.voices===3?8:0)
  }
 })
 if(intro)for(let i=0;i<24;i++)text(0x3a00+32*i,intro[i]||'',32)
 const used=(2+banks.length)*SMS_BANK;let size=65536;while(size<used)size*=2
 const rom=new Uint8Array(size).fill(255);rom.set(core.subarray(0,SMS_BANK),0);rom.set(table,SMS_BANK);banks.forEach((x,i)=>rom.set(x,(2+i)*SMS_BANK))
 // Header for the BIOS of the console: 32 KiB checked, export region.
 rom.set([84,77,82,32,83,69,71,65,32,32,0,0,0,0,0,0x4c],0x7ff0);let sum=0;for(let i=0;i<0x7ff0;i++)sum+=rom[i];rom[0x7ffa]=sum&255;rom[0x7ffb]=sum>>8&255
 return {rom,used:used-SMS_BANK+(banks.at(-1).length),songs:songs.length}
}
if(typeof module!=='undefined')module.exports={smsSong,buildMaster}

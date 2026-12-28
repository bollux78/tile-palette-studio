// Experimental RF5C164 + YM2612 + PSG to XGC. Replay bank writes before grouping notes.
function segaCD(b){
 if(b.length<112||b[0]!==86||b[1]!==103||b[2]!==109||b[3]!==32)return null
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true)
 let p=u(8)>=0x150&&u(52)?52+u(52):64
 if(u(8)<0x151||p<112||p>=b.length||!(u(108)&0x3fffffff))return null
 const bad=s=>{throw Error('Sega CD · '+s)},clock=u(108)&0x3fffffff
 if(u(108)&0x40000000)bad('RF duplo')
 let pool=null,dyn=false,fm6=0,dropped=0;let bankPage=0;const writes=[]
 const score={insts:new Map(),notes:[],rate:clock/384},waves=new Map();let version=0
 const ram=new Uint8Array(65536).fill(255),reg=Array.from({length:8},()=>new Uint8Array(7))
 const active=Array(8),notes=[],frames=[],groups=new Map(),loopAt=u(28)?28+u(28):-1
 let time=0,ch=0,mask=255,loaded=false,loop=-1,done=false,enable=true
 const frame=i=>frames[i]??={fm:[],pcm:new Map()}
 const tick=()=>Math.round(time/735)
 function stop(j){if(active[j]){active[j].end=time;scored(active[j])}active[j]=null}
 // The score as the chip has it, for the arrangers of the Master System and the MIDI files: all eight voices, each with its instrument.
 function scored(n){
  if(n.end<=n.time||score.insts.size>400)return
  let first=n.events[0];for(const e of n.events)if(!e[0])first=e
  const from=n.base,to=first[5]+256*first[6],id=[version,from,to].join();let key=waves.get(id)
  if(key===undefined){
   const cut=p=>{const o=[];while(p<65536&&ram[p]!==255){o.push((ram[p]&127)*(ram[p]&128?1:-1));p++}return Float32Array.from(o)}
   const wave=cut(from),loop=cut(to);let h=wave.length;for(let i=0;i<Math.min(400,wave.length);i++)h=h*31+wave[i]|0
   key=wave.length+'_'+h+'_'+loop.length;waves.set(id,key);if(!score.insts.has(key))score.insts.set(key,{wave,loop})
  }
  score.notes.push({j:n.j,t:n.time,z:n.end,i:key,ev:n.events.map(e=>[e[0],e[1]/255*((e[2]&15)+(e[2]>>4))/30,(e[3]+256*e[4])/2048])})
 }
 function start(j){
  const r=reg[j],base=r[6]*256,pitch=r[2]+256*r[3],repeat=r[4]+256*r[5]
  if(!enable)bad("RF desativado durante disparo")
  if(!loaded)bad('RAM de amostras ausente')
  const n={base,pitch,repeat,time,j,events:[[0,...r]]}
  notes.push(n);active[j]=n
 }
 while(p<b.length){
  if(p===loopAt)loop=tick()
  const op=b[p++]
  if(op===102){done=true;break}
  if(op===104){
   const rd=i=>u(i)&0xffffff
   const src=rd(p+2),dst=rd(p+5)+(rd(p+5)<4096&&b[p+9]<16?bankPage*4096:0),len=b[p+8]+256*b[p+9]+65536*b[p+10]
   if(!pool||src+len>pool.length||dst+len>65536)bad('transferência')
   writes.push({time,dst,data:pool.subarray(src,src+len)});ram.set(pool.subarray(src,src+len),dst);loaded=dyn=true;version++;p+=11;continue
  }
  if(op===103){
   const len=u(p+2)
   if(b[p+1]===2){pool=b.slice(p+6,p+6+len);p+=6+len;continue}
   if(b[p+1]!==193||len<2||p+6+len>b.length)bad('banco dinâmico ou incompatível')
   let addr=v.getUint16(p+6,true);if(addr<4096&&len<=4098)addr+=bankPage*4096
   if(addr+len-2>65536)bad('banco fora da RAM')
   writes.push({time,dst:addr,data:b.subarray(p+8,p+6+len)});if(notes.length)dyn=true;ram.set(b.subarray(p+8,p+6+len),addr);loaded=true;version++;p+=6+len;continue
  }
  if(op===97){time+=v.getUint16(p,true);p+=2}
  else if(op===98||op===99)time+=op===98?735:882
  else if(op>=112&&op<128)time+=op-111
  else if(op===177){
   const r=b[p++],d=b[p++]
   if(r===7){enable=!!(d&128);if(d&64)ch=d&7;else bankPage=d&15}
   else if(r===8){
    for(let j=0;j<8;j++)if((mask^d)&(1<<j)){
     if(d&(1<<j))stop(j);else start(j)
    }
    mask=d
   }else if(r<7){
    reg[ch][r]=d
    const n=active[ch]
    if(n&&r<6)n.events.push([time-n.time,...reg[ch]])
    if(n&&n.time===time&&(r===2||r===3))n.pitch=reg[ch][2]+256*reg[ch][3] // some drivers write the pitch right after the key
   }
  }else if(op===80)frame(tick()+3).fm.push([16,b[p++]])
  else if(op===82||op===83){
   const r=b[p++],d=b[p++]
   if(op===82&&r===42)bad('DAC do YM simultâneo')
   if(op===82&&r===43)continue
   if(op===82&&r===40){if((d&7)===6&&d>7)fm6++;frame(tick()+3).fm.push([64,d])}
   else frame(tick()+3).fm.push([op===82?32:48,r,d])
  }else if(op===194&&!notes.length){ram[bankPage*4096+(b[p]+256*b[p+1]&4095)]=b[p+2];loaded=true;version++;p+=3}
  else bad('comando 0x'+op.toString(16)+' sem suporte')
  if(time>44100*1200||notes.length>50000)bad('faixa muito longa')
 }
 if(!done||!time||(!notes.length&&!frames.length))bad('sem notas RF válidas')
 for(let j=0;j<8;j++)stop(j)
 if(dyn){
  // Replay wave RAM transfers while each voice is sounding, including ring refills.
  ram.fill(255)
  let wi=0
  const queue=[]
  function advance(n,t){
   const length=Math.min(n.wave.length,Math.ceil((t-n.time)*14000/44100))
   while(n.i<length){
    const elapsed=n.i*44100/14000
    while(n.k+1<n.events.length&&n.events[n.k+1][0]<=elapsed)n.k++
    const [,vol,pan,lo,hi,rl,rh]=n.events[n.k]
    if(ram[n.pos|0]===255)n.pos=rl+256*rh
    const x=ram[n.pos|0]
    if(x!==255){
     n.wave[n.i]=Math.round((x&127)*(x&128?1:-1)*vol/255*((pan&15)+(pan>>4))/30*.59)
     n.pos=(n.pos+(lo+256*hi)*clock/(384*2048*14000))%65536
    }
    n.i++
   }
  }
  function flush(t){
   for(let j=queue.length-1;j>=0;j--){
    const n=queue[j];advance(n,t)
    if(n.end<=t)queue.splice(j,1)
   }
  }
  let budget=0
  for(const n of notes){
   while(wi<writes.length&&writes[wi].time<=n.time){
    const w=writes[wi++];flush(w.time);ram.set(w.data,w.dst)
   }
   flush(n.time)
   const len=Math.ceil((n.end-n.time)*14000/44100)
   if((budget+=len)>64000000)bad('limite de amostras')
   Object.assign(n,{pos:n.base,k:0,i:0,wave:new Int8Array(len)})
   queue.push(n)
  }
  for(;wi<writes.length;wi++){const w=writes[wi];flush(w.time);ram.set(w.data,w.dst)}
  flush(time)
  for(const n of notes){
   let peak=0,tail=0,sig=0
   for(let i=0;i<n.wave.length;i++){const x=Math.abs(n.wave[i]);if(x)tail=i+1;peak=Math.max(peak,x)}
   n.wave=n.wave.subarray(0,tail);n.peak=peak
   n.end=Math.min(n.end,n.time+tail*44100/14000)
   for(let i=0;i<Math.min(96,tail);i++)sig=(sig*31+Math.round(n.wave[i]*20/peak))|0
   n.sig=sig
  }
  // Prefer overlapping attacks. Merge the shortest voices first, keeping
  // longer lead and bass notes available on independent XGM channels.
  const onsets=new Map(),live=[]
  for(const n of notes){
   if(!n.peak)continue
   const t=tickAt(n.time)
   if(!onsets.has(t))onsets.set(t,[])
   onsets.get(t).push(n)
  }
  const result=[]
  let mixed=0
  for(const [t,arr] of onsets){
   for(let i=live.length-1;i>=0;i--)if(tickAt(live[i].end)<=t)live.splice(i,1)
   while(arr.length+live.length>4){
    arr.sort((a,b)=>a.wave.length-b.wave.length)
    const x=arr.shift()
    const y=arr.length?arr[0]:live.reduce((a,b)=>a.end<b.end?a:b)
    const start=Math.max(0,Math.round((x.time-y.time)*14000/44100))
    const wave=new Int8Array(Math.max(y.wave.length,start+x.wave.length))
    wave.set(y.wave)
    for(let i=0;i<x.wave.length;i++)wave[start+i]=Math.max(-126,Math.min(126,wave[start+i]+x.wave[i]))
    y.wave=wave;y.end=y.time+wave.length*44100/14000
    y.combo=(y.combo||'')+'_'+x.j+'_'+x.pitch+'_'+Math.round(start/250)
    y.peak=Math.max(x.peak,y.peak);mixed++
   }
   live.push(...arr);result.push(...arr)
  }
  notes.length=0
  for(const n of result)notes.push(n)
  console.info('Combined voices',mixed)
 }
 const lanes=[0,0,0,0],used=new Set()
 for(const n of notes){
  n.a=tickAt(n.time);n.z=tickAt(n.end)
  if(n.z<=n.a)continue
  let c=lanes[n.j]<=n.a?n.j:lanes.findIndex(x=>x<=n.a)
  if(c<0){dropped++;continue}
  lanes[c]=n.z;n.c=c;used.add(c)
  const key=(dyn?(n.combo||'')+':'+n.j:n.sig)+':'+n.base+':'+n.repeat+':'+n.pitch
  if(!groups.has(key))groups.set(key,{...n,count:0})
  const g=groups.get(key);g.count++
  if(n.end-n.time>g.end-g.time)Object.assign(g,n)
  n.group=g
 }
 function tickAt(t){return Math.round(t/735)}
 const choices=[...groups.values()].sort((a,b)=>b.count-a.count),bank=[]
 for(const g of choices)if(!bank.some(x=>x.base===g.base))bank.push(g)
 if(bank.length>63)bad('mais de 63 instrumentos')
 for(const g of choices)if(bank.length<63&&!bank.includes(g))bank.push(g)
 let approx=0
 for(const n of notes)if(n.group){
  let idx=bank.indexOf(n.group)
  if(idx<0){
   approx++;let cost=Infinity
   bank.forEach((g,i)=>{const d=Math.abs(Math.log((1+g.pitch)/(1+n.pitch)))+(g.combo===n.combo?0:.08);if(g.base===n.base&&d<cost){idx=i;cost=d}})
  }
  frame(n.a).pcm.set(n.c,idx+1);frame(n.z).pcm.set(n.c,0)
 }
 const samples=[],head=new Uint8Array(256),h=new DataView(head.buffer)
 let size=0
 for(let i=0;i<63;i++){
  const g=bank[i]
  if(!g){h.setUint16(i*4,65535,true);head[i*4+2]=1;continue}
  const mem=ram,rate=14000,len=g.wave?g.wave.length:Math.ceil((g.end-g.time)*rate/44100)
  if(len>rate*30)bad('nota sustentada acima de 30 s')
  const pcm=new Int8Array(Math.ceil(len/256)*256)
  let pos=g.base,k=0,tail=0
  for(let s=0;!g.wave&&s<len;s++){
   while(k+1<g.events.length&&g.events[k+1][0]<=s*44100/rate)k++
   const [,vol,pan,lo,hi,rl,rh]=g.events[k]
   if(mem[pos|0]===255){pos=rl+256*rh;if(mem[pos]===255)break}
   const x=mem[pos|0],amp=(x&127)*(x&128?1:-1)
   pcm[s]=Math.round(amp*vol/255*((pan&15)+(pan>>4))/30*.59*Math.min(1,(len-s)/24))
   if(pcm[s])tail=s+1
   pos=(pos+(lo+256*hi)*clock/(384*2048*rate))%65536
  }
  if(g.wave){pcm.set(g.wave);tail=g.wave.length;for(let j=1;j<=Math.min(24,tail);j++)pcm[tail-j]*=j/24}
  const data=pcm.slice(0,Math.max(256,Math.ceil(tail/256)*256))
  h.setUint16(i*4,size/256,true);h.setUint16(i*4+2,data.length/256,true)
  samples.push(data);size+=data.length
 }
 h.setUint16(252,size/256,true);head[254]=1
 const stream=[],end=Math.max(tick()+3,frames.length-1)
 let target=-1
 for(let j=0;j<=end;j++){
  if(j===loop+3&&loop>=0)target=stream.length
  const f=frame(j),ops=[]
  if(j===3&&notes.length)ops.push([192,96,128])
  for(let k=0;k<f.fm.length;){
   const [type,...args]=f.fm[k++];let count=1
   while(k<f.fm.length&&f.fm[k][0]===type&&count<(type===16?8:16)){args.push(...f.fm[k++].slice(1));count++}
   ops.push([(type+count-1)*2,...args])
  }
  for(const [c,id] of f.pcm)ops.push([160+c*2,id])
  if(j===end)ops.push(target<0?[254]:[252,target&255,target>>8&255,target>>16&255])
  let packet=[]
  for(const op of ops){
   if(packet.length+op.length>250){stream.push(packet.length+2,...packet,250);packet=[]}
   packet.push(...op)
  }
  stream.push(packet.length+1,...packet)
 }
 if(size+260+stream.length>0x1fff00)bad('XGC acima do limite')
 const out=new Uint8Array(260+size+stream.length);out.set(head);let off=256
 for(const pcm of samples){out.set(pcm,off);off+=pcm.length}
 new DataView(out.buffer).setUint32(off,stream.length,true);out.set(stream,off+4)
 console.info('FM6',fm6,'overflow',dropped,'RF5C164',notes.length,groups.size,bank.length,approx,size,stream.length,used.size)
 if(score.notes.length)out.score=score
 return out
}

// Songs that stream their sound to the RF5C164 have no notes to translate: the eight voices are played here, sample by sample.
// Returns mono floats at the given rate, 1 = 16-bit full scale, or null when the song does not use the chip.
async function segaCDSound(b,rate){
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=p=>v.getUint32(p,true)
 let p=u(8)>=0x150&&u(52)?52+u(52):64;if(u(8)<0x151||p<112||!(u(108)&0x3fffffff))return null
 const fs=(u(108)&0x3fffffff)/384,total=u(24)/44100,out=new Float32Array(Math.ceil(total*fs)+1),ram=new Uint8Array(65536).fill(255),V=Array.from({length:8},()=>({r:new Uint8Array(7),pos:0,on:false}))
 let pool=null,time=0,n=0,ch=0,bank=0,enable=true,used=false,pause=0
 const run=()=>{const to=Math.min(out.length,Math.floor(time*fs/44100));if(enable)for(const c of V)if(c.on){
   const r=c.r,step=(r[2]+256*r[3])/2048,gain=r[0]*((r[1]&15)+(r[1]>>4))/2/32/32768;let pos=c.pos
   for(let i=n;i<to;i++){let x=ram[pos|0];if(x===255){pos=r[4]+256*r[5];x=ram[pos];if(x===255)break}out[i]+=(x&128?x&127:-x)*gain;pos+=step;if(pos>=65536)pos-=65536}
   c.pos=pos}
  n=Math.max(n,to)}
 while(p<b.length){
  const op=b[p++]
  if(op===102)break
  if(op===97){time+=v.getUint16(p,true);p+=2}
  else if(op===98)time+=735
  else if(op===99)time+=882
  else if(op>=112&&op<128)time+=op-111
  else if(op>=128&&op<144)time+=op-128
  else if(op===103){const len=u(p+2)&0x7fffffff,d=b.subarray(p+6,p+6+len);if(b[p+1]===2){const q=new Uint8Array((pool?.length||0)+len);if(pool)q.set(pool);q.set(d,q.length-len);pool=q}
   else if(b[p+1]===193){run();let a=d[0]+256*d[1];if(a<4096&&len<=4098)a+=bank*4096;ram.set(d.subarray(2,2+65536-a),a);used=true}
   p+=6+len}
  else if(op===104){const rd=i=>u(i)&0xffffff,len=rd(p+8);let a=rd(p+5);if(a<4096&&len<4096)a+=bank*4096;if(b[p+1]===2&&pool){run();ram.set(pool.subarray(rd(p+2),rd(p+2)+Math.min(len,65536-a)),a);used=true}p+=11}
  else if(op===194){run();ram[bank*4096+(b[p]+256*b[p+1]&4095)]=b[p+2];used=true;p+=3}
  else if(op===177){
   run();const r=b[p++],d=b[p++]
   if(r===7){enable=!!(d&128);if(d&64)ch=d&7;else bank=d&15}
   else if(r===8)V.forEach((c,j)=>{const on=!(d>>j&1);if(on&&!c.on)c.pos=c.r[6]*256;c.on=on})
   else if(r<7)V[ch].r[r]=d
  }else p+=op===0x4f||op===0x50||op>=0x30&&op<0x40?1:op>=0x40&&op<0x60||op>=0xa0&&op<0xc0?2:op>=0xc0&&op<0xe0?3:op>=0xe0?4:op>=0x90&&op<=0x95?[4,4,5,10,1,4][op-0x90]:0
  if(++pause%200000===0)await new Promise(r=>setTimeout(r,0))
 }
 run();if(!used)return null
 const x=new Float32Array(Math.ceil(total*rate));for(let i=0;i<x.length;i++){const q=i*fs/rate,k=q|0;x[i]=(out[k]||0)*(1-q+k)+(out[k+1]||0)*(q-k)}
 return x
}

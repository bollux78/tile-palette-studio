const MiB=1048576,align=(n,k)=>Math.ceil(n/k)*k,enc=new TextEncoder()
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').toUpperCase()
// The format shown in the playlist comes from the original filename.
const sourceFormat=t=>(t.name.match(/\.(mid|midi|smf|rmi|vgm|vgz|xgc|xg2|mod|xm|s3m|it|mptm|umx|ssf|minissf|mp3|ogg|wav)$/i)?.[1].toUpperCase().replace('MINISSF','SSF')||['','MID','XGC','XG2','MOD','WAV'][t.kind]||'MOD')
const assets=new Map()
async function loadAsset(name){
 const fluid=name.startsWith('fluid/')
 const path=fluid?'../mdmidi/'+name:name.replace('.bin','.gz')+(name==='sms.gz'?'?v=11':name==='module.bin'?'?v=8':'?v=05e')
 if(!assets.has(path)){
  assets.set(path,(async()=>{
   // The network can fail for a moment. A song must not lose its drums or its FM version for that, and without a word (29/12): it is
   // asked for again, and if it never comes the song is refused instead of made from less.
   let b;for(let k=0;;k++)try{const r=await fetch(path);if(!r.ok)throw Error(r.status);b=new Uint8Array(await r.arrayBuffer());break}
   catch(e){if(k>4)throw Object.assign(Error('Não consegui baixar '+name+'. Confira a internet e adicione a música de novo.'),{final:true});await new Promise(r=>setTimeout(r,400*2**k))}
   if(!fluid&&b[0]===31&&b[1]===139)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
   return b
  })())
 }
 try{return (await assets.get(path)).slice()}catch(e){assets.delete(path);throw e}
}
// Local MIDI stub components; the MDMusic core and playlist integration
// remain the published versions. Validate the layout and all patch sites.
async function validateCustomStub(bytes){
 const b=bytes
 const signature=String.fromCharCode(...b.subarray(0x10000,0x10004))
 const engine=signature==='MDMS'&&b.length===0x60000?4:signature==='MDHQ'&&b.length===0x40000?6:0
 if(!engine)throw Error('Stub incompatível: use MIDI 04G (384 KiB) ou 06E (256 KiB), sem músicas.')
 const count=b[0x10004]
 if(count<1||count>18||b[0x10005]!==1)throw Error('Configuração de bancos do stub incompatível.')
 for(let i=0;i<count;i++)if(String.fromCharCode(...b.subarray(0x20000+i*4128,0x20004+i*4128))!=='MDF1')throw Error('Banco FM '+(i+1)+' inválido.')
 if(engine===4&&String.fromCharCode(...b.subarray(0x40001,0x40005))!=='MDP1')throw Error('Banco PCM 04G inválido.')
 const reference=await loadAsset('midi'+engine+'.bin')
 const ranges=engine===4?[[0x200,24],[0xcfe,40],[0x16be,6],[0x1222,6],[0xc20,4],[0xc2e,4],[0xc3a,4]]:[[0x200,24],[0xa44,40],[0x1584,6],[0xf10,6],[0x582,4],[0xda4,4],[0x590,4],[0x46c,4],[0x14de,4],[0x97a,4],[0x962,4],[0x96e,4]]
 if(ranges.some(([p,n])=>!b.subarray(p,p+n).every((x,i)=>x===reference[p+i])))throw Error('Código do stub incompatível com a integração MDMusic.')
 return engine
}
function customFMNames(b){
 return Array.from({length:b[0x10004]},(_,i)=>String.fromCharCode(...b.subarray(0x20004+i*4128,0x20018+i*4128)).split('\0')[0].replace(/[^ -~]/g,'').trim()||'Banco '+(i+1))
}
async function midiStub(options){
 if(options.customStub){
  if(await validateCustomStub(options.customStub)!==options.engine)throw Error('Engine MIDI diferente da do stub selecionado.')
  return options.customStub.slice()
 }
 return loadAsset('midi'+options.engine+'.bin')
}
function finishPCM(name,bytes,rate,hq,chip=''){
 const lights=visTrack(visAudio(bytes,rate))
 if(!hq){const t={name,bytes,kind:5,rate,chip,alts:[],lights};t.duration=trackDuration(t);return t}
 if(rate>20600&&rate!==25800)throw Error('Taxa DPCM-HQ inválida')
 bytes=encodeHQ(bytes,rate)
 const mode=rate===25800?0x0cff:0x0a00|Math.min(255,Math.round(rate*256/20700))
 return {name,bytes,lights,kind:5,rate,hq:true,chip,driverRate:(mode<<16)+(rate>>1)}
}
// A MIDI file that follows the standard stays as it is. The others are rebuilt from what is in them: files inside a RIFF
// container (RMID), bytes before the header or after the last track, wrong track counts, unknown chunks, cut files.
function midiRepair(b){
 try{MDMidi.midiInfo(b);return b}catch{}
 const v=new DataView(b.buffer,b.byteOffset,b.length),find=(x,p,end=b.length)=>{for(;p+8<=end;p++)if(v.getUint32(p)===x)return p;return -1}
 const h=find(0x4d546864,0,Math.min(b.length,65536));if(h<0||h+14>b.length)return b
 const tracks=[],size=v.getUint32(h+4);let format=v.getUint16(h+8),p=h+8+(size>=6&&size<256?size:6)
 // Where the last whole event ends, for a track that was cut.
 const whole=(q,end)=>{
  let last=q,status=0;const vl=()=>{let n=0;for(let i=0;i<4;i++){const x=b[q++];n=n*128+(x&127);if(!(x&128))break}return n}
  while(q<end){vl();const a=b[q];if(a===255){const type=b[q+1];q+=2;const n=vl();q+=n;if(q>end)break;if(type===47)return {last,done:true}}
   else if(a===240||a===247){q++;const n=vl();q+=n;status=0}
   else{if(a&128){status=a;q++}if(!(status&128))break;q+=(status&224)===192?1:2}
   if(q>end)break;last=q}
  return {last,done:false}
 }
 while((p=find(0x4d54726b,p))>=0&&tracks.length<32){
  const n=v.getUint32(p+4),end=p+8+n
  if(end<=b.length){tracks.push(b.subarray(p+8,end));p=end;continue}
  const next=find(0x4d54726b,p+8),{last}=whole(p+8,next<0?b.length:next),t=new Uint8Array(last-p-8+4);t.set(b.subarray(p+8,last));t.set([0,255,47,0],last-p-8);tracks.push(t);p=next<0?b.length:next
 }
 if(!tracks.length)return b
 if(tracks.length>1&&!format)format=1
 const o=new Uint8Array(14+tracks.reduce((n,t)=>n+8+t.length,0)),w=new DataView(o.buffer);let q=14
 o.set([77,84,104,100,0,0,0,6]);w.setUint16(8,format);w.setUint16(10,tracks.length);w.setUint16(12,v.getUint16(h+12)||480)
 for(const t of tracks){w.setUint32(q,0x4d54726b);w.setUint32(q+4,t.length);o.set(t,q+8);q+=8+t.length}
 return o
}
async function parseFile(name,bytes,rate=14700,hq=false){
 let few=false,ext=name.split('.').pop().toLowerCase(),kind=0,recorded=false,vgmDuration=null,alts=[],chip='',tags=null
 // Some archives store gzip-compressed VGM with the .vgm extension.
 if((ext==='vgm'||ext==='vgz')&&bytes[0]===31&&bytes[1]===139){
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[]
  let n=0
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>32*MiB){await reader.cancel();throw Error('VGZ expandido acima de 32 MiB')}parts.push(value)}
  bytes=new Uint8Array(await new Blob(parts).arrayBuffer());ext='vgm'
 }
 let master=null,cdScore=null,rawVGM=null,rawSamples=false // the file as it came, for the samples of the Master System
 if(ext==='vgm'||ext==='vgz'){
  if(bytes.length<64||bytes.length>32*MiB||bytes[0]!==86||bytes[1]!==103||bytes[2]!==109||bytes[3]!==32)throw Error('Cabeçalho VGM inválido ou VGM acima de 32 MiB')
  tags=vgmTags(bytes)
  // Our own VGM with drums: the mixed DAC data has no samples to find. The XG2 of the same song has them.
  if(tags?.by==='MDMusic Studio'&&bytes[64]===0x67)throw Error('VGM feito aqui, com o PCM já misturado: use o XG2 ou o XGC da mesma música')
  bytes=vgmLevels(vgmHonest(bytes))
  const plain=bytes,msx=vgmMSX(bytes);if(msx)bytes=msx
  master=masterVGM(bytes) // the Master System plays this one as it is
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),n=v.getUint32(24,true)
  const start=v.getUint32(8,true)>=0x150&&v.getUint32(52,true)?52+v.getUint32(52,true):64
  if(start<64||start>=bytes.length)throw Error('Offset de dados VGM inválido')
  if(n)vgmDuration={ms:Math.round(n*1000/44100),loop:!!v.getUint32(28,true)}
  let cd=null,yam=null,track=null
  const vgmSource=bytes;rawVGM=bytes
  // Samples and wavetables in the volumes of the SN76489 (stream-psg.js): notes of samples, not a recording.
  const stream=streamScore(bytes);if(stream)return scoreTrack(name,bytes,stream,stream.raw?'YM2612 + SN76489 + SAMPLES':'SN76489 + SAMPLES',{tags})
  try{
  cd=segaCD(bytes);cdScore=cd?.score||null
  if(!cd&&ymChips(bytes)){
   // Sample chips without a translation become one recorded part beside the FM.
   const rest=await recordVGM(bytes,44100,1);let power=0;for(let i=0;i<rest.length;i+=7)power+=rest[i]*rest[i]
   const extra=Math.sqrt(power*7/Math.max(1,rest.length))>.0015
   yam=ymTranslate(bytes,await fluidKit(),{track:extra})
   if(extra)track=sampleTrack(await recordVGM(bytes,44100,2),44100,(yam.op===.5?2:4)*(yam.cut?.6:1),yam.total,yam.loop)
  }
  const dual=cd||yam?null:segaPSG2(bytes),fm=cd||yam||dual?null:segaFM(bytes),psg=cd||yam||dual||fm?null:segaPSG(bytes)
  const whole=bytes,source=vgmScan(bytes)[0xb2]?vgmWithout(bytes,0xb2):bytes
  if(yam){
   if(vgmSamples(vgmSource))rawSamples=true
   // Other Yamaha chips: from here on it is a Mega Drive song, with samples when it had them.
   chip=yam.chip;ext='xg2'
   const extra=hits=>({hits,kit:yam.kit,info:{notes:yam.notes.length?yam.notes:[{time:0}]},moved:0,kept:0,track})
   const make=async(vgm,hits)=>{
    try{const x=await convertVGM(vgm);return [track||hits.length?xg2AddDrums(x,extra(hits)):x,'xg2']}
    catch(e){if(track)throw e;console.info('XGC direto · '+name+' · '+e.message);return [mdXGC(vgm,hits.length?drumBank(hits.map(h=>({...h,t:3+Math.round(h.time/735),stop:h.stop&&3+Math.round(h.stop/735)})),yam.kit):undefined),'xgc']}
   };
   [bytes,ext]=await make(yam.vgm,yam.hits)
   // Chips with few voices: a version that uses all of the FM and the PSG.
   if(!track)try{const x=fewEnhanced(source,yam.kit,songGroove);if(x){alts=[ext==='xg2'?await xgcToXG2(x):x];few=true}}catch(e){if(e.final)throw e;console.info('ENHANCED indisponível · '+name+' · '+e.message)}
   const plan=few||track||yam.hits.length?null:fmdPlan(yam.vgm,yam.kit)
   if(plan)try{const [x,e]=await make(plan.vgm,plan.hits);if(e===ext)alts=[x]}catch(e){if(e.final)throw e;console.info('FM ENHANCED indisponível · '+name+' · '+e.message)}
   // No drums at all in the song: the enhanced version adds some that follow its beat.
   if(!track&&!yam.hits.length&&!plan&&!alts.length)try{
    const beat=songGroove(yam.vgm);if(beat){const low=ymTranslate(source,yam.kit,{drums:true}),[x,e]=await make(low.vgm,beat);if(e===ext)alts=[x]}
   }catch(e){if(e.final)throw e;console.info('Bateria nova indisponível · '+name+' · '+e.message)}
  }else if(cd||dual||fm||psg){
   chip=fm?msx?'YM2413 + AY-3-8910':'YM2413':dual?'SN76489 x2':psg?'SN76489':'';ext='xgc'
   if(fm){const d=msx&&msxDrums(plain);alts=[segaFM(d?vgmMSX(plain,d):source,await fluidKit(),d?.hits)]}
   if(dual)alts=[segaPSG2(source,1),segaPSG2(source,2,await fluidKit())]
   if(psg)alts=[segaPSG(source,true),segaPSG(source,true,await fluidKit())]
   bytes=cd||dual||fm||psg
  }else{
   const used=vgmScan(source);if(used[0x52]+used[0x53]<4&&used[0x50]<4)throw Error('chips sem tradução')
   chip='YM2612';const plan=fmdPlan(source,await fluidKit());let direct=false
   try{bytes=await convertDAC(source,fmdNotes(source)?.notes);ext='xg2'}catch(e){
    console.info('XGM2 recusou · '+name+' · '+e.message)
    if(!fmdNotes(source)||fmdNotes(source).dac)throw e
    bytes=mdXGC(source);ext='xgc';direct=true
   }
   if(plan)try{
    alts=[direct?mdXGC(plan.vgm,drumBank(plan.hits.map(h=>({...h,t:3+Math.round(h.time/735),stop:h.stop&&3+Math.round(h.stop/735)})),plan.kit)):xg2AddDrums(await convertDAC(plan.vgm,plan.info.notes),plan)]
   }catch(e){if(e.final)throw e;console.info('FM ENHANCED indisponível · '+name+' · '+e.message)}
   // 32X: the PWM takes the DAC when the YM2612 does not use it.
   if(vgmScan(whole)[0xb2]>200&&!direct&&!fmdNotes(source)?.dac)try{
    const t=sampleTrack(await recordVGM(whole,44100,1),44100,2,n,v.getUint32(28,true)?n-v.getUint32(32,true):-1)
    bytes=xg2AddDrums(bytes,{hits:[],kit:{},info:{notes:fmdNotes(source)?.notes||[{time:0}]},moved:0,kept:0,track:t});alts=[];chip='YM2612 + PWM'
   }catch(e){throw Error('PWM: '+e.message)}
  }
  }catch(e){
   if(e.final)throw e
   // Everything else is recorded from the emulator, one pass and a fade, like a WAV.
   console.info('Gravando · '+name+' · '+e.message)
   const loops=v.getUint32(28,true)>0,cdSound=await segaCDSound(vgmSource,44100),x=await recordVGM(vgmSource,44100,0,loops&&!cdSound?5:0);let top=0
   if(cdSound)for(let i=0;i<x.length;i++)x[i]+=cdSound[i]||0 // the emulator has no RF5C164
   for(const y of x)top=Math.max(top,Math.abs(y))
   if(top<.001)throw Error('música sem som no emulador')
   for(let i=0;i<x.length;i++)x[i]*=.92/top
   if(loops&&!cdSound)for(let i=0,n=Math.min(x.length,5*44100);i<n;i++)x[x.length-1-i]*=i/n
   const pcm=monoPCM(x,44100,rate),names=vgmNames(vgmSource);vgmDuration=null
   return {...finishPCM(name,pcm,rate,hq,(names||'VGM')+' GRAVADO'),tags,master,raw:vgmSource}
  }
  alts=alts.filter(Boolean)
  // Master System and other direct songs also move to the XGM2 driver, for the FM volume of the
  // console. All versions of a song share one driver.
  if(ext==='xgc'&&!(cd&&(bytes[252]||bytes[253])))try{const x=await Promise.all([bytes,...alts].map(xgcToXG2));bytes=x.shift();alts=x;ext='xg2'}
  catch(e){console.info('XGC mantido, sem volume de FM · '+name+' · '+e.message)}
  recorded=!!track||/PWM/.test(chip)
 }
 if(['mid','midi','smf','rmi'].includes(ext))bytes=midiRepair(bytes)
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),le=i=>v.getUint16(i,true)
 if(['mid','midi','smf','rmi'].includes(ext)){
  MDMidi.midiInfo(bytes);MDMidi06.events(bytes);kind=1
 }else if(ext==='xgc'){
  kind=2;let i=256+le(252)*256
  if(bytes.length>0x1fff00||bytes[254]>1||(bytes[255]&252)||i+5>bytes.length)throw Error('XGC inválido')
  for(let j=0;j<252;j+=4)if(!le(j+2)||(le(j)===65535?le(j+2)!==1:le(j)+le(j+2)>le(252)))throw Error('Tabela XGC inválida')
  let end=i+4+v.getUint32(i,true);i+=4
  if(end>bytes.length||end<=i)throw Error('XGC truncado')
  while(i<end){let n=bytes[i];if(!n||i+n>end)throw Error('Quadro XGC inválido');i+=n}
 }else if(ext==='xg2'){
  kind=3;if(bytes.length>0x1fff00||bytes[0]!==16||(bytes[1]&242)||!le(4)||!le(6)||256*(1+le(2)+le(4)+le(6))>bytes.length)throw Error('XG2 incompatível')
 }else if(['xm','s3m','it','mptm','umx'].includes(ext)||ext==='mod'&&!['M.K.','M!K!','4CHN','FLT4'].includes(String.fromCharCode(...bytes.slice(1080,1084)))){
  return moduleJob(name,bytes)
 }else if(ext==='mod'){
  kind=4
  if(!['M.K.','M!K!','4CHN','FLT4'].includes(String.fromCharCode(...bytes.slice(1080,1084)))||!bytes[950]||bytes[950]>128)throw Error('Use MOD ProTracker de 4 canais')
  let n=1084+1024*(1+Math.max(...bytes.subarray(952,952+bytes[950])))
  for(let j=42;j<950;j+=30){let l=v.getUint16(j)*2;if(l>65535)throw Error('Amostra MOD acima de 64 KiB');n+=l}
  if(n>bytes.length)throw Error('MOD truncado')
 }else if(ext==='mp3'||ext==='ogg'){
  kind=5;bytes=await compressedPCM(bytes,rate)
 }else if(ext==='wav'){
  kind=5
  if(v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)throw Error('WAV RIFF inválido')
  bytes=wavPCM(bytes,rate)
 }else throw Error('Formato desconhecido')
 if(kind===5)return finishPCM(name,bytes,rate,hq)
 const t={name,bytes,kind,rate,chip,alts,recorded,tags,master,score:cdScore,dac:rawVGM&&kind!==4?dacStream(rawVGM):null,few:few&&alts.length>0,raw:recorded||cdScore||rawSamples?rawVGM:kind===4?bytes:null};const d=trackDuration(t);t.duration=d.ms===null&&vgmDuration?vgmDuration:d;return t
}
// Last look before the ROM leaves: no part over another one, and each one still as it was written.
function checkROM(rom,parts){
 const all=[...parts,{name:'player',a:0,n:0x20000,bytes:new Uint8Array(0)},{name:'silêncio do driver XGM',a:0x17e00,n:0,bytes:new Uint8Array(512)}].sort((x,y)=>x.a-y.a||x.n-y.n)
 let end=0,last=''
 for(const p of all){
  if(p.n&&p.a<end)throw Error('Conflito na ROM: '+p.name+' sobre '+last)
  if(p.n){end=p.a+p.n;last=p.name}
  for(let i=0;i<p.bytes.length;i++)if(rom[p.a+i]!==p.bytes[i])throw Error('Dados alterados na ROM: '+p.name)
 }
}
async function build(list,options){
 const {limit,engine,fm,allowed,sf}=options,ssf=limit>4,mids=list.filter(t=>t.kind===1),base=engine===4?0x60000:262144
 if(!list.length||list.length>playlistMax(options))throw Error('Selecione de 1 a '+playlistMax(options)+' músicas')
 const report=options.progress?async(p,label)=>{options.progress(p,label);await new Promise(r=>setTimeout(r,0))}:async()=>{}
 await report(0.03,'Carregando player…')
 const opts={fm,mode:0,fv:100,pv:100,sfName:sf?.name},banked=ssf&&engine===6&&mids.length>0,banked4=ssf&&engine===4&&mids.length>0,alternate=ssf&&mids.length>0&&list.length>128&&fullStub(options),table=songTableBase(list.length,alternate)
 let groups=options.preparedGroups
 let stub=options.preparedMidi||(mids.length?await midiStub(options):new Uint8Array(262144))
 if(mids.length&&engine===4)stub=stub.subarray(0,base)
 if(banked){
  if(!groups){
   await report(0.12,sf?'Lendo SoundFont…':'Carregando bancos PCM…')
   const sound=sf?MDMidi06.sf2(new Uint8Array(await sf.arrayBuffer())):await defaultFluid(mids,allowed)
   groups=await MDMidi06.fitBatches(stub,mids,{...opts,windowLimit:MIDI_SSF.windowLimit},sound,allowed,(label,p)=>options.progress?.(0.22+0.30*p,label),undefined,mids.length>12&&options.compactLarge!==false)
  }
  stub=groups[0].rom.subarray(0,0x40000)
 }else if(mids.length&&engine===6){
  if(options.preparedMidi)stub=options.preparedMidi
  else{
  await report(0.12,sf?'Lendo SoundFont…':'Carregando bancos PCM…')
  const sound=sf?MDMidi06.sf2(new Uint8Array(await sf.arrayBuffer())):await defaultFluid(mids,allowed)
  await report(0.22,'Preparando instrumentos MIDI…')
  stub=(await MDMidi06.fitOne(stub,mids,opts,sound,allowed,(label,fraction)=>options.progress?.(0.22+0.30*(fraction||0),label))).rom
  }
 }
 await report(0.55,'Montando cartucho…')
 const core=await loadAsset('core.bin'),rom=new Uint8Array(limit*MiB),v=new DataView(rom.buffer)
 if(core.length>53248||core[0]!==96)throw Error('Núcleo inválido')
 rom.set(stub);rom.set(core,0x33000)
 if(list.length>128)installPlaylist512(rom,core.length,alternate)
 installSmoothViews(rom,engine,mids.length>0)
 installSkin(rom,table)
 if(mids.length){
  rom[65542]=fm
  // FM bank and levels chosen on the console outlive the song. Modified stubs may differ: they keep their own start.
  for(const [at,op,from,entry] of engine===4?[[0xbb6,0x1439,6,'bank4'],[0xbda,0x1039,8,'fmlevel'],[0xbee,0x1039,9,'pcmlevel']]:[[0x8f6,0x1239,6,'bank6'],[0x908,0x1039,8,'fmlevel'],[0x91c,0x1039,9,'pcmlevel']])
   if(v.getUint16(at)===op&&v.getUint32(at+2)===0x10000+from){v.setUint16(at,0x4eb9);v.setUint32(at+2,SKIN_ENTRY[entry])}
  const pad=engine===4?0xcfe:0xa44
  if(v.getUint16(pad)!==0x227c||v.getUint32(pad+2)!==0xa10003||v.getUint16(pad+20)!==0x1011||v.getUint16(pad+36)!==0x1211)throw Error('Controle MIDI incompatível')
  v.setUint16(pad,0x4eb9);v.setUint32(pad+2,0x33010)
  v.setUint16(pad+20,0x1019) // (a1)+ high byte, then low byte

  for(const [p,d] of [[engine===4?0x16be:0x1584,8],[engine===4?0x1222:0xf10,12]]){
   if(v.getUint16(p)!==0x4eb9||v.getUint32(p+2)!==(engine===4?0x794:0x564))throw Error('Stub incompatível')
   v.setUint16(p,0x4ef9);v.setUint32(p+2,0x33000+d)
  }
 }
 let pos=stub.length,offset=banked4?0x80000:alternate&&engine===4?0x70000:base,mi=0
 if(ssf&&!banked&&!banked4)pos=Math.max(pos,0x80000)
 const addr=[],stored=[]
 if(banked){
  installMidiSSFCode(rom,core.length,6,table)
  pos=MIDI_SSF.page
  for(const group of groups){
   pos=align(pos,MIDI_SSF.page)
   addr.push(...installMidiSSFGroup(rom,group,pos))
   pos+=midiGroupBytes(group)
  }
  if(addr.length!==mids.length||addr.some((e,i)=>e.t!==mids[i]))throw Error('Ordem MIDI inválida')
 }else if(banked4){
  installMidiSSFCode(rom,core.length,4,table)
  const page=MIDI_SSF.page
  for(const t of mids){
   const n=t.bytes.length
   if(n>7*page)throw Error('MIDI excede janela SSF')
   if(offset%page+n>7*page)offset=align(offset,page)
   if(offset+n+2>rom.length)throw Error('ROM cheia')
   addr.push({addr:offset,id:0,rate:(Math.ceil((offset%page+n)/page)<<8)|Math.floor(offset/page)})
   rom.set(t.bytes,offset);offset+=n;pos=offset+2
  }
 }else for(const t of mids){
  addr.push(offset)
  if(engine===4){
   if(offset+t.bytes.length+2>4*MiB)throw Error('MIDI excede janela de 4 MiB')
   rom.set(t.bytes,offset);pos=offset+t.bytes.length+2
  }
  offset+=t.bytes.length
 }
 // Write one song image; identical ones are shared.
 function place(bytes,t){
  let n=bytes.length
  const same=stored.find(x=>x.t.kind===t.kind&&x.bytes.length===n&&x.bytes.every((b,i)=>b===bytes[i]))
  if(same)return same
  pos=align(pos,256)
  if(ssf&&(n>2*MiB||n+pos%524288>3*MiB))pos=align(pos,524288)
  if(ssf&&n>2*MiB&&t.kind!==5)throw Error('Faixa acima de 2 MiB')
  if(ssf&&t.kind===5&&n>2*MiB)n=align(n,32768)
  if(pos+n>(ssf?limit*MiB:4*MiB-(t.kind===5?256:0)))throw Error('ROM cheia')
  const a=pos;parts.push({name:t.name,a,n,bytes});rom.set(bytes,pos);rom.fill(t.hq?(t.bytes[8]?136:0):128,pos+bytes.length,pos+n);pos+=n
  const entry={t,bytes,a,n};stored.push(entry);return entry
 }
 const limitROM=ssf?limit*MiB:4*MiB-256
 // XG2 songs leave their samples in one pool. In SSF ROMs a song and its samples share a window: whole songs there.
 const pool=new Map(),room=n=>{const p=align(pos,256);if(p+n>limitROM)throw Error('ROM cheia');pos=p+n;return p}
 // Every part of the ROM that must reach the console as it was written: see checkROM.
 const parts=[]
 // Wallpapers have slots of their own. The one of the playlist comes before the songs. SSF ROMs
 // keep them all in the part that never changes bank.
 const wallAt=new Map();
 // Free there: up to the titles at $6e000, except for the code of the 04G engine and the tables of long playlists.
 let [ssfWall,ssfEnd]=mids.length&&engine===4?alternate?[0,0]:[0x60000,0x6e000]:[0x40000,alternate?0x60000:0x6e000]
 // The mixer of the modules, which also takes every song to another place (C with the sides), in the part that never changes bank.
 const placesAt=new Map()
 const engineMD8=await loadAsset('module.bin'),sizeMD8=align(engineMD8.length,256)
 if(ssf&&ssfEnd-sizeMD8<ssfWall&&!list.some(t=>t.kind===7))console.info('Sem espaço para o tempo e o avanço no console')
 else{
  const n=sizeMD8;let at
  if(ssf){ssfEnd-=n;at=ssfEnd;if(at<ssfWall)throw Error('Módulos e MIDI com playlist longa não cabem juntos neste cartucho')}else{at=align(pos,256);pos=at+n}
  installModules(rom,engineMD8,at);parts.push({name:'leitor de módulos',a:at,n,bytes:engineMD8})
  for(const t of list){
   const b=songPlaces(t);if(!b)continue;const m=align(b.length,64);let q
   if(ssf){if(ssfEnd-m<ssfWall)continue;q=ssfEnd-=m}else{q=align(pos,64);if(q+m>limitROM)throw Error('ROM cheia');pos=q+m}
   rom.set(b,q);placesAt.set(t,q>>6);parts.push({name:'lugares da música',a:q,n:m,bytes:b})
  }
 }
 const putWall=w=>{
  const b=wallBlock(w),same=[...wallAt.keys()].find(x=>x.length===b.length&&x.every((y,i)=>y===b[i]));if(same)return wallAt.get(same)
  const n=align(b.length,2);let at;if(ssf){at=ssfWall;if(at+n>ssfEnd)return 0;ssfWall+=n}else{at=align(pos,2);if(at+n>limitROM)return 0;pos=at+n}
  if(rom.subarray(at,at+n).some(x=>x))throw Error('Espaço do papel de parede ocupado')
  rom.set(b,at);wallAt.set(b,at);parts.push({name:'papel de parede',a:at,n,bytes:b});return at
 }
 if(options.wallpaper!==''){
  const at=putWall(options.wallpaper?.block?options.wallpaper:await loadWallpaper(options.wallpaper||WALLPAPERS[0][0]))
  if(!at&&!ssf)throw Error('ROM cheia');v.setUint32(WALL_POINTER,at)
 }
 // The pictures of the albums come before the songs too, or a full playlist would push them out.
 const albumAt=new Map();let noWall=0
 if(options.albumWalls!==false)for(const album of new Set(list.map(t=>t.album).filter(Boolean))){
  let w=null;try{w=await albumWallpaper(album)}catch(e){console.info('Fundo do álbum · '+album.name+' · '+e.message)}
  if(!w)continue
  const at=putWall(w);if(at)albumAt.set(album,at);else if(ssf)noWall++;else throw Error('ROM cheia')
 }
 function placeSong(bytes,t){
  const same=stored.find(x=>x.t.kind===t.kind&&x.bytes.length===bytes.length&&x.bytes.every((b,i)=>b===bytes[i]));if(same)return same
  const loose=ssf||t.kind!==3?null:xg2Loose(bytes);if(!loose)return place(bytes,t)
  // A sample that ends where its song starts would be the empty mark of the table: move the song.
  if(loose.blocks.some(x=>pool.has(x.key)&&pool.get(x.key)+x.data.length===align(pos,256)))pos=align(pos,256)+256
  const n=loose.image.length,a=room(n);rom.set(loose.image,a)
  xg2Link(rom,a,loose.blocks,x=>{
   if(!pool.has(x.key)){const p=room(x.data.length);rom.set(x.data,p);pool.set(x.key,p);parts.push({name:'samples',a:p,n:x.data.length,bytes:x.data})}
   return pool.get(x.key)
  })
  parts.push({name:t.name,a,n,bytes:rom.slice(a,a+n)})
  const entry={t,bytes,a,n};stored.push(entry);return entry
 }
 for(let i=0;i<list.length;i++){
  await report(0.60+0.30*i/list.length,'Gravando faixa '+(i+1)+' de '+list.length+'…')
  const t=list[i],p=table+i*64
  let n=t.bytes.length,a,rate=t.kind===2||t.kind===3?0:t.driverRate||t.rate||0 // XGC/XG2: address of the version table
  if(t.kind===1){
   if(banked||banked4){const e=addr[mi++];a=e.addr;rate=e.rate;v.setUint16(p+14,e.id)}
   else{a=addr[mi];v.setUint16(p+14,mi++)}
  }
  else{
   const put=x=>{const e=placeSong(x,t);return [e.a,e.n]}
   ;[a,n]=put(t.bytes)
   t.placed=(t.alts||[]).map(put)
  }
  v.setUint32(p,a);v.setUint32(p+4,n);v.setUint32(p+8,rate);v.setUint16(p+12,t.kind===7?4:t.kind)
  if(t.kind===4||t.kind===5)v.setUint16(p+14,placesAt.get(t)||0)
  const d=trackDuration(t)
  rom.set(enc.encode(timedLabel(String(i+1).padStart(list.length>=100?3:2,'0')+' '+sourceFormat(t)+' '+clean(t.name),d)),p+16)
  rom[p+52]=0;v.setUint32(p+56,d.ms===null?0xffffffff:d.ms);rom[p+60]=+d.loop
 }
 albumTable(list,rom,alternate)
 if(ssf)skinTitles(list,rom,table,0x6e000,0x80000)
 else if(skinTitleSize(list)<=SKIN_TITLE_END-SKIN_TITLE_FREE)skinTitles(list,rom,table,SKIN_TITLE_FREE,SKIN_TITLE_END)
 else pos=skinTitles(list,rom,table,align(pos,2),rom.length)
 // Each album with a picture has it behind its songs.
 list.forEach((t,i)=>{const at=albumAt.get(t.album);if(at)v.setUint32(v.getUint32(table+i*64+52)+84,at)})
 // Visualizer of the detailed player, if there is room for it. Banked ROMs keep the text screen.
 if(!ssf&&options.visual!==false){
  const back=pos,visual=[]
  try{v.setUint32(0x1100c,visInstall(list.map(t=>t.kind===5?[t.lights]:t.kind===2||t.kind===3?[t.bytes,...t.alts||[]].map(b=>visTrack(visNotes(b,t.kind))):null),x=>{const p=align(pos,2);if(p+x.length>limitROM)throw Error('sem espaço para o visual');rom.set(x,p);visual.push({name:'visual',a:p,n:x.length,bytes:x});pos=p+x.length;return p}));parts.push(...visual)}
  catch(e){pos=back;v.setUint32(0x1100c,0);console.info('Visual do player · '+e.message)}
 }
 v.setUint16(0x11000,list.length);rom[0x11002]=+ssf;rom[0x11006]=options.version??1
 v.setUint32(0,0xfffe00);v.setUint32(4,0x33000);v.setUint32(120,0x33004)
 rom.fill(32,256,512);rom.set(enc.encode(ssf?'SEGA SSF':'SEGA MEGA DRIVE'),256)
 for(let p of [288,336])rom.set(enc.encode(clean(options.name||'MDMUSIC STUDIO 05').slice(0,48)),p)
 rom.set(enc.encode('J6'),400);rom.set(enc.encode('JUE'),496)
 installRomHelp(rom,typeof language==='string'?language:'pt')
 const size=ssf?limit*MiB:align(pos,256)
 checkROM(rom,parts)
 v.setUint32(416,0);v.setUint32(420,size-1);v.setUint32(424,0xff0000);v.setUint32(428,0xffffff)
 let sum=0
 for(let start=512;start<size;start+=MiB){
  await report(0.90+0.07*start/size,'Finalizando cartucho…')
  const end=Math.min(size,start+MiB)
  for(let i=start;i<end;i+=2)sum+=v.getUint16(i)
 }
 v.setUint16(398,sum&65535)
 return {rom:rom.slice(0,size),used:pos,noWall}
}

// The MIDI engine addresses a 4 MiB window even on SSF cartridges.
// For large MIDI-only playlists, prepare each song once and distribute across
// cartridges without binary-searching and re-rendering many prefixes.
async function buildLargeMidiPlaylist(list,options,progress=()=>{}){
 const {fm,sf,allowed}=options,opts={fm,mode:0,fv:100,pv:100,sfName:sf?.name}
 progress(0.02,'Carregando player e bancos PCM…')
 const stub=await midiStub(options)
 const ssf=options.limit>4; if(ssf)opts.windowLimit=MIDI_SSF.windowLimit
 const sound=sf?MDMidi06.sf2(new Uint8Array(await sf.arrayBuffer())):await defaultFluid(list,allowed)
 const parts=[];let completed=0,planned=0
 let groups=[],groupTracks=[],pos=MIDI_SSF.page
 async function flush(){
  if(!groups.length)return
  const part=await build(groupTracks,{...options,preparedGroups:groups,progress:(p,label)=>progress(0.05+0.75*planned+0.18*(completed+groupTracks.length*p)/list.length,label)})
  parts.push(part);completed+=groupTracks.length;groups=[];groupTracks=[];pos=MIDI_SSF.page
 }
 await MDMidi06.fitBatches(stub,list,opts,sound,allowed,(label,p)=>{
  planned=Math.max(planned,p);progress(0.05+0.75*planned+0.18*completed/list.length,label)
 },async({tracks,rom})=>{
  if(ssf){
   const group={tracks,rom},n=midiGroupBytes(group)
   if(groupTracks.length+tracks.length>playlistMax(options)||skinTitleSize([...groupTracks,...tracks])>0x16200||align(pos,MIDI_SSF.page)+n>options.limit*MiB)await flush()
   groups.push(group);groupTracks.push(...tracks);pos=align(pos,MIDI_SSF.page)+n
   return
  }
  const part=await build(tracks,{...options,limit:4,preparedMidi:rom,progress:(p,label)=>progress(0.05+0.75*planned+0.18*(completed+tracks.length*p)/list.length,label)})
  parts.push(part);completed+=tracks.length
 },list.length>12&&options.compactLarge!==false)
 if(ssf)await flush()
 return parts
}


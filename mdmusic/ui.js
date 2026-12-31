const $=id=>document.getElementById(id),tracks=[],types=['','MIDI','XGC','XG2','MOD','WAV','','FM + SN7 + SAMPLES'],urls=[],mb=n=>(n/MiB).toFixed(2).replace('.',',')+' MiB'
const programs={0:'Piano',1:'Piano brilhante',2:'Piano elétrico de cauda',14:'Sinos',24:'Violão nylon',25:'Violão aço',29:'Overdrive',30:'Distortion',45:'Pizzicato',47:'Tímpanos',55:'Orchestra hit',106:'Shamisen',107:'Koto',116:'Taiko'}
function rates(){
 const h=$('codec').value==='hq'
 $('rate').replaceChildren(...(h?[16000,13000,14700,19000,20600,25800]:[14700,13000,16000,19000,22050,32000]).map(r=>new Option(r+' Hz · '+r*(h?4:8)/1000+' kb/s'+(r>=25800?' · Turbo':''),r)))
}
$('chips').replaceChildren(...VGM_SUPPORTED.map(x=>Object.assign(document.createElement('li'),{textContent:x})))
$('codec').addEventListener('change',rates);rates()
let busy=false
const customStubs=new Map(),publicFM=['DMXOPN2','Wohlstand XG','GS Papiezak']
function refreshStub(){
 const stub=customStubs.get(+$('engine').value),names=stub?customFMNames(stub.bytes):publicFM
 const old=$('fm').selectedIndex
 $('fm').replaceChildren(...names.map(n=>new Option(n)))
 $('fm').selectedIndex=Math.max(0,Math.min(old,names.length-1))
 show($('stubStatus'),stub?'Stub local: '+stub.name+' · '+names.length+' bancos FM'+(names.length>3?' · 128 faixas em 4 MiB; 512 em SSF':''):'Usando o stub público.')
 $('stubStatus').className=''
}

for(const [n,name] of Object.entries(programs)){
 const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=n;c.checked=![29,30].includes(+n);l.append(c,' '+n+' · ',words(name));$('programs').append(l)
}
function tell(s,error=false){show($('msg'),s);$('msg').className=error?'error':''}
function download(bytes,name,save){
 const file=save?new File([bytes],name,{type:'application/octet-stream'}):new Blob([bytes])
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(file);a.append(name+' · ',words(mb(bytes.length)))
 if(save){urls.push(a.href);const row=document.createElement('div');row.className='rom-result';row.append(a,makeRomTestButton(file));$('results').append(row)}
 else{a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
 return a
}
function resetProgress(){
 $('go').classList.remove('active');$('goFill').style.width='0%';show($('goLabel'),onMaster()?'Gerar ROM .sms':'Gerar ROM .bin')
}
// One folder or ZIP in the playlist: the ROM takes the name of the game. A typed name always wins.
let autoName=''
const gameName=s=>s.replace(/\.zip$/i,'').replace(/_+/g,' ').replace(/\s*[([][^()[\]]*[)\]]/g,' ').replace(/\s+/g,' ').trim().slice(0,48)
function nameROM(){
 const box=$('romName');if(box.value.trim()!==autoName)return
 const albums=new Set(tracks.map(t=>t.album)),one=albums.size===1&&[...albums][0]
 box.value=autoName=one?gameName(one.name)||one.name.slice(0,48):''
}
const versionsWanted=()=>({fm:$('keepFM').checked,sn1:$('keepSN1').checked,sn2:$('keepSN2').checked})
// A song as it leaves the page: with the versions and at the speed that the user chose.
const as50=()=>$('songSpeed').value==='50',asROM=t=>{const x=pickVersions(t,versionsWanted());return as50()?at50(x):x}
// Songs that are one long recording can stay out of the ROM.
const onMaster=()=>$('console').value==='sms'
const goesIn=t=>onMaster()?masterReady(t):t.kind!==5||$('keepPCM').checked,inROM=()=>tracks.filter(goesIn)
function render(){
 nameROM()
 const wanted=inROM(),left=tracks.length-wanted.length
 resetProgress()
 $('results').replaceChildren();$('notesPack').hidden=true;while(urls.length)URL.revokeObjectURL(urls.pop())
 show($('count'),'Playlist · '+wanted.length+(wanted.length?' · '+durationText(sumDurations(wanted.map(asROM))):'')+(left?' · '+left+' fora da ROM':''));$('list').replaceChildren();$('albums').replaceChildren()
 const albums=[...new Set(tracks.map(t=>t.album))]
 if(albums.length>1||albums[0])for(const a of albums){const group=tracks.filter(t=>t.album===a),el=document.createElement('div');el.className='albumTotal';el.append(a?.name||words('Arquivos soltos'),words(' · '+group.length+' faixas · '+durationText(sumDurations(group.map(asROM)))));$('albums').append(el)}
 $('adv').hidden=$('engine').value!=='6'
 let n=tracks.some(t=>t.kind===1)&&$('engine').value==='4'?0x60000:262144
 const shared=[]
 tracks.forEach((full,i)=>{
  const t=asROM(full)
  if(goesIn(t)&&(t.kind===1||!tracks.slice(0,i).some(x=>x.kind===full.kind&&x.bytes.length===full.bytes.length&&x.bytes.every((b,j)=>full.bytes[j]===b)))){const all=[t.bytes,...t.alts||[]];if(t.kind===3&&+$('limit').value===4)shared.push(...all);else n+=all.reduce((n,x)=>n+x.length,0)}
  const row=document.createElement('div'),num=document.createElement('b'),info=document.createElement('div'),s=document.createElement('span'),sub=document.createElement('small')
  row.className='song';num.className='num';num.textContent=goesIn(t)?String(wanted.indexOf(full)+1).padStart(2,'0'):'–';if(!goesIn(t))row.style.opacity='.45';s.textContent=t.name;const line=onMaster()?sourceFormat(t)+(t.chip?' '+t.chip:''):sourceFormat(t)+(/^VG[ZM]$/.test(sourceFormat(t))?(t.chip?' '+t.chip:'')+' → '+types[t.kind]+(t.alts?.length?' · '+versionNames(t).map(x=>x.replace(' (A)','')).join(' / '):''):t.kind===5?(t.hq?' → DPCM-HQ':' → PCM'):'')+' · '+Math.ceil((t.bytes.length+(t.alts||[]).reduce((n,x)=>n+x.length,0))/1024)+' KiB'+(t.kind===5?' · '+t.rate+' Hz':'');sub.append(t.album?t.album.name+' · ':'');(t.slow?line+' · 50 Hz':line).split(/(GRAVADO)/).forEach(x=>sub.append(x==='GRAVADO'?words(x):x));if(!goesIn(t))sub.append(words(onMaster()?' · só no Mega Drive':' · fora da ROM'));else if(onMaster())sub.append(words(t.master?' · toca direto':' · vira '+masterNames(t)));if(onMaster()&&full.voices&&canPickVoices(full))sub.append(words(' · timbres seus'));info.append(s,sub);const time=document.createElement('b');time.className='duration';time.textContent=durationText(trackDuration(t));showTitle(time,'Duração de uma passagem');row.append(num,info,time)
  function btn(text,title,fn){let b=document.createElement('button');b.textContent=text;showTitle(b,title);b.onclick=()=>{if(!busy)fn(b)};row.append(b)}
  if(t.kind===2||t.kind===3)btn('↓','Salvar para SD',()=>download(t.bytes,t.name.replace(/\.[^.]+$/,t.kind===3?'.xg2':'.xgc')))
  if(canMIDI(full)&&full.kind!==1)btn('MID','Baixar em MIDI (.mid)',async()=>{try{download(trackMIDI(t,await fluidKit()),full.name.replace(/\.[^.]+$/,'')+'.mid')}catch(e){tell(full.name+' — '+e.message,true)}})
  if(canMIDI2(full))btn('MID+','MIDI da versão enhanced: todos os canais do YM2413 + SN7',async()=>{try{download(await trackMIDI2(t,await fluidKit()),full.name.replace(/\.[^.]+$/,'')+' (YM2413 + SN7).mid')}catch(e){tell(full.name+' — '+e.message,true)}})
  if(full.kind!==5&&!full.saturn)btn('FUR','Baixar para o Furnace (.fur)',b=>packSongs({fur:true},b,b,'FUR',[{...t,alts:[]}]))
  for(let [sym,j] of [['▲',i-1],['▼',i+1]])if(tracks[j])btn(sym,'Mover',()=>{tracks.splice(i,1);tracks.splice(j,0,full);render()})
  if(onMaster()&&canPickVoices(full))btn('♪','Escolher os timbres do YM2413',()=>openTimbre(full))
  btn('×','Excluir',()=>{tracks.splice(i,1);render()});$('list').append(row)
 })
 n+=sharedSize(shared)+(($('wallpaper').value?1:0)+($('albumWalls').checked?new Set(wanted.map(t=>t.album).filter(a=>a?.coverFile)).size:0))*9000
 if(onMaster()){$('bar').hidden=true;$('space').textContent='';$('go').disabled=busy||!wanted.length;if(!tracks.length)$('list').append(words('Adicione faixas para montar a ROM.'));return}
 $('bar').hidden=false;$('bar').max=+$('limit').value;$('bar').value=wanted.length?n/MiB:0;show($('space'),'Estimativa mínima · '+mb(wanted.length?n:0))
 $('go').disabled=$('pack').disabled=busy||!wanted.length
 if(!tracks.length)$('list').append(words('Adicione faixas para montar a ROM.'))
}
function lock(on){busy=on;for(const e of document.querySelectorAll('button,input,select'))e.disabled=on;$('go').disabled=$('pack').disabled=on||!inROM().length}
async function add(files){
 if(busy)return;lock(true);const errors=[]
 try{
 let entries=await files
 if(entries.some(e=>zipName(e.f.name))){tell('Abrindo ZIP…');entries=await expandZips(entries,errors)}
 // The songs of the Saturn keep their samples in files apart, found by name: in the same album first.
 const libs=entries.filter(e=>saturnLib(e.f.name));entries=entries.filter(e=>!saturnLib(e.f.name))
 const findLib=album=>async id=>{const l=libs.filter(e=>e.f.name.toLowerCase()===id),e=l.find(e=>e.album===album)||l[0];return e&&new Uint8Array(await e.f.arrayBuffer())}
 if(!entries.length&&!errors.length)errors.push(libs.length?'Os arquivos .ssflib são só os sons: adicione também os .ssf do jogo.':'Nenhum arquivo compatível encontrado.')
 for(const album of new Set(entries.map(e=>e.album).filter(Boolean))){
  if(album.coverFile)try{await loadCover(album)}catch(e){errors.push(album.name+' — capa ignorada: '+e.message)}
 }
 // Several songs at once, one for each converter and one more; the list keeps their order.
 const read=new Array(entries.length),failed=[];let next=0,ready=0
 async function reader(){
  while(next<entries.length){
   const i=next++,{f,album}=entries[i]
   try{if(f.size>64*MiB)throw Error('Arquivo acima de 64 MiB');const b=new Uint8Array(await f.arrayBuffer());read[i]={...saturnName(f.name)?await saturnJob(f.name,b,await saturnFiles(b,findLib(album))):await parseFile(f.name,b,+$('rate').value,$('codec').value==='hq'),album}}catch(e){failed[i]=f.name+' — '+e.message}
   ready++;tell('Preparando músicas · '+ready+' de '+entries.length+' · '+f.name)
  }
 }
 await Promise.all(Array.from({length:CONVERTERS+1},reader));tracks.push(...read.filter(Boolean));errors.push(...failed.filter(Boolean))
 }catch(e){errors.push('Falha ao ler pasta. '+e.message)}
 lock(false);render();tell(errors.join('\n'),true)
}
$('files').onchange=async e=>{await add(selectedFiles(e.target.files));e.target.value=''}
$('folder').onclick=()=>$('directory').click()
$('directory').onchange=$('files').onchange
$('drop').onclick=()=>$('files').click()
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
window.ondragleave=()=>$('drop').classList.remove('over')
window.ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');if(!busy)add(droppedFiles(e.dataTransfer))}
$('clear').onclick=()=>{tracks.length=0;render();tell('')}
$('reset').onclick=()=>{$('sf').value='';render()}
// The same playlist makes a ROM for each console; the choice stays for the next visit.
function setConsole(){
 const sms=onMaster();for(const id of ['smsOptions','smsHint'])$(id).hidden=!sms;for(const id of ['mdOptions','modeHint','mdFiles'])$(id).hidden=sms
 for(const x of document.querySelectorAll('footer small+small'))x.hidden=sms===!x.id
 try{localStorage.setItem('mdmusic-console',$('console').value)}catch{}
 $('machine').textContent=sms?'MASTER SYSTEM':'MEGA DRIVE'
 render();tell('')
}
$('console').onchange=setConsole
for(let e of document.querySelectorAll('aside input,aside select'))e.onchange=()=>{render();tell('')}
// Wallpaper from a picture of the user: kept here, converted again when the brightness changes.
let ownPixels=null,ownWall=null
function drawWall(){
 $('wallBox').hidden=$('wallpaper').value!=='custom';$('wallLevel').textContent=$('wallDim').value+'%';$('wallView').hidden=!ownPixels
 if(!ownPixels)return
 ownWall=packWallpaper(dimWallpaper(ownPixels,+$('wallDim').value))
 const c=$('wallView').getContext('2d');c.putImageData(new ImageData(wallPixels(ownWall),WALL_W,WALL_H),-WALL_VIEW[0],-WALL_VIEW[1])
 c.font='bold 9px monospace';c.fillStyle='#ccc';['01 VGM TITLE SCREEN','02 VGM STAGE 1','03 VGM BOSS'].forEach((t,i)=>c.fillText(t,14,15+i*9))
}
$('wallpaper').onchange=()=>{drawWall();render();tell('');if($('wallpaper').value==='custom'&&!ownPixels)$('wallFile').click()}
$('wallPick').onclick=()=>$('wallFile').click()
$('wallFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return
 try{ownPixels=await readWallpaper(f);drawWall();tell('')}catch(x){tell(x.message,true)}
}
$('wallDim').oninput=()=>{$('wallLevel').textContent=$('wallDim').value+'%'}
$('wallDim').onchange=drawWall
$('engine').onchange=()=>{refreshStub();render();tell('')}
$('customStub').onchange=async()=>{
 if(busy)return
 const f=$('customStub').files[0]
 if(!f)return
 lock(true)
 try{
  if(f.size>MiB)throw Error('Stub MIDI maior que o formato suportado.')
  const bytes=new Uint8Array(await f.arrayBuffer()),engine=await validateCustomStub(bytes)
  customStubs.set(engine,{bytes,name:f.name});$('engine').value=String(engine)
  refreshStub();render();tell('Stub local carregado.')
 }catch(e){show($('stubStatus'),e.message);$('stubStatus').className='error';tell(e.message,true)}
 finally{$('customStub').value='';lock(false)}
}
// The YRW801 stays in this browser (IndexedDB), so it is asked for only once.
const opl4Store=(mode,run)=>new Promise((ok,fail)=>{const o=indexedDB.open('mdmusic',1);o.onupgradeneeded=()=>o.result.createObjectStore('files');o.onerror=()=>fail(o.error);o.onsuccess=()=>{const t=o.result.transaction('files',mode),q=run(t.objectStore('files'));t.oncomplete=()=>{o.result.close();ok(q.result)};t.onerror=()=>fail(t.error)}})
function setOPL4(b){opl4ROM=b;$('opl4Status').className='';show($('opl4Status'),b?'ROM carregada. Fica guardada neste navegador.':'Nenhuma ROM carregada.');$('resetOPL4').hidden=!b}
opl4Store('readonly',s=>s.get('yrw801')).then(b=>{if(b&&!opl4ROM)setOPL4(new Uint8Array(b))}).catch(()=>{})
$('opl4').onchange=async()=>{
 const f=$('opl4').files[0];if(!f)return
 try{
  if(f.size!==2*MiB)throw Error('A yrw801.rom tem exatamente 2 MiB; este arquivo tem '+mb(f.size)+'.')
  const b=new Uint8Array(await f.arrayBuffer())
  // The first 384 entries describe samples inside the ROM itself.
  let good=0;for(let i=0;i<384;i++){const p=i*12,at=(b[p]&63)<<16|b[p+1]<<8|b[p+2];if(b[p]>>6<3&&at>=0x1200&&at<2*MiB)good++}
  if(good<200)throw Error('Este arquivo não parece ser a yrw801.rom.')
  setOPL4(b);opl4Store('readwrite',s=>s.put(b.buffer,'yrw801')).catch(()=>{show($('opl4Status'),'ROM carregada só para esta visita.')});tell('ROM do YMF278B carregada. Agora adicione as músicas.')
 }catch(e){show($('opl4Status'),e.message);$('opl4Status').className='error'}
 finally{$('opl4').value=''}
}
$('resetOPL4').onclick=()=>{setOPL4(null);opl4Store('readwrite',s=>s.delete('yrw801')).catch(()=>{})}
$('resetStub').onclick=()=>{customStubs.delete(+$('engine').value);$('customStub').value='';refreshStub();render();tell('')}

const soundOptions=()=>({engine:+$('engine').value,customStub:customStubs.get(+$('engine').value)?.bytes,fm:$('fm').selectedIndex,sf:$('sf').files[0],allowed:new Set([...$('programs').querySelectorAll(':checked')].map(x=>+x.value))})
const fileName=s=>s.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')
// The songs as files for other players and for SGDK projects: devkit.js.
async function packSongs(formats,button,label,done,only=null){
 const list=only||inROM().map(asROM);if(busy||!list.length)return
 lock(true);button.setAttribute('aria-busy','true')
 try{
  tell('Preparando músicas…');await new Promise(r=>setTimeout(r,16))
  const r=await buildPackage(list,{...soundOptions(),formats,progress:(p,text)=>{if(only)show(label,Math.floor(p*100)+'%');else show(label,'Gerando músicas · '+Math.floor(p*100)+'%');tell(text)}})
  const out=[...r.files].filter(([n])=>/\.(vgm|xgc|xg2|mid|fur)$/.test(n)),one=out.length===1&&r.files.size<=3&&!r.problems.length
  // One song in one format: the file itself, ready to open.
  const a=document.createElement('a'),url=URL.createObjectURL(one?new Blob([out[0][1]]):r.blob);a.href=url
  a.download=one?fileName(out[0][0].split('/').pop().replace(/^\d+[ _]/,'')):(fileName($('romName').value.trim())||'MDMusic')+'-'+(q=>q.length<3?q.join('-'):'musicas')(Object.keys(formats).filter(k=>formats[k]))+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
  tell(['Músicas prontas.',...r.problems].join('\n'),!!r.problems.length)
 }catch(e){tell(e.message,true)}
 finally{show(label,done);button.setAttribute('aria-busy','false');lock(false)}
}
$('pack').onclick=()=>packSongs({vgm:$('outVGM').checked,xgc:$('outXGC').checked,xg2:$('outXG2').checked,wav:$('outWAV').checked,mid:$('outMID').checked,fur:$('outFUR').checked},$('pack'),$('packLabel'),'Baixar músicas .zip')
// Under the playlist when the ROM is ready, on both consoles: the notes of all its songs, for keyboards, editors and Furnace.
$('notesPack').onclick=()=>packSongs({mid:true,fur:true},$('notesPack'),$('notesLabel'),'Baixar pacote MID · MID+ · FUR')
// The same songs of the ROM, beside it, one button for each kind of file.
function songButtons(){
 const row=document.createElement('div'),text=document.createElement('span');row.className='rom-result song-files';show(text,'Músicas desta ROM:');row.append(text)
 for(const k of ['vgm','xgc','xg2','fur']){const b=document.createElement('button'),name=k.toUpperCase();b.type='button';b.textContent=name;b.onclick=()=>packSongs({[k]:true},b,b,name);row.append(b)}
 $('results').append(row)
}

async function makeMaster(list){
 smsMix=+$('smsMix').value;smsBoth=$('smsBoth').checked;smpLean=$('smsLead').value==='1'?.35:0;opllSnare=+$('smsSnare').value;opllTom=+$('smsTom').value;opllKit=+$('smsKit').value
 render();lock(true);const button=$('go');button.classList.add('active');button.setAttribute('aria-busy','true')
 try{
  const name=$('romName').value.trim(),r=await buildMasterROM(as50()?list.map(at50):list,{name,sn7:$('smsSN7').checked,fm:$('smsFM').checked,limit:+$('smsLimit').value,progress:(p,label)=>{const n=Math.floor(p*100);$('goFill').style.width=n+'%';show($('goLabel'),'Gerando ROM · '+n+'%');tell(label)}})
  const file=fileName(name.replace(/\.sms$/i,''))||'MDMusic-Master-System',links=r.parts.map(({rom},i)=>download(rom,file+(r.parts.length>1?'-'+String(i+1).padStart(2,'0'):'')+'.sms',true))
  $('goFill').style.width='100%';show($('goLabel'),'Gerar novamente · 100%');tell([links.length===1?'ROM pronta. Teste ou baixe o cartucho abaixo.':'Playlist dividida em '+links.length+' ROMs. Teste ou baixe cada parte abaixo.',...r.problems].join('\n'));$('notesPack').hidden=false;if(links.length===1)links[0].click()
 }catch(e){resetProgress();tell(e.message,true)}finally{button.setAttribute('aria-busy','false');lock(false)}
}
$('go').onclick=async()=>{
 const list=inROM();if(busy||!list.length)return
 if(onMaster())return makeMaster(list)
 render();lock(true)
 const button=$('go');button.classList.add('active');button.setAttribute('aria-busy','true')
 let shown=0,finished=0
 const progress=(p,label)=>{
  shown=Math.max(shown,Math.min(100,Math.floor(p)))
  $('goFill').style.width=shown+'%';show($('goLabel'),'Gerando ROM · '+shown+'%')
  tell(label)
 }
 progress(0,'Montando a playlist…')
 try{
 await new Promise(r=>setTimeout(r,16))
 const options={...soundOptions(),limit:+$('limit').value,compactLarge:$('compactLarge').checked,visual:$('visual').checked,albumWalls:$('albumWalls').checked,wallpaper:$('wallpaper').value==='custom'?ownWall:$('wallpaper').value,version:+$('version').value,name:$('romName').value.trim()}
 const parts=[]
 const buildPart=ts=>build(ts,{...options,progress:(p,label)=>{
  // Estimate by completed tracks and the actual stage of the current build.
  // Failed capacity probes do not count as completed list.
  progress(2+93*(finished+ts.length*p)/list.length,label)
 }})
 async function generate(ts){
  try{parts.push(await buildPart(ts));finished+=ts.length}
  catch(e){if(ts.length<2||!/cheia|excede|coube|128|512/.test(e.message))throw e
   let lo=1,hi=Math.min(playlistMax(options),ts.length-1),ok
   try{ok=await buildPart(ts.slice(0,hi));lo=hi}
   catch(reason){if(!/cheia|excede|coube|128|512/.test(reason.message))throw reason;hi--;ok=await buildPart(ts.slice(0,1))}
   while(lo<hi){
    const mid=Math.ceil((lo+hi)/2)
    try{ok=await buildPart(ts.slice(0,mid));lo=mid}
    catch(reason){if(!/cheia|excede|coube|128|512/.test(reason.message))throw reason;hi=mid-1}
   }
   parts.push(ok);finished+=lo;await generate(ts.slice(lo))}
 }
 if(options.engine===6&&(options.limit>4||list.length>12)&&list.every(t=>t.kind===1)){
  parts.push(...await buildLargeMidiPlaylist(list,options,(p,label)=>progress(p*100,label)))
 }else await generate(list.map(asROM))
 progress(98,'Preparando download…')
 await new Promise(r=>setTimeout(r,0))
 const name=options.name.replace(/\.bin$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'MDMusic-v05EJ-FLUID-T2'
 const links=parts.map(({rom},i)=>download(rom,name+(parts.length>1||!options.name?'-'+String(i+1).padStart(2,'0'):'')+'.bin',true))
 show($('space'),'Ocupação real · '+parts.map(p=>mb(p.used)).join(' + '));$('bar').value=parts[0].used/MiB
 let done=links.length===1?'ROM pronta. Teste ou baixe o cartucho abaixo.':'Playlist dividida em '+links.length+' ROMs. Teste ou baixe cada parte abaixo.'
 {const n=parts.reduce((n,p)=>n+(p.noWall||0),0);if(n)done+='\n'+n+(n===1?' álbum ficou':' álbuns ficaram')+' com o fundo padrão: na ROM SSF o espaço para imagens é menor.'}
 songButtons();$('notesPack').hidden=false;tell(done)
 if(links.length===1)links[0].click()
 $('goFill').style.width='100%';show($('goLabel'),'Gerar novamente · 100%')
 }catch(e){resetProgress();tell(e.message,true)}finally{button.setAttribute('aria-busy','false');lock(false)}
}
try{if(localStorage.getItem('mdmusic-console')==='sms')$('console').value='sms'}catch{}
setConsole()

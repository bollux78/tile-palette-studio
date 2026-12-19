'use strict';
const M=globalThis.MDMidi,$=id=>document.getElementById(id),tracks=[];let stub;const publicStubs={};let loading=false;
const fmt=n=>(n/1048576).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function status(s,err=false){$('status').textContent=s;$('status').classList.toggle('error',err);}
function settings(){return {fm:+$('fm').value,pcm:+$('pcm').value,fv:+$('fv').value,pv:+$('pv').value,mode:+$('mode').value};}
function refreshBanks(){for(const k of ['fm','pcm']){const before=+$(k).value;$(k).replaceChildren(...M.banks(stub,k).map((name,i)=>new Option(String(i+1).padStart(2,'0')+' · '+name,i)));$(k).value=Math.min(before,M.banks(stub,k).length-1);}}
// MC68000: CC121 must preserve program and cannot store longs at odd addresses.
// Match only the known instruction sequence in 04E/04G and 06E.
function fixCC121(b){
 const offset=M.version(b)==='06E'?0x280e:0x2906;
 const old=[0x21,0x7c,0x64,0x7f,0x40,0x00,0x02,0x43,0x21,0x7c,0x7f,0x7f,0x02,0x00,0x02,0x47,0x42,0x28,0x02,0x4b];
 if(old.every((x,i)=>b[offset+i]===x)){
  // lea 0x243(a0),a0; move.b #100,(a0)+; two aligned move.l stores
  b.set([0x41,0xe8,0x02,0x43,0x10,0xfc,0x00,0x64,0x20,0xfc,0x7f,0x40,0x00,0x7f,0x20,0xfc,0x7f,0x02,0x00,0x00],offset);
 }
}
function loadStub(b){M.checkStub(b);if(M.version(b).startsWith('05'))throw Error('A série 05 foi descontinuada. Selecione 04E ou 06E.');stub=b.slice();fixCC121(stub);
 const engine=$('engine'),local=M.version(stub).startsWith('06');
 engine.querySelector('option[data-local]')?.remove();
 if(local&&M.version(stub)!=='06E'){const opt=new Option(M.version(stub)==='06B'?'06B · One Shot (local)':'06A · Multi PCM (local)',M.version(stub));opt.disabled=true;opt.dataset.local='1';engine.add(opt);}
 engine.value=M.version(stub);$('planOptions').hidden=M.version(stub)!=='06E';$('pcm').disabled=M.version(stub)==='06E';$('chipmode').textContent='PLAYER NATIVO · '+M.version(stub)+(M.version(stub)==='05C'?' EXPERIMENTAL':'');refreshBanks();const is06=M.version(stub)==='06E';$('pcm').hidden=is06;document.querySelector('label[for="pcm"]').hidden=is06;const c=M.CFG;$('fm').value=stub[c+6];$('pcm').value=stub[c+7];$('fv').value=stub[c+8]*5;$('pv').value=stub[c+9]*5;$('mode').value=stub[c+10];volumes();render();}
function volumes(){for(const k of ['f','p'])$(k+'val').textContent=$(k+'v').value+'%';}
function render(){if(stub&&M.version(stub)==="06E")renderGM();const list=$('tracks');list.replaceChildren();if(!tracks.length){const p=document.createElement('p');p.className='empty';p.textContent='Nenhuma música adicionada.';list.append(p);}
 tracks.forEach((t,i)=>{const row=document.createElement('div');row.className='track';const num=document.createElement('span');num.className='num';num.textContent=String(i+1).padStart(2,'0');const title=document.createElement('div');title.className='title';title.textContent=t.name;const meta=document.createElement('div');meta.className='meta';meta.textContent=(t.bytes.length/1024).toFixed(1)+' KiB · SMF '+t.info.format+' · '+t.info.tracks+' trilhas';title.append(meta);row.append(num,title);
 for(const [sym,desc,delta] of [['↑','Subir',-1],['↓','Descer',1],['×','Remover',0]]){const b=document.createElement('button');b.textContent=sym;b.title=desc;b.setAttribute('aria-label',desc+' '+t.name);b.disabled=delta!==0&&(i+delta<0||i+delta>=tracks.length);b.onclick=()=>{if(!delta)tracks.splice(i,1);else [tracks[i],tracks[i+delta]]=[tracks[i+delta],tracks[i]];render();};row.append(b);}list.append(row);});
 const plan=stub&&M.version(stub)==='06E';const n=(stub?M.baseOf(stub):M.BASE)+tracks.reduce((a,t)=>a+t.bytes.length,0);$('count').textContent=tracks.length+' / 128 faixas';$('size').textContent=fmt(n)+' / 4 MiB'+(plan?($('fitMode').value==='one'?' (antes do PCM)':' (sem PCM; divide em ROMs)'):'');$('usage').value=n/1048576;$('export').disabled=loading||!stub||!tracks.length||(!plan&&n>M.LIMIT)||(plan&&$('source06').value==='local'&&!$('sf2').files.length);$('stub').disabled=loading||!stub;$('clear').disabled=!tracks.length;}
async function add(files){let messages=[];for(const f of files){try{if(tracks.length>=128)throw Error('Limite de faixas.');if((stub&&M.version(stub)==='06E'?f.size+0x40000:f.size+(stub?M.baseOf(stub):M.BASE)+tracks.reduce((a,t)=>a+t.bytes.length,0))>M.LIMIT)throw Error('Limite de 4 MiB.');const bytes=new Uint8Array(await f.arrayBuffer()),info=M.midiInfo(bytes);tracks.push({name:f.name,bytes,info});}catch(e){messages.push(f.name+': '+e.message);}}render();status(messages.length?messages.join(' | '):'Arquivos adicionados.',!!messages.length);}
function download(b,name){const url=URL.createObjectURL(new Blob([b],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
$('midi').onchange=e=>{add([...e.target.files]);e.target.value='';};$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('drag');};$('drop').ondragleave=()=>$('drop').classList.remove('drag');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');add([...e.dataTransfer.files]);};$('clear').onclick=()=>{tracks.length=0;render();status('Playlist limpa.');};$('fv').oninput=$('pv').oninput=volumes;
$('fitMode').onchange=()=>{$('fitHint').hidden=$('fitMode').value!=='one';render();};
$('sf2').onchange=render;
$('source06').onchange=()=>{const local=$('source06').value==='local';$('local06').hidden=!local;$('fluidHint').hidden=local;render();};

$('export').onclick=async()=>{if(loading)return;try{
 const title=$('name').value.trim().replace(/[\\/:*?"<>|]/g,'_').replace(/\.bin$/i,'')||'MDMidi-Album';
 if(M.version(stub)==='06E'){loading=true;render();status('Planejando PCM localmente. Aguarde...');await new Promise(r=>setTimeout(r,50));
 const allowed=selectedGM();
 const songs=tracks.slice(),base=stub.slice(),opts=settings(),local=$('source06').value==='local';
 if(!local)status('Carregando bancos FluidR3 GM da playlist…');
 opts.sfName=local?$('sf2').files[0].name:'FLUID R3 GM';
 const sf=local?new Uint8Array(await $('sf2').files[0].arrayBuffer()):await defaultFluid(songs,allowed);
 const fitted=$('fitMode').value==='one'?await MDMidi06.fitOne(base,songs,opts,sf,allowed,status):null;
 const roms=fitted?[fitted.rom]:MDMidi06.generate(base,songs,opts,sf,allowed);
 // Each ROM gets its own explicit download button to avoid browser multi-download blocking.
 const el=$('status');el.replaceChildren(document.createTextNode(fitted?'ROM única gerada. '+fitted.report+' ':roms.length+' ROM(s) gerada(s). '));roms.forEach((b,i)=>{const a=document.createElement('button');a.className='secondary';a.textContent='Baixar ROM '+(i+1)+' · '+fmt(b.length)+' MiB';a.onclick=()=>download(b,title+'-'+(i+1)+'.bin');el.append(a);});el.classList.remove('error');
 }else{download(M.generate(stub,tracks,settings()),title+'.bin');status('ROM gerada com '+tracks.length+' faixa(s).');}
 }catch(e){status(e.message,true);}finally{loading=false;render();}};
$('stub').onclick=()=>{try{download(M.generate(stub,[],settings()),'MDMIDI-'+(M.version(stub))+'-STUB.bin');status(M.version(stub)==='06E'?'Template 06E: use o planejador PCM, não concatene MIDI.':'Stub sem músicas gerado.');}catch(e){status(e.message,true);}};
$('custom').onchange=async e=>{try{loadStub(new Uint8Array(await e.target.files[0].arrayBuffer()));status('Stub local carregado.');}catch(e){status(e.message,true);}finally{$('custom').value='';}};
$('bank').onchange=async e=>{try{if(!stub)throw Error('Carregue o stub primeiro.');for(const f of e.target.files){const d=new Uint8Array(await f.arrayBuffer()),kind=d.length===4128?'fm':'pcm',limit=kind==='fm'?18:M.slots(stub),n=M.banks(stub,kind).length;let slot=n;if(n===limit){const x=prompt('Substituir banco (1–'+n+'):',String(+$(kind).value+1));if(x===null)continue;slot=+x-1;if(!Number.isInteger(slot))throw Error('Slot inválido.');}M.install(stub,d,slot);refreshBanks();$(kind).value=slot;}status('Bancos locais carregados.');}catch(e){status(e.message,true);}finally{$('bank').value='';}};
async function selectEngine(v){if(loading)return;if(v.startsWith('06')&&v!=='06E')v='04E';loading=true;$('custom').disabled=true;$('bank').disabled=true;$('engine').disabled=true;render();try{if(!publicStubs[v]){if(v==='06E'){const r=await fetch('r6-06E.b64?v=fm6r3');if(!r.ok)throw Error('Stub 06E não encontrado.');const bytes=Uint8Array.from(atob((await r.text()).trim()),c=>c.charCodeAt(0));publicStubs[v]=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}else{const names=['r4-04E-0','r4-04E-1'];const parts=await Promise.all(names.map(async name=>{const r=await fetch(name);if(!r.ok)throw Error('Stub não encontrado.');return r.arrayBuffer();}));publicStubs[v]=new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}}if(v==='04E'){const b=publicStubs[v],names=M.banks(b,'fm');const order=['DMXOPN2','WOHLSTAND XG','GS PAPIEZAK'];let indexes=names.map((_,i)=>i).sort((a,b)=>{const rank=i=>order.includes(names[i])?order.indexOf(names[i]):99;return rank(a)-rank(b)||a-b;});const copy=b.slice();indexes.forEach((old,i)=>b.set(copy.subarray(0x20000+old*4128,0x20000+(old+1)*4128),0x20000+i*4128));b[M.CFG+6]=0;}
 loadStub(publicStubs[v]);status('Player '+v+' pronto.');}catch(e){if(stub)$('engine').value=M.version(stub);status('Não foi possível carregar o player. '+e.message,true);}finally{loading=false;$('custom').disabled=false;$('bank').disabled=false;$('engine').disabled=false;render();}}
$('engine').onchange=()=>selectEngine($('engine').value);
$('reset').onclick=()=>selectEngine($('engine').value);


const gmNames=`Piano acústico|Piano brilhante|Piano elétrico de cauda|Piano honky-tonk|Piano elétrico 1|Piano elétrico 2|Cravo|Clavinete
Celesta|Glockenspiel|Caixa de música|Vibrafone|Marimba|Xilofone|Sinos tubulares|Dulcimer
Órgão de barras|Órgão percussivo|Órgão de rock|Órgão de igreja|Harmônio|Acordeão|Gaita|Bandoneon
Violão de náilon|Violão de aço|Guitarra jazz|Guitarra limpa|Guitarra abafada|Guitarra overdrive|Guitarra distorcida|Harmônicos de guitarra
Baixo acústico|Baixo dedilhado|Baixo com palheta|Baixo fretless|Slap bass 1|Slap bass 2|Baixo sintetizado 1|Baixo sintetizado 2
Violino|Viola|Violoncelo|Contrabaixo|Cordas em tremolo|Cordas pizzicato|Harpa|Tímpanos
Cordas 1|Cordas 2|Cordas sintéticas 1|Cordas sintéticas 2|Coro Ah|Voz Oh|Voz sintetizada|Orchestra Hit
Trompete|Trombone|Tuba|Trompete com surdina|Trompa|Metais|Metais sintéticos 1|Metais sintéticos 2
Sax soprano|Sax alto|Sax tenor|Sax barítono|Oboé|Corne inglês|Fagote|Clarinete
Flautim|Flauta|Flauta doce|Flauta de Pã|Garrafa soprada|Shakuhachi|Assobio|Ocarina
Lead quadrado|Lead dente de serra|Lead calliope|Lead chiff|Lead charang|Lead de voz|Lead de quintas|Lead baixo
Pad new age|Pad quente|Pad polissintético|Pad coral|Pad cordas friccionadas|Pad metálico|Pad halo|Pad varredura
Chuva|Trilha sonora|Cristal|Atmosfera|Brilho|Duendes|Ecos|Ficção científica
Sitar|Banjo|Shamisen|Koto|Kalimba|Gaita de foles|Rabeca|Shanai
Sino agudo|Agogô|Steel drums|Bloco de madeira|Taiko|Tom melódico|Tambor sintético|Prato invertido
Ruído de cordas|Respiração|Mar|Pássaro|Telefone|Helicóptero|Aplausos|Disparo`.split(/[|\n]/);
const defaults=[0,1,2,14,24,25,45,47,55,106,107,116],fluidGM=new Set([...defaults,29,30]),countsCache=new WeakMap();
let chosenGM=new Set(defaults);
function selectedGM(){return new Set([...chosenGM].filter(g=>$('source06').value==='local'||fluidGM.has(g)));}
function renderGM(){
 const counts=new Uint32Array(128),local=$('source06').value==='local';let errors=0;
 for(const t of tracks){
  if(!countsCache.has(t)){
   try{const a=new Uint32Array(128);for(const [,c,g] of MDMidi06.events(t.bytes).notes)if(c!==9)a[g]++;countsCache.set(t,a);}
   catch{countsCache.set(t,null);}
  }
  const a=countsCache.get(t);if(!a){errors++;continue;}a.forEach((x,i)=>counts[i]+=x);
 }
 const order=gmNames.map((_,g)=>g).sort((a,b)=>counts[b]-counts[a]||a-b);
 $('usedGM').replaceChildren();$('otherGM').replaceChildren();
 $('pcmStats').textContent=(counts.some(Boolean)?'Mais tocados na playlist · notas':tracks.length?'Nenhum instrumento melódico identificado.':'Adicione um MIDI para ver os mais tocados.')+(errors?' Análise incompleta em '+errors+' faixa(s).':'');
 for(const g of order){
  const ready=local||fluidGM.has(g);if(!counts[g]&&!ready)continue;
  const row=document.createElement('label'),cb=document.createElement('input'),name=document.createElement('span'),meta=document.createElement('small');
  row.className='gmItem';cb.type='checkbox';cb.value=g;cb.checked=ready&&chosenGM.has(g);cb.disabled=!ready;
  cb.onchange=()=>{if(cb.checked)chosenGM.add(g);else chosenGM.delete(g);};
  name.textContent=g+' · '+gmNames[g];meta.textContent=counts[g]?counts[g].toLocaleString('pt-BR')+(ready?'':' · só com SF2'):'';
  row.append(cb,name,meta);$(counts[g]?'usedGM':'otherGM').append(row);
 }
}
$('drumsOnly').onclick=()=>{chosenGM.clear();renderGM();};
$('gmReset').onclick=()=>{chosenGM=new Set(defaults);renderGM();};
selectEngine('04E');


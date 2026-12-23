// MDMidi 06E browser playlist planner. SF2 uncompressed, local input.
// No uploads. NTSC frame scheduler matches smf.c 24.8 arithmetic.
(function(root){
const R=13983,F=R*.016688,BASE=0x40000,LIMIT=0x400000,CFG=0x10000;
const txt=(b,o,n)=>String.fromCharCode(...b.subarray(o,o+n));
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const eventCache=new WeakMap();
function events(b){
 const cached=eventCache.get(b);if(cached)return cached;
 const v=dv(b),tracks=[],div=v.getUint16(12),ppqn=div&32768?((256-(div>>8))*(div&255))>>1:div;
 if(!ppqn)throw Error('Divisão MIDI inválida.');
 let p=8+v.getUint32(4);
 for(let i=0;i<v.getUint16(10);i++){const end=p+8+v.getUint32(p+4);let q=p+8,tick=0,status=0;
  function vl(){let x=0;for(let j=0;j<4;j++){if(q>=end)throw Error('VLQ truncado.');const a=b[q++];x=x*128+(a&127);if(!(a&128))return x;}throw Error('VLQ inválido.');}
  let es=[];while(q<end){tick+=vl();let a=b[q];if(a===255){q++;const type=b[q++],n=vl();if(q+n>end)throw Error('Meta MIDI truncado.');
   if(type===0x51&&n===3)es.push({tick,i,tempo:b[q]*65536+b[q+1]*256+b[q+2]||500000});else es.push({tick,i});q+=n;if(type===47)break;
  }else if(a===240||a===247){q++;const n=vl();q+=n;status=0;if(q>end)throw Error('SysEx truncado.');es.push({tick,i});}
  else{if(a&128){status=a;q++;}if(status<128||status>=240||q>=end)throw Error('Evento MIDI inválido.');const d1=b[q++]&127;let d2=0;if((status&224)!==192){if(q>=end)throw Error('Nota truncada.');d2=b[q++]&127;}es.push({tick,i,status,d1,d2});}
  }for(const e of es)tracks.push(e);p=end;}
 tracks.sort((a,b)=>a.tick-b.tick||a.i-b.i);
 let pos=0,frame=0,now=0,tempo=500000;const prog=new Uint8Array(16),notes=[];
 while(pos<tracks.length){now+=Math.max(1,Math.floor(ppqn*16688*256/tempo));while(pos<tracks.length&&tracks[pos].tick<=Math.floor(now/256)){let e=tracks[pos++];if(e.tempo)tempo=e.tempo;if(e.status){let c=e.status&15,k=e.status>>4;if(k===12)prog[c]=e.d1;if(k===9&&e.d2)notes.push([frame,c,prog[c],e.d1,e.d2]);}}if(++frame>65535)throw Error('Faixa excede 65535 quadros.');}
 const result={notes,end:frame};eventCache.set(b,result);return result;
}
function riff(b){const v=dv(b),out={};if(txt(b,0,4)!=='RIFF'||txt(b,8,4)!=='sfbk')throw Error('Selecione SF2 descompactada.');
 function walk(a,z){while(a+8<=z){const k=txt(b,a,4),n=v.getUint32(a+4,true),p=a+8;if(p+n>z)throw Error('SF2 truncada.');if(k==='LIST')walk(p+4,p+n);else out[k]=b.subarray(p,p+n);a=p+n+(n&1);}}
 walk(12,Math.min(b.length,v.getUint32(4,true)+8));return out;
}
function sf2(bytes){
 const d=riff(bytes),need=['smpl','phdr','pbag','pgen','inst','ibag','igen','shdr'];for(const k of need)if(!d[k])throw Error('SF2 sem '+k);
 const pcm=dv(d.smpl),ph=dv(d.phdr),inS=dv(d.inst),sh=dv(d.shdr);
 const bag=(k,i)=>dv(d[k+'bag']).getUint16(i*4,true);
 function zones(k,j,n,vel){const h=k==='p'?ph:inS,stride=k==='p'?38:22,off=k==='p'?24:20,gn=dv(d[k+'gen']),target=k==='p'?41:53;let global={},out=[];
  for(let i=h.getUint16(j*stride+off,true);i<h.getUint16((j+1)*stride+off,true);i++){let g={};for(let a=bag(k,i);a<bag(k,i+1);a++)g[gn.getUint16(a*4,true)]=gn.getUint16(a*4+2,true);if(!(target in g)){global=g;continue;}g={...global,...g};if([[43,n],[44,vel]].every(([x,y])=>y>=((g[x]??32512)&255)&&y<=((g[x]??32512)>>8)))out.push(g);}
  return out;
 }
 const cache=new Map(),signed=x=>x>=32768?x-65536:x;
 function sample(g,n){const ck=g+':'+n;if(cache.has(ck))return cache.get(ck);let j=-1;for(let i=0;i<ph.byteLength/38-1;i++)if(ph.getUint16(i*38+20,true)===(g===128?0:g)&&ph.getUint16(i*38+22,true)===(g===128?128:0)){j=i;break;}
  const dur=g===128?([35,36,38,40].includes(n)?.20:.18):g===0?.32:[47,55].includes(g)?.68:.45;
  if(j>=0)for(const p of zones('p',j,n,100))for(const o of zones('i',p[41],n,100)){const at=o[53]*46;if(at+46>sh.byteLength)continue;const val=k=>signed(o[k]||0)+signed(p[k]||0);const a=sh.getUint32(at+20,true)+val(0)+32768*val(4),b=sh.getUint32(at+24,true)+val(1)+32768*val(12),l=sh.getUint32(at+28,true),e=sh.getUint32(at+32,true),sr=sh.getUint32(at+36,true);if(sh.getUint16(at+44,true)&16)throw Error('SF3 não suportada.');
   if(a<0||b<=a||b*2>pcm.byteLength)continue;
   const cents=(n-(o[58]??sh.getUint8(at+40)))*(o[56]??100)+val(51)*100+val(52)+sh.getInt8(at+41),ratio=sr*2**(cents/1200)/R;if(!(ratio>.01&&ratio<100))continue;
   const loop=(o[54]&1)&&a<=l&&l<e&&e<=b&&b-a<Math.round(R*dur)*ratio,N=Math.min(Math.round(R*dur),loop?Infinity:Math.ceil((b-a)/ratio));if(!N)continue;
   const x=new Float32Array(N),cut=Math.min(1,1/ratio),rad=Math.min(96,Math.ceil(12/cut));let peak=0;
   const get=i=>{if(loop&&i>=e)i=l+(i-l)%(e-l);return i<a||i>=b?0:pcm.getInt16(i*2,true);};
   for(let i=0;i<N;i++){const t=a+i*ratio,c=Math.floor(t);let sum=0,w=0;for(let k=c-rad+1;k<=c+rad;k++){let u=t-k;if(Math.abs(u)>=rad)continue;let z=Math.PI*u*cut,h=(z===0?1:Math.sin(z)/z)*(.5+.5*Math.cos(Math.PI*u/rad))*cut;sum+=get(k)*h;w+=h;}x[i]=sum/(w||1)*Math.min(1,(N-1-i)/Math.max(1,N*.19));peak=Math.max(peak,Math.abs(x[i]));}
   if(peak<1)continue;for(let i=0;i<N;i++)x[i]=x[i]/peak*100*(g===128?1:Math.exp(-i/R*(g===0?3.4:2)))*Math.min(1,(N-1-i)/Math.max(1,Math.min(200,N)-1));cache.set(ck,x);return x;
  }
  if(g===128&&n!==38)return sample(128,({33:37,82:70})[n]??38);throw Error('SF2 sem preset '+g+' nota '+n);
 }
 return sample;
}
const GROUP={0:0,1:0,2:0,14:14,24:24,25:25,45:45,47:47,55:55,106:106,107:107,116:116,30:30,29:29};
function plan(t,sample,allowed,exclude=new Set,levels=4,trim=false){
 const {notes,end}=events(t.bytes),chosen=new Set(notes.filter(x=>x[1]!==9&&allowed.has(x[2])&&!exclude.has(x[2])).map(x=>x[2]));
 // Keep the whole program on FM when any required Fluid note is missing.
 if(sample.hasSample)for(const [,c,g,n] of notes)if(c!==9&&chosen.has(g)&&!sample.hasSample(GROUP[g]??g,n))chosen.delete(g);
 const starts=new Set([0,end]),N=Math.round(end*F)+R,lanes=[null,null];
 for(const [f,c,g,n,v] of notes){if(c!==9&&!chosen.has(g))continue;const y=sample(c===9?128:GROUP[g]??g,n),at=Math.round(f*F),gain=levels===1?.75:levels===2?(v<81?.5:1):Math.max(1,Math.round(v/32))/4,index=c===9?0:1,lane=lanes[index]??(lanes[index]=new Float32Array(N));starts.add(f);for(let j=0;j<y.length&&at+j<N;j++)lane[at+j]+=y[j]*gain;}
 function enc(l,a,z){if(!l)return Uint8Array.of(0);let b=new Uint8Array(z-a+1),active=false;for(let i=a;i<z;i++){const v=100*Math.tanh(l[i]/120);active ||= Math.abs(v)>=.5;b[i-a]=Math.max(1,Math.min(255,Math.round(v+128)));}if(!active)return Uint8Array.of(0);if(trim){let n=b.length-1;while(n&&b[n-1]===128)n--;b[n]=0;return b.slice(0,n+1);}return b;}
 const seq=[...starts].sort((a,b)=>a-b),seg=[];for(let i=0;i+1<seq.length;i++)for(let f=seq[i];f<seq[i+1];f+=29){let a=Math.round(f*F),z=Math.round(Math.min(f+29,seq[i+1])*F),x=enc(lanes[0],a,z),y=enc(lanes[1],a,z);seg.push(x.length===1&&y.length>1?[f,y,x,1]:[f,x,y,y.length>1?2:0]);}
 return {t,chosen,seg,end};
}
function kitLabel(b,filename){
 // 06E legacy PEA absolute.l "FLUID R3" for line(14,13,2,...).
 const view=dv(b),ptr=0x103e,slot=CFG+32;
 if(view.getUint16(ptr-2)!==0x4879||view.getUint32(ptr)!==0x3c16||txt(b,0x3c16,8)!=='FLUID R3')return;
 const name=(filename||'FLUID R3 GM').replace(/\.sf2$/i,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^ -~]/g,'?').trim().slice(0,23)||'SF2 LOCAL';
 b.fill(0,slot,slot+24);b.set(new TextEncoder().encode(name),slot);view.setUint32(ptr,slot);
}
const segmentKeys=new WeakMap();
function segmentKey(x){let k=segmentKeys.get(x);if(k===undefined){k=String.fromCharCode(...x);segmentKeys.set(x,k);}return k;}
function pack(stub,plans,settings){
 if(plans.length>128)throw Error('Limite de faixas.');
 const limit=settings.windowLimit||LIMIT;
 let b=new Uint8Array(limit),v=dv(b);b.set(stub);kitLabel(b,settings.sfName);b.fill(0,CFG+256,CFG+256+24*128);b.fill(0,0x18000,0x19400);
 let p=BASE;for(let i=0;i<plans.length;i++){let t=plans[i].t;if(p+t.bytes.length>limit)throw Error('ROM cheia');b.set(t.bytes,p);p+=t.bytes.length;b.set(new TextEncoder().encode(t.name.replace(/\.(mid|midi|smf)$/i,'').normalize('NFD').replace(/[^ -~]/g,'').toUpperCase().slice(0,23)),CFG+256+i*24);}
 p+=p&1;p+=2;const offsets=[];for(let i=0;i<plans.length;i++){let q=plans[i];offsets.push(p);v.setUint32(0x18000+i*40,p);v.setUint16(0x18004+i*40,q.seg.length);for(const g of q.chosen)b[0x18008+i*40+(g>>3)]|=1<<(g&7);p+=8*q.seg.length;}
 p=Math.ceil(p/32768)*32768;if(p>limit)throw Error('ROM cheia');
 const banks=[],baseBank=p/32768;
 for(let i=0;i<plans.length;i++)for(let j=0;j<plans[i].seg.length;j++){let [f,a,c,mask]=plans[i].seg[j],ka=segmentKey(a),kc=segmentKey(c),best=-1,bestNeed=Infinity;
  for(let k=0;k<banks.length;k++){const d=banks[k],n=(d.m.has(ka)?0:a.length)+(ka===kc||d.m.has(kc)?0:c.length);if(d.len+n<=32768&&n<bestNeed){best=k;bestNeed=n;if(!n)break;}}
  if(best<0){best=banks.length;if(p+(best+1)*32768>limit)throw Error('ROM cheia');banks.push({len:1,m:new Map([['\0',0]])});}
  const d=banks[best];function add(k,x){if(!d.m.has(k)){d.m.set(k,d.len);b.set(x,p+best*32768+d.len);d.len+=x.length;}return 32768+d.m.get(k);}
  const o=offsets[i]+8*j;v.setUint16(o,f);v.setUint16(o+2,add(ka,a));v.setUint16(o+4,add(kc,c));b[o+6]=baseBank+best;b[o+7]=mask;
 }
 p+=banks.length*32768;b=b.slice(0,p);b.set([settings.fm,0,settings.fv/5,settings.pv/5,settings.mode],CFG+6);v=dv(b);v.setUint32(420,b.length-1);let sum=0;for(let i=512;i<b.length;i+=2)sum=(sum+(b[i]<<8)+b[i+1])&65535;v.setUint16(398,sum);return b;
}
function generate(stub,tracks,settings,sound,allowed){
 const sample=typeof sound==="function"?sound:sf2(sound),out=[],rank={55:0,0:1,1:1,2:1,24:1,25:1,29:1,30:1,47:2,106:3,107:3,14:4,45:4,116:4};let batch=[];
 for(const t of tracks){let excluded=new Set(),q=plan(t,sample,allowed,excluded);if(batch.length){try{pack(stub,[...batch,q],settings);batch.push(q);continue;}catch(e){if(e.message!=='ROM cheia')throw e;out.push(pack(stub,batch,settings));batch=[];}}
  for(;;){try{pack(stub,[q],settings);break;}catch(e){if(e.message!=='ROM cheia'||!q.chosen.size)throw e;let drop=[...q.chosen].sort((a,b)=>(rank[b]??5)-(rank[a]??5)||b-a)[0];excluded.add(drop);q=plan(t,sample,allowed,excluded);}}
  batch.push(q);
 }if(batch.length)out.push(pack(stub,batch,settings));return out;
}
// Each pass retains the original SMF timeline. Only PCM routing and tails change.
function minRomSize(tracks){
 const min=tracks.reduce((n,t)=>n+t.bytes.length+8*Math.ceil(events(t.bytes).end/29),BASE+2);
 return Math.ceil(min/32768)*32768+32768;
}
async function fitOne(stub,tracks,settings,sound,allowed,progress=()=>{}){
 const sample=typeof sound==='function'?sound:sf2(sound);
 if(!tracks.length||tracks.length>128)throw Error('Selecione de 1 a 128 faixas.');
 if(minRomSize(tracks)>(settings.windowLimit||LIMIT))throw Error('MIDIs e tabelas excedem o espaço disponível. Use várias ROMs.');
 const rank={55:0,0:1,1:1,2:1,24:1,25:1,29:1,30:1,47:2,106:3,107:3,14:4,45:4,116:4};
 const info=tracks.map(t=>{const counts=new Map();for(const [,c,g] of events(t.bytes).notes)if(c!==9&&allowed.has(g))counts.set(g,(counts.get(g)||0)+1);return counts});
 const candidates=info.flatMap((m,i)=>Array.from(m,([g,n])=>({i,g,n}))).sort((a,b)=>(rank[b.g]??5)-(rank[a.g]??5)||b.n-a.n);
 const programs=tracks.map(()=>new Set()),cache=new Map();
 let profile=0;
 const profiles=[[1,4],[.85,4],[.7,2],[.5,2],[.35,1]];
 function voice(g,n){
  const key=g*128+n;if(cache.has(key))return cache.get(key);
  const y=sample(g,n);if(!profile)return y;
  const core=g===128&&[35,36,38,40].includes(n);
  const fraction=core?Math.max(.7,profiles[profile][0]):profiles[profile][0];
  const len=Math.min(y.length,Math.max(64,Math.round(y.length*fraction)));
  const x=y.slice(0,len),fade=Math.min(len,160);
  if(len<y.length)for(let j=0;j<fade;j++)x[len-1-j]*=j/fade;
  cache.set(key,x);return x;
 }
 voice.hasSample=sample.hasSample;
 const saved=new Map();let savedBytes=0;
 function forget(i){const q=saved.get(i);if(q){savedBytes-=q.bytes;saved.delete(i);}}
 async function attempt(){
  const plans=[];let held=0;
  for(let i=0;i<tracks.length;i++){
   const t=tracks[i];progress('Ajustando ROM única · faixa '+(i+1)+' de '+tracks.length,(i+1)/tracks.length);
   await new Promise(r=>setTimeout(r,0));
   let q=saved.get(i);
   if(!q){q=plan(t,voice,allowed,programs[i],profiles[profile][1],true);
    const bytes=q.seg.reduce((n,s)=>n+s[1].length+s[2].length,0);if(savedBytes+bytes<=24*1024*1024){q.bytes=bytes;saved.set(i,q);savedBytes+=bytes;}}
   plans.push(q);held+=q.seg.reduce((n,s)=>n+s[1].length+s[2].length,0);
   if(held>LIMIT||i===tracks.length-1){
    try{const rom=pack(stub,plans,settings);if(i===tracks.length-1)return rom;}
    catch(e){if(e.message==='ROM cheia')return null;throw e;}
    held=0;
   }
  }
 }
 function result(rom){
  const changes=programs.flatMap((p,i)=>p.size?[(i+1)+' → FM ('+[...p].join(', ')+')']:[]);
  return {rom,report:[changes.length?'Faixas e programas em FM: '+changes.join(' · '):'Seleção PCM preservada.',profile?'Caudas reduzidas · '+profiles[profile][1]+' níveis de intensidade.':''].join(' ')};
 }
 let rom=await attempt();if(rom)return result(rom);
 // Try lower-priority melodic programs first. For large lists bound the number of passes.
 for(let j=0;j<candidates.length;){
  const step=Math.ceil(candidates.length/10);
  for(const {i,g} of candidates.slice(j,j+step)){programs[i].add(g);forget(i);}
  j+=step;rom=await attempt();if(rom)return result(rom);
 }
 for(profile=1;profile<profiles.length;profile++){
  cache.clear();saved.clear();savedBytes=0;rom=await attempt();if(rom)return result(rom);
 }
 throw Error('A playlist não coube em 4 MiB mesmo com só a bateria em PCM e caudas reduzidas. Use Qualidade máxima para dividir em ROMs ou remova faixas.');
}

// Large collections are packed in playback order with one render
// per track at the selected profile. A failed capacity probe reuses the plans; only a single oversized
// song needs the existing quality/size fitting algorithm.
async function fitBatches(stub,tracks,settings,sound,allowed,progress=()=>{},emit,compact=true){
 const sample=typeof sound==='function'?sound:sf2(sound);
 // Prefer a single unmodified PCM playlist if the mandatory data can fit.
 // Stop testing as soon as the prefix exceeds the actual bank layout.
 if(compact&&tracks.length<=128&&minRomSize(tracks)<=(settings.windowLimit||LIMIT)){
  const plans=[];let rom=null;
  for(let i=0;i<tracks.length;i++){
   progress('Verificando PCM completo · faixa '+(i+1)+' de '+tracks.length,i/tracks.length*.2);
   await new Promise(r=>setTimeout(r,0));
   plans.push(plan(tracks[i],sample,allowed,new Set(),4,true));
   try{rom=pack(stub,plans,settings);}catch(e){if(e.message!=='ROM cheia')throw e;rom=null;break;}
  }
  if(rom){
   const part={tracks,rom};if(emit)await emit(part);progress('Bancos MIDI prontos.',1);return emit?[]:[part];
  }
 }
 // Reuse the compact tail profile already used by fitOne for dense ROMs.
 const cache=new Map();
 function compactVoice(g,n){
  const key=g*128+n;if(cache.has(key))return cache.get(key);
  const y=sample(g,n),fraction=g===128&&[35,36,38,40].includes(n)?.7:.5;
  const len=Math.min(y.length,Math.max(64,Math.round(y.length*fraction))),x=y.slice(0,len),fade=Math.min(len,160);
  if(len<y.length)for(let j=0;j<fade;j++)x[len-1-j]*=j/fade;
  cache.set(key,x);return x;
 }
 compactVoice.hasSample=sample.hasSample;
 let batch=[],ready=null,first=0;
 const results=[];
 async function flush(){
  if(!batch.length)return;
  const part={tracks:tracks.slice(first,first+batch.length),rom:ready};
  if(emit)await emit(part);else results.push(part);
  first+=batch.length;batch=[];ready=null;
 }
 for(let i=0;i<tracks.length;i++){
  progress('Preparando faixa '+(i+1)+' de '+tracks.length+'…',i/tracks.length);
  await new Promise(r=>setTimeout(r,0));
  const t=tracks[i],q=plan(t,compact?compactVoice:sample,allowed,new Set(),compact?2:4,true);
  if(batch.length){
   try{ready=pack(stub,[...batch,q],settings);batch.push(q);continue;}
   catch(e){if(e.message!=='ROM cheia'&&e.message!=='Limite de faixas.')throw e;}
   await flush();
  }
  batch=[q];
  try{ready=pack(stub,batch,settings);}
  catch(e){
   if(e.message!=='ROM cheia')throw e;
   ready=(await fitOne(stub,[t],settings,sample,allowed,(label)=>progress(t.name+' · '+label,i/tracks.length))).rom;
   await flush();
  }
 }
 await flush();progress('Bancos MIDI prontos.',1);return results;
}
root.MDMidi06={fitOne,fitBatches,events,sf2,plan,pack,generate};
})(globalThis);


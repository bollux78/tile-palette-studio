/* UI for map inspection; all WAD bytes remain in the browser. */
(function(root){
'use strict';
function render(box,state,actions){
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const button=(text,fn)=>{const e=el('button',text);e.type='button';e.onclick=fn;return e};
 const card=(title)=>{const e=el('article');e.className='card';e.append(el('h3',title));box.append(e);return e};
 box.replaceChildren();box.dataset.total=0;box.dataset.rendering='false';
 const top=card('ROM Studio · fases e validação experimental');
 if(!state){top.append(el('p','Abra um IWAD no Studio ou um PWAD sem arte para inspecionar os mapas.'));return}
 const {report,selected,hash,game}=state,valid=report.maps.filter(m=>!m.error),chosen=valid.filter(m=>selected.has(m.id));
 top.append(el('p',report.kind+' · '+report.maps.length+' fases · '+chosen.length+' selecionadas'));
 const controls=el('div');controls.className='actions';
 controls.append(button('Selecionar todas',()=>actions.select(valid.map(m=>m.id))),button('Limpar seleção',()=>actions.select([])));
 const base=el('select');for(const n of ['doom','heretic']){const o=el('option',n==='doom'?'DOOM':'Heretic');o.value=n;base.append(o)}base.value=game;base.onchange=()=>actions.game(base.value);
 const label=el('label','Jogo-base: ');label.append(base);controls.append(label);
 const exportButton=button('Exportar projeto (A1)',actions.export);exportButton.disabled=!chosen.length||!/^[0-9a-f]{64}$/i.test(hash);controls.append(exportButton);
 if(actions.palette){const p=button('Gerar paleta das fases',actions.palette);p.disabled=!chosen.length;controls.append(p)}
 top.append(controls);
 const inv=root.MDreadMaps.inventory(chosen);
 top.append(el('p','Seleção: '+inv.textures.length+' texturas · '+inv.flats.length+' flats · '+inv.thingTypes.length+' tipos de thing.'));
 top.append(el('small','Validação inicial: especiais não confirmados são avisos; sprites por tipo, reserva Freedoom, conversão e ROM ainda não implementados.'));
 if(!report.maps.length)top.append(el('p','Nenhum mapa clássico encontrado.'));
 for(const m of report.maps){
  const c=card(m.name);if(m.error){c.append(el('p','Não suportado: '+m.error));continue}
  const label=el('label',' Incluir na ROM');const check=el('input');check.type='checkbox';check.checked=selected.has(m.id);check.onchange=()=>{const next=new Set(selected);if(check.checked)next.add(m.id);else next.delete(m.id);actions.select([...next])};label.prepend(check);c.append(label);
  c.append(el('p',m.vertices.length+' vértices · '+m.lines.length+' linhas · '+m.sectors.length+' setores · '+m.things.length+' things'));
  const canvas=el('canvas');canvas.width=720;canvas.height=400;canvas.style.width='100%';canvas.style.maxWidth='720px';canvas.style.height='auto';canvas.setAttribute('aria-label','Minimapa de '+m.name);c.append(canvas);
  function draw(highlight=-1){const ctx=canvas.getContext('2d');ctx.fillStyle='#181b20';ctx.fillRect(0,0,720,400);if(!m.vertices.length)return;
   let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   for(const [x,y] of m.vertices){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
   const scale=Math.min(680/Math.max(1,maxX-minX),360/Math.max(1,maxY-minY)),x=v=>360+(v-(minX+maxX)/2)*scale,y=v=>200-(v-(minY+maxY)/2)*scale;
   for(let i=0;i<m.lines.length;i++){const l=m.lines[i],a=m.vertices[l.a],b=m.vertices[l.b];if(!a||!b)continue;ctx.beginPath();ctx.strokeStyle=i===highlight?'#ffbe55':l.special?'#e9a8a8':l.left===65535?'#d4e2f0':'#65727f';ctx.lineWidth=i===highlight?3:1;ctx.moveTo(x(a[0]),y(a[1]));ctx.lineTo(x(b[0]),y(b[1]));ctx.stroke()}
   for(const t of m.things){ctx.fillStyle=t.type===1?'#75e3ac':'#a9aeb8';ctx.fillRect(x(t.x)-2,y(t.y)-2,4,4)}
  }draw();
  const details=el('details');details.append(el('summary','Inventário da fase'),el('p','Texturas: '+(m.textures.join(', ')||'—')),el('p','Flats: '+(m.flats.join(', ')||'—')),el('p','Tipos de thing (IDs): '+(m.thingTypes.join(', ')||'—')));c.append(details);
  const warnings=m.warnings.slice();
  if(actions.assets){for(const n of m.textures)if(!actions.assets.defs.has(n))warnings.push({message:'Textura ausente: '+n+' (reserva pendente)'});for(const n of m.flats)if(!actions.assets.flats.has(n))warnings.push({message:'Flat ausente: '+n+' (reserva pendente)'})}
  c.append(el('h3','Validação · '+warnings.length+' avisos'));
  if(!warnings.length)c.append(el('small','Nenhum aviso nas verificações iniciais; não comprova compatibilidade.'));
  for(const w of warnings){const p=el('p');if(w.line!==undefined)p.append(button('Linha '+w.line+': '+w.message,()=>draw(w.line)));else p.textContent=w.message;c.append(p)}
 }
 box.dataset.total=report.maps.length+1;
}
root.MDreadMapUI={render};
})(globalThis);

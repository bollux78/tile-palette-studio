/* Jogos que não usam o WAD do Doom: Wolfenstein 3D, Spear of Destiny e Rise of the Triad.
 * Os arquivos do jogo passam pelo mesmo conversor que monta a ROM (jogos-py.js, em Python), dentro do navegador, e viram um WAD no formato do Doom.
 * Assim as texturas, os monstros e os mapas têm aqui os mesmos nomes que na ROM, e a paleta exportada vale para ela. Nada sai do computador. */
(function(root){'use strict';
const PYODIDE='https://cdn.jsdelivr.net/pyodide/v0.29.5/full/',POR_VEZ=10;
const ext=n=>(/\.([^.]+)$/.exec(n)||[,''])[1].toUpperCase(),base=n=>n.replace(/^.*[\\/]/,'').toUpperCase();
/* arquivos escolhidos -> {tipo:'wad'|'wolf3d'|'rott', arquivos, falta} */
function reconhece(files){
 const f=[...files],n=f.map(x=>base(x.name)),tem=p=>f.filter((_,i)=>p.test(n[i]));
 const wolf=tem(/^(VSWAP|MAPHEAD|GAMEMAPS|MAPTEMP)\./);
 if(wolf.length){const falta=[['VSWAP',/^VSWAP\./],['MAPHEAD',/^MAPHEAD\./],['GAMEMAPS',/^(GAMEMAPS|MAPTEMP)\./]].filter(([,p])=>!tem(p).length).map(x=>x[0]),pk3=tem(/\.(PK3|ZIP)$/);return {tipo:'wolf3d',nome:tem(/^VSWAP\.S/).length?'Spear of Destiny':'Wolfenstein 3D',arquivos:tem(/^(VSWAP|MAPHEAD|GAMEMAPS|MAPTEMP|VGAHEAD|VGADICT|VGAGRAPH)\./).concat(pk3),falta}}
 const rt=tem(/\.RT[LC]$/),rw=tem(/^(DARKWAR|HUNTBGIN)\.WAD$/);
 if(rt.length||rw.length)return {tipo:'rott',nome:'Rise of the Triad',arquivos:[...rw,...rt],falta:[...(rw.length?[]:['DARKWAR.WAD ou HUNTBGIN.WAD']),...(rt.length?[]:['o arquivo .RTL ou .RTC'])]};
 const w=f.find((_,i)=>ext(n[i])==='WAD');return {tipo:'wad',nome:w?w.name:'',arquivos:w?[w]:[],falta:w?[]:['um arquivo .WAD ou os arquivos do Wolfenstein 3D ou do Rise of the Triad']};
}
/* ZIP com qualquer estrutura de pastas, inclusive ZIP dentro de ZIP: vira uma lista de arquivos {name, pasta, arrayBuffer}; só descomprime o que for lido.
 * Um pacote de arte (.pk3, ou ZIP com PLAYPAL e xlat/) fica inteiro. */
async function infla(b){return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}
function indice(a){const d=new DataView(a.buffer,a.byteOffset,a.byteLength),n=a.length;let e=-1;for(let i=n-22;i>=0&&i>n-65600;i--)if(d.getUint32(i,true)===0x06054b50){e=i;break}
 if(e<0)throw Error('ZIP danificado ou incompleto');let o=d.getUint32(e+16,true);const q=d.getUint16(e+10,true),l=[];
 for(let i=0;i<q;i++){if(o+46>n||d.getUint32(o,true)!==0x02014b50)throw Error('ZIP danificado ou em formato não suportado');
  const k=d.getUint16(o+28,true),u=d.getUint16(o+8,true),nome=new TextDecoder(u&0x800?'utf-8':'latin1').decode(a.subarray(o+46,o+46+k));
  l.push({nome,cifra:u&1,modo:d.getUint16(o+10,true),tam:d.getUint32(o+20,true),de:d.getUint32(o+42,true)});o+=46+k+d.getUint16(o+30,true)+d.getUint16(o+32,true)}return l}
async function tira(a,x){const d=new DataView(a.buffer,a.byteOffset,a.byteLength);if(x.cifra)throw Error(x.nome+' está protegido por senha');
 const i=x.de+30+d.getUint16(x.de+26,true)+d.getUint16(x.de+28,true),c=a.subarray(i,i+x.tam);if(x.modo===0)return c.slice();if(x.modo===8)return infla(c);throw Error(x.nome+' usa uma compressão que o navegador não abre; refaça o ZIP no modo normal')}
const ZIP=/^(ZIP|PK3)$/;
async function expande(files,nivel=0,pasta=''){const r=[];
 for(const f of files){const p=(f.pasta??pasta);if(!ZIP.test(ext(f.name))){r.push({name:f.name,pasta:p,arrayBuffer:()=>f.arrayBuffer()});continue}
  const b=await f.arrayBuffer(),a=new Uint8Array(b),l=indice(a).filter(x=>!/\/$/.test(x.nome)&&!/(^|\/)__MACOSX\//.test(x.nome));
  if(l.some(x=>/(^|\/)PLAYPAL(\.\w+)?$/i.test(x.nome))&&l.some(x=>/(^|\/)xlat\//i.test(x.nome))){r.push({name:f.name.replace(/\.[^.]+$/,'.pk3'),pasta:p,arte:true,arrayBuffer:async()=>b});continue}
  const dentro=l.map(x=>{const n=x.nome.replace(/\\/g,'/');return {name:n.replace(/^.*\//,''),pasta:p+f.name+'/'+n.replace(/[^/]*$/,''),arrayBuffer:async()=>{const y=await tira(a,x);return y.buffer}}});
  r.push(...(nivel<3?await expande(dentro,nivel+1):dentro.filter(x=>!ZIP.test(ext(x.name)))))}
 return r}
/* WAD principal (tem PLAYPAL e COLORMAP)? */
function principal(b){if(b.byteLength<12)return false;const d=new DataView(b),n=d.getUint32(4,true),o=d.getUint32(8,true);if(!/^[IP]WAD$/.test(String.fromCharCode(...new Uint8Array(b,0,4)))||o+16*n>b.byteLength)return false;
 const t=new Set;for(let i=0;i<n;i++)t.add(String.fromCharCode(...new Uint8Array(b,o+16*i+8,8)).replace(/\0.*$/s,'').toUpperCase());return t.has('PLAYPAL')&&t.has('COLORMAP')}
/* arquivos escolhidos -> {jogos:[{tipo,nome,arquivos}], falta:[texto]} */
async function procura(files){const l=await expande([...files]),jogos=[],falta=[],arte=l.filter(f=>f.arte||ext(f.name)==='PK3'),usados=new Set,grupo=(v,k)=>{const m=new Map;for(const f of v){const c=k(f);(m.get(c)||m.set(c,[]).get(c)).push(f)}return [...m.values()]};
 const W=l.filter(f=>/^(VSWAP|MAPHEAD|GAMEMAPS|MAPTEMP|VGAHEAD|VGADICT|VGAGRAPH)\./.test(base(f.name)));
 for(const g of grupo(W,f=>f.pasta+'|'+ext(f.name))){const r=reconhece([...g,...arte]);if(r.tipo==='wolf3d'&&!r.falta.length)jogos.push(r);else if(r.tipo==='wolf3d')falta.push(r.nome+': '+r.falta.join(', '))}
 for(const g of grupo(l.filter(f=>/^(DARKWAR|HUNTBGIN)\.WAD$|\.RT[LC]$/.test(base(f.name))),f=>f.pasta)){g.forEach(f=>usados.add(f));const r=reconhece(g);if(r.falta.length)falta.push(r.nome+': '+r.falta.join(', '));else jogos.push(r)}
 for(const f of l.filter(f=>ext(f.name)==='WAD'&&!usados.has(f))){const b=await f.arrayBuffer();if(principal(b))jogos.push({tipo:'wad',nome:f.name,arquivos:[{name:f.name,arrayBuffer:async()=>b}],falta:[]});else falta.push(f.name+': não é o WAD principal do jogo (falta a paleta)')}
 if(!jogos.length&&arte.length&&!falta.length)falta.push('o pacote de arte precisa vir junto com VSWAP, MAPHEAD e GAMEMAPS do Wolfenstein 3D ou do Spear');
 if(!jogos.length&&!falta.length)falta.push(/\.(RAR|7Z|EXE)$/.test([...files].map(f=>base(f.name)).join('\n'))?'este formato não abre aqui; use ZIP ou os arquivos soltos':'nenhum jogo conhecido nestes arquivos ('+l.length+' examinados)');
 return {jogos,falta}}
const TRABALHO=`
importScripts(PYODIDE+'pyodide.js');
onmessage=async e=>{try{
 const {fontes,arquivos,tipo,lote,porVez}=e.data;postMessage({diz:'Baixando o Python (só na primeira vez)…'});
 const py=await loadPyodide({indexURL:PYODIDE,stdout:t=>postMessage({diz:t})});
 py.FS.mkdir('/imp');py.FS.mkdir('/jogo');for(const k in fontes)py.FS.writeFile('/imp/'+k,fontes[k]);for(const [k,b] of arquivos)py.FS.writeFile('/jogo/'+k,new Uint8Array(b));
 py.FS.mkdir('/imp/PIL');py.FS.rename('/imp/PIL__init__.py','/imp/PIL/__init__.py');py.FS.rename('/imp/PIL_Image.py','/imp/PIL/Image.py');
 py.globals.set('tipo',tipo);py.globals.set('lote',lote);py.globals.set('por_vez',porVez);
 const r=py.runPython(PROGRAMA);const b=py.FS.readFile('/saida.wad'),hd=py.FS.readFile('/saida_hd.bin');
 postMessage({pronto:true,mapas:r.mapas,lotes:r.lotes,arte:r.arte,hd:r.hd,hdPix:hd.buffer,wad:b.buffer},[b.buffer,hd.buffer])
}catch(x){postMessage({erro:String(x&&x.message||x).trim().split('\\n').pop()})}}`;
const PROGRAMA=`
import sys, struct
sys.path.insert(0, '/imp')
L = [('PLAYPAL', bytes(768)), ('S_START', b''), ('S_END', b'')]; o = b''; d = b''
for k, v in L: d += struct.pack('<II8s', 12+len(o), len(v), k.encode()); o += v
open('/vazio.wad', 'wb').write(b'IWAD'+struct.pack('<II', len(L), 12+len(o))+o+d)
from pathlib import Path
import os, zipfile, pickle
# pacotes de arte do ECWolf (.pk3): paredes de 128x128 = HD; o resto (Cosmetic Upgrade) troca paredes, figuras, chão e teto
def abre(z, p):
    with zipfile.ZipFile(z) as q: q.extractall(p)
    d = Path(p)
    while not (d/'PLAYPAL').is_file():
        v = [x for x in d.iterdir() if x.is_dir()]; m = [x for x in d.iterdir() if x.name.upper() == 'PLAYPAL']
        if m: m[0].rename(d/'PLAYPAL'); break
        assert len(v) == 1, 'este .pk3 não tem PLAYPAL: não é um pacote de arte do ECWolf'; d = v[0]
    return d
arte = ''
for i, z in enumerate(sorted(x for x in Path('/jogo').iterdir() if x.suffix.upper() in ('.PK3', '.ZIP'))):
    print('abrindo', z.name); d = abre(z, '/pk%d' % i); hd = any('wolf3dhd' in x.name.lower() or 'spearhd' in x.name.lower() for x in (d/'xlat').iterdir()); os.environ['PAREDES_HD' if hd else 'PACOTE'] = str(d)
    if hd: os.environ['TEX_DENSIDADE'] = '2'
    arte = 'hd' if hd or arte == 'hd' else 'cu'
import wolf3d, rott
if tipo == 'wolf3d':
    m = wolf3d; h, g, s = (m.acha('/jogo', *n) for n in (('MAPHEAD',), ('GAMEMAPS', 'MAPTEMP'), ('VSWAP',))); spear = s.suffix.upper() in ('.SOD', '.SDM', '.SD1', '.SD2', '.SD3')
    todos = ['MAP%02d' % (i+1) if spear else 'E%dM%d' % (i//10+1, i % 10+1) for i in sorted(m.le_mapas(h.read_bytes(), g.read_bytes()))]
else:
    m = rott; r = next(p for p in sorted(Path('/jogo').iterdir()) if p.suffix.upper() in ('.RTL', '.RTC')); todos = ['MAP%02d' % (i+1) for i in sorted(m.le_rtl(r.read_bytes()))]
lotes = [todos[i:i+por_vez] for i in range(0, len(todos), por_vez)]; m.main('/jogo', '/vazio.wad', '/saida.wad', ' '.join(lotes[min(lote, len(lotes)-1)]))
h = Path('/saida.hd'); H = pickle.loads(h.read_bytes()) if h.is_file() else {}
open('/saida_hd.bin', 'wb').write(b''.join(bytes(v) for v in H.values()))
if arte and tipo == 'wolf3d': arte = ('spear' if spear else 'wolf')+arte
from pyodide.ffi import to_js
to_js({'arte': arte, 'hd': list(H), 'mapas': todos, 'lotes': [q[0]+' a '+q[-1] if len(q) > 1 else q[0] for q in lotes]}, dict_converter=__import__('js').Object.fromEntries)
`;
/* -> {wad:ArrayBuffer, mapas, lotes}; lote = qual grupo de fases converter (o jogo inteiro demora) */
async function converte(jogo,lote=0,diz=()=>{},pyodide=PYODIDE){
 const arquivos=await Promise.all(jogo.arquivos.map(async f=>[base(f.name),await f.arrayBuffer()]));
 const fonte='const PYODIDE='+JSON.stringify(pyodide)+',PROGRAMA='+JSON.stringify(PROGRAMA)+';'+TRABALHO,url=URL.createObjectURL(new Blob([fonte],{type:'text/javascript'})),w=new Worker(url);
 try{return await new Promise((ok,nao)=>{w.onmessage=({data:d})=>{if(d.diz)diz(d.diz);else if(d.erro)nao(Error(d.erro));else ok(d)};w.onerror=()=>nao(Error('não consegui baixar o Python para converter este jogo; confira a internet'));w.postMessage({fontes:root.MDreadJogosPy.fontes,arquivos,tipo:jogo.tipo,lote,porVez:POR_VEZ},arquivos.map(a=>a[1]))})}finally{w.terminate();URL.revokeObjectURL(url)}
}
const api={reconhece,procura,converte,paleta:(t,arte)=>root.MDreadJogosPy&&(root.MDreadJogosPy.paletas[arte]||root.MDreadJogosPy.paletas[t])};
root.MDreadJogos=api;if(typeof module==='object')module.exports=api;
})(globalThis);

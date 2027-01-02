'use strict';
// Abre os jogos de verdade (pastas do usuário, fora do repositório) no navegador e compara a resolução cheia com a ROM.
// JOGOS='nome=arquivo,arquivo;...' PYODIDE=pasta do pacote npm  node test_mdread_cheia.cjs
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),{chromium}=require('playwright');
const site=path.join(__dirname,'../mdread'),pyo=process.env.PYODIDE,out=process.env.SAIDA||'/tmp/estudio';fs.mkdirSync(out,{recursive:true});
const tipo={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html; charset=utf-8','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname,f=p.startsWith('/pyo/')?path.join(pyo,p.slice(5)):path.join(site,p==='/'?'index.html':p);
 if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('Content-Type',tipo[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const u='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({headless:true,args:['--no-sandbox']});let ruim=0;
 for(const g of process.env.JOGOS.split(';')){const [nome,l]=g.split('=');const pg=await b.newPage({viewport:{width:1500,height:950}});const e=[];pg.on('pageerror',x=>e.push(String(x)));pg.on('console',m=>m.type()==='error'&&e.push(m.text()));
  await pg.goto(u);await pg.evaluate(x=>{globalThis.MDREAD_PYODIDE=x},u+'/pyo/');const t=Date.now();await pg.locator('#wad').setInputFiles(l.split(','));
  await pg.waitForFunction(()=>/ paredes · |Erro|Não consegui|Falta/.test(document.querySelector('#status').textContent),null,{timeout:400000});
  const st=await pg.locator('#status').textContent();await pg.waitForTimeout(2500);await pg.screenshot({path:path.join(out,nome+'.png')});
  if(!/ paredes · /.test(st)){console.log(nome,st,e.slice(0,5).join(' | '));ruim++;await pg.close();continue}
  const pags=await pg.evaluate(()=>{const n=materials.walls.map(x=>x[0]),k=[n[0],n[n.length>>1],n.at(-1)];return k.flatMap(nm=>[255,144].map(l=>{const h=W.texture(nm).h;const c=colunas(W.texture(nm));return {nm,l,h,c,px:Array.from(wallPage(W,nm,l,palette,c,h))}}))});
  fs.writeFileSync(path.join(out,nome+'.json'),JSON.stringify({pags,pal:await pg.evaluate(()=>palette),cfg:await pg.evaluate(()=>cfg.wall),exp:await pg.locator('#export').inputValue()}));
  console.log(nome,((Date.now()-t)/1000).toFixed(1)+' s',st,e.length?'ERROS '+e.slice(0,3).join(' | '):'');if(e.length||!/ paredes · /.test(st))ruim++;await pg.close()}
 await b.close();server.close();console.log(ruim?'FALHOU '+ruim:'PASSOU');process.exit(ruim?1:0)})();

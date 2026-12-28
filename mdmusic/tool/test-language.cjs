// Every message in the scripts and every text of the page has an English version.
const fs=require('fs'),path=require('path'),vm=require('vm'),dir=path.join(__dirname,'..')
const head=fs.readFileSync(dir+'/language.js','utf8').split('const say=')[0]
const box={localStorage:{getItem:()=>null}};vm.createContext(box);vm.runInContext(head+';this.t=toEnglish;this.E=ENGLISH;this.F=LANGUAGE_FORMS',box)
const same=/^(XGC|XG2|XG2 FM|PWM.*|XGC 0x.*|sem clock no cabeçalho)$/,bad=[],known=s=>{const k=s.trim().replace(/\s+/g,' ');return Object.hasOwn(box.E,k)||box.F.some(([r])=>r.test(k))||same.test(k)}
let n=0
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.js')&&!['sgdk.js','language.js'].includes(f)&&!f.startsWith('rg-')))
 for(const m of fs.readFileSync(dir+'/'+f,'utf8').split('function packageReadme')[0].matchAll(/(?:Error|tell|\bbad|report|progress|words|show|showTitle|btn|push)\(((?:[^()']|'(?:[^'\\]|\\.)*'|\((?:[^()']|'(?:[^'\\]|\\.)*'|\([^()]*\))*\))*)\)/g)){
  // Literals joined to values: each value becomes X.
  const arg=m[1],parts=[...arg.matchAll(/'((?:[^'\\]|\\.)*)'((?:\s*\+\s*(?:'(?:[^'\\]|\\.)*'|\([^()]*(?:\([^()]*\)[^()]*)*\)|[\w.$?\[\]]+(?:\([^()]*\))?))*)/g)]
  for(const p of parts){
   let s=p[1]+p[2].replace(/\s*\+\s*(?:'((?:[^'\\]|\\.)*)'|\([^()]*(?:\([^()]*\)[^()]*)*\)|[\w.$?\[\]]+(?:\([^()]*\))?)/g,(_,q)=>q??'7')
   if(!/[à-ú]|\b(de|para|com|sem|fora|cheia|Falha|Banco|Limite|Carregando|Lendo|Montando|Preparando|Gerar)\b/i.test(s))continue
   n++;if(!known(s)&&!known(s.replace(/^ — /,'')))bad.push(f+': '+s)
  }
 }
const html=fs.readFileSync(dir+'/index.html','utf8').replace(/<(style|script)[^]*?<\/\1>/g,'').replace(/&nbsp;/g,'\u00a0').replace(/&amp;/g,'&')
for(const s of html.match(/>[^<]+/g).map(s=>s.slice(1)))if(/[à-ú]|\b(de|para|com|sem|Limpar|Usar)\b/i.test(s)){n++;if(!known(s))bad.push('index.html: '+s)}
if(bad.length){console.log(bad.join('\n'));process.exit(1)}
console.log('PASS '+n+' texts have an English version')

'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../studio-errors.js'),'utf8'),ctx);
const describe=(message,action='rom')=>ctx.describeStudioError({message},{action});
const traceback=detail=>'Traceback (most recent call last):\n  File "/lib/python312.zip/_pyodide/_base.py", line 597\nValueError: '+detail;
for(const detail of ['671 tiles únicos excedem o orçamento de 448. Ative a substituição de tiles similares.','Uma região da imagem precisa de 700 tiles únicos, mas há 448 disponíveis.','Imagem excede o espaço de tiles da ROM de teste (tile zero reservado).']){
 const notice=describe(traceback(detail));assert.equal(notice.kind,'warning');assert.match(notice.message,/ROM.*gerada/);assert.match(notice.message,/quantize novamente/);assert.doesNotMatch(notice.message,/Traceback|ValueError|python312|_pyodide|File "/);
}
assert.match(describe(traceback('671 tiles únicos excedem o orçamento de 448.')).message,/671.*448/);
assert.match(describe(traceback('Uma região da imagem precisa de 700 tiles únicos, mas há 448 disponíveis.')).message,/região/);
assert.equal(describe(traceback('Escolha uma imagem de 256 × 192 pixels.')).message,'Escolha uma imagem de 256 × 192 pixels.');
assert.doesNotMatch(describe('Traceback (most recent call last):\nKeyError: internal_secret').message,/KeyError|internal_secret|Traceback/);
assert.equal(describe('Dimensões inválidas.').message,'Dimensões inválidas.');
console.log('Studio error notices: budgets, scroll regions, safe validation and hidden tracebacks passed');

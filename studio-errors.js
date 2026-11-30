'use strict';
function describeStudioError(error,{action='',platform='md'}={}){
 const raw=String(error?.message||error||'');
 const matches=[...raw.matchAll(/^\s*ValueError:\s*(.+)$/gm)];
 const pythonMessage=matches.length?matches.at(-1)[1].trim():'';
 const detail=pythonMessage||raw.trim();
 const tileLimit=/tiles?.*(?:exced|orçamento|dispon|memória)|excede o espaço de tiles/i.test(detail);
 if(tileLimit){
  const counts=detail.match(/(\d+)\s+tiles únicos excedem o orçamento de\s+(\d+)/i)||detail.match(/precisa de\s+(\d+)\s+tiles únicos, mas há\s+(\d+)/i);
  const local=/região|simultâne|conjunto de trabalho/i.test(detail);
  const intro=action==='rom'?'A ROM ainda não pôde ser gerada.':'A imagem ainda não cabe no orçamento de tiles.';
  const numbers=counts?' '+(local?'Uma região da imagem precisa de ':'A imagem usa ')+Number(counts[1]).toLocaleString('pt-BR')+' tiles, mas há espaço para '+Number(counts[2]).toLocaleString('pt-BR')+'.':' A imagem excede a memória de tiles disponível.';
  return {kind:'warning',message:intro+numbers+'\nAtive “Substituir tiles similares”, quantize novamente e tente outra vez. Você também pode reduzir a imagem ou aumentar o orçamento, respeitando o limite do console.'};
 }
 if(pythonMessage)return {kind:'warning',message:pythonMessage};
 if(!/Traceback|File "|PythonError|(?:Type|Key|Import|ModuleNotFound|Runtime|Index)Error:/.test(raw))return {kind:'error',message:detail||'Não foi possível concluir esta operação. Tente novamente.'};
 return {kind:'error',message:(action==='rom'?'Não foi possível gerar a ROM.':'Não foi possível concluir esta operação.')+' Tente novamente. Se o problema continuar, recarregue o Studio.'};
}

# MDread Studio — salvar parâmetros e recuperar paletas

Disponível no [MDread Studio](https://bollux78.github.io/tile-palette-studio/mdread/)
a partir da versão 2.11.0, na seção **Salvar e recuperar**.

## Recuperar uma paleta que já está em arquivo

1. Abra o WAD no topo da página.
2. Se a paleta estiver em um ZIP, extraia os arquivos primeiro.
3. Clique em **Carregar parâmetros / paleta**.
4. Escolha `.gpl`, `.hex`, `.env`, `.json` ou um PNG de paleta.
5. Confira as 16 amostras na coluna esquerda e a prévia dos materiais.

**GPL** e **HEX** recuperam as cores, sem substituir os ajustes de conversão.
Um arquivo **ENV** com `MDREAD_PAL` recupera as cores; se ele também contém
`MDREAD_QUANT`, recupera o perfil e os ajustes de paredes, pisos, céu e sprites.
`MDREAD_WALL_Y` e `MDREAD_WALL_SAMPLE` restauram a resolução/amostragem das paredes.

Também é possível clicar em **Colar parâmetros** e colar o texto exportado pelo
Studio anteriormente. O texto é interpretado como dados; nenhum comando é executado.

O índice zero fica preto, como na edição manual do Studio. A ordem das demais
cores é mantida; não se removem cores repetidas nem se reotimiza a paleta ao abrir.

## Salvar todo o estado para continuar depois

Clique em **Salvar parâmetros**. O arquivo JSON contém:

- As 16 cores, em códigos RGB de 3 bits.
- Perfil, mistura, distância, dithering, intensidade, ordem e passadas por grupo.
- Brilho, contraste e resolução/amostragem das paredes.
- Cadeados das cores e número de iterações de otimização.
- Aba, busca, acervo, zoom, luz, visualização, proporção nativa e smoothing.

Para continuar, abra o WAD e carregue esse JSON. Ele pode ser usado em outro
navegador ou computador. O arquivo não contém o WAD, texturas ou sprites.
Ao abrir um preset com acervo exp6 num WAD diferente, o acervo passa a WAD completo.

**Desfazer carregamento** restaura o estado imediatamente anterior à última
importação, dentro da mesma sessão/WAD. Arquivos inválidos são rejeitados antes
de alterar as cores ou os parâmetros. A memória local por WAD continua funcionando.

**Salvar paleta (.gpl)** exporta somente as cores. Para um backup completo, use JSON.

## Formatos de paleta aceitos

| Formato | Conteúdo esperado |
| --- | --- |
| GPL | Cabeçalho GIMP Palette e exatamente 16 linhas RGB, canais 0..255 |
| HEX/TXT | Exatamente 16 códigos RRGGBB, com `#` ou `0x` opcionais, na ordem dos índices |
| ENV/TXT | Variáveis MDREAD_PAL/MDREAD_QUANT, sem executar o arquivo |
| JSON | Preset do Studio; também aceita uma lista de 16 cores |
| PNG | 16 amostras em faixa horizontal, faixa vertical ou grade 4×4, lidas no centro das células |

Para recuperar a ordem dos índices de um pacote que contém vários formatos,
GPL ou ENV evitam depender da disposição visual do PNG. O importador não abre
ZIPs, ROMs ou arquivos WAD como se fossem presets.

## Verificação de desenvolvimento

`node tests/test_mdread_presets.cjs` valida os parsers e os limites.
`node tests/test_mdread_presets_browser.cjs` testa roundtrip JSON, recuperação
GPL/HEX/ENV/PNG, colagem, desfazer, rejeição atômica e persistência local.
Os testes antigos de WAD e Heretic também continuam cobrindo o renderer.

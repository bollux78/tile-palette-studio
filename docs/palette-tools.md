# Paletas, prioridades e inspeção

Comparação de referência: [SGDK Image Converter de VagnoSilva, release SGDKImageConverter](https://github.com/VagnoSilva/SGDK_Bayer_Dithering_Converter/releases/tag/SGDKImageConverter), consultada em 30/11/2026. A implementação aqui é própria; não incorpora código do conversor.

| Recurso | Conversor de referência | Tile Palette Studio após esta mudança |
|---|---|---|
| Cores prioritárias | Conta-gotas; fixas nos grupos relevantes | Conta-gotas ou seletor; cores RGB3 fixas durante o ajuste da paleta |
| Paletas visíveis | Amostras na prévia | Índice, RGB, CRAM, pixels por entrada e tiles por paleta |
| Mapa de paletas | Prévia por tile | Mapa opcional abaixo das imagens |
| Dithering | Bayer 4×4/8×8 | Seis padrões Rilden, Floyd–Steinberg, desligado |
| Processamento | Aplicativo local; lote/CLI | Navegador local; uma imagem por vez |
| Exportação | PNG para rescomp | Pacote SGDK, PNG e ROM de teste |

Use o conta-gotas na imagem original ou convertida. A cor é ajustada à grade RGB3 já usada pelo Studio (0, 34, …, 238). Alternativamente escolha uma cor e clique em **Priorizar cor**. Clique numa amostra prioritária para removê-la. As prioridades são guardadas localmente no navegador.

Cada prioridade é inserida como centro fixo na otimização dos grupos em que pelo menos quatro pixels estão próximos dela (distância RGB3 ponderada ≤ 2). As vagas restantes continuam automáticas. Até 15 prioridades e nunca mais que `cores/paleta - 1`; o índice zero permanece reservado. Prioridades de mesma cor RGB3 são deduplicadas. A escolha não garante que todo pixel próximo será convertido para essa entrada: a atribuição final e o dithering continuam escolhendo a melhor cor disponível.

Após quantizar, cada entrada mostra sua utilização nos pixels da imagem com padding, incluindo os pixels de índice zero. O mapa mostra a paleta atribuída a cada tile 8×8. Passe o mouse sobre a imagem convertida para ver coordenadas, RGB, CRAM, paleta e índice. Clique na amostra para selecionar a cor e consultar seus valores. Use os botões para copiar os valores ou baixar uma paleta GPL.

Mudanças de prioridades ou de imagem limpam a inspeção e desabilitam a exportação até nova quantização. A aba MDREAD e a versão Master System não são alteradas por esta atualização.

Validação automatizada: prioridades raras, prioridades ausentes, limites, transparência, dithering, geração de ROM e teste de navegador com Pyodide real.

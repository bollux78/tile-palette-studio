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

Mudanças de prioridades ou de imagem limpam a inspeção e desabilitam a exportação até nova quantização. A aba MDREAD mantém sua implementação própria. A versão Master System compartilha os controles de inspeção e o layout, com as diferenças descritas abaixo.

Validação automatizada: prioridades raras, prioridades ausentes, limites, transparência, dithering, geração de ROM e teste de navegador com Pyodide real.

## Cadeados por posição

Cada entrada opaca da paleta tem um seletor de cor e um cadeado. Editar uma cor ajusta-a à grade RGB3 e trava sua posição automaticamente. É possível travar uma paleta inteira ou destravar todas as posições. O índice zero continua controlado pela cor de fundo compartilhada.

Ao quantizar novamente, o algoritmo mantém exatamente o valor e o índice de cada cor travada. As prioridades são inseridas apenas nas vagas restantes. Cadeados ficam salvos localmente; as amostras permanecem acessíveis enquanto a prévia aguarda recálculo, permitindo escolher vários cadeados de uma vez. Exportações e informações de uso são invalidadas até nova quantização. Reduzir a quantidade de paletas/cores exige destravar as posições que ficarem fora da configuração.

## Padrões e prévia perceptual

Diagonal 2 é o padrão inicial. Horizontal 2/4 foram retirados do menu; os identificadores antigos continuam aceitos pelo motor para compatibilidade com scripts. DBS faz busca local por substituições do índice de cada pixel, minimizando o erro RGB linear após um filtro gaussiano 3×3. As nove fases sem sobreposição permitem atualizações vetorizadas determinísticas. São até três passadas; cada candidato pertence à paleta do tile e nunca usa o índice zero para um pixel opaco. A intensidade mistura o alvo original com a reconstrução sem dithering; em zero, DBS equivale ao modo desligado. O erro filtrado pode diminuir enquanto o erro RGB por pixel aumenta. As cores travadas permanecem intactas.

Smoothing é um filtro apenas da prévia convertida: média do par ou linear horizontal, de 0 a 100%. Os filtros não cruzam pixels transparentes. PNG, CRAM, tiles, ROM e conta-gotas continuam usando os pixels originais da quantização. A sobreposição acompanha o zoom sem alterar o resultado do conversor.

## Média do par em resolução nativa

Ao contrário dos pares de subpixels codificados no MDREAD, os pixels deste conversor representam amostras independentes da imagem. A média do par usa a imagem preparada como guia: suaviza a diferença entre imagem quantizada e guia, preservando o contraste local da guia. A suavização diminui em contornos fortes e não atravessa transparência. Sem uma guia compatível em dimensões, o modo preserva os pixels, em vez de reduzir a resolução horizontal. O modo linear horizontal continua disponível como simulação de TV.

## Organização compacta

No desktop, a página ocupa a altura da janela. O painel lateral possui rolagem própria e mantém Quantizar e as exportações acessíveis na base. Ajustes, dimensões, quantização e VRAM ficam em grupos compactos de duas colunas; aspecto avançado e opções da ROM são expansíveis. As imagens continuam lado a lado a partir de 1151 pixels de largura; o painel de prévia tem rolagem independente. As paletas aproveitam várias colunas quando há espaço. Em telas menores, a página volta à rolagem normal, sem bloquear controles. O teste de navegador verifica ausência de overflow horizontal e acesso às ações em 4K, 1080p, 1440×900, 1280×720 e formatos móveis.

## Master System

O Studio Master System usa o mesmo layout compacto, filtros visuais, Diagonal 2 inicial e busca perceptual DBS. A grade nativa é RGB de 2 bits por canal (0, 85, 170, 255), e a CRAM usa um byte 00BBGGRR por entrada. São duas paletas com até 16 entradas, respeitando o orçamento de 448 tiles estáticos.

O índice 0 é opaco e pode ser editado/travado quando a transparência está desligada; com alfa, ele fica reservado. A paleta 1, índice 15, é reservada à borda preta da ROM e não pode ser travada manualmente. As demais posições e as prioridades são ajustadas à grade de 64 cores. Cadeados e prioridades do Master System são guardados separadamente dos do Mega Drive. DBS escolhe índices apenas da paleta do tile, incluindo zero quando opaco. O smoothing guiado é exclusivamente visual, sem alterar PNG ou ROM .sms.

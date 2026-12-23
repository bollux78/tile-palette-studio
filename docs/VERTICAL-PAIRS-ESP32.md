# Mistura de pares verticais — guia para quantizador ESP32

Implementação e especificação do modo de mistura de pares usado pelo Tile Palette
Studio e pelo MDread Studio. O objetivo é permitir portar o método para outro
quantizador, inclusive firmware de ESP32, sem depender da interface ou de Python.

Este arquivo é Markdown (`.md`). Não pressupõe Arduino, ESP-IDF ou uma linguagem
de definição de interfaces; a integração específica depende do projeto receptor.

## 1. O que o método faz

Dois pixels horizontais vizinhos recebem duas cores reais da paleta. Quando essa
ordem se repete nas linhas seguintes, surgem colunas alternadas de cor — as
"listras verticais". A média espacial das duas cores aproxima a cor desejada.

- A imagem continua com a mesma largura e altura físicas.
- A decisão de cor é feita para cada par de pixels em X: `(0,1)`, `(2,3)`, etc.
- Não há alternância entre quadros, modificação de sincronismo ou interlace.
- Cada pixel final usa uma entrada verdadeira da paleta. As médias não são
  novas cores que o hardware precisa produzir individualmente.
- O efeito percebido depende do tamanho da imagem, da tela e da distância.

No Master System, os canais RGB usam `0, 85, 170, 255`, totalizando 64 cores
possíveis. Se o quantizador de ESP32 usa esses mesmos valores, configure
`step = 85` e `maxDistance = 0..3`.

O algoritmo pode receber a paleta inteira de 64 cores ou uma seleção menor.
As limitações de VRAM, tiles, duas paletas e índices de transparência do Master
System são políticas do console, não requisitos para usar o método no ESP32.

## 2. Parâmetros independentes

| Parâmetro | Intervalo | Efeito |
| --- | --- | --- |
| `mixStrength` | 0..1 | Penaliza pares de grande contraste quando menor que 1 |
| `maxDistance` | 0..3 para SMS | Distância máxima de qualquer canal, em passos RGB de 85 |
| `ditherStrength` | 0..1 | Intensidade da difusão ou do padrão ordenado |
| `order` | `stripe` / `detail` | Coluna escura/clara fixa ou orientação que preserva detalhe |
| `firstIndex` | 0 ou 1 | Primeira entrada que pode representar um pixel opaco |

A força da mistura **não** é a força do dithering. É possível usar mistura de
pares com Floyd–Steinberg, Bayer ou sem dithering.

O valor 100% de mistura é permitido. Ele remove a penalidade de contraste e pode
escolher pares como preto + cor clara. As listras escuras mais visíveis nesse
caso são consequência da escolha do par, não uma cor inválida ou estouro.

## 3. Construção da paleta virtual

Para uma paleta física `P`, enumere os pares `a <= b`, começando em `firstIndex`.
Pares sólidos `a == b` são sempre permitidos. Para pares mistos, exija:

```text
mixStrength > 0
max(abs(P[a].r - P[b].r),
    abs(P[a].g - P[b].g),
    abs(P[a].b - P[b].b)) <= maxDistance * step
```

Para cada par, pré-calcule a média e sua penalidade:

```text
weights = (2, 4, 1)
mean = (P[a] + P[b]) / 2
contrast = 2*(P[a].r-P[b].r)^2
         + 4*(P[a].g-P[b].g)^2
         +   (P[a].b-P[b].b)^2
penalty = contrast * (1 - mixStrength) / 4
```

Use ponto flutuante para as médias: no SMS elas podem terminar em `0.5`.
A média é calculada nos valores RGB codificados, sem linearização de gamma,
para reproduzir o modo atual de pares. Os pesos são uma heurística do método.

Uma paleta de N cores tem no máximo `N*(N+1)/2` candidatos: 136 para N=16,
2080 para N=64, antes do filtro de distância. Construa-os uma vez por alteração
de paleta/parâmetros, evitando alocações dentro do laço de pixels.

### RAM e largura dos índices no ESP32

Os renderers do Studio usam até 16 cores físicas por paleta. Nessa condição,
136 candidatos cabem em um índice virtual de 8 bits. Ao adaptar o método para
uma única paleta de 64 cores, os 2080 candidatos exigem **índices virtuais de 16 bits**
no DBS e em quaisquer tabelas de planos. Os índices físicos 0..63 continuam
cabendo em 8 bits. Não copie um buffer `uint8_t` de candidatos sem revisar esse
limite. A assinatura JS da seção 8 descreve o código real do Studio; estender seus
buffers para 64 cores faz parte do porte, principalmente no DBS.

Com uma estrutura C de 20 bytes por candidato (incluindo alinhamento), 136 pares
ocupam aproximadamente 2720 bytes; 2080 pares, 41600 bytes. Para largura 320,
os dois buffers float32 do Floyd na grade de pares ocupam 3888 bytes. São
estimativas do algoritmo, excluindo imagem, saída, LUTs e buffers do driver.

Normalize a paleta para RGB de 8 bits antes dos cálculos. Se o firmware guarda canais
como códigos 0..3, multiplique-os por 85. Se usa RGB565 ou outro empacotamento,
mantenha os índices finais e deixe a conversão física para o driver existente;
não grave a média virtual como uma nova entrada da paleta.

## 4. Escolha de um par sem dithering

Para os pixels de origem `L` e `R`, calcule `target = (L + R) / 2`.
Escolha o candidato de menor custo, preservando o primeiro em caso de empate:

```text
score(pair, target) = 2*(mean.r-target.r)^2
                   + 4*(mean.g-target.g)^2
                   +   (mean.b-target.b)^2
                   + penalty
```

Em `stripe`, ordene os dois índices por `brightness = 2*r + 4*g + b`, com o
menor índice como desempate. Grave a cor mais escura à esquerda e a mais clara
à direita. Mantenha a mesma orientação em todas as linhas.

Em `detail`, compare também a orientação invertida:

```text
normal  = distance(L,P[a]) + distance(R,P[b])
reverse = distance(L,P[b]) + distance(R,P[a])
```

Inverta somente se `reverse < normal`, usando os mesmos pesos `(2,4,1)`.
Essa opção pode preservar melhor contornos, mas não mantém listras tão regulares.

Se a largura for ímpar, quantize o último pixel diretamente para a paleta física.

## 5. Floyd–Steinberg na grade dos pares

A unidade de difusão é a média do par, não cada pixel físico separadamente.
Para largura W, a grade de erro tem `floor(W/2)` colunas e H linhas.

```text
para cada linha y:
    direção = +1 se y é par; -1 se y é ímpar
    visite os pares na direção da linha
    value = clamp(target + accumulatedError, 0, step * 3)
    chosen = menor score(pair, value)
    escreva os dois índices físicos do par
    error = (value - chosen.mean) * ditherStrength

    mesma linha, próxima coluna na direção:     error * 7/16
    linha seguinte, coluna oposta à direção:    error * 3/16
    linha seguinte, mesma coluna:              error * 5/16
    linha seguinte, coluna na direção:         error * 1/16
```

O limite `step * 3` é 255 para a grade SMS. Para Mega Drive use `step=34` e
limite `step * 7 = 238`. Não use o limite de MD no quantizador de SMS.

Dois buffers de erro bastam: linha atual e seguinte, cada um com
`(floor(W/2)+2)*3` componentes. Zere a próxima linha após a troca dos buffers.
Não distribua erro para fora da imagem, transparência, região protegida ou
outra paleta. Se um dos dois pixels do par não for elegível, mantenha a
quantização individual daquele par e interrompa ali a difusão na grade dos pares.

A força afeta o erro propagado. Não multiplique a cor final por essa força e
não some novamente o erro inteiro ao resultado, o que causaria realimentação.

## 6. Bayer e padrões ordenados compatíveis com listras

Um Bayer aplicado independentemente aos pixels físicos tende a criar um
quadriculado sobre as listras. A adaptação atual trabalha na grade dos pares:

1. Encontre o par-base com a regra da seção 4.
2. Ordene seus extremos por luminosidade.
3. Considere como alternativa somente pares que mantenham pelo menos um
   extremo **na mesma posição**: esquerda igual ou direita igual.
4. Projete o alvo no segmento entre as duas médias:

```text
delta = alternative.mean - base.mean
norm = weightedDot(delta, delta)
t = clamp(weightedDot(target-base.mean, delta)/norm, 0, 1)
t *= ditherStrength
```

5. Quantize `t` por `roundToEven(t * maskCellCount) / maskCellCount`.
6. Compare o custo da mistura virtual:

```text
mixed = base.mean + t * delta
cost = weightedDistance(mixed,target)
     + (1-t)*base.penalty + t*alternative.penalty
     + 0.06*t*(1-t)*norm
```

Aceite somente se melhorar estritamente o custo corrente. Depois escolha a
alternativa se `t > threshold`, com coordenadas globais na grade dos pares:

```text
threshold = (mask[y % maskHeight][pairX % maskWidth] + 0.5)
          / (max(mask) + 1)
```

Máscaras atuais, indexadas por `[y][pairX]`:

```javascript
const masks = {
  bayer2:    [[0, 2], [3, 1]],
  bayer4:    [[0, 8, 2, 10], [12, 4, 14, 6],
              [3, 11, 1, 9], [15, 7, 13, 5]],
  diagonal2: [[0, 1], [1, 0]],
  diagonal4: [[0, 2], [3, 1]],
  vertical2: [[0, 0], [1, 1]],
  vertical4: [[0, 1], [3, 2]]
};
```

As máscaras de dois níveis repetem posições na matriz. `maskCellCount` e
`max(mask)+1` são grandezas distintas na implementação atual. Não reinicie o
padrão a cada tile, se quiser reproduzir a saída do Studio.

## 7. Outros modos presentes no Studio

- **DBS:** usa uma paleta virtual das médias, uma imagem com metade da largura
  e busca de índices que reduz o erro filtrado por um kernel gaussiano 3x3.
  Ao terminar, expande cada índice virtual para o par físico. É mais caro que
  Floyd/Bayer e pode ser executado fora do microcontrolador se o orçamento for curto.
- **Blue-noise, Yliluoma, Ostromoukhov e Zhou–Fang:** primeiro executam seu
  renderer por pixel; a média de sua prévia se torna o alvo da mistura de pares.
  Isso é uma composição explícita de etapas, não um novo formato de pixel.

Para reproduzir esses modos completamente, use também `studio-kernels.js` e
`native-gamut.js`, além do renderer de pares.

## 8. Implementação executável e pontos de integração

Fontes do projeto (JavaScript sem Python em execução):

- [`pixel-renderer.js`](https://github.com/bollux78/tile-palette-studio/blob/main/pixel-renderer.js): função `pairsKernel`.
- [`studio-kernels.js`](https://github.com/bollux78/tile-palette-studio/blob/main/studio-kernels.js): máscaras, DBS e dithers auxiliares.
- [`native-core.js`](https://github.com/bollux78/tile-palette-studio/blob/main/native-core.js): montagem do pipeline e regiões protegidas.
- [`native-gamut.js`](https://github.com/bollux78/tile-palette-studio/blob/main/native-gamut.js): proteção de gamut para difusores variáveis.

Assinatura do kernel de pares, com arrays planos em ordem de linhas:

```javascript
StudioPixels.pairsKernel(
  rgb, valid, paletteIds, palettes, indices, rgbaPreview,
  height, width, paletteCount, colorsPerPalette,
  mixStrength, maxDistance, pixelOrder,
  ditherMode, ditherStrength, step, firstIndex
);
```

`rgb` é RGB float32 intercalado. `valid` é uma máscara de bytes. `paletteIds`
indica a paleta física de cada pixel. `palettes` é RGB float32 intercalado por
paleta e índice. `indices` e `rgbaPreview` são os buffers de saída pré-inicializados
pela quantização individual. Alpha não é reescrito pelo kernel de pares.

Para uma única paleta no ESP32, preencha `paletteIds` com zero e use
`paletteCount=1`. Se o formato não reserva transparência, use `firstIndex=0`.
Com transparência reservada no índice zero, use `firstIndex=1` e marque os pixels
transparentes como inválidos.

## 9. Validação do porte

Compare a implementação receptora com o Studio usando a mesma paleta física
**já escolhida**. Se cada programa escolher sua própria paleta, estará comparando
duas etapas diferentes, e não apenas o algoritmo de pares.

Casos úteis: cinza uniforme entre dois níveis; roda de cores; gradiente de pele;
linhas de um pixel; largura ímpar; alfa; distância zero; mistura zero/100%;
dither zero/100%; paleta com cores duplicadas; bordas entre regiões protegidas.

Verifique: todos os índices pertencem à paleta, alfa é preservado, não há erro
passando para outra região, padrão não reinicia em tiles e nenhuma média virtual
é gravada como se fosse uma cor física. A ordenação e o tratamento de empates
fazem parte da reprodução exata do resultado.

O código do repositório é distribuído sob a GNU GPL 3 ou posterior; veja [LICENSE](https://github.com/bollux78/tile-palette-studio/blob/main/LICENSE).

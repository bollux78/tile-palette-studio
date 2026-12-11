# Studio inteiramente em JavaScript

Mega Drive e Master System usam o mesmo pipeline nativo, preservando o seletor de
console, as opções de imagem, todos os dithers e as exportações anteriores.
Nenhuma das duas páginas carrega Pyodide, Python, NumPy, Pillow ou WebAssembly.
Os arquivos Python continuam no repositório como implementação de referência,
ferramentas de desenvolvimento e oráculo dos testes, fora do caminho de produção.
O MDread Studio não foi alterado por esta migração.

## Pipeline

| Módulo | Responsabilidade |
| --- | --- |
| `native-image.js` | PNG completo, decodificação de outros formatos pelo navegador, limpeza JPEG, recorte, brilho, contraste, nitidez, filtros de escala e PNG de saída |
| `native-random.js` | Stream PCG64 do seed 42 usado na interface, inclusive inteiros e ruído Zhou–Fang |
| `native-core.js` | Histogramas, agrupamento, paletas, prioridades/cadeados, proteção de cores e composição dos renderers |
| `native-gamut.js` | Projeção no gamut da paleta, evitando realimentação de erro impossível nos difusores variáveis |
| `pixel-renderer.js` / `studio-kernels.js` | Todos os padrões, Floyd, pares, DBS e quatro dithers avançados |
| `native-tiles.js` | Deduplicação com H/V flips e substituição visual opcional por orçamento |
| `native-assets.js` | Assets MD/SMS, CRAM, mapas, PNGs, CSV/GPL, recursos, headers e documentação |
| `native-roms.js` | ROMs estáticas e com scroll, codecs LZ e comparação de candidatos por tamanho final |
| `native-zip.js` | ZIP padrão com CRC32, nomes UTF-8 e DEFLATE nativo do navegador |
| `native-worker.js` | Quantização fora da thread da interface, sem dependências remotas |
| `native-ui.js` | Cache da preparação, controles, previews e downloads compartilhados pelas duas páginas |

Os carregadores 68000/Z80 são os mesmos, incorporados em JavaScript a partir dos
binários já validados. Nenhum compilador é executado no navegador. O custo de
rolagem em hardware não aumenta: o código executado nos consoles foi preservado.
Compressão de scroll continua limitada às condições previamente seguras; o atlas
dinâmico de SMS permanece sem compressão por quadro.

A preparação não depende do redimensionamento Canvas: Lanczos, bicúbica, bilinear
ou vizinho mais próximo são implementados explicitamente. PNG é decodificado e
codificado localmente, incluindo paletas, alfa, profundidades PNG e Adam7. Outros
formatos usam o decodificador de imagens do navegador, com suas capacidades de
formato e interpretação de cor. Não há serviço de conversão ou upload.

Os cálculos de aspecto de TV e os valores padrão não foram alterados. Encaixar,
Preencher e Centralizar mantêm as políticas anteriores. A preparação é reutilizada
quando apenas os parâmetros de quantização mudam. Decodificações atrasadas não
podem substituir um arquivo escolhido mais recentemente.

## Responsividade e disponibilidade

O Worker recebe a imagem preparada e devolve arrays nativos de índices, paletas e
prévia. Se o navegador não conseguir criar o Worker, o mesmo motor JavaScript
pode executar na thread principal, sem voltar a Python. Os buffers de resultado
são transferidos para evitar uma segunda cópia na resposta do Worker.

Depois de carregar os arquivos locais do site, a conversão e os downloads não
precisam de rede. Isso é validado com o contexto do navegador offline durante
ajustes e exportações. Não se trata de uma instalação PWA: abrir o site pela
primeira vez ainda exige acesso ao servidor que hospeda seus arquivos.

## Validação

A referência de preparação usa Pillow 10.2.0, a versão declarada pelo
`pyodide-lock.json` do Pyodide 0.27.7 usado no Studio anterior. O pin impede que
mudanças em versões posteriores do Pillow alterem o alvo dos testes.

- Núcleos de dither: comparação com os renderers Python existentes.
- Pipeline completo: fixtures com alfa, locks, prioridades e cores protegidas
  comparando paletas, mapas, índices e previews.
- Imagem: comparação dos ajustes e resamplers com Pillow, filtros e variantes PNG.
- ROMs: 11 fixtures MD/SMS, opções off/auto, totalizando 22 ROMs com os mesmos bytes
  e metadados da referência; streams dos dois compressores também idênticos.
- Execução: 68000/VDP por Unicorn e Z80/VDP, com imagem, VRAM/CRAM e movimento
  comparados; MD scroll também compara contagem de instruções durante 64 frames.
- Browser: 52 combinações de conversão/dither, quantização em Worker, alfa, grades
  de cores, ajustes, centralização, PNG, ZIP e ROMs raw/comprimidas, sem requisições
  de Python/WASM ou serviços externos.
- Regressões da interface: troca de console e fonte, português/inglês, help,
  clipboard, proporções vinculadas, paletas/cadeados, smoothing e avisos de VRAM.

A equivalência é verificada nas fixtures e na plataforma de teste. Empates de
otimização e reduções numéricas podem depender da implementação de ponto flutuante;
a soma de custos dos tiles usa acumulador double e arredondamento final float32
para evitar decisões instáveis por acumulação sequencial. As regras de hardware,
transparência e os índices de cores são sempre preservados.

A referência estável anterior está em `be9db36c24d2989d7e3ba9df70b8845ab9a5fe6e`.

'use strict'
// Portuguese is the language of the source; English comes from this table when a text is shown.
// The choice is shared with the Palette Studio. File and album names are never translated.
// {} keeps a piece as it is, {t} translates it too. Two spaces in a row become a wide gap.
const ENGLISH={
"MDMusic Studio":"MDMusic Studio",
"Chips suportados":"Supported chips",
"＋ Arraste músicas, pastas ou ZIP":"＋ Drop songs, folders or a ZIP",
"Adicionar pasta":"Add folder",
"Cada pasta adicionada vira um álbum, incluindo as subpastas. Num ZIP, cada pasta com músicas vira um álbum. PNG, JPG ou GIF na pasta vira capa de 40×40 pixels. No Mega Drive, use ← → para escolher o álbum e A para tocar.":"Each folder you add becomes an album, including its subfolders. In a ZIP, each folder with songs becomes an album. A PNG, JPG or GIF in the folder becomes a 40×40 pixel cover. On the Mega Drive, use ← → to choose the album and A to play.",
"Onde achar músicas":"Where to find music",
"VGMRips · por chip de som":"VGMRips · by sound chip",
"SMS Power! · VGMs de Master System e Game Gear":"SMS Power! · Master System and Game Gear VGMs",
"Chiptune App":"Chiptune App",
"Playlist":"Playlist",
"Limpar":"Clear",
"Baixar as músicas":"Download the songs",
"As mesmas músicas da playlist, já com o som do Mega Drive, para ouvir fora da ROM.":"The same songs of the playlist, already with the Mega Drive sound, to play outside the ROM.",
"VGM · players de computador e celular":"VGM · computer and phone players",
"XGC · driver XGM":"XGC · XGM driver",
"XG2 · driver XGM2":"XG2 · XGM2 driver",
"Samples em WAV":"Samples as WAV",
"Baixar músicas .zip":"Download songs .zip",
"Preparando músicas…":"Preparing songs…",
"Músicas prontas.":"Songs ready.",
"Escolha pelo menos um formato para o pacote.":"Choose at least one format.",
"Compactando o pacote…":"Compressing the package…",
"ROM acima de 4 MiB no emulador":"ROM above 4 MiB in the emulator",
"emulador: escritas demais":"emulator: too many writes",
"Erro ao carregar o emulador.":"Could not load the emulator.",
"os samples não couberam no driver":"the samples did not fit the driver",
"samples demais para o driver XGM2":"too many samples for the XGM2 driver",
"samples sem uso":"unused samples",
"VGM feito aqui, com o PCM já misturado: use o XG2 ou o XGC da mesma música":"VGM made here, with the PCM already mixed: use the XG2 or XGC of the same song",
"som de bateria desconhecido":"unknown drum sound",
"a música usa {} samples e o driver XGM aceita 63":"the song uses {} samples and the XGM driver takes 63",
"programas MIDI {} tocam em FM para caber no driver":"MIDI programs {} play in FM to fit the driver",
"Gerando músicas · {}%":"Making songs · {}%",
"Pacote · música {} de {} · {}":"Package · song {} of {} · {}",
"Cartucho":"Cartridge",
"Nome da ROM":"ROM name",
"Capacidade":"Capacity",
"Engine MIDI":"MIDI engine",
"06E · PCM por playlist":"06E · PCM per playlist",
"Stub MIDI personalizado":"Custom MIDI stub",
"Use o stub MIDI 04G (384 KiB) ou 06E (256 KiB), sem músicas, privado ou modificado. O arquivo fica apenas no seu navegador.":"Use a private or modified 04G (384 KiB) or 06E (256 KiB) MIDI stub, without songs. The file stays in your browser.",
"Importar stub .bin":"Import .bin stub",
"Usando o stub público.":"Using the public stub.",
"Restaurar stub público":"Restore public stub",
"Banco FM inicial":"Initial FM bank",
"Avançado · instrumentos PCM":"Advanced · PCM instruments",
"Fluid por padrão. Bateria sempre em PCM.":"Fluid by default. Drums are always PCM.",
"Usar Fluid":"Use Fluid",
"Compactar playlists grandes":"Compact large playlists",
"Se houver mais de 12 MIDIs e o PCM completo não couber em uma ROM, reduz caudas PCM e níveis de intensidade para caber mais faixas por ROM. Desmarque para preservar os samples completos. A opção SSF permite até 512 faixas por cartucho de 8 ou 15 MiB.":"With more than 12 MIDIs whose full PCM does not fit in one ROM, shortens PCM tails and reduces velocity levels to fit more songs per ROM. Uncheck to keep the full samples. SSF allows up to 512 songs on an 8 or 15 MiB cartridge.",
"Versões de VGM na ROM. A original vai sempre. Desmarque para fazer ROMs menores ou com mais músicas.":"VGM versions in the ROM. The original is always included. Uncheck to make smaller ROMs or fit more songs.",
"Músicas gravadas em PCM":"Songs recorded as PCM",
"São as que viram um PCM só (chips \"GRAVADO\", MP3, WAV e OGG). Ocupam muito espaço, como um MP3. Desmarque para gerar a ROM sem elas; continuam na lista.":"These become a single PCM recording (\"RECORDED\" chips, MP3, WAV and OGG). They take a lot of space, like an MP3. Uncheck to build the ROM without them; they stay in the list.",
"VGM · versão ao ligar o console":"VGM · version at power-on",
"Enhanced 2 (SN7) · Enhanced nos demais":"Enhanced 2 (SN7) · Enhanced for the others",
"No Mega Drive, aperte A na faixa que está tocando para trocar. FM ENHANCED (Mega Drive e Master System) usa a bateria PCM da Fluid no lugar da bateria FM. No SN7, o nível 1 segue o dega, com instrumentos FM e eco, e o nível 2 soma a bateria da Fluid. Músicas com loop tocam duas vezes antes da próxima.":"On the Mega Drive, press A on the song that is playing to switch. FM ENHANCED (Mega Drive and Master System) plays Fluid's PCM drums instead of the FM drums. For the SN7, level 1 follows dega, with FM instruments and echo, and level 2 adds the Fluid drums. Songs that loop play twice before the next one.",
"Imagem do álbum como fundo":"Album picture as background",
"A imagem que veio na pasta do álbum aparece escurecida atrás das músicas dele, além da capa pequena.":"The picture found in the album folder is shown darkened behind its songs, as well as in the small cover.",
"Fundo dos álbuns sem imagem":"Background for albums without a picture",
"PCB escuro":"Dark PCB",
"Clássico":"Classic",
"Sua imagem…":"Your picture…",
"Preto, sem imagem":"Black, no picture",
"Escolher imagem":"Choose picture",
"Prévia do papel de parede":"Wallpaper preview",
"Brilho":"Brightness",
"A imagem preenche a área da lista (304×112) sem distorcer. O que sobra é cortado por igual dos dois lados. Menos brilho deixa os nomes mais fáceis de ler. Ela fica só no seu navegador e na sua ROM.":"The picture fills the list area (304×112) without distortion. Any excess is cropped equally from both sides. Lower brightness makes the names easier to read. It stays in your browser and in your ROM only.",
"Visual no player":"Visuals in the player",
"Cinco cenas que se movem com as notas da música, na tela do player (C + B). Use ↑ ↓ para trocar de cena. Ocupa uns 100 KiB, mais uns 10% das músicas. Só em ROMs de até 4 MiB; MIDI mantém a tela dele.":"Five scenes that move with the notes of the song, on the player screen (C + B). Use ↑ ↓ to change the scene. Takes about 100 KiB, plus about 10% of the songs. Only in ROMs up to 4 MiB; MIDI keeps its own screen.",
"No console, C + ↑ ou ↓ muda o volume do FM e do PSG em passos de 3 dB, na hora (segure para repetir), sem mexer nos samples.":"On the console, C + ↑ or ↓ changes the FM and PSG volume in 3 dB steps, instantly (hold to repeat), without touching the samples.",
"ROM do YMF278B (MoonSound)":"YMF278B ROM (MoonSound)",
"Quase todas as músicas de YMF278B (OPL4) usam os samples da ROM YRW801 da Yamaha, que não vem no site. Carregue a sua yrw801.rom (2 MiB) antes de adicionar as músicas. O arquivo fica apenas no seu navegador.":"Almost every YMF278B (OPL4) song uses the samples of Yamaha's YRW801 ROM, which is not included in the site. Load your own yrw801.rom (2 MiB) before adding the songs. The file stays in your browser.",
"Importar yrw801.rom":"Import yrw801.rom",
"Nenhuma ROM carregada.":"No ROM loaded.",
"Remover do navegador":"Remove from browser",
"Conversão de WAV, MP3 e OGG":"WAV, MP3 and OGG conversion",
"Escolha antes de adicionar arquivos. Mono. DPCM-HQ ocupa metade do espaço do PCM na mesma frequência, com perdas.":"Choose before adding files. Mono. DPCM-HQ takes half the space of PCM at the same rate, with some loss.",
"Formato na ROM":"Format in the ROM",
"Frequência e bitrate":"Sample rate and bitrate",
"VGM e VGZ de Mega Drive viram XG2. Master System também vira XG2: o PSG toca direto e o FM Unit (YM2413) é traduzido para o YM2612, com a percussão em PCM. Sega CD vira XGC experimental. VGM de outros sistemas entra de três jeitos. Chips FM e de tom (YM2151, YM2203, YM2608, YM2610, OPL, NES, Game Boy, PC Engine, SCC, AY, SAA1099, WonderSwan, Virtual Boy, Atari Lynx, POKEY, MSM5232, K005289) viram notas do YM2612 e do PSG. Se a placa também tem um chip de samples, essa parte vai junto como uma trilha no DAC. Os demais (QSound, C352, SCSP e outros) são gravados em PCM, uma volta da música. As trilhas gravadas ocupam cerca de 0,8 MiB por minuto. A combinação de vozes e o uso do canal FM6 podem alterar a música. Use ↓ para salvar uma faixa convertida para o SD.":"Mega Drive VGM and VGZ become XG2. Master System also becomes XG2: the PSG plays directly and the FM Unit (YM2413) is translated to the YM2612, with PCM percussion. Sega CD becomes experimental XGC. VGMs from other systems are handled in three ways. FM and tone chips (YM2151, YM2203, YM2608, YM2610, OPL, NES, Game Boy, PC Engine, SCC, AY, SAA1099, WonderSwan, Virtual Boy, Atari Lynx, POKEY, MSM5232, K005289) become YM2612 and PSG notes. If the board also has a sample chip, that part goes along as a track on the DAC. The others (QSound, C352, SCSP and more) are recorded as PCM, one pass of the song. Recorded tracks take about 0.8 MiB per minute. Merging voices and using channel FM6 may change the music. Use ↓ to save a converted song for your SD card.",
"Gerar ROM .bin":"Build .bin ROM",
"Processamento local ·":"Runs in your browser ·",
"Studio MIDI clássico":"Classic MIDI Studio",
"Créditos":"Credits",
"Direcional · Selecionar A · Tocar B · Tela C · Pausa C + direcional · Loop e volume C + B · Player Start · Ajuda":"D-pad · Select  A · Play  B · Screen  C · Pause  C + D-pad · Loop and volume  C + B · Player  Start · Help",
"Com MIDI A + ← → · Banco FM A + ↑ ↓ · Volume FM B + ↑ ↓ · Volume PCM C + ← → · Saltar 10 s":"With MIDI  A + ← → · FM bank  A + ↑ ↓ · FM volume  B + ↑ ↓ · PCM volume  C + ← → · Skip 10 s",
"Testar ROM · Mega Drive":"Test ROM · Mega Drive",
"Fechar":"Close",
"Genesis Plus GX · Teclado: setas · A/S/F = A/B/C · Q/W/E = X/Y/Z · Enter = Start · Espaço = Mode. Clique na tela para ativar áudio e controles.":"Genesis Plus GX · Keyboard: arrows · A/S/F = A/B/C · Q/W/E = X/Y/Z · Enter = Start · Space = Mode. Click the screen to enable sound and controls.",
// Player list and results
"Piano":"Piano","Piano brilhante":"Bright piano","Piano elétrico de cauda":"Electric grand piano","Sinos":"Tubular bells","Violão nylon":"Nylon guitar","Violão aço":"Steel guitar","Tímpanos":"Timpani",
"Stub local: {} · {} bancos FM":"Local stub: {} · {} FM banks",
"Stub local: {} · {} bancos FM · 128 faixas em 4 MiB; 512 em SSF":"Local stub: {} · {} FM banks · 128 songs in 4 MiB; 512 in SSF",
"Playlist · {}":"Playlist · {}",
"Playlist · {} · {} fora da ROM":"Playlist · {} · {} left out of the ROM",
"Arquivos soltos":"Loose files",
"· {} faixas · {}":"· {} songs · {}",
"GRAVADO":"RECORDED",
"· fora da ROM":"· not in the ROM",
"Duração de uma passagem":"Length of one pass",
"Salvar para SD":"Save for SD card","Mover":"Move","Excluir":"Remove",
"Estimativa mínima · {}":"Minimum estimate · {}",
"Ocupação real · {}":"Space used · {}",
"Adicione faixas para montar a ROM.":"Add songs to build the ROM.",
"▶ Testar ROM":"▶ Test ROM",
"Emulador Mega Drive":"Mega Drive emulator",
"Abrindo ZIP…":"Opening ZIP…",
"Nenhum arquivo compatível encontrado.":"No supported file found.",
"capa ignorada: {t}":"cover ignored: {t}",
"Arquivo acima de 64 MiB":"File larger than 64 MiB",
"Preparando músicas · {} de {} · {}":"Preparing songs · {} of {} · {}",
"Falha ao ler pasta. {t}":"Could not read the folder. {t}",
"Stub local carregado.":"Local stub loaded.",
"ROM carregada. Fica guardada neste navegador.":"ROM loaded. It is kept in this browser.",
"ROM carregada só para esta visita.":"ROM loaded for this visit only.",
"ROM do YMF278B carregada. Agora adicione as músicas.":"YMF278B ROM loaded. Now add the songs.",
"Gerando ROM · {}":"Building ROM · {}",
"Gerar novamente · 100%":"Build again · 100%",
"ROM pronta. Teste ou baixe o cartucho abaixo.":"ROM ready. Test or download the cartridge below.",
"Playlist dividida em {} ROMs. Teste ou baixe cada parte abaixo.":"Playlist split into {} ROMs. Test or download each part below.",
"{} álbum ficou com o fundo padrão: na ROM SSF o espaço para imagens é menor.":"{} album got the default background: SSF ROMs have less room for pictures.",
"{} álbuns ficaram com o fundo padrão: na ROM SSF o espaço para imagens é menor.":"{} albums got the default background: SSF ROMs have less room for pictures.",
// Progress
"Montando a playlist…":"Assembling the playlist…",
"Preparando download…":"Preparing download…",
"Carregando player…":"Loading player…",
"Carregando player e bancos PCM…":"Loading player and PCM banks…",
"Carregando bancos PCM…":"Loading PCM banks…",
"Lendo SoundFont…":"Reading SoundFont…",
"Preparando instrumentos MIDI…":"Preparing MIDI instruments…",
"Montando cartucho…":"Assembling cartridge…",
"Gravando faixa {} de {}…":"Writing song {} of {}…",
"Finalizando cartucho…":"Finishing cartridge…",
"Ajustando ROM única · faixa {} de {}":"Fitting a single ROM · song {} of {}",
"{} · Ajustando ROM única · faixa {} de {}":"{} · Fitting a single ROM · song {} of {}",
"Verificando PCM completo · faixa {} de {}":"Checking full PCM · song {} of {}",
"Preparando faixa {} de {}…":"Preparing song {} of {}…",
"Bancos MIDI prontos.":"MIDI banks ready.",
// Errors
"Falha ao buscar {}":"Could not download {}",
"Stub incompatível: use MIDI 04G (384 KiB) ou 06E (256 KiB), sem músicas.":"Incompatible stub: use MIDI 04G (384 KiB) or 06E (256 KiB), without songs.",
"Configuração de bancos do stub incompatível.":"Incompatible bank setup in the stub.",
"Banco FM {} inválido.":"Invalid FM bank {}.",
"Banco PCM 04G inválido.":"Invalid 04G PCM bank.",
"Código do stub incompatível com a integração MDMusic.":"The stub code is not compatible with MDMusic.",
"Engine MIDI diferente da do stub selecionado.":"The MIDI engine is not the one of the selected stub.",
"Stub MIDI maior que o formato suportado.":"MIDI stub larger than the supported format.",
"Stub incompatível":"Incompatible stub",
"Stub incompatível com MDMidi Studio 04/05.":"Stub not compatible with MDMidi Studio 04/05.",
"Taxa DPCM-HQ inválida":"Invalid DPCM-HQ rate",
"VGZ expandido acima de 32 MiB":"Unpacked VGZ larger than 32 MiB",
"Cabeçalho VGM inválido ou VGM acima de 32 MiB":"Invalid VGM header or VGM larger than 32 MiB",
"Offset de dados VGM inválido":"Invalid VGM data offset",
"VGM inválido ou maior que 32 MiB.":"VGM invalid or larger than 32 MiB.",
"VGM incompleto":"Incomplete VGM",
"VGM incompleto ou sem PSG":"VGM incomplete or without PSG",
"VGM truncado ou inválido":"VGM truncated or invalid",
"chips sem tradução":"chips without a translation",
"PWM: {t}":"PWM: {t}",
"música sem som no emulador":"the song is silent in the emulator",
"XGC inválido":"Invalid XGC","Tabela XGC inválida":"Invalid XGC table","XGC truncado":"Truncated XGC","Quadro XGC inválido":"Invalid XGC frame","XGC sem fim":"XGC without an end","XGC acima do limite":"XGC over the size limit",
"XG2 incompatível":"Incompatible XG2","XG2 truncado":"Truncated XG2","XG2 muito longo":"XG2 too long","XG2 referência":"XG2 reference","XG2 acima do limite":"XG2 over the size limit",
"loop XGM2":"XGM2 loop","loop XGC":"XGC loop","amostras XGM2":"XGM2 samples","quadro XGM2 muito longo {}":"XGM2 frame too long {}",
"Use MOD ProTracker de 4 canais":"Use a 4-channel ProTracker MOD","Amostra MOD acima de 64 KiB":"MOD sample larger than 64 KiB","MOD truncado":"Truncated MOD","MOD fluxo":"MOD flow","MOD padrão":"MOD pattern",
"WAV RIFF inválido":"Invalid RIFF WAV","WAV truncado":"Truncated WAV","Use WAV PCM de 8/16/24/32 bits ou float32":"Use 8/16/24/32-bit PCM or float32 WAV",
"Duração WAV fora do limite":"WAV length out of range","Duração de áudio fora do limite":"Audio length out of range","Duração DPCM-HQ fora do limite":"DPCM-HQ length out of range",
"Áudio inválido ou codec não suportado pelo navegador":"Invalid audio, or codec not supported by the browser","Áudio maior que 15 MiB após conversão":"Audio larger than 15 MiB after conversion",
"Formato desconhecido":"Unknown format",
"Conflito na ROM: {t} sobre {t}":"Conflict in the ROM: {t} over {t}",
"Dados alterados na ROM: {t}":"Data changed in the ROM: {t}",
"Selecione de 1 a {} músicas":"Select 1 to {} songs","Selecione de 1 a 128 faixas.":"Select 1 to 128 songs.",
"Limite de faixas.":"Too many songs.","Limite de 128 faixas.":"The limit is 128 songs.",
"Núcleo inválido":"Invalid core","Controle MIDI incompatível":"Incompatible MIDI control","Ordem MIDI inválida":"Invalid MIDI order",
"MIDI excede janela SSF":"MIDI does not fit in the SSF window","MIDI excede janela de 4 MiB":"MIDI does not fit in the 4 MiB window",
"ROM cheia":"ROM full","ROM cheia: metadados e capas":"ROM full: metadata and covers","A ROM ultrapassa 4 MiB.":"The ROM is over 4 MiB.",
"Faixa acima de 2 MiB":"Song larger than 2 MiB","Espaço do papel de parede ocupado":"The wallpaper space is taken","sem espaço para o visual":"no room for the visuals",
"O conversor excedeu 120 segundos.":"The converter took more than 120 seconds.","Erro ao carregar o conversor.":"Could not load the converter.",
"Capa não tem 40×40 pixels":"The cover is not 40×40 pixels","Capa inválida":"Invalid cover","Nome excede limite":"Name too long",
"Imagem acima de 32 MiB":"Picture larger than 32 MiB","Imagem não pôde ser decodificada":"The picture could not be decoded","Imagem sem dimensões":"Picture without dimensions","Imagem de fundo com tamanho errado":"Background picture with the wrong size",
"A imagem não pôde ser aberta. Use PNG, JPG, GIF ou WebP.":"The picture could not be opened. Use PNG, JPG, GIF or WebP.",
"Papel de parede indisponível":"Wallpaper unavailable","Papel de parede inválido":"Invalid wallpaper","Papel de parede: erro ao comprimir":"Wallpaper: compression error",
"Programa {} fora da Fluid compacta. Retire-o da lista PCM ou use uma SF2 personalizada.":"Program {} is not in the compact Fluid. Remove it from the PCM list or use a custom SF2.",
"Falha ao carregar Fluid {}. Tente novamente.":"Could not load Fluid {}. Try again.","Banco Fluid inválido.":"Invalid Fluid bank.","Fluid sem amostra para programa {}, nota {}.":"Fluid has no sample for program {}, note {}.",
"comando VGM {} sem suporte":"VGM command {} not supported","comando {} sem suporte":"command {} not supported","comando {} não suportado":"command {} not supported","comando truncado":"truncated command",
"Master System FM · {t}":"Master System FM · {t}","Master System PSG · {t}":"Master System PSG · {t}","PSG duplo · {t}":"Dual PSG · {t}","Sega CD · {t}":"Sega CD · {t}",
"clock do YM2413 incompatível":"incompatible YM2413 clock","PSG incompatível com Sega":"PSG not compatible with Sega","clock PSG não compatível com Sega":"PSG clock not compatible with Sega","variante de PSG não compatível com Sega":"PSG variant not compatible with Sega","clock não compatível com Sega":"clock not compatible with Sega","PSG duplo ou variante incompatível":"dual PSG or incompatible variant","MSX (AY-3-8910) não é compatível":"MSX (AY-3-8910) is not compatible",
"faixa muito longa":"song too long","{} · faixa muito longa":"{} · song too long","VRC7 não é compatível":"VRC7 is not compatible","dois YM2413 não são compatíveis":"two YM2413 are not compatible","papel de parede":"wallpaper","loop inválido":"invalid loop","wait inválido":"invalid wait","{} sem clock no cabeçalho":"{} without a clock in the header",
"emulador {}":"emulator {}","emulador não abriu a música ({})":"the emulator could not open the song ({})","trilha de samples acima de 2 MiB":"sample track larger than 2 MiB",
"falta a ROM de samples do YMF278B. Carregue a sua yrw801.rom em \"ROM do YMF278B (MoonSound)\" e adicione a música de novo.":"the YMF278B sample ROM is missing. Load your yrw801.rom under \"YMF278B ROM (MoonSound)\" and add the song again.",
"A yrw801.rom tem exatamente 2 MiB; este arquivo tem {}.":"yrw801.rom is exactly 2 MiB; this file has {}.","Este arquivo não parece ser a yrw801.rom.":"This file does not look like yrw801.rom.",
"RF duplo":"dual RF","RAM de amostras ausente":"sample RAM missing","transferência":"transfer","banco dinâmico ou incompatível":"dynamic or incompatible bank","banco fora da RAM":"bank outside the RAM","DAC do YM simultâneo":"YM DAC in use at the same time","RF desativado durante disparo":"RF disabled during a note","sem notas RF válidas":"no valid RF notes","limite de amostras":"sample limit","mais de 63 instrumentos":"more than 63 instruments","nota sustentada acima de 30 s":"note held for more than 30 s",
"Divisão MIDI inválida.":"Invalid MIDI division.","VLQ truncado.":"Truncated VLQ.","VLQ inválido.":"Invalid VLQ.","Meta MIDI truncado.":"Truncated MIDI meta event.","SysEx truncado.":"Truncated SysEx.","Evento MIDI inválido.":"Invalid MIDI event.","Nota truncada.":"Truncated note.","Faixa excede 65535 quadros.":"Song longer than 65535 frames.",
"Selecione SF2 descompactada.":"Select an uncompressed SF2.","SF2 truncada.":"Truncated SF2.","SF2 sem {}":"SF2 without {}","SF3 não suportada.":"SF3 is not supported.","SF2 sem preset {} nota {}":"SF2 without preset {} note {}",
"MIDIs e tabelas excedem o espaço disponível. Use várias ROMs.":"The MIDIs and tables do not fit in the available space. Use several ROMs.",
"A playlist não coube em 4 MiB mesmo com só a bateria em PCM e caudas reduzidas. Use Qualidade máxima para dividir em ROMs ou remova faixas.":"The playlist did not fit in 4 MiB even with PCM drums only and shorter tails. Split it into ROMs or remove songs.",
"Núcleo incompatível com playlist de 512 faixas":"Core not compatible with a 512-song playlist","Núcleo incompatível com interface gráfica: {}":"Core not compatible with the graphical interface: {}","Núcleo incompatível com SSF MIDI":"Core not compatible with SSF MIDI",
"Cabeçalho MIDI inválido.":"Invalid MIDI header.","Formato MIDI não suportado (0/1, até 32 trilhas).":"MIDI format not supported (0/1, up to 32 tracks).","Chunk MTrk ausente.":"MTrk chunk missing.","MIDI truncado.":"Truncated MIDI.","Dados extras após o último MTrk.":"Extra data after the last MTrk.",
"Banco MDP2 inválido.":"Invalid MDP2 bank.","Endereço PCM inválido.":"Invalid PCM address.","Amostra MDP2 inválida.":"Invalid MDP2 sample.","14,7 kHz requer 05C.":"14.7 kHz requires 05C.","Banco FM inválido.":"Invalid FM bank.","Endereço de banco inválido.":"Invalid bank address.","Tamanho de banco inválido.":"Invalid bank size.","06E requer planejamento PCM.":"06E requires PCM planning.","06E usa SF2 original, não MDP.":"06E uses the original SF2, not MDP.","Banco MDF1/MDP1/MDP2 inválido.":"Invalid MDF1/MDP1/MDP2 bank.","CRC inválido no banco.":"Invalid CRC in the bank.","Use banco MDP2 no motor 05, ou MDP1 no motor 04.":"Use an MDP2 bank on engine 05, or MDP1 on engine 04.","Programa PCM inválido.":"Invalid PCM program.","Endereço de amostra inválido.":"Invalid sample address.","MDP2 requer motor 05.":"MDP2 requires engine 05.","Não há slots disponíveis.":"No free slots.","Não há espaço para este banco PCM.":"No room for this PCM bank.",
"amostra {}":"sample {}","amostras demais":"too many samples","Tabela de samples":"Sample table",
"Área gráfica ocupada no stub":"The graphics area of the stub is taken","Arte incompatível":"Incompatible art","Área da ajuda ocupada no stub":"The help area of the stub is taken","Texto longo":"Text too long",
"Player incompatível com transição suave: {}":"Player not compatible with smooth transitions: {}","Patch de vídeo inválido":"Invalid video patch","Área de vídeo ocupada":"The video area is taken","Player 06E incompatível com SSF":"06E player not compatible with SSF","Player 04G incompatível com SSF":"04G player not compatible with SSF","Banco PCM fora da janela SSF":"PCM bank outside the SSF window",
"ZIP inválido ou incompleto":"Invalid or incomplete ZIP","ZIP64 sem suporte":"ZIP64 is not supported","ZIP danificado":"Damaged ZIP","ZIP com senha":"ZIP with a password","ZIP incompleto":"Incomplete ZIP","compressão ZIP sem suporte":"ZIP compression not supported","ZIP acima de 256 MiB":"ZIP larger than 256 MiB","conteúdo grande demais":"contents too large","nenhuma música compatível dentro do ZIP":"no supported songs inside the ZIP"
}
const LANGUAGE_FORMS=Object.entries(ENGLISH).filter(([k])=>k.includes('{')).sort((a,b)=>b[0].length-a[0].length).map(([k,v])=>[RegExp('^'+k.split(/\{t?\}/).map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('(.+?)')+'$'),v])
let language='pt'
try{if(localStorage.getItem('studio-language')==='en')language='en'}catch{}
function toEnglish(s){
 const [,a,core,z]=/^(\s*)([^]*?)(\s*)$/.exec(s),key=core.replace(/\s+/g,' ')
 if(!core)return s
 if(Object.hasOwn(ENGLISH,key))return a+ENGLISH[key].replace(/ {2}/g,' \u00a0 ')+z
 for(const [form,out] of LANGUAGE_FORMS){
  const m=form.exec(core);if(!m)continue
  let i=0;return a+out.replace(/\{(t?)\}/g,(_,t)=>t?toEnglish(m[++i]):m[++i]).replace(/^· 1 songs/,'· 1 song').replace(/(\d),(\d\d MiB)/g,'$1.$2')+z
 }
 const cut=core.lastIndexOf(' — ')
 return cut>0?a+core.slice(0,cut+3)+toEnglish(core.slice(cut+3))+z:s.replace(/(\d),(\d\d MiB)/g,'$1.$2')
}
const say=s=>language==='en'?s.split('\n').map(toEnglish).join('\n'):s
// The element remembers its Portuguese text, so that it follows a change of language.
function show(el,s){el.dataset.say=s;el.textContent=say(s);return el}
function showTitle(el,s){el.dataset.sayTitle=s;el.title=say(s);return el}
const words=s=>show(document.createElement('bdi'),s)
;(()=>{
 const texts=[],marks=[],walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 for(let n;n=walker.nextNode();)if(n.nodeValue.trim()&&!n.parentElement.closest('script,style'))texts.push([n,n.nodeValue])
 for(const a of ['aria-label','title','placeholder'])for(const el of document.querySelectorAll('['+a+']'))marks.push([el,a,el.getAttribute(a)])
 const picker=document.createElement('span');picker.className='language-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Idioma / Language')
 const flags={
 pt:'<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" fill="#009c3b"/><path d="M14 2 26 10 14 18 2 10Z" fill="#ffdf00"/><circle cx="14" cy="10" r="5" fill="#002776"/><path d="M9 8.7q5-1 10 3" fill="none" stroke="white" stroke-width="1.1"/></svg>',
 en:'<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" fill="#012169"/><path d="m0 0 28 20m0-20L0 20" stroke="white" stroke-width="4"/><path d="m0 0 28 20m0-20L0 20" stroke="#c8102e" stroke-width="1.6"/><path d="M14 0v20M0 10h28" stroke="white" stroke-width="7"/><path d="M14 0v20M0 10h28" stroke="#c8102e" stroke-width="4"/></svg>'}
 function apply(){
  document.documentElement.lang=language==='en'?'en':'pt-BR'
  for(const [n,s] of texts)n.nodeValue=say(s)
  for(const [el,a,s] of marks)el.setAttribute(a,say(s))
  for(const el of document.querySelectorAll('[data-say]'))el.textContent=say(el.dataset.say)
  for(const el of document.querySelectorAll('[data-say-title]'))el.title=say(el.dataset.sayTitle)
  for(const b of picker.children)b.setAttribute('aria-pressed',String(b.dataset.language===language))
 }
 for(const [code,label] of [['pt','Português'],['en','English']]){
  const b=document.createElement('button');b.type='button';b.dataset.language=code;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=flags[code]
  b.onclick=()=>{language=code;try{localStorage.setItem('studio-language',code)}catch{}apply()};picker.append(b)
 }
 document.querySelector('header>small').append(picker)
 addEventListener('storage',e=>{if(e.key==='studio-language'){language=e.newValue==='en'?'en':'pt';apply()}})
 apply()
})()

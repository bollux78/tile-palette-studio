# MDMusic 05EJ
- Base: approved 05EG (4771c3fe02647bb77ec4c7000421f645dc3357ee). No changes to audio driver cores. Cover conversion center-crops to a square before scaling to fill all 25 tiles. It uses the original Tile Palette Studio Diagonal2 algorithm at 35%, automatically, with the existing single cover palette.
- Approved SGDK artwork: 320×224, 179 source tiles, palettes 0–1 used in art. 214 unique compiled art tiles, padded to 226. Palette 2 gray text, palette 3 independent cover. Cover 40×40 at x34..38, y3..7; VRAM $9c40..$9f5f.
- 14 list rows x2..38 (37 chars), cursor x1, no scrollbar; 29-char album/title, 37-char footer, header status/version use compact 4×6 glyphs within the red field, no diagonal overlap. Loop marker no longer shown. B toggles display in playlist without stopping sound; START preserves native detailed player.
- MOD visualizer reads actual channel levels; other formats show a rotating playback indicator (not amplitude), freezes on pause. Covers override both. GIF initial frame only; folder cover priority cover/folder/front/album/capa, then natural filename order.
- Test commands (repo root): node mdmusic/tool/demo05ef.cjs; node mdmusic/tool/check05ef.cjs. Demo is original music/abstract artwork and contains MOD/no cover, MIDI/cover, WAV/no cover. Musashi VDP harness passed with both 04G/06E; checks GUI, cover/palette, B, pause, detail, 512-track SSF metadata. 05EG was approved on real hardware. 05EH passed both Musashi VDP harnesses and exact Diagonal2 pixel parity with the shared Studio kernel on gradient, solid, black and alpha samples. 05EH cover appeared on real hardware with letterboxing; 05EI removes generated letterboxing. 05EI cover fill approved on real hardware.
- Next: confirm browser emulation audio/playback. True per-channel meters on non-MOD engines remain an enhancement. A packed 6px body font would increase the playlist to 49 characters but is a separate renderer experiment.

- Web-only preview: per-ROM Testar ROM button, lazy iframe, pinned EmulatorJS 4.2.3 / Genesis Plus GX, direct local File handoff, close tears down instance; original downloads and ROM firmware 05EI unchanged. Test: node mdmusic/tool/check-preview.cjs. Browser playback demonstrated by user. Explicit segaMD system and segaCD control-label scheme fix the 4.2.3 shared-core detection bug (SMS two-button menu); identical six-button Mega Drive mapping. Control fix pending user confirmation.
- Preview keyboard defaults: A/S/F for Mega Drive A/B/C, Q/W/E for X/Y/Z, Enter/Space for Start/Mode, arrows unchanged. Original RetroPad gamepad bindings preserved.

## 05EJ: YM2413 and SN76489 (approved on real hardware 2026-12-22)
- YM2413 VGM (Master System FM Unit) -> native XGC. fm2413.js: operator maths is equivalent, so OPLL registers map to OPN2 (attack +4, other rates +3, 0.75 dB TL, KSR->KS 2/0). Up to 6 voices plus rhythm: FM1, 2, 4, 5 and two 2-op voices on FM3 special mode; rhythm rendered to 14 kHz PCM. Up to 7 voices without rhythm; more than that steals the quietest one. Half-sine instruments (1, 8, 10, 11) use fitted settings (OPLL_FIT).
- SN76489 VGM: two versions in ROM. Original is byte-identical to 05EI. Enhanced (sn7-enhance.js) follows Dega's Enhance PSG: tone 1 -> FM1 synth (DMXOPN2 2), tone 2 -> FM2 bass one octave down (Wohlstand XG 39), echo of both 6 frames later at -8.5 dB on FM4/FM5; tone 3 and noise stay on the PSG. Kick/tom -> FM3 with one frame of noise, snare = real noise + FM6 body. A new note is a volume rise of more than 2 steps, as in Dega. See below for the version table.
- Player: A on the song already playing (list) or A in the detailed player swaps the version and restarts the song. Hooks in tool/skin.py: alt, swap, aplay, load, footertext, chiptext.
- Test: node mdmusic/tool/test-sn7.cjs

## Experiment 05EJ-FLUID (not yet approved on real hardware)
- A cycles the versions of the playing VGM song: FM / FM ENHANCED (YM2612 and YM2413), SN7 ORIGINAL / ENHANCED 1 (Dega style) / ENHANCED 2 (1 + Fluid drums). Original data is unchanged.
- Version table: song+61 = number of enhanced versions, song+8 = table in the fixed bank: name0.l, then address.l, size.l, name.l each. $fffa2a = chosen version, $11006 = at power on. RAM $fffa2c..$fffa50 holds the composed footer. Hooks in tool/skin.py: alt, level, swap, aplay, load, footertext, chiptext, chiptext3.
- drum-pcm.js: Fluid drums of the MIDI engine as XGM/XGM2 samples, one per 2 dB step. The MIDI driver itself cannot run beside XGM. drumMix premixes overlapping hits on one channel: the XGM2 driver lags on dense songs with two or three.
- fm-drums.js: renders each YM2612 patch and classifies it (decay, noise, low energy, pitch use). fm-enhance.js: mutes those notes, moves FM6 melodies to a drum-only channel or lends idle channels note by note (the DAC silences FM6), converts with SGDK and inserts PCM commands. The driver always unpacks: xg2Pack follows XGCPacker rules.
- VGMs without samples that SGDK rejects (frame too long) fall back to a direct XGC (mdXGC).
- PSG VGMs with the Game Gear stereo command ($4F) are accepted.
- Noise drum classes were checked against the FM Unit rhythm of the same songs: Golvellius (used for tuning) 99%, Wonder Boy III 96%, Double Dragon 86%, Phantasy Star 79%.
- Test: node mdmusic/tool/test-sn7.cjs
- Second round (2026-12-23, after the user's first listening; still not approved on hardware):
  - DAC output follows FM6 panning ($B6). Enhanced versions force both sides; before, songs with FM6 on one side played the Fluid drums there.
  - fm-drums.js follows the pitch until the next note, not only while the key is down (Elemental Master releases drums after one frame), and recognises drum channels: several sounds taking turns, each with its own pitch or slide. Collection of 1663 VGMs: songs with FM drums found 628 -> 722.
  - Two channels playing the same hits: one is muted without a second Fluid hit (g.layer).
  - Extra Fluid pieces: six toms by pitch (fluidToms), second snare, side stick, ride. YM2413 toms that only double the bass drum are dropped.
  - sn7Groove: songs whose noise has no kick get one on the strong beats found from hits and bass. Against the FM version of Double Dragon: precision 0.79, recall 0.47 (was 0). SN7 songs with noise and no kick: 53 of 114 -> 7.
  - fmdRewrite drops writes that change nothing; xg2AddDrums spreads an oversized first frame over more frames (12 songs lost the enhanced version silently).
  - Known limits: Thunder Force II 13 and Elemental Master 16 keep only the original (no free FM channel for FM6).
- ZIP import (zip.js): one album per folder with music, cover of the folder or its parents, .m3u order, one level of nested ZIPs, 64 MiB per file. Test: node mdmusic/tool/test-zip.cjs
- Third round (05EJ-FLUID-C, 2026-12-23):
  - SN7 level 2: snares found by the detector are never moved. Kicks (sn7Kicks): with two loudness levels of the light noise the loud one is the kick (E-SWAT); with one level, the hit closest to the middle between two snares (Astro Warrior). sn7Groove only runs when the song has no such snares. A deep and an equally long and loud bright noise are kick and snare (Transformer).
  - Fluid loudness follows the accents of each piece, not the chip volume: quiet low noise was 10 to 20 dB too soft.
  - YM2612: kits made of one patch at several pitches (Thunder Force III 04, 16, 21), one-drum snare rolls (Midnight Resistance 09), floor toms next to a real kick (Midnight Resistance 07). fluidToms: 200 Hz is tom 3, the most common pitch keeps its own size.
  - psg2.js: two SN76489 (System E). The chip with noise keeps the real PSG; the other three tones are FM squares (level 0). Level 1: Dega voices on FM1-5, echo on FM6 and the two idle PSG tones. Level 2: Fluid drums, no FM6 echo.
  - Reference pairs SN7/FM: match by track number (Double Dragon, Phantasy Star). FM versions put the kick on the snare and halfway between snares.
- Fourth round (05EJ-FLUID-D, 2026-12-23):
  - vgm-chips.js: the header of some Master System rips declares a YM2612 that the song never writes to (Space Harrier 3-D). vgmHonest clears that clock, so the song is treated as SN76489.
  - Kits where every hit is a "kick" are split by loudness: loud = kick, two or more steps softer = hi-hat. Kicks that agree with the FM version: Phantasy Star 96%, Space Harrier 3-D 91%.
- Fifth round (05EJ-FLUID-E, 2026-12-23):
  - sn7Backbeat: PSG songs whose noise has only snares and light hits get a plain 4/4. A beat tracker follows the snares, the kick goes halfway between them (with or without a hit there), snares away from the beat become hi-hat accents, fills of three or more stay. Asked for by ear on Astro Warrior and E-SWAT. Not used when two light hits are 10 dB apart (Double Dragon) or the noise has a real kick.
  - One folder or ZIP in the playlist names the ROM after the game (ui.js, nameROM); a typed name wins.
  - FLUID-F: offbeat kicks on the eighth notes, after a human drum arrangement of Astro Warrior stage 2 sent by the user (snare only on 2 and 4 in 51 bars; kicks on most other eighths). Accents of the noise that fall on an eighth note become kicks; without accents, the hit after every second kick.
- Sixth round (05EJ-FLUID-G, 2026-12-23): player controls. tool/extra.s (GNU as, 0x1bc00, called through a jump table by skin.py) and volume.js.
  - Loop off (default): a looping song plays two passes. XGM: ZRAM $0110/$013c = passes left, 0 repeats. XGM2: $0108/$0162 = passes left - 1, 255 repeats. Loop on repeats any song (MIDI, MOD and WAV restart). Buttons: C+right on, C+left off.
  - C alone now pauses when released. C+B swaps playlist and player. START opens the help (window plane at VRAM $b000, text in tool/help.txt, 37 columns).
  - PCM volume, C+up/down: -8, -4, 0, +4 dB. The ROM holds scaled copies of the samples and the 68000 rewrites the sample table at Z80 $1c00. XGM2 songs are repacked with two table entries per sample (xg2Pairs). Equal samples are shared. Thunder Force III complete: 1.8 -> 3.8 MB. If the ROM does not fit it is built without the copies. In a MIDI song the same buttons drive the PCM level of the MIDI engine; in its player C+left/right still seeks 10 s.
  - RAM: $fffa52 loop, 53 C state, 54 volume 0-3, 55 help page, 56 message timer, 58 kind, 5c song address, 60 message. Song names in the fixed bank moved to 0x1d000. Record text starts at +88, +84 = offsets of the volume tables.
  - Checked in Genesis Plus GX: loops in both drivers, levels in both drivers, MIDI, MOD, 15 MiB SSF with 89 songs, every copied sample compared with its source.
- Seventh round (05EJ-FLUID-H, 2026-12-23): ym.js translates VGMs of YM2151, YM2203, YM2608, YM2610, YM3812, YM3526/Y8950 and YMF262 into a Mega Drive VGM, then the usual path (SGDK, FM ENHANCED when there are FM drums and no samples).
  - More voices than channels: a new note takes the channel released longest ago, else the quietest note. Two chips of any kind are accepted. SSG goes to the PSG; notes below 109 Hz go to a spare FM channel or one octave up.
  - Samples as DAC hits (xg2AddDrums): Sega PCM, OKIM6295, OKIM6258 (streams, or raw bytes cut into samples again), YM2612 used only as DAC (Mortal Kombat), rhythm of YM2608 and OPL as Fluid drums.
  - Missing: ADPCM of YM2608/YM2610, QSound, Konami PCM, OPL waveforms other than sine (approximated), OPL3 four-operator voices, noise of YM2151.
  - Semitone spectrum correlation with libvgm renderings: 0.7 to 0.99 (chance 0.1 to 0.5), 60 songs of 8 families, 14 of them in the emulator. Test: node mdmusic/tool/test-ym.cjs
- FLUID-I (2026-12-23): the help keeps the graphic banner (window plane from line 3 down, playlist palettes, seven banner tiles at VRAM $be00 without the cover frame). Check boxes on the site choose which enhanced versions go into the ROM (pickVersions); the original always goes.
- Next, asked for by the user (2026-12-23): more variety of FM sounds in SN7 ENHANCED. Today every song gets the same two patches (DMXOPN2 2 and Wohlstand XG 39, SN7_VOICES). Choose the patch per song and channel from register, note length, envelope and vibrato; the FM versions of the same songs (Phantasy Star, Double Dragon, Space Harrier 3-D) are the reference.
- Eighth round (05EJ-FLUID-J, 2026-12-23): chips of all VGMs. builder.js tries, in this order: Sega CD, ym.js (FM chips plus the tone chips of tones.js), System E, YM2413, SN76489, YM2612 through SGDK, and at last a recording.
  - recorder.js + rec.wasm: libvgm built with zig (tool/rec/build.sh). rec_open mode 0 = all, 1 = only chips without translation, 2 = every sample chip. Song beside FM: mode 1 is heard first; when it is not silent, mode 2 becomes a track of XGM2 samples (sampleTrack), at most 2 MiB or the whole song is recorded.
  - tones.js: NES, Game Boy, HuC6280, SCC, SAA1099, WonderSwan, VSU, SN76489 at other clocks; AY-3-8910 through ymSSG. Waves become 4-operator patches fitted to 24 harmonics (ymPatch). Spare FM voices take low notes and waves, the PSG the rest. DMC and direct samples of the HuC6280 are DAC hits.
  - Two YM2612, or one with an RF5C68 (System 18 and 32), go through ym.js: SGDK drops the second chip.
  - Checked against libvgm: about 180 songs of 26 systems import without error; 40 of them compared in the emulator (0.57 to 0.96). No real song at hand for YM2610, SAA1099, WonderSwan, VSU, SCC, PWM, OPL4, C140, K054539, MultiPCM, SCSP and the rarer ones.
  - Never: ES5506 (libvgm has no emulator), wave half of YMF278B (licence).
- FLUID-K (2026-12-23): YMF278B through ymfm (BSD, tool/rec/ymfm and ymf278b_ymfm.cpp) in rec.wasm. Songs that only play samples are recorded whole. The YRW801 ROM comes from the user (ui.js, IndexedDB); without it the import stops with a message. Against the openMSX core with a made-up ROM: waveform correlation 0.97. The real ROM was never at hand.
- Idea agreed with the user (2026-12-23), not started: Super Nintendo SPC as an 8-voice MOD, never as a recording. Emulate the SPC700 once to log the DSP registers (key on, pitch, volume, envelope, BRR sample per voice), then play the log on the console with software mixing. The PCM channels of XGM have no pitch control, so either every sample is stored once per note played (4 channels, big ROM) or the idle 68000 mixes 8 voices with pitch into Z80 RAM (new engine, about 570 cycles per output sample at 13.3 kHz). No echo.

## FLUID-M: testes com músicas reais de 34 chips
- Fontes: 412 VGMs exportados dos exemplos do Furnace 0.6.8.3 (`furnace -vgmout`) e a coleção registro-gamer. Bancada: `lab/cov.py` (importa, monta a ROM, toca no emulador, compara com a libvgm).
- Corrigido: SCC uma oitava abaixo; ondas do VSU no endereço errado, ruído afinado, varredura e modulação da 5ª voz; Sunsoft 5B uma oitava acima (pino SEL do YM2149); T6W28 (Neo Geo Pocket); ruído periódico do SN76489 fora do Mega; varredura e voz do WonderSwan; PWM do 32X em VGM antigo; notas do PSG partidas em dois quadros, que o SGDK recusa (`vgmTonePairs`).
- Caixinha "Músicas gravadas em PCM" (`keepPCM`): fora da ROM ficam as faixas kind 5.
- A libvgm ignora ondas do VSU escritas com som ligado; várias músicas do Furnace fazem isso, então a semelhança delas sai baixa sem erro nosso.
- Sem VGM para testar: MultiPCM, uPD7759, ES5506, SCSP, BSMT2000, YMF271, K054539, ES5503, Mikey, K007232, K005289, MSM5232, ICS2115, MSM5205.

## FLUID-N: banco FM com MIDI
- Com MIDI tocando valem os comandos do motor, também na playlist: A + lados banco, A + cima/baixo volume FM, B + cima/baixo volume PCM, C + lados salta 10 s (`midihold`, `midipad`, `track`). A e B sozinhos agem ao soltar. Banco e volumes passam para a próxima música. Ajuda: página 2 tem os comandos de MIDI e a 3 é a licença.
- `BANK` $fffa64 (255 = banco inicial da ROM), `BTEXT` $fffa66 (18). Os dois motores usam $ff0002; a leitura de $10006 na partida (0xbb6 no 04G, 0x8f6 no 06E) passa por bank4/bank6, para a escolha valer nas próximas músicas.
- Conversor de jogos de Master System: o usuário quer só o ENHANCED 1.

## FLUID-O: chips de tom que eram gravados viram notas
- tones.js: K005289 (PROM no bloco 0xc3), MSM5232 (envelopes analógicos), Mikey (Atari Lynx, laço dos registradores) e POKEY (polinômios). Pacotes reais: Galactic Warriors, Metal Soldier Isaac II, S.T.U.N. Runner. Semelhança 0,69 a 0,85 no emulador; POKEY 0,59 com uma música só. Galactic Warriors fase 1: 469 KB -> 7 KB.
- Testados com música real: K007232 (Vulcan Venture), K054539 (X-Men), MSM5205 (Back to the Future), YMF271 (Raiden Fighters, Tetris Plus). Os pacotes de uPD7759 (Prehistoric Isle, Thunder Force AC) não têm o chip nas músicas.
- Decisão do usuário (2026-12-23): remover depois os chips que só tocam como uma gravação única: QSound, C140/C219, C352, X1-010, MultiPCM, SCSP, YMF271, ES5503, ICS2115, BSMT2000 e o YMF278B sem FM. Por enquanto continuam, com a caixinha para deixá-los fora.

## FLUID-P: detecção de bateria por comportamento
- Pedido do usuário (2026-12-23): detecção real, sem correções por jogo.
- FM3 em modo especial: fmdNotes guarda a afinação de cada operador ($A8-$AE) e fmdRender sintetiza com ela; se só a bateria usava o modo, fmdPlan devolve o FM3 ao modo normal (`plain`) e o FM6 pode mudar para lá. Super Hang-On, Super Monaco GP, parte do Altered Beast.
- Canal só de sons de altura fixa = percussão, mesmo sem ruído (tambores com acento, tímpanos). A sobra de um canal quase todo de bateria também é bateria.
- Auditoria (lab/audit2.js, 1.191 VGMs de Mega Drive com 15 s ou mais): com ENHANCED 598 -> 624, sem bateria 115 -> 96, plano nulo 8 -> 5, e 466 já usam DAC. lab/reg.js compara a detecção antiga e a nova (cópia antiga em /tmp/fmd-old.js).
- groove.js: música de outro chip sem bateria nenhuma ganha uma no ENHANCED. Acha o passo pela soma de Fourier dos inícios das notas, decide entre divisão por 2 ou 3 pela repetição das frases, e ancora o compasso no ponto de loop. Silpheed (PC-88): 13 de 14.
- Limite: Altered Beast 1 usa duas vozes no FM3 e os seis canais o tempo todo.

## FLUID-Q: bateria criada, calibrada com músicas reais
- O usuário achou Silf of Wind rápida e aprovou Asteroid (mesmo encaixe depois da calibração). Referência: MIDI do Silpheed da Sierra (Quest Studios), a trilha inteira com bateria.
- grooveFit: pontua cada par batida+lado com 29 medidas; pesos de um softmax sobre 191 músicas de 32 jogos com bateria conhecida e escondida (tool/groove). Em jogos fora do ajuste: 43% -> 73%. Regra à parte para compassos em 3 e para ruído esparso (vira caixa).
- Hábitos medidos nas músicas reais: chimbal dobrado só com batida de 26 quadros ou mais; bumbo entre as batidas segue o baixo, depois do primeiro bumbo em músicas rápidas.
- Contra a Sierra: Silf of Wind II caixa 0,95/1,00, bumbo 0,87/0,98; Silf of Wind I 0,74/0,78 (alinhamento pior). A Sierra não usa bateria em Double Star, Landing Base e King Jupiter; o usuário pediu que nenhuma fique sem.
## FLUID-R: PCM próprio, pulsos, caixa no canal do baixo, fundo da lista
- `fmdNotes().played`: fração da música (meios segundos) em que o DAC toca som de verdade; silêncio enviado ao DAC não conta (Super Street Fighter II). Acima de 0,15 `fmdPlan` devolve null: música com PCM próprio não ganha ENHANCED (273 músicas perderam um ENHANCED errado; pedido do usuário com Golden Axe II).
- Pulsos (chocalho, conga, 5 a 30 toques/s no mesmo tom) sem bumbo nem caixa por perto ficam em FM. Ruído (tone < 0,45) nunca é pulso. Conga aguda sobre um bumbo grave vira tom.
- Caixa dentro da linha de baixo (chips de três vozes): som seco e mais claro, um toque isolado por vez, intervalo regular, nota copiada do baixo. The Legend of Silpheed: 64 caixas, a primeira em 35,6 s, sem bateria inventada.
- Entrada tardia da bateria criada: testado seguir o baixo em 296 músicas reais, não melhora (88% começam com bateria); não mudou.
- Tela: painel de cima sem alto-falante, título em 2 linhas de 32 (linhas 5 e 6), álbum na 7. Fundo do usuário no plano B ($e000, tiles em $1000, 1 px de rolagem), paleta 2 com as letras em $ccc; na ajuda e no player o plano B aponta para $4000 (vazio). Gerado por tool/logo.py (rodar uma vez sobre a arte sem fundo) + tool/skin.py. ROM: $17600.
- 2026-12-23: FLUID-R aprovada pelo usuário e publicada na página principal (fee17bb). Daqui em diante publica-se em `mdmusic/`, não mais em `mdmusic-teste/`. A versão anterior da página principal está em cd66717. Os fontes novos do player (tool/extra.s, tool/skin.py) continuam fora do repositório, por pedido do usuário.
## FLUID-S (ainda não publicada): visual no player
- Tela do player (C+B) vira visualizador: Flor, Pérolas, Coluna, Cristal, Controle. ↑↓: automático, cada cena, informações (tela antiga). Automático troca a cada ~16 s numa batida. Inspirado em SINE QUA NON (Jameson Hodge); código e desenhos próprios.
- tool/vis/vis.c (gcc-m68k-linux-gnu, -mpcrel, posição livre) -> vis-code.js; vis.js gera os desenhos e as trilhas de luz. Ponteiro em $1100c; estado em $ffd000; chamado por ctl em extra.s a cada quadro (viscall), visleave devolve os tiles da playlist.
- Trilha de luz: lida do XGM2/XGC já convertido, por versão; PCM gravado por análise do áudio (+3 quadros); MOD sem trilha (pulso próprio); MIDI mantém a tela dele; ROM SSF não tem visual. Tamanho: ~100 KiB fixos + ~10% das músicas.
- Sincronismo medido: 1 quadro antes na memória = mesmo quadro na tela; mantém após pausa e loop.
- Coluna: VSCROLL por linha com o contador V (488 ciclos por linha; tudo pré-calculado); cores saem no início do apagamento.
- Corrigido defeito antigo (já na R): soltar a pausa em XGM2 com loop desligado pulava a música; o pedido de retomada conta como tocando ($36f36, $3f46e, $3f548).
- MIDI: visleave em `loaded`, porque o motor MIDI apaga a RAM.
- FLUID-S2: no console a S travava ao sair do visual (START, informações, C+B). Causa: CLR na porta de dados do VDP; o 68000 lê antes de escrever e o VDP real trava. Nunca usar CLR/TST/BSET nas portas $c0000x. Conferir com lab/vdpscan.py e com o emulador rigoroso (lab/fronts: Genesis Plus GX com o CLR real e parada nessa leitura, saída 77).
- FLUID-S3: ruído no lugar do PCM em XGC (SN7 ENHANCED 2 e outras XGC com samples), desde a R. O driver XGM toca $17f00 como silêncio nos canais parados e o fundo da playlist estava ali. $17e00-$17fff tem de ficar zerado (builder.js confere). Mapa do fundo em $17600, tiles em $18000.
- 2026-12-23: R2 publicada na página principal (5d12c39): R + correções do ruído XGC e do pulo da pausa, sem o visual. O visual (S3) espera aprovação no console.
- PRÓXIMO: normalização de volume. Músicas com muito sample às vezes saem baixinhas; o usuário vai dizer quais.
## Campanha de normalização de volume, chip por chip (pedido do usuário)
1. SN7 ENHANCED 2 (S4, espera ouvido no console): FM −3 dB, tom 3 do PSG −2 dB, bateria sem a queda antiga (whole = −2, antes 0 a 5). Bateria/FM: de −9 a −15 dB para −3 a −6 dB na maioria (Astro Warrior, E-SWAT, Golvellius, Space Harrier 3D). ENHANCED 1 e original intocados. Medida: lab/e2.js + mudo/som das amostras no emulador.
- S4 aprovada de ouvido em 2026-12-23 ("volumes muito mais corretos").
## FLUID-S5 (espera console): volume de FM em tempo real no lugar das cópias de PCM (pedido do usuário)
- Regra: um só PCM por som, com pico logo abaixo do clipping; o equilíbrio é feito no FM/PSG. volume.js (4 cópias) removido.
- C + ↑↓: 0 a −15 dB em passos de 1,5 dB (VOL 0..10; TL = 2·VOL, PSG = 0,75·VOL arredondado). `fmvol` em extra.s escreve FM_ARG_VOLUME $a0010c, PSG_ARG_VOLUME $a0010d e os bits 6/7 do comando $a00100, com ACCESS ($a00160, bit 0) livre. Reaplicado em `started`. Só kind 3 (XGM2); MOD, PCM gravado e XGC do usuário mostram "--".
- xgc-xg2.js: SN7, YM2413, SN7 duplo e VGM direto agora viram XG2 (o driver XGM não tem volume). XGC só fica se o SGDK recusar. 60 de 60 músicas de teste convertidas.
- Medido: nível no 0 dB igual à S4 (±0,08 dB); −15 dB exatos com o YM3438; no YM2612 o ladder effect segura os sons fracos (−12 a −14,5). PCM não muda. Quadros perdidos: 0 a 16 em 20 s, recuperados pelo driver.
- ROM das 4 trilhas SN7: 3,78 MiB (64 faixas) -> 1,88 MiB (57 faixas).
- S5 aprovada no console em 2026-12-23 ("ficou otimo").
## FLUID-S6 (espera console): teto do PCM em -4 dB
- Pedido: com o FM em 0 nenhuma faixa pode ter o PCM acima; o ouvinte só abaixa o FM. drum-pcm.js `drumScale`: a batida mais forte de cada música ENHANCED fica em -4 dB (78 de 127) e o kit inteiro desce junto. FM e PSG iguais à S5. Percussão do FM Unit original e PCM próprio dos jogos intocados.
- Duas batidas juntas não estouram mais (soma máxima 87 nas 4 músicas medidas; na S5 passava de 127).
## FLUID-S7 (espera console): 6 níveis de FM e repetição
- S6: "está próximo do ideal". Pedido: metade dos níveis e repetir ao segurar, como no MIDI. VOL 0..5 = 0 a -15 dB em passos de 3 dB (TL 4·VOL; PSG 0,2,3,5,6,8). `repeat` em extra.s (contador VREP $fffa7b): 17 quadros e depois a cada 12; o motor MIDI usa 17 e 4, mas com 21 níveis.
- S7 aprovada no console em 2026-12-23. SN7 resolvido por enquanto. O usuário vai mandar uma imagem de fundo nova (Studio: até 304x112, 160 tiles, 1 paleta, 14 cores); publicar S7 junto com ela, não antes.
2. YM2413: em andamento (próxima fase, pedida em 2026-12-23).
## FLUID-S8 (espera console): YM2413
- Antes o conversor subia a música até 6 dB conforme a folga da bateria: faixas do mesmo jogo com 6 dB de diferença. Agora nível fixo: original 0 (equilíbrio do chip, medido a ±0,5 dB na mediana); ENHANCED e músicas sem bateria +2 dB; bateria ENHANCED sempre com pico em -4 dB. Mediana bateria/FM do ENHANCED: -6 dB, máximo -0,2.
- Músicas densas do YM2413 com 2 ou 3 canais de PCM perdem quadros (até ~3,5% mais lentas). A S8 curava com samples misturados (pcmMix), mas o usuário prefere a ROM menor mesmo com até uns 3% (não é limite rígido): pcmLanes, sem mistura.
- Medir bateria/FM por energia (total² - mudo²), não pela subtração das gravações: a subtração exagera quando há diferença de tempo.
- Medidas: lab/fmset.js + fmlv.py + fmsum.py (referência: emu2413 do rec.wasm).
## FLUID-S9 (espera TV): samples únicos na ROM e papel de parede modular
- share-pcm.js: cada sample diferente fica uma vez na ROM; a tabela da música aponta para ele (o driver soma o endereço da música e fica com 24 bits). Página de silêncio depois de cada bloco: nenhum fim pode cair no começo de uma música (65535 é o fim da tabela). O player conferia a tabela contra o tamanho e recusava: $3ec58 e $3ec8c. SSF não compartilha. SN7 57 faixas 1,88 -> 1,36 MiB; YM2413 79 faixas em 2,52 (antes 52 em 3,9).
- Papel de parede: wallpapers/ID.json + wallpaper.js + tool/wall.py (PASTA ID NOME LINHAS_ABAIXO). Vaga própria de 24 KiB antes das músicas ($68000 em SSF), ponteiro em $17600. Tiles em VRAM $1000-$5fff = 640; a área da lista (39x15 = 585) pode ser 100% única. Todo arquivo tem o mesmo tamanho: carregar qualquer um leva o mesmo tempo e o áudio sai idêntico byte a byte (lab/reg9.js + reg9.py, 33 de 33). 14 cores; a cor 9 da paleta 2 é a barra da faixa selecionada (0x204 em todos).
- Na ajuda o plano B é esvaziado (wallmap com D3 = 0) e volta ao fechar; $4000 não é mais reservado.
- builder.js `checkROM`: no fim confere que nenhuma parte cai sobre outra e que músicas, samples, papel de parede, visual e o silêncio do XGM estão como foram gravados.
- Engine MIDI 06E estava quebrada desde a R, também no site ("Área gráfica ocupada no stub"): o fundo antigo ficava em $18000, onde ela guarda a tabela de samples. Resolvido com o módulo; nada do player pode ficar ali.
- S9 vista na TV em 2026-12-23: PCB escuro escolhido como padrão.
## FLUID-T2 (espera console): fundo por álbum, 6 botões, site rápido
- Fundo por álbum: a imagem da pasta vira capa 40x40 e fundo (Lanczos-3 para caber na largura de 304, corta em cima e embaixo; panorâmica corta dos lados; brilho 33%, Diagonal2 0,69, 13 cores + 0x204). Ponteiro em registro+84; segue o álbum do cursor ($fffa0c); troca em 38 quadros (fade, uma parte por quadro). Também "Sua imagem…" para os álbuns sem imagem.
- Blocos em LZ4 (16 partes de 40 tiles + mapa, deslocamento com byte alto primeiro), 4 a 14 KiB; buffer $ffd800 (1280 bytes). tool/wall.s em $17604, tool/pad.s em $17a00.
- SSF: imagens em $40000-$6dfff; com MIDI 04G em $60000-$6dfff; com playlist longa "alternate" + 04G não cabem.
- Baterias ENHANCED do Mega Drive sem samples misturados (drumMix removido): 68 músicas 2,73 -> 1,79 MiB, no pior caso 2,4% mais lentas. Sem folga de 256 bytes entre samples.
- Comprimir músicas: não compensa (notas já são LZ do XGM2, -10%) e o Z80 não lê a RAM do 68000 com segurança.
- Controle de 6 botões: X/Z volume de FM, Y playlist/player, MODE loop (no MIDI: X/Z nível de FM, MODE banco de FM). A leitura devolve os combos que já existiam. Cabeçalho J6.
- Desempenho do site: sgdk.js lia cada byte com BigInt. tool/sgdk-fast.py corrige (saída idêntica em 213 VGMs); conversores ficam abertos (quentes), um por núcleo; músicas em paralelo. 2 núcleos: Phantasy Star 15,5 -> 3,9 s, E-SWAT 11,9 -> 2,5, Thunder Force III 27,5 -> 9,5.
- MIDI import (2026-12-27): midiRepair in builder.js rebuilds files that the strict check refuses (RIFF/RMID container, junk around the song, wrong track count or format, unknown chunks, cut tracks). Valid files are not touched. .rmi accepted. Test: python3 mdmusic/tool/test-midi.py URL
- Song files (2026-12-27): "Baixar as músicas" gives VGM, XGC, XG2 (and the samples as WAV) of the playlist in one ZIP, or the bare file for one song in one format. devkit.js; MIDI is played by the ROM engine in cpu.js. 04G drum samples are interleaved in the bank: waves04 records each piece from the DAC instead of reading them. Compared in Genesis Plus GX with the ROM of the site, 8 MIDI songs: every band within 1 dB, spectrogram correlation 0.94 to 0.99 (0.82 in a song that starts almost silent). MOD goes in as it is. ROMs unchanged: tool/test-rom-same.py. A VGM made here with PCM is refused on import (SGDK takes minutes and finds no samples).

## Master System (2026-12-27)
- Console selector on the page: the same playlist makes a Mega Drive ROM (.bin) or a Master System ROM (.sms). The Mega Drive path is unchanged: test-rom-same.py is byte-identical.
- master.js: SN76489 and YM2413 VGM goes in as it is. master-midi.js: arrangers for MIDI (SN7 with noise drums; YM2413 with the programmable voice changing by phrase). master-any.js: YM2612 + SN76489 + samples (XG2, XGC, so every translated chip) read back as notes for the same arrangers. master-rom.js: the playlist and the opening screen.
- SN76489-only VGM also gets a YM2413 version from SN7 ENHANCED (asked for by the user), and YM2413 VGM an SN7 one.
- FM drums come from the enhanced version of the song; its samples are told by the waves of the kit. YM2413 VGM reads its rhythm register.
- (Until 28/12, see the end) MOD, WAV, MP3, OGG and songs recorded as PCM stay on the Mega Drive: the user does not want PCM on the Master System (2026-12-27). Not there yet: album headings and covers on the console.
- Checked in Genesis Plus GX: 94 songs of 9 packs; notes 0.91 (SN7) and 0.92 (YM2413) against the page's own VGM.
- Two languages in the ROMs (2026-12-27): rom-help.js has the Mega Drive help (Start) in Portuguese and English, six pages at 0x6000, first the language of the page; skin-code.js keeps the old three pages, unused. The Master System shows both at once. Site help: tool/help.py writes help.html, opened in a window.
- Instruments of the YM2413 by song (timbre.js, 2026-12-27): the user picks melody, bass and backing, listens in the page and may repeat it in the album; nothing changes by itself, since the user wants it case by case. "Sugerir pelo som" reads the shape of the SN76489 notes (dies fast, swells, vibrato, length, register) and fills the choices.
- MIDI export (2026-12-27): midi-out.js writes any VGM, XGC or XG2 of the playlist as a Standard MIDI File ("MID" of each song, or the package). The notes come from master-any.js; a 60th of a second is 16 ticks, so nothing is rounded; programs of General MIDI come from the nearest fixed voice of the YM2413; loopStart/loopEnd are markers. SN76489 drums come from the enhanced version, other PSG noise from noiseHits. 41 songs of 6 systems read back with every note in place.
- Mega CD songs on the Master System and in MIDI (2026-12-28): rf.js gives the score of the RF5C164 (all 8 voices, instrument, pitch, volume) beside the XGC, as track.score. kindsOfScore in master-any.js tells what each instrument is by rules only: how many pitches the song asks of it, where its energy is, how it falls, how often and how long it is heard. rootOf finds its key; where that leaves a doubt, the harmony of the FM part decides (scaleOf). No game names or tables, on purpose: the user asked for no case by case. Silpheed was only the ruler: 13 songs, kick, snare and hat right, ROM against original harmony 0.92-0.94 (chance 0.71-0.79) in the two songs measured; a Furnace song keeps its 314 notes.
- Songs streamed to the RF5C164 (no notes) are played by segaCDSound in rf.js, since rec.wasm has no such chip, and go in as recordings, Mega Drive only. rf.js groups notes by the pitch written in the same instant as the key, also when it comes after it. Samples and FM start together in the Mega Drive ROM (measured), although the XGC has the samples three frames earlier: do not "fix" it.
- Master System playlists over the limit become several ROMs (2026-12-28), "ROM 1/2" on the opening screen, as on the Mega Drive. Limit 4 MiB (250 banks; the mapper has 8 bits) or 1 MiB for older cartridges. Songs are converted once; buildMaster says in .at which one did not fit. Tested with 264 songs in two full 4 MiB ROMs, first and last of each playing.
- Mix of the SN7 (2026-12-28): the user heard three versions and dropped the old one (A). B (.5, default) and C (1) are on the page while he compares; then the other one goes away, with the select and smsMix.
- OPLL_FRONT in master-midi.js levels the voices of the YM2413 the same way (Silpheed played them at 4 to 6; songs that already sound right stay as they are). .5, halfway, chosen by the user by ear on 2026-12-28.
- YM2413 drums of SN76489 songs (2026-12-28, E-SWAT): every hi-hat was coming out as a snare. drumOfKit wanted a match of .8 and the hi-hat of the kit, resampled for XGM2, gives .74 (next best .26). It now also takes .55 when nothing else comes near. Final boss: 512 snares -> 128 snares and 384 hi-hats. The Mega Drive versions never had the error.
- sn7Loud (sn7-enhance.js), chosen by ear on 2026-12-28 for the YM2413 and the Mega Drive ENHANCED 2: the kick is the louder of the two levels of the light noise, or every hit between snares on the beat (E-SWAT final boss: three kicks and a snare). When the noise does not say, sn7Backbeat and sn7Kicks decide as before; the six Astro Warrior songs did not change.

## 28/12: SN7 no YM2413 com acordes (aprovado de ouvido)
- harmony.js: acha o acorde de cada trecho pelas notas da música e o toca com violão nos canais livres, no ritmo do baixo (arrangeOPLL, harmony: 2).
- thirdVoice (master-rom.js): a 3ª voz do SN7 sai do PSG e vira mais uma voz do FM; antes o FM a cobria e a harmonia não a ouvia.
- Notas do eco (canais 3 e 4 da versão ENHANCED) não fazem mais a nota verdadeira repetida sumir (smsRank, tail): eram 217 das 432 notas do baixo na Galaxy Zone.
- sn7-enhance.js: quatro caixas ou mais no dobro do passo ficam como caixas; chimbal sobre a cauda da caixa conta (over). Vale também no ENHANCED 2 do Mega.
- SN7 junto com o YM2413 (withTones, master-rom.js; opção smsBoth, ligada de fábrica, aprovada de ouvido em 28/12): os três tons da música original, 4 dB mais baixos, por baixo do FM. Bit 7 do modo (tabela da ROM) avisa o player; o botão 2 passa por YM2413 + SN7, YM2413 e SN7, os dois primeiros sem recomeçar.
- ENHANCED 2 no Mega (sn7-enhance.js, passo 4): os tons 1 e 2 da música continuam no PSG, 4 dB mais baixos, por baixo das vozes FM. O ruído segue só nas batidas longas. thirdVoice cala os três tons quando a música vai para o YM2413.
- YM2413 + SN7 em toda conversão, MIDI incluído (withArrangement): o SN7 toca um arranjo das mesmas notas, sem bateria, 12 dB mais baixo, nos tons que a música deixa livres; os tons que ela já usa ficam como são. VGM feito para o YM2413 continua sem mudança nenhuma.
- few-enhance.js: ENHANCED para os chips de poucos canais sem FM (AY, NES, Game Boy, SCC, PC Engine, WonderSwan, Virtual Boy, POKEY, Lynx...). ymTranslate(..., {watch}) dá o estado das vozes; a mais grave vira o baixo, a mais ativa a melodia, a terceira fica no PSG e o resto usa os canais de FM livres; daí segue o motor do SN7 (sn7-enhance.js, parâmetro more). Duas versões na ROM de Mega: ORIGINAL e ENHANCED FM+PSG (t.few). No Master System o YM2413 parte da ENHANCED, com acordes e SN7. Música com OPN/OPM/OPL continua com a tradução de FM dela.
- Chips de poucos canais no YM2413: joinFast junta arpejos e trêmulos de um quadro (o AY chegava a 70 ataques por segundo) e os acordes só usam notas que a música toca ali (strict).

## Samples no Master System (28/12/2026)
- Pedido do usuário: o que antes era gravação vira notas + samples no SN7, com bateria e melodias FM no YM2413. Autorização do Luc Niemann para usar tudo do repositório dele, com crédito (rodapé, credits.txt, rg-ADDITIONAL-TERMS.md).
- rg-timbres.js/rg-formats.js (dele, sem mudança) dão notas e samples de qualquer chip de VGM e de MOD/S3M/XM/IT. master-samples.js: sampleScore -> splitDrums (kindsOfScore decide o que é bateria; hits e vozes ficam) -> samplesSN7 (simula o mixer voltas a volta e escreve cada salto).
- Mixer (tool/sms/mixer.py, só local): os três canais somados = conversor de ~8 bits (tabela dac.bin sem passos falsos). 4 vozes a 7,46 kHz ou 3 a 8,6 kHz. Todo caminho gasta o mesmo tempo: pausa de tempo variável era o chiado do teste 1.
- Volume: FM em 12 e bateria do 2413 em 13 (ouvido, Silpheed). Botão 2 + cima/baixo muda na ROM; a troca FM/SN7 é ao soltar o botão 2.
- Falta: YMF278B; no Mega, dar ao YM2612 as vozes que passam de oito.
- Conferência das aprovadas: /tmp/sw/both_.py compara com ref.sms; só os 2 bytes da soma do cabeçalho mudam.
- XM, S3M, IT, MPTM e UMX (28/12): moduleTrack, kind 7. moduleInside tira o módulo do pacote .umx do Unreal. Objetivo do usuário: tocar a trilha do Unreal.
- shareVoices: sem FM próprio na música, o YM2413 pega as partes (instrumento + canal) que perdem menos em FM quando os samples não cabem em 4 vozes. tuneKinds: o FM toca na afinação do módulo (laço = períodos inteiros), nunca arredondado para 440 Hz; era a dissonância de zeta force.
- As versões com e sem FM dividem as amostras na ROM (pool em buildMaster).
- REGRA DO USUÁRIO (28/12): a conferência de notas é feita sempre, antes de publicar qualquer mudança nos conversores: tool/test-notes.py (marcas em test-notes.json; cair mais de .03, ou o FM ficar .08 abaixo dos samples, reprova).
- Escolha "Melodia dos módulos e chips de samples" (smsLead -> smpLean): 0, só o que não cabe vai para o YM2413; .35, melodia, baixo e acordes que o FM imita bem vão também. Pedido do usuário ouvindo o Unreal (28/12); falta ele dizer qual vira o padrão.
- Conversão 2x mais rápida, saída idêntica: score.made guarda as cópias das amostras, pass pula os trechos sem eventos, t.smp guarda a leitura.
- 28/12, decisão do usuário: "a versão toda em samples não faz sentido, porque aí poderia ser um wave. Isso fica pro Mega." No Master, músicas de samples têm FM + samples e, sem o YM2413, um arranjo SN7 das notas (plain em sampleVersions). Samples puros só quando a pessoa desmarca o YM2413, ou quando a música não tem notas.

## Módulos no Mega Drive (28/12/2026)
- XM, S3M, IT, UMX e MOD de outros tamanhos: uma cópia de cada sample na ROM, em qualquer nota, oito vozes somadas pelo 68000 a 13317 Hz; o Z80 só manda para o DAC (o mesmo transporte do MOD). Fonte em tool/module (só local, como o resto do player de Mega); module.gz vai para a página.
- module-md.js: moduleMega(sampleScore) escreve cada nota, volume e volta de laço em passos de 16 saídas; moduleSum faz a mesma conta do console (igual ao emulador). installModules troca quatro chamadas do núcleo (tocador de MOD), só em ROM que tem módulo; MOD comum continua no tocador antigo. Na tabela da ROM é kind 4.
- Mais de oito notas juntas: ficam as mais fortes; as outras voltam quando sobra voz. Sobra medida do 68000 com 8 vozes: cerca de 14%.
- Antes de publicar mudança: tool/test-notes-md.py (marcas em test-notes-md.json) e test-rom-same.py.
- 28/12, pedido do usuário: "o máximo de vozes ... saiam nos FM, que o que for possível sair no SN7 também saia, e aí o que for impossível vira sample" (principalmente no Mega, talvez também no Master). module-fm.js: moduleChips cria um timbre de YM2612 para cada sample (dois pares, algoritmo 4: harmônicos, envelope, perda de brilho), dá 5 vozes ao FM, 3 ao PSG e o resto fica em sample. SÓ LOCAL: falta o usuário comparar na ROM MODULOS-FM-SN7-SAMPLE.md (A troca entre as duas versões) antes de ligar no site.
- O Z80 (tool/module/z80.asm) escreve FM e PSG por uma fila com hora marcada, no máximo 7 por passo de 16 saídas. O barramento é tomado em pedaços curtos, com espaço entre eles: sem isso a música anda até 2% devagar (conferir com /tmp/sw/md/velo.py; tem de dar 0,9999).
- Prova do Unreal 1 (28/12, 32 .umx do usuário, em /tmp/un, nunca no repositório): "se unreal passar legal no mega e master ai fechamos a engine de conversao". Mega 0,69 a 0,96 e velocidade certa; Master com FM 0,32 a 0,92 (fracas: utend, UTemple). SÓ LOCAL até ele ouvir. Subfaixas dos módulos: ele não quer, só a música principal.
- Regras novas só para módulos (score.module) em master-samples.js: afinação ouvida por mfListen (score.pitched), graves longos ficam em sample, música calma (<4 notas/s) usa 4 vozes e só divide com o FM se ganhar 8 pontos, poucas batidas não ligam o modo ritmo, e sem YM2413 o arranjo SN7 dá lugar aos samples se deixar mais de 10% de silêncio.
- mx.py passava por fora do moduleTrack; corrigido. Medir em mono engana quando o S3M usa surround (Crater): usar só um canal.
- 28/12 à noite, ouvido do usuário no Mega: "vinil velho", chiado e estalos em toda faixa; Crater com agudo travado. Causas e correções (só local): leitura do vizinho mais próximo (13 a 25 dB) -> cópias no tom exato (moduleWaves, até 300 KB a mais por música); arredondamento para baixo no DAC -> erro levado adiante (shape em mix.s); troca de voz sem fade; 68000 sem tempo com 8 vozes (anel repetia 0,3 s) -> soma rápida no tom exato (next_add) e limite MD8.room; som que se mexe ou muito fraco não vai para o FM (mfMoves); peso do ouvido nos graves (mfPitch). Conferir folga do anel com /tmp/un/folga.py: abaixo de 1 é engasgo.
- Falta: o mesmo no Master (samplesSN7 também lê o vizinho mais próximo); avançar dentro da faixa (pedido dele); publicar depois do ouvido dele.
- 28/12 22:20, decisão do usuário: nada de cópias por nota; um sample só e o 68000 muda o tom ("a trilha toda em 12mb era épico"); "nada de fix só pro unreal", regras gerais. Feito (local): mixer a 10653 Hz (Timer A com 5 passos), voz suavizada (up4/up2/walk em mix.s: pontos calculados entre os pontos, bit 7 do volume liga), quem suaviza é escolhido por MD8.room pelos ciclos medidos (/tmp/un/custo.py), sample abafado guardado pela metade (moduleDull). Unreal inteiro: 12,3 MB de música, ROM de 13 (teto 15). Versão com cópias guardada em /tmp/un/md_copias.js.
- Pedido em aberto: C+esquerda/direita avança e retrocede na faixa (hoje é repetição). test-notes-md.py: comparar em mono, menos quando há surround.
- 28/12 22:48, usuário sobre UNREAL-MEGA-COMPLETO: "o audio esta maravilhoso". Aprovado e publicado para o Mega (moduleTrack usa moduleMega(s,true)).
- C + lados pula 10 s só em faixa de módulo (kind 4 com MDS8): ctl em mix.s, keys_c, seek e through em module.c; a repetição ali é C + START. O salto só acontece 8 quadros depois de soltar. REGS guarda sempre o que cada registrador tem. Voltar percorre a música do começo: até 3 s no fim da utend.
- Falta: a leitura sem ruído no Master; o ouvido dele nas regras novas do Master.

## VGM com samples nos volumes do SN76489 (28/12, noite)
- `stream-psg.js` lê os fluxos 0x90–0x95 dos VGMs do Chiptune Studio (Furnace). O leitor do Luc só monta notas de fluxo do DAC do YM2612, por isso viravam gravação.
- Cada laço do arquivo é um passo do tracker já pronto: vira um ciclo de 64 pontos mais curva de volume, e o mesmo instrumento serve para todas as notas. Trocas com menos de 4 ms (resto do passo anterior) são ignoradas.
- O resultado segue o caminho dos módulos (kind 7 no Mega). No Master sem YM2413 tocam os samples nos quatro canais, sem arranjo (`score.sn7`).

## Tempo e C + lados em todos os formatos (28/12, 23:30)
- module.bin vai em toda ROM de Mega (só falta quando MIDI 04G + playlist longa em SSF não deixam espaço). tool/module/other.c: XG2, XGC, MOD de 4 canais e gravações; o 68000 percorre a música sem som e escreve o estado no Z80 e nos chips.
- MOD: tabela de lugares a cada 6 s (duration.js, marks), senão 45 s levavam 3 s. Gravação: tabela a cada 2 s, em pontos onde a onda DPCM está em 128 (wavPlaces); tabela de passos do DPCM escrita no programa do Z80 (0x3cf, 0x1c5a).
- MIDI: a engine já pulava; agora mostra o tempo (segundos em 0xff0816 na 04G, 0xff081a na 06E).
- Rodapé: o tempo é uma mensagem que nunca sai (every_c, uma vez por segundo). Formato e canais foram para a linha 7 do player grande. C + START liga a repetição em todos.
- Testar ROM: Genesis Plus GX do EmulatorJS só aceita 10 MiB (abria o menu do RetroArch); acima disso usa PicoDrive. Conferido: semelhança .85 a .97 entre os dois.

## Conversão de músicas de samples mais rápida (28/12, 23:50)
- sample-jobs.js + sample-worker.js: moduleTrack e sampleVersions em workers (núcleos menos 1, até 6), com os mesmos scripts da página. Sem worker, a página faz. O resultado de cada música fica guardado (t.smsMade): gerar de novo com as mesmas opções leva menos de 1 s.
- samplesSN7: os picos só são refeitos nos trechos que mudaram; sampleRead tira seno e cosseno da soma dos ângulos. ROM idêntica byte a byte à de antes, 40% menos tempo em um núcleo.
- `place` virou samplesPlace(x), fora do closure: uma música pronta é só dados.

## Caixa do YM2413 (29/12)
- OPLL_SNARES em master-midi.js: a caixa do modo ritmo em outra altura (0x17/0x27) mais um ruído curto numa voz livre (até 12 quadros): instrumento 14 ou 1 por um quadro, depois 4 com a tecla presa. A troca com realimentação 7 vira ruído. Ideia do VGM Studio (MIT); alturas e níveis buscados contra a caixa do FluidR3 em emu2413 e Nuked-OPLL ao mesmo tempo (distância 4,6 -> 3,0). Falta conferir no chip de verdade.
- Sem voz livre fica só a caixa do ritmo afinada. Quase todos os golpes acham voz (127 de 131, 108 de 108).
- Não usa o instrumento programável, que segue trocando de frase em frase para as melodias (slot, em arrangeOPLL). VGM que já é de YM2413 toca como é.
- Ouvido pelo usuário (29/12): a original da Sega soa melhor que as duas novas, embora a medida dissesse o contrário. Voltou a ser o padrão; as novas ficam só como opção.
- Próximo: a mesma troca com a tecla presa serve para ataques de melodia (biblioteca do VGM Studio, instruments/YM2413).

## Falha de rede escondida (29/12)
- Miracle Warriors saiu sem FM nas 7 primeiras músicas: fluid/128.pcm falhou uma vez, as 7 importações que esperavam por ele perderam a enhanced e viraram gravação em silêncio. loadAsset agora tenta 6 vezes; se não vier, a música é recusada com aviso (e.final), nunca feita pela metade.
- buildMasterROM avisa cada música que ficou só com SN7.
- Teste: abortar a primeira busca de 128.pcm (rota do playwright) tem de dar a mesma ROM.
- Studio MIDI clássico fora do site (29/12): mdmidi/index.html só leva para mdmusic/. A pasta fluid continua em uso (loadAsset); a página antiga está no histórico do Git.
- Estalada removida (29/12): no Alex Kidd soava como o ruído do SN7. Ficam a do chip (padrão) e a cheia.

## 29/12 - VGM com YM2612 + amostras no SN7, e arquivos para jogos (recado do Luc Niemann)
- `stream-psg.js`: quando o VGM com streams no SN76489 tem YM2612, `score.raw` leva as escritas do FM e do PSG como estao (`moduleRaw`, `rawWrites` em module-fm.js) e o DAC (0x2A, 0x8n) vira UMA voz do mixer (`dacNotes`: taxa medida, trechos repetidos guardados uma vez; notas com `join`/`goes` emendam sem fade em module-md.js). Timer (0x27) e DAC enable (0x2B) pertencem ao player: CSM e modo especial do FM3 ficam de fora. FM6 junto com DAC: vai para uma voz FM livre, se houver.
- Lacos acima de 2048 pontos cujo timbre muda (cordas, flauta) ficam inteiros, e cada comando novo recomeca o laco. Casamento de amostra com volume acima de 2 nao vale (cauda muda).
- Peso do SN7 com amostra ao lado do DAC: 0,5 (medido no tocador de VGM do site; o Genesis Plus GX da 0,61).
- `song-files.js`: faixas de amostras (kind 7) saem em VGM/XGC/XG2 com tudo somado num canal PCM so (13,3 kHz, ou 6,65 quando passa de 2 MiB), em pedacos de quadros inteiros, sem gastar 68000: para jogos. Botoes VGM/XGC/XG2 ao lado da ROM (`songButtons` em ui.js).
- Medido (test-notes): Fritando 0,967; com ruido (8 PCM) 0,966 no Mega, 0,85/0,77 no Master (FM/SN7); arquivos VGM 0,983, XG2 0,966, XGC 0,944. Loop conferido.
- XGC acima de 2 MiB sai no pacote, mas o player do MDMusic nao o le de volta. O tocador do SGDK nao foi testado com ele.

## Bateria do SN7 (29/12)
- Decisão do usuário, com a ROM SN7-MIX-BC: as duas ficam na página ("tem jogo que merece a diferença"); a discreta (smsMix 1) é o padrão e a firme (.5) é opção. Só muda música convertida em que a bateria fica a menos de 10 dB da melodia; VGM de SN7 não muda. A escolha não chegava ao worker e os módulos saíam sempre com a firme: agora vai em settings (sample-jobs.js) e na chave do resultado guardado.
- test-notes.json e test-notes-md.json têm agora as 32 do Unreal (antes apareciam como "nova" e nada reprovava). No emulador do teste, o botão 2 só é apertado depois de a música começar: com uma sem versão FM antes, a marca "só SN7" era a do FM.
- Reprovam desde antes, por o FM ficar abaixo dos samples: UTemple e Newmca7.

## Furnace e títulos do Master (29/12)
- fur-out.js: botão FUR em cada música, na linha da ROM e no pacote (pedido do usuário). O escritor é rg-furnace.js = tools/vgm-fur.js do Luc, commit 1391113, sem mudança. Música escrita para os chips vai com eles (t.master, módulos); o resto vai como a versão de Mega (songVGM sem PCM + as batidas como notas).
- Samples de VGM e dos canais de PCM viram notas num ES5506 (chip "PCM", que o conversor não conhece, cai na reserva dele). Não usar res.xgm4: esse chip (0xfa) é do fork do Luc.
- O conversor ignora o deslocamento dentro do sample. O DAC em fluxo é remontado e cortado nos quadros (furStream).
- Conferido no motor rg-furnace.wasm dele, contra o original: Fritando 0,98, Kaminari 0,95, Hub2 0,99, E1M2 0,96, MIDI 0,97. Falta abrir no programa Furnace, o oficial e o dele.
- shortTitles (master-rom.js): quando todos os arquivos começam com o mesmo "Jogo - ", ele e o número saem do título; sem nome de ROM, o jogo vai para a tela de abertura.
- Volume do YM2413 na ROM de Master (2 + cima/baixo): mexe só nas vozes; a bateria fica no nível da música (E_DOWN - E_DRUM em setvol). Pedido do usuário, 29/12. O nível da bateria nas conversões (vol em arrangeOPLL, [2,2,3,4,4]) espera o ouvido dele: ROM SMS-BATERIA-2413, A/B/C.
- Ruído do SN7 ao lado do YM2413 (pedido do usuário, 29/12): botão 2 passa por FM+SN7 (de fábrica, igual ao de antes), FM+SN7+ruído, só FM, só SN7. withNoise (master-rom.js) põe os dois ruídos no fluxo: C1 = o da música, C2 = o pouco que a versão FM guarda; NOISE no player escolhe. Bit 2 do modo avisa que a música tem ruído. Com samples (SMODE) não há, os canais do SN7 estão ocupados. SMS_NOISE -2: 4 dB acima do SN7 sozinho; espera o ouvido dele. Conferir: registradores quadro a quadro contra a ROM antiga (0 diferenças no modo de fábrica).
- Bateria do YM2413 nas conversões (29/12): o usuário ouviu A/B/C e pediu entre +3 e +6 dB. O chip só tem degraus de 3 dB, então bumbo, tons e chimbal sobem 6 e caixa e pratos 3 (4,3 dB na média, medido com a bateria sozinha). VGM feito para o YM2413 não muda.
- O modo com ruído foi aprovado de ouvido (29/12) e fica como opção.
- MID+ (29/12, ideia do usuário): MIDI da versão enhanced, lido do que o console toca (opllNotes em midi-out.js): até 9 canais do YM2413, 3 do SN7 e bateria. Aparece em música de SN7, YM2413 e chips de poucos canais. O MID continua sendo a versão original.
- Aprovado de ouvido (29/12, SMS-NOTAS-AB, B) e publicado, junto com a leitura nova dos samples (smpFine: uma cópia só de cada, mais fina onde o ruído aparece, até 1,5 vez o espaço; leitura 5 a 12 dB mais limpa). master-samples.js descartava para sempre a nota que começa em volume zero (wait em pass). Notas das 32 do Unreal: 20 sobem mais de .03, até .24 (QueenSong); a Crater só parece cair por ser surround (em um canal, .60 -> .82).
- MegaSampleDK (Luc, 29/12), conferido aqui: 1.863.090 de 1.863.090 bytes certos no DAC. Para módulos puros não serve como está: cada nota e volume vira uma cópia. As 32 do Unreal dariam até 327 MB (12,3 no nosso mixer). Serve a música de jogo com poucos sons, e a soma de 4 amostras por instrução vale para as batidas que não mudam de tom.
- 4 vozes só quando salvam mais de 6% das notas (antes 3%): com 3 a taxa é maior e a nota da medida também (Dusk, WarGate).
- Ruído acima de 10 kHz com samples no Master: são as imagens dos degraus de 7,46 kHz (14,9 kHz), não um defeito. Espalhar as três escritas no tempo foi simulado e piora a música. O usuário não quis filtro no testador do site.
- Crater, Hub2 e UTemple aparecem como reprovadas em test-notes: a primeira por ser surround, as outras por o FM ficar atrás da versão toda em samples, que subiu.
- 29/12: Testar outra ROM (`#openRom`, rom-preview.js): .bin .md .gen .smd .sms .gg ou ZIP, até 32 MiB. O emulador agora é nosso, em `gpgx/` (Genesis Plus GX com páginas do cartucho graváveis, `EJS_paths` em rom-preview.html); o PicoDrive saiu. O json do núcleo precisa de `defaultWebGL2`, senão o EmulatorJS baixa o "legacy" dele. A saída de som tem de ser OpenAL: o volume do EmulatorJS 4.2.3 só mexe nela. Mudou o núcleo: subir `?v=` em rom-preview.html e `buildStart` no json (cache). Medido: som igual ao do núcleo original em 3 ROMs (maior diferença .67 dB por faixa, nenhuma falha a mais); jogo SSF de 8 e de 15 MB entra e joga (no original para em "sem memória extra").
- 29/12 (noite): barra de status do Mega refeita em `foot_c` (tool/module/module.c): formato, versão (ou banco do MIDI), tempo/duração (LOOP no lugar da duração) e faixa, tudo junto; avisos cobrem versão e tempo por 2 s. C + ↑↓ agora vale também nos módulos com FM/SN7 (`lower`, `softer`, `vol_c`; bit no cabeçalho +12) e, no MIDI, mexe no FM (antes ia para o PCM; o PCM segue em B + ↑↓). Música só de samples mostra "NO FM - ONLY PCM". Conferido: 20 faixas do Gaiares nas duas versões, módulos, MIDI e SN7. Som em 0 dB igual ao de antes (mesma diferença que a ROM antiga tem ao reiniciar a música).
- 29/12 (noite): instrumentos do YM2413 escolhidos pelo som (`sound-match.js` + `chips.gz` = Nuked-OPN2 e Nuked-OPLL, fonte em tool/chips): cada voz do YM2612 toca nos dois chips e decide instrumento fixo, oitava, volume e quem fica com a voz programável. Sino (modulador 7 : portadora 2) = tom da portadora. Nota dobrada nunca é dobra de outra já descartada, e dobra com outro instrumento fica. Aprovado de ouvido no Gaiares (Preface 4). Medido em 6 faixas: distância de timbre 11,5 -> 7,3; notas ruins 30% -> 7%; pontos perdidos no álbum 231 -> 1. Custa 12 s a mais em 20 músicas.
- 30/12: bateria e instrumentos do YM2413, certificados de ouvido pelo Dan (Gaiares-GERAL-TOM e Jogos-GERAL-TOM):
  - Tom: canal livre com o instrumento 5, caindo de tom (o tom do ritmo toca 5x mais agudo que o pedido; só fica quando não há canal, na afinação certa). Bumbo com queda de tom e corpo: REPROVADO de ouvido, não voltar com ele.
  - Amostras do próprio jogo (`drumShape`): com agudos é caixa, não tom; o tom usa altura e duração da amostra; batida fraca fica fraca. Sem bumbo na música, o tom grave mais repetido é o bumbo; se também não há caixa e o golpe passa de 140 Hz, é a caixa (Mc Rock).
  - `dacStream`/`streamDrums`: bateria mixada pelo jogo num fluxo (Golden Axe III) é lida do VGM e as batidas são procuradas no som.
  - `tuneVoice`: a voz programável é procurada pelo som (28 tentativas), com o tom e a duração que a música usa; `lentVoice`: outro instrumento pode usar a voz já carregada. 27 jogos: distância 8,4 -> 7,4, notas ruins 6% -> 3%.
  - Pendente: a conversão VGM -> Mega do Final Boss (Golden Axe III) repete pedaços de sample onde o original tem silêncio.
- 30/12: velocidade 50/60 Hz. Medido: MIDI, módulos, VGM e SN7 tocam na mesma velocidade em console de 50 e de 60 Hz, no Mega (relógio da barra contra tempo real, e ataques do som) e no Master. O "MIDI 20% mais lento em 50 Hz" anotado antes era erro da medida por autocorrelação. A opção nova (`songSpeed`, `at50` em skin.js) toca VGM/XGC/XG2 como num console de 50 Hz: marca de PAL no XGC/XG2 (os drivers a respeitam, samples no mesmo tom), quadros do Master esticados 1,2 (`stretch50`), trilha de luz, MIDI, FUR e pacote junto. Fora: MIDI, módulos, gravações em pedaços e chips de samples.

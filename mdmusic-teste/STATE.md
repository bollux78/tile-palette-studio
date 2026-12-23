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

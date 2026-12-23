#!/bin/bash
# libvgm -> rec.wasm. Needs: pip install ziglang; LIBVGM = absolute path of a ValleyBell/libvgm checkout (revision in README.md)
cd "$(dirname "$0")"; mkdir -p o; R=${LIBVGM:?folder of the libvgm checkout, see README.md}
D="-DSNDDEV_SELECT"; for d in AY8910_EMU2149 C6280_MAME GB_SAMEBOY NES_MAME NES_NSFP_FDS QSOUND_CTR RF5C68_MAME SAA1099_MAME SN76496_MAME YM2151_MAME YM2413_EMU2413 YM2612_GPGX YM3812_MAME YMF262_MAME;do D="$D -DEC_$d";done
for d in 32X_PWM AY8910 BSMT2000 C140 C219 C352 C6280 ES5503 GA20 GAMEBOY ICS2115 K005289 K007232 K051649 K053260 K054539 MIKEY MSM5205 MSM5232 MSM6258 MSM6295 NES_APU POKEY QSOUND RF5C68 SAA1099 SCSP SEGAPCM SN76496 UPD7759 VBOY_VSU WSWAN X1_010 Y8950 YM2151 YM2203 YM2413 YM2608 YM2610 YM2612 YM3526 YM3812 YMF262 YMF278B YMF271 YMW258 YMZ280B;do D="$D -DSNDDEV_$d";done
C="2151intf 2413intf 2612intf 262intf ayintf bsmt2000 c140 c219 c352 c6280_mame c6280intf emu2149 emu2413 es5503 fmopl fmopn gbintf ics2115 iremga20 k005289 k007232 k051649 k053260 k054539 mikey msm5205 msm5232 multipcm nes_apu nesintf np_nes_fds okiadpcm okim6258 okim6295 oplintf opnintf pokey pwm qsound_ctr qsoundintf rf5c68 rf5cintf saa1099_mame saaintf sameboy_apu scsp scspdsp segapcm sn76496 sn764intf upd7759 vsu ws_audio x1_010 ym2151 ymdeltat ymf262 ymf271 ymz280b"
S="$R/emu/SoundEmu.c $R/emu/Resampler.c $R/emu/logging.c $R/emu/panning.c $R/emu/dac_control.c $R/utils/DataLoader.c $R/utils/MemoryLoader.c $R/player/helper.c $R/player/dblk_compr.c stub.c"
for c in $C;do S="$S $R/emu/cores/$c.c";done
F="-target wasm32-wasi -DVGM_LITTLE_ENDIAN -O2 -DNDEBUG -Istub -I$R $D -w -fno-sanitize=all"
for s in $S;do python3 -m ziglang cc $F -c $s -o o/$(basename $s .c).o 2>&1 | head -8;done
for c in playera playerbase vgmplayer vgmplayer_cmdhandler;do python3 -m ziglang c++ $F -fno-exceptions -fno-rtti -std=c++11 -c $R/player/$c.cpp -o o/$c.o 2>&1 | head -8;done
for c in rec ymf278b_ymfm ymfm/ymfm_opl ymfm/ymfm_pcm ymfm/ymfm_adpcm;do python3 -m ziglang c++ $F -I. -std=c++17 -fno-exceptions -fno-rtti -c $c.cpp -o o/$(basename $c).o 2>&1 | head -12;done
python3 -m ziglang c++ -target wasm32-wasi -mexec-model=reactor -O2 ${KEEP:--s} o/*.o -o rec.wasm 2>&1 | head -40; ls -la rec.wasm

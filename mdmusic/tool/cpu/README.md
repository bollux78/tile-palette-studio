# cpu.gz
The 68000 and the Z80 of the Mega Drive without picture or sound chips, as WebAssembly (`cpu.c`, GPL-3.0-or-later). `devkit.js` plays a MIDI file on the engine of the ROM and writes down what it sends to the YM2612 and the PSG.

Build: `pip install ziglang`, then `MUSASHI=/path/to/Musashi Z80=/path/to/z80 ./build.sh && gzip -9 -n < cpu.wasm > ../../cpu.gz`

- Musashi 313ebf1bd9f4d0d93341eb5ce21fd8a119e9dbdd (MIT, Karl Stenerud)
- z80 d64fe10a2274e5e40019b1086bf7d8990cbc5f23 (MIT, Nicolas Allemand)

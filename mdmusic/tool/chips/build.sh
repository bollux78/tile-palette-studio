#!/bin/sh
# note.c + the chips -> ../../chips.gz (WebAssembly). Needs emcc (emsdk 4.0.10).
cd "$(dirname "$0")" && emcc -O3 -flto note.c ym3438.c opll.c -sSTANDALONE_WASM --no-entry -sEXPORTED_FUNCTIONS=_input,_output,_play -o /tmp/chips.wasm && gzip -9 -n -c /tmp/chips.wasm > ../../chips.gz && ls -l ../../chips.gz

#!/bin/bash
# Genesis Plus GX with the change + RetroArch of EmulatorJS -> genesis_plus_gx-wasm.data. Needs: git, 7z, and the emsdk 4.0.10 active (emsdk_env.sh).
set -e; here=$(cd "$(dirname "$0")" && pwd); T=${1:-$(mktemp -d)}; mkdir -p "$T/core"; cd "$T"
tar -xJf "$here/genesis-plus-gx-source.tar.xz" -C core
(cd core && emmake make -f Makefile.libretro platform=emscripten MAX_ROM_SIZE=33554432 INITIAL_HEAP=268435456 AUTO_MEMORY_GROWTH=1 GIT_VERSION=" ssf" -j"$(nproc)")
[ -d ra ] || git clone -q --depth 1 -b v1.22.2 https://github.com/EmulatorJS/RetroArch ra
# EmulatorJS 4.2.3 controls the volume of OpenAL only.
sed -i 's/HAVE_AL=$have_al HAVE_RWEBAUDIO=$have_rwebaudio/HAVE_AL=1 HAVE_RWEBAUDIO=0/' ra/emulatorjs/build-emulatorjs.sh
cp core/genesis_plus_gx_libretro_emscripten.bc ra/emulatorjs/; (cd ra/emulatorjs && emmake ./build-emulatorjs.sh)
echo '{"name":"genesis_plus_gx","extensions":["m3u","mdx","md","smd","gen","bin","cue","iso","chd","bms","sms","gg","sg","68k","sgd"],"makeoptions":{"arguments":[],"buildpath":"./","makescript":"Makefile.libretro"},"options":{},"save":"srm","license":"LICENSE.txt","repo":"https://github.com/EmulatorJS/Genesis-Plus-GX"}' > core.json
echo '{"minimumEJSVersion":"4.2.2","version":"2.0.2"}' > build.json; cp "$here/LICENSE.txt" license.txt
cp EmulatorJS/data/cores/genesis_plus_gx-wasm.data out.data; 7z a -t7z out.data ./core.json ./license.txt ./build.json; ls -l "$PWD/out.data"

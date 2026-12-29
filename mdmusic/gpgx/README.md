# Genesis Plus GX for the ROM tester

`genesis_plus_gx-wasm.data` is the core that EmulatorJS 4.2.3 loads in `rom-preview.html`. It differs from the one of EmulatorJS in two points:

- `everdrive-ssf.patch`: the extended SSF mapper of the Everdrive ("SEGA SSF" in the ROM header) can write to cartridge memory. Games that use it as extra RAM need this.
- ROMs of up to 32 MiB (`MAX_ROM_SIZE=33554432`; the usual web build stops at 10 MiB).

Memory written by the game is not kept in save states.

**Licence.** Genesis Plus GX may not be sold nor used in a commercial product (`LICENSE.txt`). MDMusic is another program: its GPL does not cover this folder.

**Source.** `genesis-plus-gx-source.tar.xz` is the complete source of the core, already changed: https://github.com/EmulatorJS/Genesis-Plus-GX at 63f0c687 with the patch. The binary also has the RetroArch of EmulatorJS (GPL-3.0), unchanged, with the OpenAL audio output: https://github.com/EmulatorJS/RetroArch at 97f2cfa6 (branch v1.22.2). `build.sh` makes the file again.

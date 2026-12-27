#!/bin/bash
# Musashi + z80 -> cpu.wasm. Needs: pip install ziglang; MUSASHI and Z80 = absolute paths of the checkouts (revisions in README.md)
set -e; cd "$(dirname "$0")"; M=${MUSASHI:?folder of the Musashi checkout, see README.md}; Z=${Z80:?folder of the z80 checkout, see README.md}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cp "$M"/{m68k.h,m68kcpu.c,m68kcpu.h,m68k_in.c,m68kmake.c} "$Z"/z80.c "$Z"/z80.h "$T"
# The 68000 has no FPU and no MMU: empty stand-ins, and SoftFloat stays out.
mkdir "$T/softfloat"; echo '#include <stdint.h>
typedef int8_t int8; typedef int16_t int16; typedef int32_t int32;' > "$T/softfloat/milieu.h"; echo 'typedef struct { uint16_t high; uint64_t low; } floatx80;' > "$T/softfloat/softfloat.h"
echo 'void m68040_fpu_op0(void) {} void m68040_fpu_op1(void) {}' > "$T/m68kfpu.c"
echo 'uint pmmu_translate_addr(uint a) { return a; } void m68851_mmu_ops(void) {}' > "$T/m68kmmu.h"
# Bus errors never happen here.
echo 'typedef int jmp_buf[1]; __attribute__((noreturn)) static inline void longjmp(jmp_buf b, int v) { (void)b; (void)v; __builtin_trap(); }
#define setjmp(b) ((void)(b), 0)' > "$T/setjmp.h"
# Only the 68000, with an interrupt callback.
sed -E 's/(M68K_EMULATE_(010|EC020|020|030|040|PMMU) +)[A-Z_0-9]+/\1M68K_OPT_OFF/;s/(M68K_EMULATE_INT_ACK +)[A-Z_0-9]+/\1M68K_OPT_ON/;s/(M68K_EMULATE_TRACE +)[A-Z_0-9]+/\1M68K_OPT_OFF/' "$M/m68kconf.h" > "$T/m68kconf.h"
(cd "$T" && python3 -m ziglang cc -w -o make m68kmake.c && ./make . m68k_in.c > /dev/null)
python3 -m ziglang cc -target wasm32-wasi -mexec-model=reactor -O2 -DNDEBUG -w -s -fno-sanitize=all -ffunction-sections -Wl,--gc-sections -I"$T" cpu.c "$T"/m68kcpu.c "$T"/m68kops.c "$T"/z80.c -o "${OUT:-cpu.wasm}"
ls -la "${OUT:-cpu.wasm}"

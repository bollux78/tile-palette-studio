# SMS ROM compression and scrolling cost

## Selection and execution

`build_test_rom(result, compression='auto')` compares three complete candidates:
the legacy 32 KiB image, an uncompressed 8/16 KiB image with unused padding removed,
and a losslessly compressed 8/16/32 KiB image. Equal-size candidates prefer the
uncompressed loader. Compact raw ROMs keep the original executable code and
payload pointers; their Sega header is moved to the legal end of the smaller file.
All savings metadata uses the original 32 KiB file as the baseline. An independently implemented LZ encoder searches the complete
4096-byte sliding window, then uses dynamic programming to minimize encoded size
within its token grammar. Literals carry 1–127 bytes; matches carry 3–130 bytes and
a 16-bit distance; token zero terminates a block. Matches may overlap.

The preassembled Z80 routine streams decoded bytes directly to the selected VDP
address, keeping only a 4096-byte history ring at C000–CFFF. Tiles, CRAM, the name
table and sprite terminator are independent streams. The boot routine resets the
history for each stream. It needs no full-image RAM buffer or additional VRAM.
IRQ remains disabled, and Pause/NMI retains its RETN handler. The generated file
uses the 8/16/32 KiB header location, size code and checksum matching its actual
size. If the compressed complete file is not smaller, the original ROM wins.

`build_scroll_rom(result, compression='auto')` compresses **resident atlases only**:
the complete tile atlas already fits in the existing VRAM allocation and is loaded
once at startup. Independent tile streams are stored after the world map, with
three-byte bank/address index entries. Incompressible tiles remain raw. This also
removes the old 64 KiB floor when a complete legal 32 KiB file suffices. The new
compressed loader is separate from `sms_scroll_loader.asm/.b64`; the legacy loader
is byte-for-byte preserved.

**Dynamic streaming atlases are deliberately left uncompressed.** Automatic mode
returns the exact same ROM bytes as the original builder for those images. There
is no additional branch, lookup or decoder in a directional refill. Per-tile LZ
could save cartridge space but extend already expensive cache-refill frames; that
tradeoff is not selected automatically. The internal experimental decoder remains
available for benchmark evidence, not through the Studio's automatic mode.

The user must opt into any existing lossy tile substitution separately. Compression
itself never changes tiles, map attributes, palette bytes, flips or transparency.

## Measured file sizes

Native Python on this execution machine, images prepared to 256×192. Portrait and
wheel use aspect-preserving padding, Diagonal 2 at 0.38, 10 palette iterations, and
the existing authorized lossy tile fitting when needed. Comparisons are between
the exact same native hardware payload before and after ROM compression.

| Fixture | Unique tiles | Old ROM | Auto ROM | Reduction | Builder time |
|---|---:|---:|---:|---:|---:|
| Solid hardware colour (compact raw) | 1 | 32 KiB | 8 KiB | 75% | not recorded |
| 64-colour grid (compact raw) | 25 | 32 KiB | 8 KiB | 75% | 0.021 s |
| User portrait | 448 | 32 KiB | 16 KiB | 50% | 0.900 s |
| User colour wheel | 255 | 32 KiB | 8 KiB | 75% | 0.206 s |
| Resident scrolling fixture, 768×224 | 16 | 64 KiB | 32 KiB | 50% | not recorded |

Actual emitted Z80 code was executed with the `z80` CPU emulator. Tests compare
native VDP pattern bytes, the map and CRAM with `hardware_data(result)`, and also
compare rendered scrolling frames against the reference image. Native timings are
not browser or physical-console performance claims.

## Instruction-cost evidence

Run `python benchmarks/sms_compression_timing.py` from the repository root with
`z80` installed. It exercises 1,100 directional frames including tile boundaries,
ring wrap, reversals and diagonals. The normal compressed resident path has the
**same instruction cost on every measured frame** as the original viewer.
`tests/test_sms_compression_timing.py` makes that equality a regression check.

The harness returns VBlank immediately when polled. The following numbers measure
executed Z80 instruction T-states and exclude real VDP edge-wait time; they cannot
establish physical display timing by themselves.

| Fixture / mode | Maximum T-states | Mean T-states | 95th percentile | Max at 3.579545 MHz |
|---|---:|---:|---:|---:|
| Resident / original | 39,567 | 5,140.93 | 17,887 | 11.054 ms |
| Resident / automatic compression | 39,567 | 5,140.93 | 17,887 | 11.054 ms |
| Dynamic 600-tile stress / original | 1,778,714 | 180,668.82 | 1,091,055.3 | 496.911 ms |
| Dynamic stress / automatic (same raw ROM) | 1,778,714 | 180,668.82 | 1,091,055.3 | 496.911 ms |
| Dynamic stress / experimental per-tile LZ | 1,846,289 | 183,126.13 | 1,091,055.3 | 515.789 ms |

The extreme dynamic stress case exposes a **pre-existing** linear cache-search
bottleneck; compression does not introduce it or claim to fix it. Its measured
extra decoder cost is precisely why automatic compression leaves dynamic atlases
raw. Typical small resident atlases do not use that cache-refill path.

## Reproducibility

- `pyz80 --obj=/tmp/sms-lz.bin sms_lz_decoder.asm` reproduces `sms_lz_decoder.b64`.
- `pyz80 --obj=/tmp/sms-scroll-compressed.bin sms_scroll_compressed_loader.asm`
  reproduces `sms_scroll_compressed_loader.b64`.
- `python -m unittest discover -s tests -p 'test_sms_compression*.py' -v` checks
  LZ overlap and ring wrap, compact-raw versus LZ size-boundary selection, legal
  sizes and checksums, exact VDP output, resident
  scrolling, unchanged dynamic ROM bytes and identical resident frame costs.

Physical hardware remains an independent validation step.

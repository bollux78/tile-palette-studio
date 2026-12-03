# Lossless ROM size reduction

The ROM options expose **Reduce ROM size (lossless)**, enabled by default.
Only the independent test ROM changes; the preview, PNG and exported project
assets retain exactly the same pixels. Disable it to generate the previous ROM.
The Python builders retain `compression='off'` by default for API compatibility;
the UI explicitly requests `compression='auto'`.

## Algorithms and selection

Both CPUs have small native LZ decoders; neither requires an external runtime
compiler or a web service. Encoding runs locally in Python/Pyodide. The encoder
searches the complete supported match window and uses dynamic programming to
minimize byte cost for the codec's literal/match grammar, rather than a greedy
parse. This is optimal within that grammar, not a claim of universally optimal
compression. Match lengths are 3–130 bytes. MD uses a 65535-byte window and
1–128-byte literals; SMS uses a 4096-byte ring and 1–127-byte literals plus an
end token. Encoded sources and preassembled decoders are included in the repo.

The decision compares **final padded ROM sizes**, including headers, loader,
decoder and data. Equal-sized alternatives prefer the simpler raw representation.
Power-of-two files and Sega headers/checksums are preserved. The minimum selected
size is 8 KiB for MD and static SMS, and 32 KiB for resident scrolling SMS.

Static MD additionally applies exact tile reuse, including hardware H/V flips,
with the palette selection retained independently in the map. No visual tile
replacement or palette fitting is performed by compression.

## Scrolling safety

No decompressor runs while either camera moves.

- MD: keep the original scroll viewer machine code byte-for-byte. When graphics
  (or the entire payload) fit in the dedicated `$FF1000..$FFEFFF` work RAM region,
  decompress once at reset and point the unchanged loader at those RAM bytes.
  Camera state and stack remain outside that region. Otherwise use compact raw
  ROM data. Large scrolling images may consequently show no size reduction.
- SMS: compressed scrolling is restricted to resident atlases, unpacked into VRAM
  before enabling display. Its frame loop is identical to the original. Dynamic
  cache atlases retain the byte-identical original ROM; experimental on-demand
  decoding was rejected because it increased refill time. See the SMS report.

This prevents compression from adding frame work. It does not remove existing
hardware/cache limitations of the original viewers. No claim about all physical
flash cartridges is made from an emulator test; the legacy ROM remains available.

## Measurements and validation

On the user's 740×740 colour-wheel source, resized and quantized for MD:

| Output | Dither | Original ROM | Reduced ROM |
|---|---|---:|---:|
| 320×224 static | off | 128 KiB | 8 KiB |
| 320×224 static | diagonal2 / Ostromoukhov 65% | 128 KiB | 16 KiB |
| 320×320 scrolling | off / diagonal2 / Ostromoukhov 65% | 128 KiB | 16 KiB |

These are image-specific measurements, not promised compression ratios. Detailed
SMS measurements and 1100-frame timing comparisons are in
[SMS-ROM-COMPRESSION.md](SMS-ROM-COMPRESSION.md).

`test_md_compression.py` executes the generated 68000 programs with Unicorn's
M68000 CPU, comparing decoded displayed tiles, CRAM and initial scrolling VRAM
against raw ROMs, including incompressible fallback. It also compares 96
scroll frames at each of three image sizes, including diagonals and reversals,
with equal instruction counts and exact VRAM/CRAM/VSRAM after every frame. `test_sms_compression*.py`
executes actual Z80 programs, checks VRAM/CRAM/maps and compares scrolling costs.
Browser tests load real Pyodide, generate original and reduced ROM downloads for
both routes and both modes, check header/size metadata and ensure the preview is
unchanged. CI also assembles the native decoders and checks embedded byte equality.

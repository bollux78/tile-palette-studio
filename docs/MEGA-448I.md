# Mega Drive 448i

Choose **H40 · 320 × 448i · entrelaçado** or **H32 · 256 × 448i · entrelaçado**
under Resolution. Quantize, then generate a test ROM using Auto or Static.
The downloaded file ends in `_megadrive_448i.bin`. PNGs contain all 448 lines.
The normal 320×448 scrolling preset remains progressive.

This is VDP Interlace Mode 2, register 12 = 0x87 for H40 or 0x06 for H32.
It uses 28 rows of 8×16, 4bpp cells: one palette per 128-pixel cell,
64 bytes per pattern. Even and odd lines are displayed in alternating fields.
Quantization fits both halves together. Dither and color conversion options
remain available. Horizontal/vertical deduplication operates on complete 8×16
cells; the vertical flip reverses all 16 rows.

The static viewer reserves VRAM 0xC000 and above for tables, so it accepts
up to 767 unique patterns plus one blank pattern at index zero. If exceeded,
enable **Substituir tiles similares** and quantize again. The existing tile
budget is interpreted in 8×16 patterns in this mode and capped at 767. The
loader uses its own base (pattern 1); the general tile-base field is not used.
The optional lossy reduction may not reach the budget when transparency or
shared-palette constraints prevent merging. ROM generation then reports the
limit instead of corrupting VRAM.

The loader uploads graphics before enabling the display. Lossless ROM
compression decompresses at boot and does not change the interlaced pixels.
Scrolling is not supported in this first version. 480i/PAL 240-line fields
are not enabled. No vertical anti-flicker filter is applied automatically.
Fine horizontal lines can flicker on a CRT or on bob deinterlacing.

Selecting a 448i preset or entering interlaced video mode enables aspect
correction and proportional fitting automatically, and disables raw canvas
centring. When correction was off, it selects the 240-line frame reference.
You can explicitly change the profile or disable correction afterwards. For
a TV-shaped preview/preparation: active-area
4:3 uses PAR (4/3)*448/width; the existing 240-line frame option uses 480
instead of 240 here. Square-pixel viewing remains available by disabling
aspect correction. The console sends the interlaced signal regardless of
that image-preparation choice.

The data ZIP contains `.tiles8x16.4bpp.bin`, a packed name table (omitted if
the image exceeds VRAM), CRAM and
metadata with the VDP settings. It is not a normal SGDK 8×8 resource.
Upload 64 blank bytes at VRAM zero, tile data at byte 64 and expand the
packed map to 64 columns in H40 or 32 columns in H32 at VRAM 0xC000.

## Validation

`tests/test_interlace.cjs`: browser, H32/H40 presets, workers, paired palette
constraints, PNG, raw/compressed ROMs, 8×16 exports, flips, lossy merging and
VRAM overflow rejection. Synthetic fixtures are saved under
`/tmp/interlace-artifacts` by default.

`python tests/interlace_execute.py /path/genesis_plus_gx_libretro.so /tmp/interlace-artifacts/320-auto.bin`
executes the 68000 loader with Unicorn, reconstructs every pixel independently
from VRAM/CRAM, then runs 120 frames in Genesis Plus GX with double-field
output. Both widths and both compression settings were checked locally.

Hardware reference: Sega Genesis Technical Overview, Interlace Mode 2:
https://www.aidanlawrence.com/other/Misc/SEGA2/Sega2.pdf

## Inspecting 448-line dithering

The View selector beside Zoom separates TV display aspect from pixel
inspection. **Pixels 1:1 · inspecionar dither** displays square source pixels
at the chosen integer zoom. It does not change preparation, quantization,
PNG or ROM bytes. TV retains the non-square pixel display aspect.

The pipeline already dithers the final 448-row prepared buffer; this update
does not replace a 224-row dither path. A constant-tone Bayer fixture checks
that all 224 adjacent row pairs have different Bayer phases. The fixture ROM
and reference PNG are saved as 320-dither-auto.bin and 320-dither-expected.png;
the same CPU/VDP and double-field emulator verifier accepts this diagnostic.
No post-dither row doubling or automatic vertical smoothing is used.

TV preview normalizes the interlaced display size: at a given zoom, 448
rows occupy the same height as 224 progressive rows. Each interlaced line
is half the height. 1:1 inspection instead shows the full 448-row pixel grid.
The ROM and PNG keep all rows in either view.

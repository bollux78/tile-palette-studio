# MDread Studio: WAD inventory, preparation and ordered pairs

## Complete image inventory

The old gallery used a hardcoded set of Doom episode-one sprite names. The
parser already detected sprite namespace entries, but that inventory was not
used by the UI or palette optimization. Both now use the actual WAD inventory,
including all animation frames and rotation suffixes. `S_*`, `SS_*` and numbered
sprite namespaces are supported; nested namespaces retain the enclosing range.
Invalid sprite patches are reported individually instead of stopping the gallery.

A new **Outros gráficos** tab exposes validated patch-format images outside the
sprite namespace, including weapons, HUD images, fonts and wall patches. Known
raw indexed screens are also decoded (320×200 screens and 320×N AUTOPAGE).
Binary sounds, music, map data and DOS text screens are not misidentified as
pictures. The original WAD is never modified or uploaded.

Heretic animated flats can contain 4160 bytes: a 4096-byte image followed by a
copy of its first 64-byte row. The engine uses the extension for horizontal
scroll offsets. The gallery now accepts such flats and displays the first
4096 bytes. `F_SKY1` markers remain excluded from floors. Supporting source:
https://github.com/chocolate-doom/chocolate-doom/blob/master/src/heretic/r_plane.c

The public Heretic shareware v1.2 IWAD (MD5
`ae779722390ec32fa37b0d361f7d82f8`) was tested locally:

| Category | Count |
|---|---:|
| Sprites (frames/rotations) | 791 |
| Floors/ceilings | 42 |
| Texture definitions (including sky) | 58 |
| Other graphics | 316 |

Every recognized sprite/graphic was decoded; no sprite warnings occurred. This
fixture is not committed. Synthetic CI fixtures cover the same structural cases.

The gallery renders in time-bounded batches and initially shows 48 cards. **Mostrar
mais** loads another batch; search always covers the entire WAD, including assets
not yet drawn. Tab counts describe the complete category, while the position bar
shows the number currently displayed.

## Brightness and contrast

Both sliders range from 0 to 200%, with neutral 100%. After COLORMAP lighting,
RGB preparation is `clamp(round((value * brightness / 100 - 128) * contrast / 100
+ 128), 0, 255)`. Preparation occurs before RGB3/pair conversion for walls, sky,
floors, sprites and other graphics, including the legacy preview. The source RGB
palette and WAD bytes are unchanged. Conversion caches are invalidated on edits.
Neutral settings return the original RGB palette exactly.

Values persist per WAD with its other settings, can be reset separately, and
are exported as `image: {brightness, contrast}` in `MDREAD_QUANT` when adjusted.
Neutral preparation omits this optional field to preserve the old configuration. The preview's
reference verifier explicitly distinguishes image preparation from historical
unadjusted hashes. A downstream ROM build must implement the same preparation;
these Studio changes alone do not prove binary parity with that separate build.

## Pair-aware Bayer

The old Bayer path applied a fixed RGB perturbation of up to one RGB3 step.
This could replace both colours of a byte-pair on alternating rows and columns,
superimposing a strong checkerboard on the renderer's vertical stripes.

The replacement starts from the ordinary best byte-pair, projects the remaining
colour error toward compatible alternative pairs, and permits only alternatives
that keep one physical pixel column unchanged after orientation. A modest
transition penalty discourages large spatial jumps. The optimizer scores actual
coverage quantized to the selected 4- or 16-rank mask, rather than an unattainable
continuous ratio. The intensity controls the alternative's coverage.

An exactly represented target introduces no extra ordered pattern. Zero intensity
matches None exactly, and transparent samples stay transparent. Pair order,
column-major byte packing and the renderer's existing spatial resolution are
unchanged. None, Floyd–Steinberg and DBS retain their previous decision paths.
When Bayer is selected, the exported `orderedPairs: 2` identifies the new ordered-pair algorithm for a
separate build implementation. The Studio does not claim that old Bayer build
converters will reproduce this new preview without being updated.

Tests: `node tests/test_mdread_wad.cjs` and
`node tests/test_mdread_heretic.cjs`. Optional local real-IWAD validation:
`HERETIC_TEST_WAD=/private/path/heretic1.wad node tests/test_mdread_heretic.cjs`.

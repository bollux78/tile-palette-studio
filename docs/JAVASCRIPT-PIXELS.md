# JavaScript pixel kernels — first migration

Both console entry points use the same `pixel-renderer.js`. Python/Pyodide still
prepares the source, fits and assigns hardware palettes, runs the other renderers,
and exports assets and ROMs. This is a partial migration, not a replacement of
Python or a change to available conversion settings.

Migrated kernels:

- Original conversion + Floyd–Steinberg.
- Pair conversion with dithering off or Floyd–Steinberg, both stripe/detail order.

`js_pixels.py` borrows contiguous NumPy arrays through Pyodide getBuffer. Output
indices and RGBA pixels are written directly into existing buffers. Buffer leases
are released in finally, never retained across calls. Temporary input conversion
ensures float32 RGB, uint8 eligibility and int32 palette identifiers. Native Python
and browsers without the script retain the Python reference implementation.

Serpentine direction, feedback rounding (float32 normal Floyd, float64 pair row
accumulators with float32 target/error operations), colour weights, palette and
transparency boundaries, protected pixels, index-zero rules and pair orientation
match the Python reference. The mix maximum remains 100. No new colours or ROM
formats are introduced. ROM decoding and scrolling are unaffected.

## Validation

`python -m pytest tests/test_js_pixels.py` compares randomized 19×33 fixtures with
transparent/protected holes, palette boundaries, odd widths, strengths 0/.38/1,
both orders and both hardware grids, including opaque SMS index zero.

`node tests/test_js_pixels_browser.cjs` runs real Pyodide in Chromium, compares
320×224 reference/JS buffers, then quantizes and downloads PNGs through both
console interfaces. Full quantization is compared with Python on the same image
and configuration. Benchmark timings include the Python↔JS buffer bridge.

Representative warm-environment browser timings, milliseconds (2026-12-11):

| Console | Kernel | Python | JavaScript |
| --- | --- | ---: | ---: |
| MD | Pairs off | 767.8 | 22.4 |
| MD | Pairs Floyd | 1095.4 | 26.3 |
| MD | Original Floyd | 671.6 | 11.6 |
| SMS | Pairs off | 682.3 | 32.4 |
| SMS | Pairs Floyd | 1085.3 | 25.9 |
| SMS | Original Floyd | 703.0 | 11.2 |

These are kernel measurements on a synthetic random image, not a promised total
speedup. Other dithering modes, palette optimization and image preparation still
use their existing implementations. The main thread remains synchronous during
these kernels; a Worker is not part of this change.

Previous published stable revision: `52338e37176b2e58eebeed4a5266c7ec2615f727`.

## Second migration: all conversion/dither modes

`studio-kernels.js` extends the shared renderer for both console routes. All
colour conversion/dithering selections now dispatch to JavaScript:

- Off and every existing ordered matrix (Bayer, diagonal, horizontal, vertical).
- Original Floyd and every pair-conversion combination, both pixel orders.
- Gaussian-error direct search (DBS), including the virtual pair palette.
- Blue-noise and Yliluoma plans, gamma-aware mixing and strength gates.
- Ostromoukhov and Zhou–Fang palette lookup and serpentine error diffusion.
- Seeded palette Lloyd refinement and weighted palette-distance evaluation.

This does not remove Pyodide. Image decoding/preparation/resampling, deterministic
NumPy random initialization, tile grouping/assignment, the gamut-projection
prepass used to prevent diffusion saturation, tile deduplication/clustering and
asset/ROM export still use the existing Python/NumPy/Pillow implementations.
These dependencies preserve the established image preparation and output formats.
No console timing, ROM loader or aspect ratio formula changes in this migration.

The advanced diffusion kernels receive the existing projected source and seeded
noise, preserving the anti-saturation fix. They never diffuse error across
transparency, protected pixels or palette boundaries. DBS keeps phase ordering,
float32 arithmetic and acceptance thresholds. Returned diagnostic energy sums
use JavaScript's double accumulator; image choices are regression-tested.

Yliluoma caches the 1025 possible gamma-mixed values per palette pair. This avoids
repeating powers for every source colour, without changing the 1024-step mixture
ratios. Source-plan caches are bounded (8192 entries for standard/pair renderers,
16384 for advanced ordered modes) rather than growing with arbitrary image size.
All borrowed NumPy buffers are released after each kernel call.

Validation adds `tests/test_all_js_kernels.py`: 336 cases across MD and opaque /
transparent SMS, both conversion profiles, all original/API matrix modes,
strengths 0/.38/.78/1, 2/5/16 colours and both pair orders. The browser test selects
all 13 visible dithering choices in both conversion profiles on both consoles
(52 UI combinations), compares complete indices/previews against Python, downloads
PNGs, packages assets and builds centred static ROMs. `STUDIO_TEST_IMAGE` accepts
an optional PNG fixture; `PALETTE_ARTIFACTS` records screenshots. `STUDIO_BENCH=1`
adds larger 40-iteration comparisons with locks, priorities and protected colour.

Previous published stable revision for this phase:
`4bdf13551ef3a1cadf23cb5a72726c11e61d99c3`.

### Full quantization benchmark (second migration)

40 requested iterations, 16 colours/palette, strength 100%, a deterministic RGB
gradient, with a locked/priority/protected skin-tone colour. MD uses 320×224 and
four palettes; SMS uses 256×192 and two palettes. The optimizer may converge before
40 iterations. Times include palette fitting and dithering, exclude image loading,
preparation, tile optimization and export. A single run is illustrative, not a
machine-independent speed guarantee. Every measured comparison had identical
palette entries and pixel indices. Full results: `benchmarks/js-all-20261211.json`.

| Console | Conversion | Dither | Python ms | JavaScript ms |
| --- | --- | --- | ---: | ---: |
| MD | original | diagonal2 | 542.8 | 235.7 |
| MD | original | bayer4 | 1173.3 | 341.1 |
| MD | original | yliluoma | 1295.1 | 474.9 |
| MD | original | zhou-fang | 1270.3 | 443.2 |
| MD | pairs | diagonal2 | 33200.3 | 299.7 |
| MD | pairs | bayer4 | 34092.6 | 510.1 |
| MD | pairs | yliluoma | 1496.6 | 505.9 |
| MD | pairs | zhou-fang | 1527.2 | 455.9 |
| SMS | original | diagonal2 | 110.2 | 31.8 |
| SMS | original | bayer4 | 568.6 | 118.1 |
| SMS | original | yliluoma | 311.9 | 113.5 |
| SMS | original | zhou-fang | 284.9 | 84.2 |
| SMS | pairs | diagonal2 | 9358.8 | 50.8 |
| SMS | pairs | bayer4 | 9963.1 | 140.5 |
| SMS | pairs | yliluoma | 382.6 | 107.6 |
| SMS | pairs | zhou-fang | 356.1 | 87.8 |

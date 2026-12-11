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

# Four manual palette-constrained dithering modes

The existing Diagonal 2 default, other ordered patterns, Floyd and DBS are kept.
There is no Auto-adjust feature. The user chooses the mode and strength.
All four modes are shared between Mega Drive and Master System through
`advanced_dither.py`; quantization/palette fitting and export formats are unchanged.

## Blue noise

An independently generated 32x32 void-and-cluster rank permutation distributes
minority dots. The generator uses a toroidal Gaussian (sigma 1.5), seed 20261203,
initial density 10%, relaxation, removal ranks, insertion to 50%, and inverted
removal for remaining ranks. The rank array is generated offline and committed;
NumPy alone is needed to reproduce it (`scripts/generate_blue_noise.py`).
At runtime the two closest luminance-weighted perceptual palette entries define
a mixture. Its ratio is projected in gamma-2.2 linear light. A single-entry
palette or exact palette colour produces a solid colour.

## Yliluoma

Independent adaptation of the arbitrary-palette pair-search approach (algorithm 1
and refinements), not a claim to implement every algorithm on the author's page.
All pairs and single palette colours are compared in bounded batches. Analytical
weighted projection finds a mixture in gamma-2.2 linear light; the mixed colour
is evaluated in luminance-weighted encoded RGB, with the author's 0.1 contrast
penalty and mixing-evenness factor. Ratios are rounded to 1/1024 for our 32x32
blue-noise mask. This combines perceptual palette-pair choice with dispersed
point placement rather than the article's example Bayer matrix.
Source colours are deduplicated per palette so repeated colours reuse plans.

For both positional modes, global image coordinates avoid restarting the mask
at every 8x8 tile. Strength reduces the fraction of mixed pixels using a shifted
rank gate; remaining pixels use the nearest perceptual entry. Zero bypasses the
new renderer and remains byte-identical to the Studio's existing Off path.

## Ostromoukhov and Zhou-Fang

Independent vector-RGB adaptations of the authors' greyscale methods. Numerical
coefficients, not source code, are transcribed into `dither_tables.py`:

- Ostromoukhov: all 256 right/down-left/down/sum rows from `varcoeffED.c`,
  August 2001. Every row is checked against its sum.
- Zhou-Fang: 128 coefficient rows and 128 modulation strengths from the authors'
  `tmed.cpp`, 2003-04-25. Indices above 127 mirror the lower half.

Serpentine diffusion selects a palette entry, then distributes the RGB error to
right, down-left and down (mirrored on alternate rows). Coefficient tone is source
luminance normalized to the current palette's luminance span. Zhou-Fang additionally
raises the decision threshold with positive, tone-dependent pseudorandom modulation,
implemented in colour along that palette's RGB span. Modulation changes only the
colour decision, not the error that is propagated. Randomness is reproducible from
the configured seed, independent of global RNG state.

At high strengths, unreachable source colours would otherwise accumulate an
unbounded error (integrator windup). Before diffusion, targets are projected to
the assigned palette's convex hull in weighted RGB (2:4:1). Interior targets are
unchanged. Point, line and planar palettes are handled explicitly. This affects
only a private rendering copy, never the fitted palette or original image.
Corrected samples are also bounded by that palette's channel ranges before
computing feedback. The strength control still spans the full 0–100% range.

A bounded 5-bit-per-channel lookup accelerates nearest-palette decisions using
the Studio's weighted RGB distance. This is an approximation, not an exact full
24-bit nearest-colour search or bit-for-bit reproduction of the greyscale C samples.
Every lookup result still belongs to the assigned tile palette. Runtime performance
is measured in the browser; greyscale paper speed comparisons are not assumed to
apply to this colour/Pyodide implementation.

## Hardware and image constraints

Only the existing per-tile palette may be used. Mega Drive colour zero and optional
SMS alpha are reserved as before; the optional SMS border slot remains fitted by
the original quantizer. Diffusion is discarded at palette changes, padding,
transparent pixels and protected-colour pixels. Protected pixels are painted by
the existing closest-solid-colour path. Alpha is not changed by these renderers.
No colours, slots, or diffusion errors are shared illegally across palette boundaries.
The original source is never modified. PNG/data/ROM use the ordinary export path.

Blue-noise distributions and diffusion can increase unique tile counts. Existing
VRAM limits and optional lossy tile substitution continue to apply; a legal colour
image is not a guarantee that every static-screen tile budget will fit it.

## Primary references

- Robert Ulichney, *The Void-and-Cluster Method for Dither Array Generation* (1993):
  https://cv.ulichney.com/papers/1993-void-cluster.pdf
- Robert Ulichney, *Filter Design for Void-and-Cluster Dither Arrays* (1994):
  https://cv.ulichney.com/papers/1994-filter-design.pdf
- Victor Ostromoukhov, *A Simple and Efficient Error-Diffusion Algorithm* (2001):
  https://perso.liris.cnrs.fr/ostrom/publications/pdf/SIGGRAPH01_varcoeffED.pdf
  Author's sample: https://www.iro.umontreal.ca/~ostrom/varcoeffED/varcoeffED.tar
- Bingfeng Zhou and Xifeng Fang, *Improving mid-tone quality of variable-coefficient
  error diffusion using threshold modulation* (2003), DOI 10.1145/882262.882289.
  Authors' sample: https://github.com/cczbf/TMED/blob/master/tmed.cpp
- Joel Yliluoma, *Arbitrary-palette positional dithering algorithm*:
  https://bisqwit.iki.fi/story/howto/dither/jy/

## Validation

Tests check hardware RGB grids, legal palette indices, source alpha/padding,
locked colours and the SMS border, exact zero-strength behaviour, solid protected
colours, no cross-palette diffusion, deterministic output and grey-tone coverage.
The rank mask must be a full permutation and suppress low-frequency spectral
energy relative to an equal-density random mask. Real Pyodide UI tests exercise
all four modes, PNG equality with the displayed result, data packages, static
ROM headers and English help. These are engineering checks; final aesthetic
selection belongs to the user and physical-hardware display evaluation is separate.

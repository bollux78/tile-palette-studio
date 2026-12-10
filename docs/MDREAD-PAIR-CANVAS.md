# Mega Drive pair conversion with independent dithering

**Conversão de cores** selects Original or Mistura de pares · MDread. Original
retains the existing per-pixel conversion. Pair conversion adds three independent
controls: mixing strength, maximum colour distance0–7, and stripe/detail ordering.
The original dithering selector remains available; its strength is separate from
mixing strength. All final pixels belong to the assigned tile's hardware palette.
Protected source colours and transparency retain solid rendering.

For pair conversion, Floyd–Steinberg diffuses error between adjacent byte-pair
means, respecting palette/alpha/protected boundaries. Ordered modes interpolate
compatible pairs using their rank matrices, retaining a stable endpoint to avoid
heavy checkerboard modulation. DBS searches pair-mean choices rather than
rewriting physical endpoints. The four newer advanced modes retain their existing
pixel conversion as a first stage, followed by pair selection; these are composed
adaptations, not bit-identical MDread implementations. Final ordering selects the
two physical colours; stripe order is fixed dark/light, while detail order matches
the source pixels. No additional colours are stored in CRAM.

Bayer2×2 and4×4 are now also explicit dropdown options. Original conversion uses
the existing linear-light candidate-generation approach with4/16 ranks. Existing
diagonal, vertical, Floyd, DBS, blue-noise and other modes remain selectable.

**Centralizar na tela sem redimensionar** is a single checkbox. It uses the current
Resolução dropdown dimensions (or manually entered width/height), preserves the
source pixel dimensions and centres the image. It does not force H40/H32 or alter
the selected preset. Images exceeding the target canvas are rejected rather than
cropped. A screen-sized canvas uses the ordinary automatic static-ROM path.
Unchecking restores the selected resizing/fit behaviour. Quantize again after edits.

Validation includes legal palette indices across13 dither choices, independent
mix/Floyd strengths, transparent pixels, centred odd-sized sprites in H40/H32,
static ROM generation and oversized-source rejection. Original conversion retains
its previous defaults and rendering paths.

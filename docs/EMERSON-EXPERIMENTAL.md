# Emerson experimental

Select **Conversão de cores → Emerson · experimental** in either console.
Choose checkerboard 50% or Bayer 2×2 (25/50/75%). The usual dithering selector
is disabled in this mode. Its strength slider controls the penalty for mixing:
zero selects solid colours only. Protect flat areas suppresses mixing where
all four immediate neighbours belong to the same palette and differ by no more
than 4 RGB units per channel. Disable it to apply patterns to uniform fills.

This is an independent reconstruction from shared snippets and screenshots,
not a port or exact reproduction of Emerson's complete quantizer.

Palette fitting and tile assignment retain the Studio's existing process.
Rendering evaluates solid colours and all two-colour combinations available
in each assigned palette, mixes exact sRGB-linear components and compares
Oklab lightness/chroma with a contrast penalty. Unlike the shared VGA64 code,
it supports arbitrary subsets within each hardware tile palette; it does not
require endpoints to differ by only one native RGB level. It uses no diffusion
and the ordered pattern has period 2, aligned to the image. Protected colours
and alpha keep their existing behavior. Existing Original/MDread rendering is
unchanged. Images with different source colours or assigned palettes can still
produce different tiles. No copyrighted scenario is included in the repository.

Checks: `node tests/test_emerson.cjs` (Playwright). Optionally set EMERSON_SOURCE
to a local stage1_original.png to test the complete 1296×240 scenario. Outputs
for that local check go to /tmp/emerson-artifacts, not the repository.

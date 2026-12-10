# Mega Drive pair mixing and canvas enlargement

Select **Mistura de pares · MDread** in Dithering. Intensity controls the
contrast penalty for mixed pairs; colour distance limits the two colours in
Mega Drive steps0–7. Stripe order keeps dark/light columns fixed; detail order
matches the source's two physical pixels. Palette fitting remains the existing
per-tile algorithm; final pair selection uses only that tile's opaque entries.
Protected colours, transparency and unmatched edge pixels retain solid rendering.
This mode is an alternative to the existing dithers; it does not combine a second
spatial dither with pair mixing. PNG, project data and ROM use the rendered pixels.

**Centralizar em H40/H32** selects320×224 or256×224, switches to **Ampliar tela ·
centralizar sem redimensionar**, disables linked dimensions and chooses automatic
ROM type. Quantize again. The original pixel dimensions are retained and the
image is centred; excess space uses transparency or the selected background.
Images larger than the requested canvas are rejected rather than silently cropped.
These screen-sized outputs use static ROM generation, avoiding the scrolling
viewer's minimum-image-size error. Width/height can also specify a custom canvas.

Tests cover odd-sized transparent sprites, exact centred bounding boxes in both
screen modes, legal palette indices, static ROM generation and undersized canvas
rejection. Existing advanced dither tests remain applicable.

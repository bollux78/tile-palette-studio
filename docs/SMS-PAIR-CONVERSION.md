# Master System pair conversion

The Master System Studio now exposes Original and Mistura de pares under colour
conversion, with mixing strength0–100, maximum distance0–3 hardware steps, and
stripe/detail ordering. Dithering and its strength remain independently selectable,
including Floyd–Steinberg, Bayer2/4, DBS and the other existing modes.

The shared pair renderer accepts the console's RGB step and first opaque index.
SMS uses85-unit RGB steps: entries are always from its64-colour hardware grid.
Index0 remains usable when alpha is disabled; with alpha it is reserved. The
optional palette1 border entry remains fitted/locked by the original SMS quantizer.
Pair decisions never cross palette, transparent or protected-colour boundaries.

DBS uses the SMS callback on virtual pair means; it does not depend on loading
the Mega Drive quantizer in Pyodide. Original conversion remains the default and
retains its original rendering path. Metadata records the selected conversion and
pair parameters; PNG, data packages and ROM use the resulting palette indices.

Tests cover all13 dither choices, alpha, index0 opacity, white255 in Floyd,
independent strengths, border preservation, hardware grids, metadata and static
ROM generation. Mixing100 remains selectable in SMS, MD and MDread.

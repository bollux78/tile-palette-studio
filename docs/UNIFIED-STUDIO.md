# One Studio, two consoles

The Console selector in the common header switches Mega Drive / Master System
without navigating away from the page. The second console's existing engine is
loaded lazily and retained, so each console keeps its own settings, palette locks
and result during the session. The current source File follows a console switch
in either direction, including files opened by drag/drop or paste through the
normal loadFile path. No source image is uploaded or persisted by the switcher.

The header, help and language flags remain common. The embedded engine's duplicate
header is hidden, its engine status is reflected in the common header, and language
changes are forwarded. Legacy direct URLs remain usable. Initialization is guarded
with embedded=1 to prevent recursively nesting Studios. Console-specific code stays
modular; the visible user flow is one workspace with a top-level console selector.

Feature parity includes canvas centring in both engines, using the chosen dropdown
or manual resolution without rescaling the source. Each engine retains hardware
limits: MD RGB step34 / four palettes versus SMS step85 / two palettes, different
VRAM budgets and native ROM formats. MD's ROM H32/H40 viewport selector is the only
control-ID exception because the SMS viewer has a fixed hardware viewport.

`test_console_switcher.cjs` checks control-ID parity and common feature option
lists, switching from either legacy entry point, shared source images in both
directions, unchanged page URL, retained per-console settings, language forwarding,
canvas options and responsive width. Both existing studio-help browser tests pass.
The SMS centred31×47 sprite test verifies exact alpha bounds on256×192 and static
ROM generation. The original quantization and export paths remain unchanged.

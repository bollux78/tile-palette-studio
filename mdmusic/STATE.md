# MDMusic 05EF (experimental)
- Base: 05EE, stable main e5fd6edc5557d1997a06929fef6c5ed502799a95. No changes to audio driver cores.
- Approved SGDK artwork: 320×224, 179 source tiles, palettes 0–1 used in art. 216 unique compiled art tiles, padded to 226. Palette 2 gray text, palette 3 independent cover. Cover 40×40 at x34..38, y3..7; VRAM $9c40..$9f5f.
- 14 list rows x2..38 (37 chars), cursor x1, no scrollbar; 29-char album/title, 37-char footer, header status/version. Loop marker no longer shown. B toggles display in playlist without stopping sound; START preserves native detailed player.
- MOD visualizer reads actual channel levels; other formats show a rotating playback indicator (not amplitude), freezes on pause. Covers override both. GIF initial frame only; folder cover priority cover/folder/front/album/capa, then natural filename order.
- Test commands (repo root): node mdmusic/tool/demo05ef.cjs; node mdmusic/tool/check05ef.cjs. Demo is original music/abstract artwork and contains MOD/no cover, MIDI/cover, WAV/no cover. Musashi VDP harness passed with both 04G/06E; checks GUI, cover/palette, B, pause, detail, 512-track SSF metadata. Real hardware and browser image decoding still need verification.
- Next: validate ROM on console before promoting to GitHub Pages. True per-channel meters on non-MOD engines remain an enhancement.

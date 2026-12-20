"""Replace MIDI's 96 4bpp glyphs with the playlist's loader font."""
import ast
import sys
from pathlib import Path

font = ast.literal_eval(Path(sys.argv[1]).read_text().split('=',1)[1].strip().rstrip(';').replace('{','[').replace('}',']'))[0]
tiles = bytes(
    ((row >> bit & 1) << 4) | (row >> (bit-1) & 1)
    for glyph in font for originalRow in glyph for row in [originalRow | (originalRow >> 1)] for bit in (7,5,3,1)
)
assert len(tiles) == 3072
original = Path(sys.argv[2]).read_bytes()
assert len(original) == len(tiles)
for arg in sys.argv[3:]:
    path = Path(arg)
    data = path.read_bytes()
    assert data.count(original) == 1, f'Unexpected font in {path}'
    path.write_bytes(data.replace(original, tiles, 1))
    print(path, hex(data.index(original)))

"""Apply to the 05C core. Table at $14000, 64 bytes/track, keys then caption."""
from pathlib import Path
import sys,gzip
b=bytearray(Path(sys.argv[1]).read_bytes())
assert b[0x6d76:0x6d80].hex()=='70003002c0bc00000005'
# D0 holds direction mask. Fetch destination for this cursor and mask.
code=bytes.fromhex('323900fffa0c ed49 41f900014000 d0c1 7200 12300000 33c100fffa0c')
b[0x6d76:0x6d76+len(code)]=code
j=0x6d76+len(code)
b[j:j+4]=bytes.fromhex('6000')+(0x6dea-j-2).to_bytes(2,'big')
# panel(6, row + 16, 1), tail call list()
wrapper=bytes.fromhex('303900fffa0c ed48 41f900014010 d0c0 48780001 2f08 48780006 4eb90003943c defc000c 4ef9000394c0')
for j in (0x6be4,0x6dea):
 assert b[j:j+6].hex()=='4eb9000394c0'
 b[j+2:j+6]=(0x33000+len(b)).to_bytes(4,'big')
b.extend(wrapper)
b=b.replace(b'D-PAD  SELECT        A  PLAY',b'UP/DN SONG  LR ALBUM  A PLAY')
assert len(b)<=53248
Path(sys.argv[2]).write_bytes(gzip.compress(b,mtime=0))

# 05D -> 05E. High word of rate is zero for PCM or type:pitch for HQ.
import gzip,sys
from pathlib import Path
b=bytearray(gzip.open(sys.argv[1]).read())
def hook(p,old,code):
 assert b[p:p+6]==bytes.fromhex(old)
 b[p:p+6]=bytes.fromhex('4ef9')+(0x33000+len(b)).to_bytes(4,'big')
 b.extend(bytes.fromhex(code))
# D4 skips DQ1 header after range checks. Z80 reads table at start-1.
hook(0xc770,'bcbc00007d00','2006 4840 4a40 660c bcbc00007d00 4ef90003f776 1600 e048 1f400028 068400000009 4ef90003f7c0')
# Keep the byte rate for the timer.
hook(0x72e6,'2f7c00000000','426f005c 42af007c 4ef90003a2ee')
assert len(b)<=53248
Path(sys.argv[2]).write_bytes(gzip.compress(b,mtime=0))

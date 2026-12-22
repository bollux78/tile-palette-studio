"""Import the approved SGDK package. No quantization; only status/version/command glyph changes."""
from pathlib import Path
import zipfile,struct,json,sys
root=Path(__file__).resolve().parents[1]
prior=json.loads((root/'skin-art.js').read_text().split('const SKIN_ART=',1)[1].rstrip(';\n'))
with zipfile.ZipFile(sys.argv[1]) as z:
 def get(s):return z.read(next(n for n in z.namelist() if n.endswith(s)))
 t=get('.tiles.4bpp.bin'); m=struct.unpack('>1120H',get('.map.attr.be.bin')); p=list(struct.unpack('>64H',get('.palettes.cram.be.bin')))
assert len(t)==179*32 and all((v>>13)<2 for v in m)
# Reserve pal 2 for gray text, pal 3 for the album art. Font index 1=white.
p[1],p[4]=p[4],p[1]
p[32:48]=p[:16];p[33]=0x888;p[48:64]=[0]*16
# pal 1 header: black index 1 duplicated by index0, keep it unchanged; version uses nearest light colour.
def cell(v):
 b=t[(v&2047)*32:((v&2047)+1)*32]
 arr=[[((b[(7-y if v&0x1000 else y)*4+(7-x if v&0x800 else x)//2]>>(0 if (7-x if v&0x800 else x)%2 else 4))&15) for x in range(8)] for y in range(8)]
 if not v&0x2000:arr=[[{1:4,4:1}.get(c,c) for c in row]for row in arr]
 return arr
cells=[cell(v) for v in m]
def pack(a):return bytes((r[x]<<4)|r[x+1] for r in a for x in range(0,8,2))
def flip(a,h,v):return [r[::-1] if h else r[:] for r in (a[::-1] if v else a)]
tiles=[];lookup={}
def store(a,pal):
 for h,v in ((False,False),(True,False),(False,True),(True,True)):
  b=pack(flip(a,h,v))
  if b in lookup:return (pal<<13)|(0x800 if h else 0)|(0x1000 if v else 0)|0x400|lookup[b]
 b=pack(a);i=len(tiles);lookup[b]=i;tiles.append(b)
 return pal<<13|0x400|i
# Compact 4x6 header type, 5px advance. Both strings stay within the
# uninterrupted red field, with the original diagonal pattern untouched.
compact={
 'A':['0110','1001','1001','1111','1001','1001'],
 'D':['1110','1001','1001','1001','1001','1110'],
 'E':['1111','1000','1110','1000','1000','1111'],
 'G':['0111','1000','1011','1001','1001','0111'],
 'H':['1001','1001','1111','1001','1001','1001'],
 'I':['111','010','010','010','010','111'],
 'L':['1000','1000','1000','1000','1000','1111'],
 'N':['1001','1101','1011','1001','1001','1001'],
 'O':['0110','1001','1001','1001','1001','0110'],
 'P':['1110','1001','1001','1110','1000','1000'],
 'R':['1110','1001','1001','1110','1010','1001'],
 'S':['0111','1000','0110','0001','0001','1110'],
 'U':['1001','1001','1001','1001','1001','0110'],
 'V':['1001','1001','1001','1001','0110','0110'],
 'Y':['1001','1001','0110','0100','0100','0100'],
 '0':['0110','1001','1001','1001','1001','0110'],
 '5':['1111','1000','1110','0001','1001','0110'],
 ' ':['0000']*6
}
def header_line(word,y0):
 # All text is centered at x260.5 on the solid red panel.
 work={};x0=(521-(5*len(word)-1))//2
 for j,ch in enumerate(word):
  for dy,row in enumerate(compact[ch]):
   for dx,b in enumerate(row):
    if b!='1':continue
    x=x0+j*5+dx+(4-len(row))//2;y=y0+dy;i=y//8*40+x//8
    if i not in work:work[i]=[r[:] for r in cells[i]]
    pal=m[i]>>13
    # Assert all painted pixels were on a red background, not a stripe.
    c=p[pal*16+work[i][y%8][x%8]]
    assert (c&14)>=8 and (c&0xee0)==0,(word,x,y,hex(c))
    work[i][y%8][x%8]=1 if pal==0 else 14
 return work
status=[]
for word in ('PLAYING','PAUSED','ERROR'):
 work=header_line(word,2)
 status.append([store(work.get(i,cells[i]),m[i]>>13) for i in range(30,37)])
for i,a in header_line('VER 05EI',10).items():cells[i]=a
# Reflow the original footer's C/START lettering by 12px; replace STOP
# with six letters, using its original 6px font and the same exact palette.
def pix(x,y):return cells[y//8*40+x//8][y%8][x%8]
def put(x,y,c):cells[y//8*40+x//8][y%8][x%8]=c
old=[[pix(x,y) for x in range(320)]for y in range(224)]
for y in range(207,217):
 for x in range(162,312):put(x,y,2)
 for x in range(188,298):
  put(x+12,y,old[y][x])
# B button spans x155..162, copy intact; light font matches command bar.
for y in range(207,217):
 for x in range(155,163):put(x,y,old[y][x])
small={'S':['0111','1000','0110','0001','0001','1110'],'C':['0111','1000','1000','1000','1000','0111'],'R':['1110','1001','1110','1010','1001','1001'],'E':['1111','1000','1110','1000','1000','1111'],'N':['1001','1101','1011','1001','1001','1001']}
for j,ch in enumerate('SCREEN'):
 for y,row in enumerate(small[ch]):
  for x,b in enumerate(row):
   if b=='1':put(166+j*5+x,209+y,1)
words=[store(a,m[i]>>13) for i,a in enumerate(cells)]
# Animated playback indicator for drivers without exposed per-channel levels.
# It is explicitly not a fake spectrum: rotating marker, paused when paused.
import math
activity=[]
for phase in range(4):
 a=[[4]*40 for _ in range(40)]
 for y in range(40):
  for x in range(40):
   dx,dy=x-19.5,y-19.5;r=math.hypot(dx,dy)
   if 11<=r<17:a[y][x]=5 if r<15 else 2
   if r<5:a[y][x]=3 if r>2 else 9
   if 11<=r<17 and ((math.atan2(dy,dx)-phase*math.pi/2+math.pi)%(2*math.pi)-math.pi).__abs__()<0.48:a[y][x]=9
 activity.extend(store([row[tx*8:tx*8+8]for row in a[ty*8:ty*8+8]],0) for ty in range(5) for tx in range(5))
assert len(tiles)<=226,len(tiles)
count=len(tiles);tiles += [bytes(32)]*(226-count)
out={'tiles':b''.join(tiles).hex(),'map':struct.pack('>1120H',*words).hex(),'palette':struct.pack('>64H',*p).hex(),'detail':prior['detail'],'status':struct.pack('>21H',*(status[0]+status[1]+status[2])).hex(),'activity':struct.pack('>100H',*activity).hex(),'tileCount':226}
(root/'skin-art.js').write_text('// 05EI approved SGDK art, exact pixels, dynamic header glyphs.\nconst SKIN_ART='+json.dumps(out,separators=(',',':'))+';\n')
print('art',count,'unique tiles, padded to 226')

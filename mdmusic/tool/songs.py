# Test songs written by this script: no recorded or commercial music. Copyright (C) 2026 MDMusic, GPL-3.0-or-later.
import struct,math,io,wave
def vlq(n):
 o=[n&127]
 while n:=n>>7:o.insert(0,n&127|128)
 return bytes(o)
def chunk(ev): # (tick, order, bytes)
 o=bytearray();t=0
 for q,_,b in sorted(ev,key=lambda e:(e[0],e[1])):o+=vlq(q-t)+b;t=q
 return b'MTrk'+struct.pack('>I',len(o))+bytes(o)
def midi(loop=False,bars=8,piano=True):
 """Eight bars in A minor: bass, chords, lead and a full drum kit. loop: marked from bar 3 to the end."""
 T=480;song=[(0,0,b'\xff\x03\x0bTeste MDDev'),(0,0,b'\xff\x02\x07MDMusic'),(0,0,b'\xff\x51\x03'+(500000).to_bytes(3,'big')),(T*16,0,b'\xff\x51\x03'+(454545).to_bytes(3,'big'))]
 if loop:song+=[(T*8,0,b'\xff\x06\x09loopStart'),(T*4*bars,0,b'\xff\x06\x07loopEnd')]
 song.append((T*4*bars,9,b'\xff\x2f\x00'))
 def note(l,c,t,d,n,v):l+=[(int(t*T),2,bytes([0x90|c,n,v])),(int((t+d)*T),1,bytes([0x80|c,n,0]))]
 bass,chord,lead,drum=[(0,0,b'\xc0\x21')],[(0,0,b'\xc1\x00' if piano else b'\xc1\x59')],[(0,0,b'\xc2\x51'),(0,0,b'\xb2\x0a\x28')],[]
 roots=[45,41,48,43]
 for b in range(bars):
  r=roots[b%4]
  for i in range(8):note(bass,0,b*4+i*.5,.4,r-12+(12 if i%4==3 else 0),100)
  third=3 if r==45 else 4
  for n in (r+12,r+12+third,r+19):note(chord,1,b*4,1.8,n,80);note(chord,1,b*4+2,1.8,n,70)
  for i,n in enumerate([r+24,r+31,r+24+third,r+36,r+31,r+24+third]):note(lead,2,b*4+i*.625,.5,n,90)
  for i in range(8):note(drum,9,b*4+i*.5,.2,46 if i==7 else 42,70+20*(i%2==0))
  for q in (0,2,2.5):note(drum,9,b*4+q,.2,36,120)
  for q in (1,3):note(drum,9,b*4+q,.2,38,115)
  if b%4==0:note(drum,9,b*4,.2,49,110)
  if b%4==3:
   for i,n in enumerate((50,47,45,43)):note(drum,9,b*4+3+i*.25,.2,n,100+5*i)
 tr=[song,bass,chord,lead,drum]
 for x in tr[1:]:x.append((max(e[0] for e in x),9,b'\xff\x2f\x00'))
 return b'MThd'+struct.pack('>IHHH',6,1,len(tr),T)+b''.join(map(chunk,tr))
def gd3(title,game,author):
 s=[title,'',game,'','Sega Mega Drive / Genesis','',author,'','2026','','']
 d=b''.join(x.encode('utf-16-le')+b'\0\0' for x in s);return b'Gd3 '+struct.pack('<II',0x100,len(d))+d
def vgm(cmds,ym=0,psg=3579545,opll=0,tags=None):
 d=bytearray();loop=0;t=0;lt=0
 for c in cmds:
  if c=='loop':loop=64+len(d);lt=t;continue
  if c[0]==0x62:t+=735
  elif c[0]==0x61:t+=c[1]|c[2]<<8
  elif 0x80<=c[0]<0x90:t+=c[0]&15
  d+=bytes(c)
 d.append(0x66);h=bytearray(64);h[:4]=b'Vgm ';g=gd3(*tags) if tags else b''
 struct.pack_into('<II',h,4,64+len(d)+len(g)-4,0x150);struct.pack_into('<II',h,12,psg,opll)
 if tags:struct.pack_into('<I',h,20,64+len(d)-20)
 struct.pack_into('<I',h,24,t);struct.pack_into('<I',h,36,60)
 if loop:struct.pack_into('<II',h,28,loop-28,t-lt)
 h[40]=9;h[42]=16;struct.pack_into('<I',h,44,ym);struct.pack_into('<I',h,52,12);return bytes(h+d+g)
F=lambda n:(lambda f,b:(round(f),b))(*(lambda x,b:(x,b))(*norm(440*2**((n-69)/12)*2**20/(7670454/144))))
def norm(x):
 b=0
 x*=2 # block 0
 while x>=1024*2-1:x/=2;b+=1
 return x,b
def fmvgm(pcm=True):
 """YM2612 and PSG, loop from the second bar; pcm: kick and snare on the DAC, two different sounds."""
 kick=bytes(int(128+110*math.sin(2*math.pi*(90*math.exp(-i/900)+40)*i/8000)*math.exp(-i/700)) for i in range(2200))
 x=[1];snare=[]
 for i in range(1600):x[0]=(x[0]*1103515245+12345)&0x7fffffff;snare.append(int(128+90*((x[0]>>16&255)/127.5-1)*math.exp(-i/400)))
 data=kick+bytes(snare);c=[]
 if pcm:c.append(b'\x67\x66\x00'+struct.pack('<I',len(data))+data)
 def patch(ch,alg,ops):
  p,k=divmod(ch,3);o=[]
  for s,op in enumerate(ops):
   for r,v in enumerate(op):o.append([0x52+p,0x30+16*r+4*s+k,v])
  return o+[[0x52+p,0xb0+k,alg],[0x52+p,0xb4+k,0xc0]]
 ORG=[(1,36,0x1f,8,0,0x18),(2,40,0x1f,8,0,0x18),(1,30,0x1f,8,0,0x18),(1,14,0x1f,6,0,0x18)]
 BASS=[(0,24,0x1f,10,0,0x28),(1,34,0x1f,10,0,0x28),(0,30,0x1f,10,0,0x28),(1,8,0x1f,8,0,0x28)]
 c+=[[0x52,0x22,0],[0x52,0x27,0],[0x52,0x2b,0x80 if pcm else 0]]+patch(0,4<<3|0,BASS)+patch(1,2<<3|4,ORG)+patch(3,2<<3|4,ORG)+[[0x50,x] for x in (0x9f,0xbf,0xdf,0xff)]
 def on(ch,n):p,k=divmod(ch,3);f,b=F(n);q=k+4*p;return [[0x52,0x28,q],[0x52+p,0xa4+k,b<<3|f>>8],[0x52+p,0xa0+k,f&255],[0x52,0x28,0xf0|q]]
 def tone(ch,n,v):p=round(3579545/32/(440*2**((n-69)/12)));return [[0x50,0x80|ch<<5|p&15],[0x50,p>>4],[0x50,0x90|ch<<5|v]]
 roots=[45,41,48,43]
 for bar in range(5):
  if bar==1:c.append('loop')
  r=roots[bar%4]
  for s in range(16):
   if s%2==0:c+=on(0,r-12+(12 if s%8==6 else 0))
   if s%4==0:c+=on(1,r+12)+on(3,r+19)
   if s%3==0:c+=tone(0,r+24+(s%12),4)
   wait=7*735
   hit=(0,2200) if s in (0,8,10) else (2200,1600) if s in (4,12) else None
   if pcm and hit:
    c.append(b'\xe0'+struct.pack('<I',hit[0]))
    n=min(hit[1],wait//6);c+=[[0x86]]*n;wait-=n*6
   c.append([0x61,wait&255,wait>>8])
 return vgm(c,7670454,tags=('Passo Novo','Teste','MDMusic'))
def psgvgm():
 """SN76489 alone, with noise drums and a loop: the ROM gets three versions."""
 c=[[0x50,x] for x in (0x9f,0xbf,0xdf,0xff)]
 roots=[57,53,60,55]
 def tone(ch,n,v):p=round(3579545/32/(440*2**((n-69)/12)));return [[0x50,0x80|ch<<5|p&15],[0x50,p>>4],[0x50,0x90|ch<<5|v]]
 for bar in range(6):
  if bar==2:c.append('loop')
  r=roots[bar%4]
  for s in range(16):
   if s%2==0:c+=tone(0,r+(0,7,12,7)[s//2%4],3)
   if s%4==0:c+=tone(1,r-12,2)
   if s%8==0:c+=tone(2,r+16,6)
   kind=(6,(0,4,9,15)) if s%8==0 else (4,(1,3,6,9,12,15)) if s%8==4 else (5,(4,9,15)) if s%2==0 else (0,())
   if kind[1]:c.append([0x50,0xe0|kind[0]])
   for f in range(7):
    if f<len(kind[1]):c.append([0x50,0xf0|kind[1][f]])
    c.append([0x62])
 return vgm(c)
def opllvgm():
 """YM2413 with rhythm, as on the FM Unit of the Master System."""
 c=[[0x51,14,0x20],[0x51,0x16,0x20],[0x51,0x17,0x50],[0x51,0x18,0xc0],[0x51,0x26,5],[0x51,0x27,5],[0x51,0x28,1],[0x51,0x36,1],[0x51,0x37,0x11],[0x51,0x38,0x11],'loop']
 for bar in range(4):
  for s in range(16):
   n=(57,53,60,55)[bar]+(0,7,12,3)[s//2%4];f=440*2**((n-69)/12);b=4;x=round(f*2**(19-b)/49716)
   if s%2==0:c+=[[0x51,0x20,b<<1],[0x51,0x30,0x32],[0x51,0x10,x&255],[0x51,0x20,0x10|b<<1|x>>8]]
   c+=[[0x51,14,0x20],[0x51,14,0x20|(0x11 if s%8==0 else 9 if s%8==4 else 1)]]+[[0x62]]*7
 return vgm(c,0,3579545,3579545)
def wav(rate=22050,sec=1.5):
 a=io.BytesIO()
 with wave.open(a,'wb') as w:w.setparams((1,2,rate,0,'NONE',''));w.writeframes(b''.join(struct.pack('<h',int(20000*math.sin(2*math.pi*(330+110*int(4*i/rate))*i/rate)*math.exp(-(i%(rate//4))/3000))) for i in range(int(rate*sec))))
 return a.getvalue()
def mod():
 """Four-channel ProTracker module: a square wave and a decaying one."""
 b=bytearray(1084);b[:20]=b'teste mddev'.ljust(20,b'\0')
 smp=[bytes((60 if i%32<16 else 196) for i in range(64)),bytes(int(100*math.sin(i*i/900)*math.exp(-i/500))&255 for i in range(2000))]
 for i,s in enumerate(smp):p=20+30*i;struct.pack_into('>H',b,p+22,len(s)//2);b[p+25]=48;struct.pack_into('>HH',b,p+26,0,len(s)//2 if i==0 else 1)
 b[950]=1;b[951]=127;b[1080:1084]=b'M.K.';pat=bytearray(1024)
 def put(row,ch,sample,period,fx=0,arg=0):p=row*16+ch*4;pat[p:p+4]=bytes([sample&0xf0|period>>8,period&255,(sample&15)<<4|fx,arg])
 for r in range(0,64,4):put(r,0,1,(428,539,453,360)[r//16]);put(r+2,1,1,(214,269,226,180)[r//16])
 for r in range(0,64,8):put(r,3,2,428)
 return bytes(b+pat+b''.join(smp))
def all_songs():
 import gzip
 return {'demo.mid':midi(),'laco.mid':midi(True),'passo.vgm':fmvgm(),'passo-fm.vgz':gzip.compress(fmvgm(False),mtime=0),'psg.vgm':psgvgm(),'opll.vgm':opllvgm(),'som.wav':wav(),'teste.mod':mod()}
if __name__=='__main__':
 import sys,pathlib;d=pathlib.Path(sys.argv[1]);d.mkdir(parents=True,exist_ok=True)
 for n,b in all_songs().items():(d/n).write_bytes(b);print(n,len(b))

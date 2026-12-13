"""Execute generated 448i ROMs in a real Genesis Plus GX libretro core.
Usage: python interlace_execute.py core.so /tmp/interlace-artifacts/256-auto.bin
The expected PNG must be alongside the ROM as 256-expected.png.
"""
import ctypes as C,sys
from pathlib import Path
from PIL import Image
import numpy as np
core,rompath=sys.argv[1:3];rompath=Path(rompath);rom=rompath.read_bytes()
class Info(C.Structure):_fields_=[('path',C.c_char_p),('data',C.c_void_p),('size',C.c_size_t),('meta',C.c_char_p)]
class Variable(C.Structure):_fields_=[('key',C.c_char_p),('value',C.c_char_p)]
# Independently execute the 68000 loader and reconstruct every pixel from VRAM/CRAM.
from md_emulator import MDViewer
machine=MDViewer(rom).run();assert machine.regs[12]&6==6
expected_pixels=np.array(Image.open(rompath.parent/(('320-dither' if 'dither' in rompath.name else rompath.name.split('-')[0])+'-expected.png')).convert('RGB'))
width=expected_pixels.shape[1];stride=64 if width==320 else 32
actual=np.zeros_like(expected_pixels)
for y in range(28):
 for x in range(width//8):
  attr=int.from_bytes(machine.vram[0xc000+(y*stride+x)*2:0xc002+(y*stride+x)*2],'big');address=(attr&1023)*64
  packed=np.frombuffer(machine.vram[address:address+64],np.uint8).reshape(16,4)
  tile=np.empty((16,8),np.uint8);tile[:,::2]=packed>>4;tile[:,1::2]=packed&15
  if attr&0x800:tile=tile[:,::-1]
  if attr&0x1000:tile=tile[::-1]
  for index in range(16):
   off=(((attr>>13)&3)*16+index)*2;cram=int.from_bytes(machine.cram[off:off+2],'big')
   actual[y*16:y*16+16,x*8:x*8+8][tile==index]=[((cram>>1)&7)*34,((cram>>5)&7)*34,((cram>>9)&7)*34]
np.testing.assert_array_equal(actual,expected_pixels)
print('68000/VDP exact pixels PASS',rompath.name)
lib=C.CDLL(core);callbacks=[];video=None;fmt=0
values={b'genesis_plus_gx_overclock':b'100',b'genesis_plus_gx_render':b'double field',b'genesis_plus_gx_overscan':b'disabled'}
def env(cmd,p):
 global fmt
 if cmd==3:C.cast(p,C.POINTER(C.c_bool))[0]=True;return True
 if cmd==10:fmt=C.cast(p,C.POINTER(C.c_int))[0];return fmt in (0,1,2)
 if cmd==15:
  v=C.cast(p,C.POINTER(Variable));value=values.get(v.contents.key)
  v.contents.value=value;return value is not None
 if cmd==17:C.cast(p,C.POINTER(C.c_bool))[0]=False;return True
 return False
def refresh(p,w,h,pitch):
 global video
 if p and w and h:
  raw=C.string_at(p,h*pitch);bpp=4 if fmt==1 else 2
  video=(w,h,b''.join(raw[y*pitch:y*pitch+w*bpp] for y in range(h)))
def hook(n,t,f):
 cb=t(f);callbacks.append(cb);getattr(lib,'retro_set_'+n)(cb)
u=C.c_uint;ptr=C.c_void_p;z=C.c_size_t
hook('environment',C.CFUNCTYPE(C.c_bool,u,ptr),env);hook('video_refresh',C.CFUNCTYPE(None,ptr,u,u,z),refresh)
hook('audio_sample',C.CFUNCTYPE(None,C.c_int16,C.c_int16),lambda *x:None);hook('audio_sample_batch',C.CFUNCTYPE(z,ptr,z),lambda _,n:n)
hook('input_poll',C.CFUNCTYPE(None),lambda:None);hook('input_state',C.CFUNCTYPE(C.c_int16,u,u,u,u),lambda *x:0)
lib.retro_init();buf=C.create_string_buffer(rom);lib.retro_load_game.argtypes=[C.POINTER(Info)];lib.retro_load_game.restype=C.c_bool
assert lib.retro_load_game(C.byref(Info(str(rompath).encode(),C.cast(buf,ptr),len(rom),None)))
for _ in range(120):lib.retro_run()
assert video,'No video output';w,h,data=video
assert h==448,(w,h,'Expected two woven fields')
if fmt==1:
 a=np.frombuffer(data,np.uint8).reshape(h,w,4);rgb=a[:,:,:3][:,:,::-1]
else:
 a=np.frombuffer(data,'<u2').reshape(h,w)
 rgb=np.stack((((a>>11)&31)*255//31,((a>>5)&63)*255//63,(a&31)*255//31),axis=-1).astype(np.uint8)
expected=np.array(Image.open(rompath.parent/(('320-dither' if 'dither' in rompath.name else rompath.name.split('-')[0])+'-expected.png')).convert('RGB'))
assert rgb.shape==expected.shape,(rgb.shape,expected.shape)
# Native MD RGB values and emulator DAC scaling differ; compare channel classes.
assert np.all(rgb.argmax(axis=2)==expected.argmax(axis=2)),f'{np.count_nonzero(rgb.argmax(axis=2)!=expected.argmax(axis=2))} misplaced pixels'
assert np.array_equal(rgb.max(axis=2)>100,expected.max(axis=2)>100),'Black/bright pixel mismatch'
Image.fromarray(rgb).save(rompath.with_suffix('.gpgx.png'))
lib.retro_unload_game();lib.retro_deinit();print('GPGX 448i pixel/field PASS',rompath.name,w,h)

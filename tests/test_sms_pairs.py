import unittest
import numpy as np
from PIL import Image
from sms_quantizer import Settings,quantize,hardware_data
from mdread_pairs import render
class SMSPairs(unittest.TestCase):
 def test_modes_alpha_grid_and_border(self):
  a=np.random.default_rng(8).integers(0,256,(17,19,4),dtype=np.uint8);a[:,:,3]=255;a[:3,:3,3]=0
  for mode in ('off','floyd','bayer2','bayer4','diagonal2','diagonal4','vertical2','vertical4','dbs','blue-noise','ostromoukhov','zhou-fang','yliluoma'):
   with self.subTest(mode=mode):
    r=quantize(Image.fromarray(a),Settings(conversion='pairs',dither=mode,transparent=True,iterations=1,rom_border='#000000'))
    self.assertTrue((r.palettes_rgb%85==0).all());self.assertTrue((r.indices<16).all());self.assertFalse(np.asarray(r.preview)[:3,:3,3].any());np.testing.assert_array_equal(r.palettes_rgb[1,15],[0,0,0])
 def test_opaque_index_zero_and_white(self):
  rgb=np.full((4,4,3),255,np.float32);mask=np.ones((4,4),bool);pids=np.zeros((4,4),int);pal=np.array([[[255,255,255],[0,0,0]]],np.uint8);idx=np.ones((4,4),np.uint8);preview=np.zeros((4,4,4),np.uint8)
  render(rgb,mask,pids,pal,idx,preview,1,3,'stripe','floyd',1,step=85,first_index=0)
  self.assertFalse(idx.any());self.assertTrue((preview[:,:,:3]==255).all())
 def test_mix_is_independent_of_floyd_strength(self):
  im=Image.new('RGB',(32,32),(107,107,107));opts=dict(conversion='pairs',palettes=1,colors=3,iterations=1,palette_locks={'0:0':'#000000','0:1':'#FFFFFF','0:2':'#000000'})
  a=quantize(im,Settings(**opts,pair_strength=1,dither='off'));b=quantize(im,Settings(**opts,pair_strength=0,dither='off'));c=quantize(im,Settings(**opts,pair_strength=1,dither='floyd',dither_strength=1));self.assertFalse(np.array_equal(a.indices,b.indices));self.assertFalse(np.array_equal(a.indices,c.indices))
 def test_exports_and_static_rom(self):
  from sms_quantizer import export
  from sms_rom import build_test_rom
  import tempfile,json
  r=quantize(Image.new('RGBA',(256,192),(170,85,0,255)),Settings(conversion='pairs',dither='floyd',iterations=1,rom_border='#000000'))
  rom,_=build_test_rom(r,compression='auto');offset={8192:0x1ff0,16384:0x3ff0}.get(len(rom),0x7ff0);self.assertEqual(rom[offset:offset+8],b'TMR SEGA')
  with tempfile.TemporaryDirectory() as folder:
   files=export(r,folder,'test');manifest=next(p for p in files if p.suffix=='.json');self.assertEqual(json.loads(manifest.read_text())['conversion'],'pairs')

 def test_centered_sprite_uses_sms_static_screen(self):
  from image_prepare import resize_image
  from sms_rom import build_test_rom
  sprite=Image.new('RGBA',(31,47),(170,85,0,255))
  canvas=resize_image(sprite,256,192,Image.Resampling.NEAREST,fit='canvas',preserve_alpha=True)
  self.assertEqual(canvas.getbbox(),(112,72,143,119))
  r=quantize(canvas,Settings(conversion='pairs',dither='floyd',transparent=True,iterations=1,rom_border='#000000'))
  self.assertEqual(r.preview.getbbox(),canvas.getbbox());rom,_=build_test_rom(r);self.assertEqual(rom[0x7ff0:0x7ff8],b'TMR SEGA')

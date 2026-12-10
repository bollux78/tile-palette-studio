import unittest
from PIL import Image
from image_prepare import resize_image
from quantizer import Settings,quantize
from rom_test import build_test_rom
class PairCanvasTests(unittest.TestCase):
 def test_center_and_static_rom(self):
  im=Image.new('RGBA',(31,47),(180,120,80,255))
  for w in (256,320):
   canvas=resize_image(im,w,224,Image.Resampling.NEAREST,fit='canvas',preserve_alpha=True)
   x=(w-31)//2;y=(224-47)//2;self.assertEqual(canvas.getbbox(),(x,y,x+31,y+47))
   result=quantize(canvas,Settings(dither='mdread',transparent=True,iterations=1))
   self.assertTrue((result.indices<16).all());self.assertEqual(result.preview.getbbox(),canvas.getbbox())
   rom,_=build_test_rom(result);self.assertEqual(rom[0x100:0x104],b'SEGA')
 def test_too_small_canvas(self):
  with self.assertRaises(ValueError):resize_image(Image.new('RGB',(400,300)),320,224,Image.Resampling.NEAREST,fit='canvas')
 def test_mix_and_floyd_strength_are_independent(self):
  im=Image.new('RGB',(32,32),(107,107,107));common=dict(conversion='pairs',palettes=1,colors=3,iterations=1,palette_locks={'0:1':'#000000','0:2':'#EEEEEE'})
  solid=quantize(im,Settings(**common,pair_strength=0,dither='off'))
  pairs=quantize(im,Settings(**common,pair_strength=1,dither='off'))
  floyd=quantize(im,Settings(**common,pair_strength=1,dither='floyd',dither_strength=1))
  import numpy as np
  self.assertFalse(np.array_equal(solid.indices,pairs.indices));self.assertFalse(np.array_equal(pairs.indices,floyd.indices))
  zero=quantize(im,Settings(**common,pair_strength=1,dither='floyd',dither_strength=0));np.testing.assert_array_equal(zero.indices,pairs.indices)
 def test_all_dithers_keep_legal_pair_colours_and_alpha(self):
  import numpy as np
  a=np.random.default_rng(2).integers(0,256,(16,24,4),dtype=np.uint8);a[:,:,3]=255;a[0:3,0:3,3]=0
  for mode in ('off','floyd','bayer2','bayer4','diagonal2','diagonal4','vertical2','vertical4','dbs','blue-noise','ostromoukhov','zhou-fang','yliluoma'):
   with self.subTest(mode=mode):
    r=quantize(Image.fromarray(a),Settings(conversion='pairs',dither=mode,transparent=True,iterations=1))
    self.assertTrue((r.indices<16).all());self.assertFalse(np.asarray(r.preview)[:3,:3,3].any())

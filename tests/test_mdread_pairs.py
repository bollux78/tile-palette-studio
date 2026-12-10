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

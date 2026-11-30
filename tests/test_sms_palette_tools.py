import unittest
import numpy as np
from PIL import Image
from sms_quantizer import Settings,quantize,cram_data
from sms_rom import build_test_rom

class SMSPaletteToolsTests(unittest.TestCase):
    def test_native_grid_priorities_locks_and_dbs_rom(self):
        image=Image.new('RGB',(256,192),'#557FAA')
        for dither in ['off','diagonal2','dbs','floyd']:
            r=quantize(image,Settings(dither=dither,iterations=2,priority_colors=['#AA5500'],palette_locks={'0:0':'#FF5500','1:1':'#0055FF'},rom_border='#000000'))
            self.assertEqual(r.palettes_rgb[0,0].tolist(),[255,85,0])
            self.assertEqual(r.palettes_rgb[1,1].tolist(),[0,85,255])
            self.assertEqual(r.palettes_rgb[1,15].tolist(),[0,0,0])
            self.assertTrue((r.palettes_rgb%85==0).all())
            self.assertEqual(cram_data(r)[0],0x07);self.assertEqual(cram_data(r)[17],0x34)
            rom,_=build_test_rom(r);self.assertEqual(rom[0x7ff0:0x7ff8],b'TMR SEGA')

    def test_zero_is_opaque_with_dbs_and_reserved_with_alpha(self):
        image=Image.new('RGBA',(16,8),(0,0,0,255));image.putpixel((0,0),(0,0,0,0))
        opaque=quantize(image,Settings(palettes=1,colors=2,dither='dbs',palette_locks={'0:0':'#000000','0:1':'#FFFFFF'}))
        self.assertTrue((opaque.indices==0).all());self.assertTrue((np.asarray(opaque.preview)[:,:,3]==255).all())
        alpha=quantize(image,Settings(palettes=1,colors=2,dither='dbs',transparent=True,palette_locks={'0:1':'#000000'}))
        self.assertEqual(alpha.indices[0,0],0);self.assertEqual(alpha.indices[1,1],1)
        self.assertEqual(np.asarray(alpha.preview)[0,0,3],0)
        with self.assertRaises(ValueError):quantize(image,Settings(transparent=True,palette_locks={'0:0':'#FFFFFF'}))

    def test_reserved_border_rejects_manual_lock_and_indices_validate(self):
        image=Image.new('RGB',(8,8))
        for key in ['1:15','2:0','0:16']:
            with self.assertRaises(ValueError):quantize(image,Settings(rom_border='#000000',palette_locks={key:'#FFFFFF'}))
        self.assertEqual(Settings().dither,'diagonal2')

if __name__=='__main__':unittest.main()

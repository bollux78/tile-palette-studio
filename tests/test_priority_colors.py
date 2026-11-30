import unittest
import numpy as np
from PIL import Image
from quantizer import Settings, quantize, _fit_palette, _RGB3
from rom_test import build_test_rom

class PriorityTests(unittest.TestCase):
    def test_rare_priority_is_locked_and_index_zero_reserved(self):
        a=np.zeros((8,8,3),dtype=np.uint8);a[:]=[34,68,102];a[0,:4]=[238,34,34]
        r=quantize(Image.fromarray(a),Settings(palettes=1,colors=3,iterations=3,dither='off',priority_colors=['#EE2222']))
        self.assertTrue(any(np.array_equal(c,[238,34,34]) for c in r.palettes_rgb[0,1:]))
        self.assertTrue((r.indices>0).all())
        self.assertEqual(r.palettes_rgb[0,0].tolist(),[0,0,0])
        self.assertTrue((r.indices[0,:4]==1).all())

    def test_absent_priority_does_not_consume_slot(self):
        h=np.zeros(512);h[7]=64
        p=_fit_palette(h,2,np.zeros(3),np.random.default_rng(42),True,['#EE0000'])
        self.assertEqual(p[1].tolist(),[0,0,7])

    def test_capacity_and_format_validation(self):
        im=Image.new('RGB',(8,8))
        for priorities in [['#EE0000','#00EE00'],['broken']]:
            with self.assertRaises(ValueError):quantize(im,Settings(colors=2,priority_colors=priorities))

    def test_all_slots_locked_and_transparent(self):
        a=np.zeros((224,256,4),dtype=np.uint8);a[:]=[238,0,0,255];a[0,0,3]=0
        for dither in ['off','vertical4','floyd']:
            r=quantize(Image.fromarray(a),Settings(colors=2,palettes=1,iterations=2,dither=dither,transparent=True,priority_colors=['#EE0000']))
            self.assertEqual(r.indices[0,0],0);self.assertEqual(r.palettes_rgb[0,1].tolist(),[238,0,0])
            rom,info=build_test_rom(r);self.assertEqual(rom[0x100:0x104],b'SEGA')

if __name__=='__main__':unittest.main()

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


class PaletteLockTests(unittest.TestCase):
    def test_arbitrary_positions_stay_fixed_across_palettes_and_images(self):
        locks={'0:3':'#00EE00','1:2':'#2222EE'}
        for color in ['#EE2222','#EEEEEE']:
            for dither in ['off','vertical4','floyd']:
                r=quantize(Image.new('RGB',(16,8),color),Settings(palettes=2,colors=4,iterations=3,dither=dither,palette_locks=locks,priority_colors=['#EE2222']))
                self.assertEqual(r.palettes_rgb[0,3].tolist(),[0,238,0])
                self.assertEqual(r.palettes_rgb[1,2].tolist(),[34,34,238])
                self.assertTrue((r.palettes_rgb[:,0]==0).all())
                self.assertTrue((r.indices>0).all())

    def test_fully_locked_palette_preserves_slot_order(self):
        r=quantize(Image.new('RGB',(8,8),'#224466'),Settings(palettes=1,colors=3,palette_locks={'0:2':'#224466','0:1':'#EE0000'}))
        self.assertEqual(r.palettes_rgb[0].tolist(),[[0,0,0],[238,0,0],[34,68,102]])
        self.assertTrue((r.indices==2).all())

    def test_locks_survive_transparent_empty_histogram(self):
        r=quantize(Image.new('RGBA',(8,8),(0,0,0,0)),Settings(palettes=1,colors=3,transparent=True,palette_locks={'0:2':'#EE0000'}))
        self.assertEqual(r.palettes_rgb[0,2].tolist(),[238,0,0])
        self.assertTrue((r.indices==0).all())

    def test_invalid_locks_reject_zero_removed_slots_and_bad_keys(self):
        for key in ['0:0','4:1','0:3','00:1','broken']:
            with self.subTest(key=key),self.assertRaises(ValueError):
                quantize(Image.new('RGB',(8,8)),Settings(palettes=1,colors=3,palette_locks={key:'#EE0000'}))

if __name__=='__main__':unittest.main()


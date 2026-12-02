import unittest
import numpy as np
from PIL import Image
import quantizer as md
import sms_quantizer as sms

class ProtectedDitherTests(unittest.TestCase):
    def test_all_dithers_keep_protected_pixels_at_nearest_solid_colour(self):
        for module, step in ((md,34),(sms,85)):
            a=np.zeros((16,16,4),np.uint8);a[:]=[(170 if step==34 else 212)]*3+[255]
            a[:,:8,:3]=[step*2+step//2,step+step//2,step//2]
            color='#%02X%02X%02X'%(step*2,step,0)
            locks={'0:1':'#000000','0:2':'#FFFFFF','0:3':'#%02X%02X%02X'%(step*3,step*2,step)}
            opts=dict(palettes=1,colors=4,iterations=1,palette_locks=locks,priority_colors=[color])
            im=Image.fromarray(a)
            off=module.quantize(im,module.Settings(dither='off',**opts))
            for mode in ('diagonal2','diagonal4','vertical2','vertical4','floyd','dbs'):
                with self.subTest(console=module.__name__,mode=mode):
                    plain=module.quantize(im,module.Settings(dither=mode,dither_strength=1,**opts))
                    protected=module.quantize(im,module.Settings(dither=mode,dither_strength=1,no_dither_colors=[color],**opts))
                    np.testing.assert_array_equal(protected.indices[:,:8],off.indices[:,:8])
                    self.assertTrue(np.any(plain.indices[:,:8]!=off.indices[:,:8]))
                    self.assertTrue(np.any(protected.indices[:,8:]!=off.indices[:,8:]))
    def test_transparent_pixels_and_invalid_colour(self):
        for module in (md,sms):
            im=Image.new('RGBA',(8,8),(180,120,80,0))
            r=module.quantize(im,module.Settings(transparent=True,no_dither_colors=['#AA7744']))
            self.assertFalse(np.asarray(r.preview)[...,3].any())
            with self.assertRaises(ValueError):module.quantize(im,module.Settings(no_dither_colors=['invalid']))

if __name__=='__main__':unittest.main()

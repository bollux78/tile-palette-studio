import unittest
import numpy as np
from PIL import Image
import quantizer as md
import sms_quantizer as sms
from advanced_dither import MODES,render,_RANK
from dither_tables import BLUE_NOISE_RANKS,OSTROMOUKHOV_COEFFICIENTS,ZHOU_FANG_COEFFICIENTS,ZHOU_FANG_MODULATION

class AdvancedDitherTests(unittest.TestCase):
    def test_console_grid_palette_indices_alpha_and_zero_strength(self):
        a=np.random.default_rng(42).integers(0,256,(17,19,4),dtype=np.uint8);a[:,:,3]=255;a[2:5,2:5,3]=0
        im=Image.fromarray(a)
        for engine,step,colors in ((md,34,16),(sms,85,16)):
            opts=dict(palettes=2,colors=colors,iterations=2,transparent=True,palette_locks={'0:1':'#AA6644'})
            if engine is sms:opts['rom_border']='#000000'
            off=engine.quantize(im,engine.Settings(dither='off',**opts))
            for mode in sorted(MODES):
                with self.subTest(console=engine.__name__,mode=mode):
                    zero=engine.quantize(im,engine.Settings(dither=mode,dither_strength=0,**opts))
                    np.testing.assert_array_equal(zero.indices,off.indices)
                    r=engine.quantize(im,engine.Settings(dither=mode,dither_strength=.65,**opts))
                    self.assertTrue((r.indices<colors).all());self.assertTrue((r.palettes_rgb%step==0).all())
                    expected=(np.rint(np.array([170,102,68])/step)*step).astype(int)
                    np.testing.assert_array_equal(r.palettes_rgb[0,1],expected)
                    self.assertTrue((r.indices[:17,:19][a[:,:,3]==0]==0).all())
                    self.assertFalse(np.asarray(r.preview)[2:5,2:5,3].any())
                    pixels=r.palettes_rgb[np.repeat(np.repeat(r.tile_palettes,8,0),8,1),r.indices]
                    valid=a[:,:,3]>=128
                    np.testing.assert_array_equal(np.asarray(r.preview)[...,:3][valid],pixels[:17,:19][valid])
                    if engine is sms:np.testing.assert_array_equal(r.palettes_rgb[1,15],[0,0,0])
    def test_protected_colours_are_solid(self):
        im=Image.new('RGB',(16,16),(177,118,81))
        for engine in (md,sms):
            opts=dict(palettes=1,colors=3,iterations=1,no_dither_colors=['#AA6644'],palette_locks={'0:1':'#000000','0:2':'#FFFFFF'})
            off=engine.quantize(im,engine.Settings(dither='off',**opts))
            for mode in MODES:
                r=engine.quantize(im,engine.Settings(dither=mode,dither_strength=1,**opts))
                np.testing.assert_array_equal(r.indices,off.indices)
    def test_diffusion_never_crosses_palette_or_mask_boundaries(self):
        valid=np.ones((16,32),bool);valid[:,15]=False;pid=np.zeros((16,32),int);pid[:,16:]=1
        palettes=np.array([[[0,0,0],[0,0,0],[255,255,255]],[[0,0,0],[0,0,0],[255,255,255]]],np.uint8)
        for mode in ('ostromoukhov','zhou-fang'):
            outputs=[]
            for left in (0,255):
                rgb=np.full((16,32,3),128,np.float32);rgb[:,:16]=left
                idx=np.zeros((16,32),np.uint8);preview=np.zeros((16,32,4),np.uint8)
                render(mode,rgb,valid,pid,palettes,1,idx,preview);outputs.append(idx)
            np.testing.assert_array_equal(outputs[0][:,16:],outputs[1][:,16:])
    def test_grey_tone_coverage_and_determinism(self):
        rgb=np.full((64,64,3),128,np.float32);valid=np.ones((64,64),bool);pid=np.zeros(valid.shape,int)
        palettes=np.array([[[0,0,0],[0,0,0],[255,255,255]]],np.uint8)
        for mode in MODES:
            idx=np.zeros(valid.shape,np.uint8);preview=np.zeros((*valid.shape,4),np.uint8)
            render(mode,rgb,valid,pid,palettes,1,idx,preview)
            other=idx.copy();render(mode,rgb,valid,pid,palettes,1,idx,preview);np.testing.assert_array_equal(other,idx)
            coverage=np.mean(idx==2)
            expected=(128/255)**2.2 if mode in ('blue-noise','yliluoma') else 128/255
            self.assertAlmostEqual(coverage,expected,delta=.035)
    def test_blue_noise_is_permutation_and_suppresses_low_frequencies(self):
        ranks=np.array(BLUE_NOISE_RANKS);self.assertEqual(sorted(ranks.ravel()),list(range(1024)))
        p=ranks<256;random=np.zeros(1024,bool);random[np.random.default_rng(1).choice(1024,256,False)]=True;random=random.reshape(32,32)
        freq=np.fft.fftfreq(32)*32;r=freq[:,None]**2+freq[None,:]**2;low=(r>0)&(r<=9)
        def energy(a):return np.mean(abs(np.fft.fft2(a-a.mean()))[low]**2)
        self.assertLess(energy(p),energy(random)*.5)
    def test_gamut_projection_degenerate_and_full_palettes(self):
        from advanced_dither import _palette_hull,_project_hull
        for colors,source,expected in [
            ([[34,68,102]],[[255,0,99]],[[34,68,102]]),
            ([[0,0,0],[238,238,238]],[[255,255,255],[119,119,119]],[[238,238,238],[119,119,119]]),
            ([[0,0,0],[238,0,0],[0,238,0],[238,238,0]],[[100,110,200]],[[100,110,0]]),
            ([[0,0,0],[238,0,0],[0,238,0],[0,0,238]],[[34,34,34]],[[34,34,34]])]:
            actual=_project_hull(np.array(source,np.float32),_palette_hull(np.array(colors)))
            np.testing.assert_allclose(actual,expected,atol=1e-4)

    def test_unattainable_bright_cyan_does_not_accumulate_colour_debt(self):
        rgb=np.full((96,192,3),[218,255,255],np.float32);original=rgb.copy()
        valid=np.ones(rgb.shape[:2],bool);pid=np.zeros(valid.shape,int)
        palettes=np.array([[[0,0,0],[238,238,238],[136,136,170],[34,102,0]]],np.uint8)
        for mode in ('ostromoukhov','zhou-fang'):
            for strength in (.8,.95,1):
                idx=np.zeros(valid.shape,np.uint8);preview=np.zeros((*valid.shape,4),np.uint8)
                render(mode,rgb,valid,pid,palettes,strength,idx,preview)
                self.assertGreater(np.mean(idx==1),.99)
        np.testing.assert_array_equal(rgb,original)

    def test_author_tables_are_normalized_and_valid(self):
        self.assertEqual(len(OSTROMOUKHOV_COEFFICIENTS),256);self.assertEqual(len(ZHOU_FANG_COEFFICIENTS),128)
        for row in OSTROMOUKHOV_COEFFICIENTS:self.assertEqual(sum(row[:3]),row[3])
        self.assertTrue(all(sum(row)>0 and min(row)>=0 for row in ZHOU_FANG_COEFFICIENTS))
        self.assertEqual(len(ZHOU_FANG_MODULATION),128)

if __name__=='__main__':unittest.main()

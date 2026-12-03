import asyncio,unittest
from dataclasses import replace
from types import SimpleNamespace
import numpy as np
from PIL import Image,ImageFilter
import quantizer as md
import sms_quantizer as sms
from auto_tune import auto_tune,assess,AutoCancelled,_score

class AutoTuneTests(unittest.TestCase):
    def test_reused_palettes_match_complete_conversions(self):
        im=Image.fromarray(np.random.default_rng(44).integers(0,256,(16,24,4),dtype=np.uint8))
        for engine in (md,sms):
            cfg=engine.Settings(palettes=2,colors=16,iterations=2,transparent=True,no_dither_colors=['#AA6644'],palette_locks={'0:1':'#AA6644'})
            reference=engine.quantize(im,cfg)
            for mode in ('off','diagonal2','vertical2','diagonal4','vertical4','dbs','floyd'):
                with self.subTest(console=engine.__name__,mode=mode):
                    c=replace(cfg,dither=mode)
                    full=engine.quantize(im,c);reuse=engine.quantize(im,c,_palette_reference=reference)
                    np.testing.assert_array_equal(full.indices,reuse.indices)
                    np.testing.assert_array_equal(full.palettes_rgb,reuse.palettes_rgb)
                    self.assertEqual(full.preview.tobytes(),reuse.preview.tobytes())
    def test_noise_and_loss_of_edges_have_cost(self):
        a=np.full((32,32,3),128,np.uint8);a[:,15:17]=0
        im=Image.fromarray(a)
        self.assertEqual(sum(assess(im,im).values()),0)
        self.assertGreater(assess(im,im.filter(ImageFilter.GaussianBlur(2)))['detail'],0)
        noisy=a.copy();noisy[:,:12]=np.clip(noisy[:,:12].astype(int)+np.random.default_rng(3).integers(-30,31,(32,12,3)),0,255)
        self.assertGreater(assess(im,Image.fromarray(noisy))['noise'],0)
    def test_transparent_rgb_does_not_affect_score(self):
        a=Image.new('RGBA',(8,8),(255,0,0,0));b=Image.new('RGBA',(8,8),(0,255,0,0))
        self.assertEqual(sum(assess(a,b,True).values()),0)
    def test_flat_image_does_not_manufacture_three_results(self):
        for engine in (md,sms):
            r=asyncio.run(auto_tune(Image.new('RGB',(8,8),'black'),engine.Settings(),engine))
            self.assertEqual(len(r['candidates']),1)
            self.assertTrue(r['candidates'][0]['recommended'])
            self.assertEqual(r['budget_seconds'],3*r['reference_seconds'])
    def test_relative_budget_and_settings_are_preserved(self):
        class Clock:
            t=0
            def __call__(self):return self.t
        clock=Clock();calls=[]
        def convert(im,cfg,on_progress=None,**kwargs):
            calls.append(cfg);clock.t+=1
            return md.quantize(im,cfg,on_progress=on_progress,**kwargs)
        cfg=md.Settings(iterations=6,dither_strength=.25,no_dither_colors=['#AA6644'])
        r=asyncio.run(auto_tune(Image.new('RGB',(8,8),'#AA6644'),cfg,SimpleNamespace(quantize=convert),clock=clock))
        self.assertEqual((calls[0].iterations,calls[0].dither_strength),(40,1))
        self.assertLessEqual(len(calls),3)
        self.assertEqual(cfg.iterations,6);self.assertEqual(cfg.dither_strength,.25)
        self.assertTrue(all(c.no_dither_colors==cfg.no_dither_colors for c in calls))
        self.assertGreaterEqual(r['evaluated'],1)
    def test_cancel_before_work(self):
        with self.assertRaises(AutoCancelled):asyncio.run(auto_tune(Image.new('RGB',(8,8)),md.Settings(),md,should_cancel=lambda:True))
    def test_reduced_analysis_is_reported(self):
        r=asyncio.run(auto_tune(Image.new('RGB',(64,64)),md.Settings(),md,max_pixels=256))
        self.assertTrue(r['reduced']);self.assertEqual(r['original_size'],[64,64]);self.assertEqual(r['analysis_size'],[16,16])

if __name__=='__main__':unittest.main()

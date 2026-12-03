import unittest,struct
from types import SimpleNamespace
import numpy as np
from md_compression import compress,decompress
from rom_test import build_test_rom

class MDCompression(unittest.TestCase):
    def test_round_trip(self):
        random=np.random.default_rng(3)
        for data in (b'a'*600,bytes(range(256))*5,random.integers(0,256,1500,dtype=np.uint8).tobytes(),b'abcabcxy'*100):
            packed=compress(data);self.assertEqual(decompress(packed,len(data)),data)
    def test_viewer_matches_raw_vram_and_cram(self):
        try:from md_emulator import MDViewer
        except ImportError:self.skipTest('unicorn not installed')
        for width in (256,320):
            rng=np.random.default_rng(width)
            for kind in ('solid','repeated','noise','structured'):
                pixels=(np.zeros((224,width),np.uint8) if kind=='solid' else np.tile(rng.integers(0,16,(8,8),dtype=np.uint8),(28,width//8)) if kind=='repeated' else rng.integers(0,16,(224,width),dtype=np.uint8))
                if kind=='structured':
                    for y in range(28):
                        for x in range(width//8):
                            pixels[y*8:y*8+8,x*8:x*8+8]=(x+y)%15
                            ident=y*(width//8)+x
                            pixels[y*8,x*8:x*8+4]=[(ident>>shift)&15 for shift in (0,4,8,12)]
                r=SimpleNamespace(source_size=(width,224),indices=pixels,tile_palettes=rng.integers(0,4,(28,width//8),dtype=np.uint8),palettes_rgb=rng.integers(0,8,(4,16,3),dtype=np.uint8)*34,settings=SimpleNamespace(palettes=4,colors=16))
                raw,_=build_test_rom(r);packed,info=build_test_rom(r,compression='auto')
                self.assertLess(len(packed),len(raw));self.assertEqual(len(packed),info['rom_bytes'])
                self.assertEqual(int.from_bytes(packed[0x1a4:0x1a8],'big'),len(packed)-1)
                if kind=='structured':self.assertEqual(info['compression'],'optimal-lz')
                old=MDViewer(raw).run();new=MDViewer(packed).run()
                # Compare displayed pixels, since exact tile reuse changes VRAM layout.
                for y in range(28):
                    for x in range(width//8):
                        stride=64 if width==320 else 32
                        def tile(v):
                            a=int.from_bytes(v.vram[0xc000+(y*stride+x)*2:0xc002+(y*stride+x)*2],'big')
                            b=np.frombuffer(v.vram[(a&2047)*32:(a&2047)*32+32],np.uint8).reshape(8,4)
                            z=np.empty((8,8),np.uint8);z[:,::2]=b>>4;z[:,1::2]=b&15
                            if a&0x800:z=z[:,::-1]
                            if a&0x1000:z=z[::-1]
                            return z,a>>13
                        a,ap=tile(old);b,bp=tile(new);np.testing.assert_array_equal(a,b);self.assertEqual(ap,bp)
                self.assertEqual(old.cram,new.cram)
                print('MD',width,kind,len(raw),'->',len(packed),info['compression'])
    def test_scroll_initializes_exactly_and_never_decodes_during_pan(self):
        try:from md_emulator import MDViewer
        except ImportError:self.skipTest('unicorn not installed')
        from scroll_rom import build_scroll_rom
        from test_scroll_rom import ScrollRomTests
        for size in ((320,240),(512,256),(640,448)):
            r=ScrollRomTests().image(*size)
            raw,_=build_scroll_rom(r);packed,info=build_scroll_rom(r,compression='auto')
            self.assertFalse(info['runtime_decompression'])
            self.assertLessEqual(len(packed),len(raw))
            self.assertEqual(packed[0x200:1616],raw[0x200:1616])
            old=MDViewer(raw).run();new=MDViewer(packed).run()
            self.assertEqual(old.vram,new.vram);self.assertEqual(old.cram,new.cram)
            for key in [8]*20+[2]*20+[4]*20+[1]*20+[10]*8+[5]*8:
                self.assertEqual(old.frame(key),new.frame(key))
                self.assertEqual(old.vram,new.vram);self.assertEqual(old.cram,new.cram);self.assertEqual(old.vsram,new.vsram)
            print('MD scroll',size,len(raw),'->',len(packed),info['compression'])

import unittest
import time
import numpy as np
from PIL import Image
from quantizer import Settings, quantize, _dbs
from rom_test import build_test_rom

class DBSTests(unittest.TestCase):
    def test_diagonal2_default(self):
        self.assertEqual(Settings().dither,'diagonal2')

    def test_search_improves_filtered_error_and_respects_palette_alpha(self):
        rng=np.random.default_rng(31)
        source=rng.integers(0,256,(24,32,3),dtype=np.uint8).astype(np.float32)
        valid=np.ones((24,32),bool);valid[4:8,4:8]=False
        pid=np.zeros((24,32),np.uint8);pid[:,16:]=1
        palettes=np.array([[[0,0,0],[0,0,0],[7,7,7]],[[0,0,0],[7,0,0],[0,0,7]]],np.uint8)
        indices=np.ones(valid.shape,np.uint8)
        for p in range(2):
            y,x=np.nonzero((pid==p)&valid)
            colors=palettes[p,1:].astype(np.float32)*34
            nearest=np.argmin(np.sum((source[y,x,None,:]-colors[None,:,:])**2,axis=2),axis=1)+1
            indices[y,x]=nearest
        indices[~valid]=0
        preview=np.zeros((24,32,4),np.uint8);preview[:,:,:3]=palettes[pid,indices]*34;preview[:,:,3]=valid*255
        alpha=preview[:,:,3].copy()
        energies=_dbs(source,valid,pid,palettes,1,indices,preview)
        self.assertLess(energies[-1],energies[0])
        for a,b in zip(energies,energies[1:]):self.assertLessEqual(b,a+1e-5)
        self.assertTrue(np.array_equal(preview[:,:,3],alpha))
        self.assertTrue((indices[valid]>0).all());self.assertTrue((indices[~valid]==0).all())
        np.testing.assert_array_equal(preview[:,:,:3][valid],(palettes[pid,indices]*34)[valid])

    def test_zero_strength_matches_off_and_full_rom_compatible(self):
        a=np.zeros((224,256,3),np.uint8)
        a[:,:,0]=np.arange(256,dtype=np.uint8);a[:,:,1]=80;a[:,:,2]=120
        image=Image.fromarray(a)
        common=dict(palettes=1,colors=4,iterations=2)
        off=quantize(image,Settings(dither='off',**common))
        zero=quantize(image,Settings(dither='dbs',dither_strength=0,**common))
        np.testing.assert_array_equal(off.indices,zero.indices)
        start=time.perf_counter()
        result=quantize(image,Settings(dither='dbs',dither_strength=1,palette_locks={'0:3':'#EE2222'},**common))
        self.assertEqual(result.palettes_rgb[0,3].tolist(),[238,34,34])
        rom,info=build_test_rom(result);self.assertEqual(rom[0x100:0x104],b'SEGA')
        self.assertTrue((result.indices>0).all())
        print('DBS 256x224 conversion seconds:',round(time.perf_counter()-start,3))

if __name__=='__main__':unittest.main()

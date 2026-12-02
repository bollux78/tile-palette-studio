import io,unittest
import numpy as np
from PIL import Image
from image_prepare import prepare_image

class JpegCleanupTests(unittest.TestCase):
    def test_noise_reduced_without_blurring_dark_line_or_alpha(self):
        rng=np.random.default_rng(42)
        a=np.full((48,64,4),255,np.uint8)
        a[:,:,:3]=np.clip(np.array([216,155,119])+rng.integers(-10,11,(48,64,3)),0,255)
        a[:,31:33,:3]=[20,20,20]
        a[...,3]=rng.integers(20,256,(48,64),dtype=np.uint8)
        image=Image.fromarray(a)
        cleaned=np.asarray(prepare_image(image,{'jpeg_cleanup':1}))
        self.assertLess(cleaned[4:-4,4:25,:3].std(axis=(0,1)).mean(),a[4:-4,4:25,:3].std(axis=(0,1)).mean()*.5)
        self.assertLess(cleaned[:,31:33,:3].max(),23)
        np.testing.assert_array_equal(cleaned[...,3],a[...,3])
        np.testing.assert_array_equal(np.asarray(image),a)
    def test_zero_is_exact_and_invalid_strength_rejected(self):
        image=Image.new('RGBA',(4,4),(214,152,119,87))
        self.assertEqual(prepare_image(image,{'jpeg_cleanup':0}).tobytes(),image.tobytes())
        self.assertEqual(prepare_image(image,{'jpeg_cleanup':1}).tobytes(),image.tobytes())
        for strength in (-.1,1.1,float('nan'),float('inf')):
            with self.assertRaises(ValueError):prepare_image(image,{'jpeg_cleanup':strength})
    def test_transparent_neighbours_do_not_bleed_and_tiny_images_work(self):
        image=Image.new('RGBA',(3,3),(0,255,0,0));image.putpixel((1,1),(210,150,110,255))
        out=prepare_image(image,{'jpeg_cleanup':1})
        self.assertEqual(out.getpixel((1,1)),(210,150,110,255))
        for size in ((1,1),(1,2),(2,1)):
            image=Image.new('RGBA',size,(210,150,110,200))
            self.assertEqual(prepare_image(image,{'jpeg_cleanup':1}).tobytes(),image.tobytes())
    def test_real_jpeg_and_intensity(self):
        rng=np.random.default_rng(9)
        arr=np.full((64,64,3),[216,155,119],np.uint8)
        arr=np.clip(arr.astype(int)+rng.integers(-12,13,arr.shape),0,255).astype(np.uint8)
        buffer=io.BytesIO();Image.fromarray(arr).save(buffer,'JPEG',quality=40);buffer.seek(0)
        image=Image.open(buffer).convert('RGBA');original=np.asarray(image)[...,:3]
        low=np.asarray(prepare_image(image,{'jpeg_cleanup':.25}))[...,:3]
        high=np.asarray(prepare_image(image,{'jpeg_cleanup':1}))[...,:3]
        self.assertLess(high.std(axis=(0,1)).mean(),low.std(axis=(0,1)).mean())
        self.assertLess(high.std(axis=(0,1)).mean(),original.std(axis=(0,1)).mean())

if __name__=='__main__':unittest.main()

"""Pillow parity for the production JavaScript preparation/resampling/PNG path.

Node is only a JS host. PNG pixels and all reference transforms come from Pillow;
production does not import this test, Python, NumPy or Pillow.
"""
import base64,io,json,struct,subprocess,unittest,zlib
from pathlib import Path
import numpy as np
from PIL import Image,__version__ as PILLOW_VERSION
from image_prepare import prepare_image,resize_image
ROOT=Path(__file__).resolve().parents[1]
NODE=r"""
require('./studio-kernels.js');globalThis.StudioCore={hex:s=>[0,2,4].map(i=>parseInt(s.replace('#','').slice(i,i+2),16))};require('./native-image.js');
(async()=>{const cases=JSON.parse(require('fs').readFileSync(0,'utf8')),out=[];for(const c of cases){try{let r;if(c.op==='decode')r=await StudioImage.decode(Uint8Array.from(Buffer.from(c.bytes,'base64')));else{c.image.data=Uint8ClampedArray.from(Buffer.from(c.image.data,'base64'));r=StudioImage[c.op](c.image,c.options||{});}out.push({width:r.width,height:r.height,data:Buffer.from(r.data).toString('base64')});}catch(e){out.push({error:e.message})}}console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
"""
def run(cases):
    result=subprocess.run(['node','-e',NODE],input=json.dumps(cases).encode(),cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    return json.loads(result.stdout)
def image_case(array,op,options):
    h,w=array.shape[:2]
    return dict(op=op,image=dict(width=w,height=h,data=base64.b64encode(array.tobytes()).decode()),options=options)
def decoded(result):
    return np.frombuffer(base64.b64decode(result['data']),np.uint8).reshape(result['height'],result['width'],4)
def reference_resize(array,options):
    return np.asarray(resize_image(Image.fromarray(array),options['width'],options['height'],getattr(Image.Resampling,options.get('resize','LANCZOS')),keep_aspect=options.get('keep_aspect',True),pixel_aspect=options.get('pixel_aspect',1),fit=options.get('fit_mode','contain'),background=options.get('background','#000000'),preserve_alpha=options.get('transparent',False)))
def png_fixture(samples,depth,color_type,interlace=False,palette=None,alpha=None):
    h,w,channels=samples.shape
    def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    def pack(row):
        values=row.reshape(-1)
        if depth==16:return values.astype('>u2').tobytes()
        if depth==8:return values.astype(np.uint8).tobytes()
        out=bytearray((len(values)*depth+7)//8)
        for i,v in enumerate(values):out[i*depth//8]|=int(v)<<(8-depth-(i*depth%8))
        return bytes(out)
    passes=[(0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),(0,2,2,4),(1,0,2,2),(0,1,1,2)] if interlace else [(0,0,1,1)]
    raw=bytearray()
    for x,y,dx,dy in passes:
        if x>=w or y>=h:continue
        for row in samples[y::dy,x::dx]:raw.extend(b'\0'+pack(row))
    out=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,depth,color_type,0,0,int(interlace)))
    if palette is not None:out+=chunk(b'PLTE',palette)
    if alpha is not None:out+=chunk(b'tRNS',alpha)
    return out+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')


class NativeImageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if PILLOW_VERSION!='10.2.0':raise RuntimeError('Image parity requires Pillow10.2.0, the Pyodide0.27.7 production reference. Install pillow==10.2.0.')

    def test_preparation_brightness_contrast_sharpness_crop_alpha(self):
        rng=np.random.default_rng(41);image=rng.integers(0,256,(31,37,4),dtype=np.uint8)
        image[0:3,:,3]=0;cases=[];references=[]
        options=[{}]+[{key:value} for key in ('brightness','contrast','sharpness') for value in (0,.1,.5,.8,1.2,1.7,2)]+[{'sharpness':3},{'crop':[3,5,34,29],'brightness':1.3,'contrast':.7,'sharpness':2.2}]
        for option in options:
            cases.append(image_case(image,'prepare',option));references.append(np.asarray(prepare_image(Image.fromarray(image),option)))
        for option,result,reference in zip(options,run(cases),references):
            with self.subTest(options=option):np.testing.assert_array_equal(decoded(result),reference)

    def test_cleanup_preserves_alpha_and_matches_ycbcr_guide(self):
        rng=np.random.default_rng(4);random=rng.integers(0,256,(23,31,4),dtype=np.uint8);random[:4,:,3]=0
        # Real JPEG compression of the existing artwork, including chroma
        # subsampling and visible DCT ringing, then the exact same decoded source.
        artwork=Image.open(ROOT/'cholirede.png').convert('RGB').resize((96,72))
        jpeg=io.BytesIO();artwork.save(jpeg,format='JPEG',quality=23,subsampling=2)
        source=np.asarray(Image.open(io.BytesIO(jpeg.getvalue())).convert('RGBA'))
        cases=[];expected=[]
        for image in (random,source):
            for strength in (.1,.3,.65,1):
                options={'jpeg_cleanup':strength}
                cases.append(image_case(image,'prepare',options));expected.append(np.asarray(prepare_image(Image.fromarray(image),options)))
        maximum=0
        for result,ref in zip(run(cases),expected):
            actual=decoded(result);delta=np.abs(actual.astype(int)-ref.astype(int));maximum=max(maximum,int(delta.max()))
            np.testing.assert_array_equal(actual[:,:,3],ref[:,:,3])
            np.testing.assert_array_equal(actual,ref)
        print('Native JPEG-cleanup maximum channel difference:',maximum)

    def test_resize_all_filters_alpha_aspect_fit_and_canvas(self):
        rng=np.random.default_rng(23);cases=[];refs=[];labels=[]
        for shape in ((23,31),(1,29),(25,1),(37,53)):
            image=rng.integers(0,256,(*shape,4),dtype=np.uint8)
            image.flat[3::16]=0
            for method in ('NEAREST','BILINEAR','BICUBIC','LANCZOS'):
                for width,height,keep,fit,par,alpha in ((17,13,False,'contain',1,True),(71,59,False,'contain',1,True),(19,27,True,'cover',1.25,True),(33,29,True,'contain',.8,False),(shape[1],shape[0],False,'contain',1,True)):
                    options=dict(width=width,height=height,resize=method,keep_aspect=keep,fit_mode=fit,pixel_aspect=par,transparent=alpha,background='#193f6b')
                    cases.append(image_case(image,'resize',options));refs.append(reference_resize(image,options));labels.append((shape,options))
            options=dict(width=shape[1]+6,height=shape[0]+7,fit_mode='canvas',transparent=True)
            cases.append(image_case(image,'resize',options));refs.append(reference_resize(image,options));labels.append((shape,options))
        worst=0;changed=0
        for label,result,ref in zip(labels,run(cases),refs):
            with self.subTest(case=label):
                got=decoded(result);delta=np.abs(got.astype(int)-ref.astype(int));worst=max(worst,int(delta.max()));changed+=np.count_nonzero(delta)
                np.testing.assert_array_equal(got,ref)
        print('Native resampling maximum channel difference:',worst,'changed:',changed)

    def test_png_all_color_types_depths_transparency_and_adam7(self):
        rng=np.random.default_rng(9);cases=[];refs=[];labels=[]
        for color_type,channels,depths in ((0,1,(1,2,4,8,16)),(2,3,(8,16)),(3,1,(1,2,4,8)),(4,2,(8,16)),(6,4,(8,16))):
            for depth in depths:
                maximum=(1<<depth)-1;data=rng.integers(0,maximum+1,(11,13,channels),dtype=np.uint16)
                pal=rng.integers(0,256,(1<<depth,3),dtype=np.uint8).tobytes() if color_type==3 else None
                alpha=bytes(range(1<<depth)) if color_type==3 else struct.pack('>H',int(data[0,0,0])) if color_type==0 else struct.pack('>HHH',*map(int,data[0,0])) if color_type==2 else None
                for interlace in (False,True):
                    b=png_fixture(data,depth,color_type,interlace,pal,alpha);ref=np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'))
                    cases.append(dict(op='decode',bytes=base64.b64encode(b).decode()));refs.append(ref);labels.append((color_type,depth,interlace))
        for label,result,ref in zip(labels,run(cases),refs):
            with self.subTest(format=label):np.testing.assert_array_equal(decoded(result),ref)

    def test_png_transparency_boundary_policy_matches_production(self):
        cases=[];references=[];labels=[]
        for color_type,channels,depth in ((0,1,1),(0,1,2),(0,1,4),(0,1,8),(0,1,16),(2,3,16)):
            for value in (0,1,255,257,65535):
                if value>=1<<depth:continue
                data=np.full((2,3,channels),value,np.uint16);data[0,0]=0
                transparency=struct.pack('>H',value) if channels==1 else struct.pack('>HHH',value,value,value)
                blob=png_fixture(data,depth,color_type,alpha=transparency)
                cases.append(dict(op='decode',bytes=base64.b64encode(blob).decode()))
                references.append(np.asarray(Image.open(io.BytesIO(blob)).convert('RGBA')))
                labels.append((color_type,depth,value))
        for label,result,reference in zip(labels,run(cases),references):
            with self.subTest(transparency=label):np.testing.assert_array_equal(decoded(result),reference)

    def test_real_png_decode_and_jpeg_source_complete_pipeline(self):
        blob=(ROOT/'cholirede.png').read_bytes()
        reference=np.asarray(Image.open(io.BytesIO(blob)).convert('RGBA'))
        np.testing.assert_array_equal(decoded(run([dict(op='decode',bytes=base64.b64encode(blob).decode())])[0]),reference)
        source=Image.open(io.BytesIO(blob)).convert('RGB').resize((96,72))
        compressed=io.BytesIO();source.save(compressed,format='JPEG',quality=23,subsampling=2)
        pixels=np.asarray(Image.open(io.BytesIO(compressed.getvalue())).convert('RGBA'))
        edits={'jpeg_cleanup':.65,'crop':[3,5,90,67],'brightness':1.2,'contrast':.8,'sharpness':1.4}
        prepared=np.asarray(prepare_image(Image.fromarray(pixels),edits))
        np.testing.assert_array_equal(decoded(run([image_case(pixels,'prepare',edits)])[0]),prepared)
        cases=[];references=[]
        for method in ('NEAREST','BILINEAR','BICUBIC','LANCZOS'):
            options=dict(width=63,height=47,resize=method,keep_aspect=True,fit_mode='cover',pixel_aspect=1.2,transparent=False,background='#193f6b')
            cases.append(image_case(prepared,'resize',options));references.append(reference_resize(prepared,options))
        for result,reference in zip(run(cases),references):np.testing.assert_array_equal(decoded(result),reference)

    def test_invalid_preparation_and_resize_inputs(self):
        image=np.zeros((8,8,4),np.uint8);cases=[image_case(image,'prepare',v) for v in ({'brightness':-1},{'contrast':3},{'sharpness':4},{'jpeg_cleanup':1.1},{'crop':[0,0,9,8]})]
        cases +=[image_case(image,'resize',v) for v in ({'width':0,'height':3},{'width':8193,'height':3},{'width':3,'height':3,'pixel_aspect':0},{'width':3,'height':3,'fit_mode':'bad'},{'width':3,'height':3,'fit_mode':'canvas','keep_aspect':False})]
        for result in run(cases):self.assertIn('error',result)

    def test_canvas_reduces_larger_image_with_pixel_aspect(self):
        image=np.full((100,100,4),255,np.uint8)
        for width,height,par,size in ((80,70,1,(70,70)),(80,70,1.25,(56,70)),(40,70,1.25,(40,50))):
            result=run([image_case(image,'resize',{'width':width,'height':height,'fit_mode':'canvas','pixel_aspect':par,'background':'#000000'})])[0]
            pixels=np.frombuffer(base64.b64decode(result['data']),np.uint8).reshape(height,width,4);ys,xs=np.nonzero(pixels[:,:,0]>127)
            self.assertEqual((xs.max()-xs.min()+1,ys.max()-ys.min()+1),size)

if __name__=='__main__':unittest.main()

"""Shared kernels compared against complete, native reference quantization."""
import json,subprocess
from pathlib import Path
import pytest
import numpy as np
from PIL import Image
import quantizer as md
import sms_quantizer as sms

@pytest.mark.parametrize('strength,order,ncolors',[(0.,'stripe',2),(.38,'detail',16),(1.,'stripe',16),(.78,'detail',5)])
def test_all_render_kernels(strength,order,ncolors):
 rng=np.random.default_rng(923);cases=[]
 modes=['off','diagonal2','diagonal4','horizontal2','horizontal4','vertical2','vertical4','bayer2','bayer4','dbs','blue-noise','yliluoma','ostromoukhov','zhou-fang']
 for engine,step,first in ((md,34,1),(sms,85,0),(sms,85,1)):
  for conversion in ('original','pairs'):
   for mode in modes:
    rgba=rng.integers(0,256,(17,19,4),np.uint8);rgba[:,:,3]=255;rgba[2:5,3:7,3]=0
    opts=dict(palettes=2,colors=ncolors,iterations=2,dither=mode,dither_strength=strength,conversion=conversion,transparent=bool(first),pair_order=order,pair_strength=.83,pair_distance=7 if step==34 else 3)
    expected=engine.quantize(Image.fromarray(rgba),engine.Settings(**opts))
    h,w=expected.indices.shape
    rgb=np.zeros((h,w,3),np.float32);rgb[:17,:19]=rgba[:,:,:3]
    valid=np.zeros((h,w),np.uint8);valid[:17,:19]=(rgba[:,:,3]>=128) if first else 1
    pids=np.repeat(np.repeat(expected.tile_palettes,8,0),8,1)
    ind=np.zeros((h,w),np.uint8);out=np.zeros((h,w,4),np.uint8);out[:,:,3]=255
    if first:out[valid==0,3]=0
    arrays=[rgb,valid,pids,expected.palettes_rgb,ind,out]
    calls=[]
    if mode in ('ostromoukhov','zhou-fang') and strength>0:
     # Projection, deterministic RNG and source tone are precomputed once in Python.
     import advanced_dither as ad
     from dither_tables import ZHOU_FANG_COEFFICIENTS,OSTROMOUKHOV_COEFFICIENTS,ZHOU_FANG_MODULATION
     projected=ad._attainable_source(rgb,valid.astype(bool),pids,expected.palettes_rgb,first)
     luminance=np.sum(projected*ad._LUMA,axis=2);tone=np.zeros((h,w),np.uint8)
     for p,c in enumerate(expected.palettes_rgb):
      levels=np.sum(c[first:].astype(np.float32)*ad._LUMA,axis=1);low=float(levels.min());span=max(float(levels.max()-low),1.)
      mask=pids==p;tone[mask]=np.rint((luminance[mask]-low)*255/span).clip(0,255).astype(np.uint8)
     zhou=mode=='zhou-fang';random=np.random.default_rng(42).integers(0,128,(h,w),np.uint8) if zhou else np.zeros((h,w),np.uint8)
     coeffs=ZHOU_FANG_COEFFICIENTS if zhou else OSTROMOUKHOV_COEFFICIENTS
     weights=np.array([[float(v)/sum(row[:3]) for v in row[:3]] for row in coeffs])
     calls.append(dict(kind='diffuseKernel',arrays=[projected,valid,pids,expected.palettes_rgb,ind,out,tone,random,weights,np.array(ZHOU_FANG_MODULATION)],options=[h,w,2,ncolors,first,strength,zhou],types=['Float32Array','Uint8Array','Int32Array','Float32Array','Uint8Array','Uint8Array','Uint8Array','Uint8Array','Float64Array','Float64Array']))
    elif mode in ('blue-noise','yliluoma') and strength>0:
     calls.append(dict(kind='advancedOrderedKernel',arrays=arrays,options=[h,w,2,ncolors,first,strength,mode=='yliluoma']))
    else:
     calls.append(dict(kind='orderedKernel',arrays=arrays,options=[h,w,2,ncolors,first,mode,strength]))
    if conversion=='pairs':
     calls.append(dict(kind='pairsKernel',arrays=arrays,options=[h,w,2,ncolors,.83,7 if step==34 else 3,order,mode,strength,step,first]))
    elif mode=='dbs':
     calls.append(dict(kind='dbsKernel',arrays=[rgb,valid,pids,expected.palettes_rgb.astype(np.float32)/step,ind,out],options=[h,w,2,ncolors,first,strength,step,3]))
    for c in calls:c['arrays']=[a.ravel().tolist() for a in c['arrays']]
    cases.append(dict(name=f'{engine.__name__}/{first}/{conversion}/{mode}',calls=calls,ind=expected.indices.ravel().tolist(),out=np.asarray(expected.preview).ravel().tolist(),h=h,w=w))
 script="""const fs=require('fs'),k=require('./studio-kernels.js');const cases=JSON.parse(fs.readFileSync(0,'utf8'));let failures=[];
for(const c of cases){let ind,out;
for(const call of c.calls){const types=call.types||['Float32Array','Uint8Array','Int32Array','Float32Array','Uint8Array','Uint8Array'];const arrays=call.arrays.map((a,i)=>new globalThis[types[i]](a));
if(ind){arrays[4]=ind;arrays[5]=out;}k[call.kind](...arrays,...call.options);ind=arrays[4];out=arrays[5];}
const dif=Array.from(ind).reduce((n,v,i)=>n+(v!==c.ind[i]),0);let rgbDif=0;
for(let y=0;y<17;y++)for(let x=0;x<19;x++)for(let j=0;j<4;j++)if(out[(y*c.w+x)*4+j]!==c.out[(y*19+x)*4+j])rgbDif++;
if(dif||rgbDif)failures.push([c.name,dif,rgbDif]);}
console.log(JSON.stringify(failures));if(failures.length)process.exitCode=1;"""
 proc=subprocess.run(['node','-e',script],input=json.dumps(cases),text=True,capture_output=True,cwd=Path(__file__).resolve().parents[1])
 assert proc.returncode==0,proc.stdout+proc.stderr

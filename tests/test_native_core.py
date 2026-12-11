"""Native core reference fixtures, without browser/Python runtime in production."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image
import quantizer as md
import sms_quantizer as sms
ROOT=Path(__file__).resolve().parents[1]
def test_native_quantization():
 rng=np.random.default_rng(49);cases=[]
 for engine,platform in ((md,'md'),(sms,'sms')):
  for conversion in ('original','pairs'):
   for mode in ('off','diagonal2','bayer4','floyd','dbs','blue-noise','yliluoma','ostromoukhov','zhou-fang'):
    rgba=rng.integers(0,256,(17,19,4),np.uint8);rgba[:,:,3]=255;rgba[2:4,3:5,3]=0
    cfg=dict(palettes=2,colors=6,iterations=3,conversion=conversion,dither=mode,dither_strength=.65,transparent=True,pair_distance=7 if platform=='md' else 3,priority_colors=['#AA8866'],palette_locks={'0:1':'#AA8866'},no_dither_colors=['#AA8866'])
    r=engine.quantize(Image.fromarray(rgba),engine.Settings(**cfg))
    cases.append(dict(platform=platform,image=dict(width=19,height=17,data=rgba.ravel().tolist()),cfg=cfg,pal=r.palettes_rgb.ravel().tolist(),ids=r.indices.ravel().tolist(),preview=np.asarray(r.preview).ravel().tolist(),tiles=r.tile_palettes.ravel().tolist()))
 js="""const fs=require('fs');for(const n of ['pixel-renderer','studio-kernels','native-random','native-dither-tables','native-gamut','native-tiles','native-core'])require('./'+n+'.js');
let errors=[];for(const c of JSON.parse(fs.readFileSync(0,'utf8'))){c.image.data=Uint8ClampedArray.from(c.image.data);const r=StudioCore.quantize(c.image,c.cfg,c.platform),diff=(a,b)=>Array.from(a).reduce((s,v,i)=>s+(v!==b[i]),0);const d=[diff(r.palettes,c.pal),diff(r.tilePalettes,c.tiles),diff(r.indices,c.ids),diff(r.preview,c.preview)];if(d.some(Boolean))errors.push([c.platform,c.cfg.conversion,c.cfg.dither,...d]);}console.log(JSON.stringify(errors));if(errors.length)process.exitCode=1;"""
 p=subprocess.run(['node','-e',js],input=json.dumps(cases),text=True,capture_output=True,cwd=ROOT)
 assert p.returncode==0,p.stdout+p.stderr

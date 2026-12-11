"""Byte-exact kernel regression against the native Python reference."""
import json,subprocess
from pathlib import Path
import numpy as np
from mdread_pairs import render
from quantizer import _floyd_steinberg as md_floyd
from sms_quantizer import _floyd_steinberg as sms_floyd

def test_javascript_kernels():
    rng=np.random.default_rng(91);cases=[]
    for step in (34,85):
      for first in (1,) if step==34 else (0,1):
       for strength in (0,.38,1):
        for mode in ('off','floyd'):
         for order in ('stripe','detail'):
          h,w=19,33
          rgb=rng.integers(0,256,(h,w,3)).astype(np.float32)
          valid=rng.random((h,w))>.13
          pids=np.repeat(np.repeat(rng.integers(0,2,(3,5)),8,0),8,1)[:h,:w]
          pal=rng.integers(0,256//step,(2,16,3)).astype(np.float32)*step
          indices=np.zeros((h,w),np.uint8);preview=np.full((h,w,4),77,np.uint8)
          args=[rgb.ravel().tolist(),valid.ravel().astype(int).tolist(),pids.ravel().tolist(),pal.ravel().tolist(),indices.ravel().tolist(),preview.ravel().tolist()]
          render(rgb,valid,pids,pal,indices,preview,strength,3,order,mode,strength,step,first)
          cases.append(dict(kind='pairsKernel',args=args+[h,w,2,16,strength,3,order,mode,strength,step,first],ind=indices.ravel().tolist(),out=preview.ravel().tolist()))
        indices=np.zeros((h,w),np.uint8);preview=np.full((h,w,4),77,np.uint8)
        args=[rgb.ravel().tolist(),valid.ravel().astype(int).tolist(),pids.ravel().tolist(),pal.ravel().tolist(),indices.ravel().tolist(),preview.ravel().tolist()]
        (md_floyd if step==34 else sms_floyd)(rgb,valid,pids,pal/step,bool(first),strength,indices,preview)
        cases.append(dict(kind='floydKernel',args=args+[h,w,16,first,strength],ind=indices.ravel().tolist(),out=preview.ravel().tolist()))
    script="""const fs=require('fs'),assert=require('assert/strict'),k=require('./pixel-renderer.js');
for(const [i,c] of JSON.parse(fs.readFileSync(0,'utf8')).entries()){
 c.args=c.args.map((a,j)=>j<6?new ([Float32Array,Uint8Array,Int32Array,Float32Array,Uint8Array,Uint8Array][j])(a):a);
 k[c.kind](...c.args);assert.deepEqual(Array.from(c.args[4]),c.ind,'indices case '+i);assert.deepEqual(Array.from(c.args[5]),c.out,'preview case '+i);
}console.log('kernels exact');"""
    proc=subprocess.run(['node','-e',script],input=json.dumps(cases),text=True,capture_output=True,cwd=Path(__file__).resolve().parents[1])
    assert proc.returncode==0,proc.stderr

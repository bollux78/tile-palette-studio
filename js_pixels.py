"""Optional zero-copy browser kernels; native Python remains the reference."""
import numpy as np
try:
    from js import StudioPixels as _engine
except ImportError:
    _engine = None

def render(kind, rgb, valid, pids, palettes, indices, preview, *options):
    if _engine is None:
        return False
    h,w=valid.shape
    getattr(_engine,kind)(np.ascontiguousarray(rgb,dtype=np.float32),
        np.ascontiguousarray(valid,dtype=np.uint8),
        np.ascontiguousarray(pids,dtype=np.int32),
        np.ascontiguousarray(palettes,dtype=np.float32),indices,preview,h,w,*options)
    return True

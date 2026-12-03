"""Bounded heuristic search; recommends settings, never modifies the source.

The reference is a 40-iteration conversion at full dither strength. The total
search allowance is three times its measured cost, including scoring. Large
images are analysed on a reduced preview, explicitly reported to the caller.
Scores are heuristics for comparison, not an aesthetic quality guarantee.
"""
import asyncio
import base64
import hashlib
import io
import time
from dataclasses import replace
import numpy as np
from PIL import Image

class AutoCancelled(Exception):
    pass

class _TimeUp(Exception):
    pass


def _smooth(a, valid):
    p=np.pad(a*valid[...,None],((1,1),(1,1),(0,0)),mode='edge')
    v=np.pad(valid,((1,1),(1,1)),mode='edge')
    total=np.zeros_like(a);denom=np.zeros(valid.shape,np.float32)
    for dy,dx,w in ((0,0,1),(0,1,2),(0,2,1),(1,0,2),(1,1,4),(1,2,2),(2,0,1),(2,1,2),(2,2,1)):
        total+=p[dy:dy+a.shape[0],dx:dx+a.shape[1]]*w
        denom+=v[dy:dy+a.shape[0],dx:dx+a.shape[1]]*w
    return total/np.maximum(denom[...,None],1)


def assess(source, candidate, transparent=False, alpha_threshold=128):
    """Colour at native and blended scales, detail, excess noise, tile seams."""
    src=np.asarray(source.convert('RGBA'))
    dst=np.asarray(candidate.convert('RGBA'))
    if src.shape!=dst.shape:raise ValueError('Imagens de comparação com tamanhos diferentes')
    valid=(src[...,3]>=alpha_threshold) if transparent else np.ones(src.shape[:2],bool)
    if not valid.any():return dict(color=0.,detail=0.,noise=0.,seams=0.)
    a=src[...,:3].astype(np.float32)/255;b=dst[...,:3].astype(np.float32)/255
    w=np.array([.299,.587,.114],np.float32)
    sa=_smooth(a,valid);sb=_smooth(b,valid)
    color=float(.2*np.mean(np.sum((a[valid]-b[valid])**2*w,axis=1))+.8*np.mean(np.sum((sa[valid]-sb[valid])**2*w,axis=1)))
    detail=[];seams=[]
    for axis in (0,1):
        pair=np.take(valid,range(1,valid.shape[axis]),axis=axis)&np.take(valid,range(valid.shape[axis]-1),axis=axis)
        ga=np.diff(sa,axis=axis);gb=np.diff(sb,axis=axis)
        if pair.any():
            edge=np.sum(np.diff(a,axis=axis)**2*w,axis=2)
            difference=np.sum((ga-gb)**2*w,axis=2)
            detail.append(float(np.mean(difference[pair]*(1+4*np.minimum(edge[pair]/.02,1)))))
            positions=np.arange(1,valid.shape[axis])%8==0
            boundary=pair & (positions[:,None] if axis==0 else positions[None,:])
            if boundary.any():
                seam=np.maximum(np.sqrt(np.sum(np.diff(b,axis=axis)**2*w,axis=2))-np.sqrt(edge),0)**2
                seams.append(float(np.mean(seam[boundary])))
    src_high=np.sum((a-sa)**2*w,axis=2)
    dst_high=np.sum((b-sb)**2*w,axis=2)
    smooth_weight=np.exp(-src_high/.002)
    noise=float(np.mean((np.maximum(dst_high-src_high,0)*smooth_weight)[valid]))
    return dict(color=color,detail=float(np.mean(detail)) if detail else 0.,noise=noise,seams=float(np.mean(seams)) if seams else 0.)

_PROFILES={
 'balanced':dict(color=.55,detail=.25,noise=.15,seams=.05),
 'clean':dict(color=.40,detail=.15,noise=.40,seams=.05),
 'detail':dict(color=.35,detail=.50,noise=.10,seams=.05),
}

def _score(metrics,profile):
    return sum(metrics[k]*w for k,w in _PROFILES[profile].items())


async def auto_tune(image, settings, quantizer, on_progress=None, should_cancel=None,
                    *, max_pixels=262144, clock=time.perf_counter):
    started=clock();deadline=None;records=[];fits={};tested=set();fits_count=0
    original_size=image.size;analysis=image.convert('RGBA')
    if analysis.width*analysis.height>max_pixels:
        scale=(max_pixels/(analysis.width*analysis.height))**.5
        analysis=analysis.resize((max(1,int(analysis.width*scale)),max(1,int(analysis.height*scale))),Image.Resampling.LANCZOS)
    def guard(*_):
        if should_cancel and should_cancel():raise AutoCancelled('AUTO_CANCELLED')
        if deadline is not None and clock()>=deadline:raise _TimeUp()
    async def tick(message):
        guard()
        if on_progress:on_progress(message)
        await asyncio.sleep(.001)
        guard()
    def record(result,config):
        metrics=assess(analysis,result.preview,config.transparent,config.alpha_threshold)
        records.append(dict(config=config,result=result,metrics=metrics,digest=hashlib.sha256(result.preview.tobytes()).hexdigest()))
        tested.add((config.iterations,config.dither,config.dither_strength))
    # Timing the reference includes metric calculation, which is part of search.
    await tick('Medindo a conversão de referência…')
    t=clock();reference_config=replace(settings,iterations=40,dither_strength=1.)
    reference=quantizer.quantize(analysis,reference_config,on_progress=guard)
    record(reference,reference_config);fits[40]=reference;fits_count+=1
    reference_seconds=max(clock()-t,.001);deadline=started+2.6*reference_seconds
    try:
        # Include the manual settings whenever the budget allows it.
        await tick('Comparando com os ajustes atuais…')
        if (settings.iterations,settings.dither,settings.dither_strength) not in tested:
            current=quantizer.quantize(analysis,settings,on_progress=guard,_palette_reference=fits.get(settings.iterations))
            if settings.iterations not in fits:fits_count+=1
            fits[settings.iterations]=current;record(current,settings)
        modes=[('off',0.),('diagonal2',.20),('diagonal2',.38),('diagonal2',.65),('vertical2',.38),('diagonal4',.38),('vertical4',.38)]
        # Render-only candidates first: fitting is the expensive step.
        caps=list(dict.fromkeys([2,settings.iterations,6,12,40]))
        for cap in caps:
            if cap not in fits:
                await tick('Testando iterações…')
                # Stable assignment already ended fitting early; extra caps add no information.
                stable=next((r for c,r in fits.items() if c>=cap and len(r.history)<cap),None)
                if stable is not None:continue
                cfg=replace(settings,iterations=cap,dither='off',dither_strength=0.)
                fitted=quantizer.quantize(analysis,cfg,on_progress=guard)
                fits[cap]=fitted;fits_count+=1;record(fitted,cfg)
            fitted=fits[cap]
            for mode,strength in modes:
                key=(cap,mode,strength)
                if key in tested:continue
                await tick('Comparando padrões e intensidades de dither…')
                cfg=replace(settings,iterations=cap,dither=mode,dither_strength=strength)
                r=quantizer.quantize(analysis,cfg,on_progress=guard,_palette_reference=fitted)
                record(r,cfg)
        # Scalar diffusion is expensive in WebAssembly; reserve it for small analyses.
        if analysis.width*analysis.height<=16384:
            for mode in ('dbs','floyd'):
                await tick('Comparando dithering perceptual…')
                cfg=replace(settings,iterations=settings.iterations,dither=mode,dither_strength=.38)
                record(quantizer.quantize(analysis,cfg,on_progress=guard,_palette_reference=fits[settings.iterations]),cfg)
    except _TimeUp:
        pass
    guard_cancel=should_cancel and should_cancel()
    if guard_cancel:raise AutoCancelled('AUTO_CANCELLED')
    # Each profile keeps its actual best result. If profiles agree, merge them
    # rather than relabel a worse/ noisier runner-up as the "cleaner" choice.
    groups={}
    for profile in ('balanced','clean','detail'):
        best=min(records,key=lambda x:(_score(x['metrics'],profile),x['config'].iterations,x['config'].dither_strength))
        if best['digest'] in groups:
            groups[best['digest']]['profiles'].append(profile)
            continue
        cfg=best['config'];buf=io.BytesIO();best['result'].preview.save(buf,'PNG')
        groups[best['digest']]=dict(profile=profile,profiles=[profile],recommended=profile=='balanced',dither=cfg.dither,
            strength=cfg.dither_strength,iterations=cfg.iterations,score=_score(best['metrics'],profile),metrics=best['metrics'],
            png=base64.b64encode(buf.getvalue()).decode())
    picked=list(groups.values())
    picked.sort(key=lambda x:('clean','balanced','detail').index(x['profile']))
    return dict(candidates=picked,evaluated=len(records),palette_fits=fits_count,reference_seconds=reference_seconds,
                elapsed_seconds=clock()-started,budget_seconds=3*reference_seconds,
                original_size=list(original_size),analysis_size=list(analysis.size),reduced=analysis.size!=original_size,
                lossy_tiles_not_scored=bool(settings.allow_lossy_tiles))

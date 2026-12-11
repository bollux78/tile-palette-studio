"""Four palette-constrained dithers shared by MD and SMS.

Independent implementations/adaptations; see docs/DITHER-ALGORITHMS.md.
All coordinates are global (patterns never restart at tile boundaries).
"""
import numpy as np
from dither_tables import (BLUE_NOISE_RANKS,OSTROMOUKHOV_COEFFICIENTS,
                          ZHOU_FANG_COEFFICIENTS,ZHOU_FANG_MODULATION)

MODES=frozenset(('blue-noise','ostromoukhov','zhou-fang','yliluoma'))
_LUMA=np.array([.299,.587,.114],np.float32)
_RGB_WEIGHT=np.array([2,4,1],np.float32)
_RANK=np.asarray(BLUE_NOISE_RANKS,np.float32)
_RANK=(_RANK+.5)/_RANK.size


def _linear(rgb):
    # Gamma-aware light mixing, consistent with the gamma 2.2 model discussed
    # by Yliluoma. This is not an assertion about any particular analogue TV.
    return (np.asarray(rgb,np.float32)/255.)**2.2


def _distance(a,b):
    d=a-b
    return .75*np.sum(d*d*_LUMA,axis=-1)+np.sum(d*_LUMA,axis=-1)**2


def _plans(source,colors,first,exhaustive):
    """Plan palette pairs in bounded batches; colours have no fixed RGB spacing.

    Blue-noise mode projects onto its two nearest perceptual palette entries.
    Yliluoma mode searches all pairs and singles, with a contrast penalty.
    """
    n=len(source);base=colors[first:].astype(np.float32)/255.
    linear=base**2.2;target=source.astype(np.float32)/255.;light=target**2.2
    distances=_distance(target[:,None,:],base[None,:,:])
    nearest=np.argmin(distances,axis=1)
    if not exhaustive:
        order=np.argsort(distances,axis=1,kind='stable')[:,:min(2,len(base))]
        a=order[:,0];b=order[:,-1]
        # A consistent luminance/index order avoids pattern inversions when the
        # nearest and second-nearest colours exchange places along a gradient.
        swap=np.sum(base[a]*_LUMA,axis=1)>np.sum(base[b]*_LUMA,axis=1)
        a,b=np.where(swap,b,a),np.where(swap,a,b)
        delta=linear[b]-linear[a]
        denom=np.sum(delta*delta*_LUMA,axis=1)
        ratio=np.divide(np.sum((light-linear[a])*delta*_LUMA,axis=1),denom,out=np.zeros(n,np.float32),where=denom>1e-12).clip(0,1)
        return a+first,b+first,ratio,nearest+first
    ai,bi=np.triu_indices(len(base),1)
    if not len(ai):return nearest+first,nearest+first,np.zeros(n,np.float32),nearest+first
    a_light=linear[ai];delta=linear[bi]-a_light
    denom=np.sum(delta*delta*_LUMA,axis=1)
    ratio=np.divide(np.sum((light[:,None,:]-a_light[None,:,:])*delta[None,:,:]*_LUMA,axis=2),denom[None,:],out=np.zeros((n,len(ai)),np.float32),where=denom[None,:]>1e-12).clip(0,1)
    # 1024 ranks in our 32x32 blue-noise mask; include both pure endpoints.
    ratio=np.rint(ratio*1024)/1024
    mixed=np.maximum(0,a_light[None,:,:]+ratio[:,:,None]*delta[None,:,:])**(1/2.2)
    cost=_distance(target[:,None,:],mixed)
    cost+=.1*_distance(base[ai],base[bi])[None,:]*(np.abs(ratio-.5)+.5)
    best=np.argmin(cost,axis=1);row=np.arange(n)
    use_pair=cost[row,best]<distances[row,nearest]-1e-12
    a=np.where(use_pair,ai[best],nearest);b=np.where(use_pair,bi[best],nearest)
    r=np.where(use_pair,ratio[row,best],0)
    return a+first,b+first,r,nearest+first


def _ordered(rgb,valid,pix_palette,palettes,strength,indices,preview,first,exhaustive):
    from js_pixels import available,render as render_js
    if available():
        render_js('advancedOrdered',rgb,valid,pix_palette,palettes,indices,preview,
                  len(palettes),palettes.shape[1],first,strength,exhaustive)
        return
    h,w=valid.shape;src=rgb.reshape(-1,3).astype(np.uint32)
    codes=(src[:,0]<<16)|(src[:,1]<<8)|src[:,2]
    for p,colors in enumerate(palettes):
        coords=np.flatnonzero(valid&(pix_palette==p))
        if not len(coords):continue
        unique,inverse=np.unique(codes[coords],return_inverse=True)
        values=np.stack((unique>>16,(unique>>8)&255,unique&255),axis=1).astype(np.uint8)
        a=np.empty(len(unique),np.uint8);b=a.copy();ratio=np.empty(len(unique),np.float32);nearest=a.copy()
        for start in range(0,len(unique),1024):
            end=min(len(unique),start+1024)
            a[start:end],b[start:end],ratio[start:end],nearest[start:end]=_plans(values[start:end],colors,first,exhaustive)
        x=coords%w;y=coords//w
        ranks=_RANK[y%32,x%32]
        chosen=np.where(ranks<ratio[inverse],b[inverse],a[inverse])
        # Independent shifted rank gates the amount of mixing; zero is handled
        # by the normal quantizer, so the existing off mode remains byte-exact.
        if strength<1:
            gate=_RANK[(y+11)%32,(x+23)%32]<strength
            chosen=np.where(gate,chosen,nearest[inverse])
        indices.reshape(-1)[coords]=chosen
        preview.reshape(-1,4)[coords,:3]=colors[chosen]


def _lookup(colors,first):
    """5-bit-per-channel nearest-palette acceleration, bounded working memory.

    Diffusion decisions use this approximate lookup, never independent channel
    quantization. Every resulting index still belongs to the tile's palette.
    """
    codes=np.arange(32768,dtype=np.uint32)
    grid=np.stack((codes>>10,(codes>>5)&31,codes&31),axis=1).astype(np.float32)*(255/31)
    table=np.empty(32768,np.uint8)
    for start in range(0,32768,2048):
        block=grid[start:start+2048]
        d=block[:,None,:]-colors[None,first:,:].astype(np.float32)
        table[start:start+len(block)]=np.argmin(np.sum(d*d*_RGB_WEIGHT,axis=2),axis=1)+first
    return table


def _polygon(points, ids, normal):
    """Convex polygon on a plane, projected onto its two stable coordinates."""
    axes=[i for i in range(3) if i!=int(np.argmax(np.abs(normal)))]
    ordered=sorted(ids,key=lambda i:(points[i,axes[0]],points[i,axes[1]]))
    def cross(o,a,b):
        u=points[a,axes]-points[o,axes];v=points[b,axes]-points[o,axes]
        return u[0]*v[1]-u[1]*v[0]
    lower=[]
    for i in ordered:
        while len(lower)>=2 and cross(lower[-2],lower[-1],i)<=1e-8:lower.pop()
        lower.append(i)
    upper=[]
    for i in reversed(ordered):
        while len(upper)>=2 and cross(upper[-2],upper[-1],i)<=1e-8:upper.pop()
        upper.append(i)
    return lower[:-1]+upper[:-1]


def _palette_hull(colors):
    """Small exact hull (at most 16 vertices); no SciPy/runtime dependency."""
    from itertools import combinations
    points=np.unique(np.asarray(colors,np.float64),axis=0)*np.sqrt(_RGB_WEIGHT)
    if len(points)==1:return points,[],[],[]
    normal=None
    for i,j,k in combinations(range(len(points)),3):
        n=np.cross(points[j]-points[i],points[k]-points[i]);length=float(np.sqrt(n@n))
        if length>1e-8:normal=n/length;break
    if normal is None:
        direction=points[-1]-points[0];distance=points@direction
        return points,[],[],[(int(np.argmin(distance)),int(np.argmax(distance)))]
    if np.max(np.abs((points-points[0])@normal))<1e-6:
        polygon=_polygon(points,list(range(len(points))),normal)
        triangles=[(polygon[0],polygon[i],polygon[i+1]) for i in range(1,len(polygon)-1)]
        return points,[],triangles,[]
    faces={}
    for i,j,k in combinations(range(len(points)),3):
        n=np.cross(points[j]-points[i],points[k]-points[i]);length=float(np.sqrt(n@n))
        if length<1e-8:continue
        n/=length;d=float(points[i]@n);side=points@n-d
        if np.max(side)<=1e-6:pass
        elif np.min(side)>=-1e-6:n=-n;d=-d
        else:continue
        key=tuple(np.round(n,7))+(round(d,5),)
        faces[key]=(n,d,np.flatnonzero(np.abs(points@n-d)<1e-5).tolist())
    planes=[];triangles=[]
    for n,d,ids in faces.values():
        planes.append((n,d));polygon=_polygon(points,ids,n)
        triangles.extend((polygon[0],polygon[i],polygon[i+1]) for i in range(1,len(polygon)-1))
    return points,planes,triangles,[]


def _project_hull(source,hull):
    """Weighted-RGB closest point in the colours' convex hull.

    Only unattainable targets change. Interior colours stay byte-exact, and
    degenerate palettes (point/line/plane) are handled without fake thickness.
    """
    points,planes,triangles,segments=hull
    weighted=source.astype(np.float64)*np.sqrt(_RGB_WEIGHT)
    result=weighted.copy()
    if planes:
        normals=np.array([x[0] for x in planes]);offsets=np.array([x[1] for x in planes])
        outside=np.any(weighted@normals.T-offsets>1e-6,axis=1)
    else:outside=np.ones(len(weighted),bool)
    if not outside.any():return source.copy()
    p=weighted[outside]
    best=np.full(len(p),np.inf);nearest=np.zeros_like(p)
    def keep(q):
        distance=np.sum((p-q)**2,axis=1);mask=distance<best
        best[mask]=distance[mask];nearest[mask]=q[mask]
    if len(points)==1:keep(np.broadcast_to(points[0],p.shape))
    for i,j in segments:
        a=points[i];v=points[j]-a
        t=((p-a)@v/(v@v)).clip(0,1);keep(a+t[:,None]*v)
    for i,j,k in triangles:
        a,b,c=points[[i,j,k]];u=b-a;v=c-a;n=np.cross(u,v);n/=np.sqrt(n@n)
        q=p-((p-a)@n)[:,None]*n
        uu=u@u;uv=u@v;vv=v@v;den=uu*vv-uv*uv
        pu=(q-a)@u;pv=(q-a)@v
        s=(vv*pu-uv*pv)/den;t=(uu*pv-uv*pu)/den
        inside=(s>=-1e-8)&(t>=-1e-8)&(s+t<=1+1e-8)
        candidate=q.copy();edge_best=np.full(len(p),np.inf)
        for start,end in ((a,b),(b,c),(c,a)):
            direction=end-start;ratio=((p-start)@direction/(direction@direction)).clip(0,1)
            edge=start+ratio[:,None]*direction;distance=np.sum((p-edge)**2,axis=1)
            mask=(~inside)&(distance<edge_best);edge_best[mask]=distance[mask];candidate[mask]=edge[mask]
        keep(candidate)
    result[outside]=nearest
    return (result/np.sqrt(_RGB_WEIGHT)).astype(np.float32)


def _attainable_source(rgb,valid,pix_palette,palettes,first):
    """Project source targets once, before diffusion, in bounded unique batches."""
    result=rgb.copy();flat=result.reshape(-1,3)
    for p,colors in enumerate(palettes):
        coords=np.flatnonzero(valid&(pix_palette==p))
        if not len(coords):continue
        source=rgb.reshape(-1,3)[coords].astype(np.uint32)
        codes=(source[:,0]<<16)|(source[:,1]<<8)|source[:,2]
        unique,inverse=np.unique(codes,return_inverse=True)
        values=np.stack((unique>>16,(unique>>8)&255,unique&255),axis=1).astype(np.float32)
        hull=_palette_hull(colors[first:]);projected=np.empty_like(values)
        for start in range(0,len(values),2048):projected[start:start+2048]=_project_hull(values[start:start+2048],hull)
        flat[coords]=projected[inverse]
    return result


def _diffuse(rgb,valid,pix_palette,palettes,strength,indices,preview,first,zhou,seed):
    """Vector-RGB adaptation of variable-coefficient serpentine diffusion.

    Coefficients are indexed by source luminance normalized to the palette's
    luminance span. Zhou-Fang additionally modulates the decision threshold;
    that modulation is NOT added to the propagated colour error.
    """
    h,w=valid.shape
    # Anti-windup: do not integrate the unrepresentable component of a target.
    rgb=_attainable_source(rgb,valid,pix_palette,palettes,first)
    bounds=[(c[first:].min(axis=0).tolist(),c[first:].max(axis=0).tolist()) for c in palettes]
    colors=[c.astype(np.float32).tolist() for c in palettes]
    coeffs=ZHOU_FANG_COEFFICIENTS if zhou else OSTROMOUKHOV_COEFFICIENTS
    weights=[tuple(float(v)/sum(row[:3]) for v in row[:3]) for row in coeffs]
    spans=[];tone=np.zeros(valid.shape,np.uint8)
    luminance=np.sum(rgb*_LUMA,axis=2)
    for p,c in enumerate(palettes):
        levels=np.sum(c[first:].astype(np.float32)*_LUMA,axis=1)
        low=float(levels.min());span=max(float(levels.max()-low),1.)
        mask=pix_palette==p;tone[mask]=np.rint((luminance[mask]-low)*255/span).clip(0,255).astype(np.uint8)
        spans.append((c[first:].max(axis=0).astype(float)-c[first:].min(axis=0)).tolist())
    random=(np.random.default_rng(seed).integers(0,128,(h,w),dtype=np.uint8) if zhou else None)
    import js_pixels
    if js_pixels.available():
        js_pixels.call('diffuse',(np.ascontiguousarray(rgb,dtype=np.float32),
            np.ascontiguousarray(valid,dtype=np.uint8),np.ascontiguousarray(pix_palette,dtype=np.int32),
            np.ascontiguousarray(palettes,dtype=np.float32),indices,preview,
            tone,np.ascontiguousarray(random if zhou else np.zeros((h,w),np.uint8)),
            np.ascontiguousarray(weights,dtype=np.float64),np.array(ZHOU_FANG_MODULATION,dtype=np.float64)),
            h,w,len(palettes),palettes.shape[1],first,strength,zhou)
        return
    tables=[_lookup(c,first) for c in palettes]
    curr=np.zeros((w+2,3),np.float32);nxt=np.zeros_like(curr)
    for y in range(h):
        direction=1 if y%2==0 else -1
        for x in (range(w) if direction==1 else range(w-1,-1,-1)):
            if not valid[y,x]:continue
            p=int(pix_palette[y,x]);level=int(tone[y,x]);fold=min(level,255-level)
            cr=curr[x+1];old=rgb[y,x]
            rr=float(old[0])+float(cr[0]);gg=float(old[1])+float(cr[1]);bb=float(old[2])+float(cr[2])
            low,high=bounds[p]
            rr=min(high[0],max(low[0],rr));gg=min(high[1],max(low[1],gg));bb=min(high[2],max(low[2],bb))
            r,g,b=rr,gg,bb
            if zhou:
                # Original TMED raises its threshold by a positive, tone-dependent
                # random amount. In colour, shift the nearest-colour decision
                # along the palette's RGB span instead of selecting grey output.
                bias=int(random[y,x])*ZHOU_FANG_MODULATION[fold]/25500.*strength
                span=spans[p];r-=span[0]*bias;g-=span[1]*bias;b-=span[2]*bias
            ri=int(min(31,max(0,r*(31/255)+.5)));gi=int(min(31,max(0,g*(31/255)+.5)));bi=int(min(31,max(0,b*(31/255)+.5)))
            chosen=int(tables[p][(ri<<10)|(gi<<5)|bi]);color=colors[p][chosen]
            indices[y,x]=chosen;preview[y,x,:3]=color
            er=(rr-color[0])*strength;eg=(gg-color[1])*strength;eb=(bb-color[2])*strength
            right,downleft,down=weights[fold if zhou else level]
            xx=x+direction
            if 0<=xx<w and valid[y,xx] and pix_palette[y,xx]==p:
                curr[xx+1,0]+=er*right;curr[xx+1,1]+=eg*right;curr[xx+1,2]+=eb*right
            if y+1<h:
                xx=x-direction
                if 0<=xx<w and valid[y+1,xx] and pix_palette[y+1,xx]==p:
                    nxt[xx+1,0]+=er*downleft;nxt[xx+1,1]+=eg*downleft;nxt[xx+1,2]+=eb*downleft
                if valid[y+1,x] and pix_palette[y+1,x]==p:
                    nxt[x+1,0]+=er*down;nxt[x+1,1]+=eg*down;nxt[x+1,2]+=eb*down
        curr,nxt=nxt,curr;nxt.fill(0)


def render(mode,rgb,valid,pix_palette,palettes,strength,indices,preview,first_index=1,seed=42):
    if mode not in MODES:raise ValueError('Dithering avançado inválido')
    if not 0<strength<=1:raise ValueError('Intensidade de dithering avançado inválida')
    if not valid.any():return
    if mode in ('blue-noise','yliluoma'):
        _ordered(rgb,valid,pix_palette,palettes,strength,indices,preview,first_index,mode=='yliluoma')
    else:
        _diffuse(rgb,valid,pix_palette,palettes,strength,indices,preview,first_index,mode=='zhou-fang',seed)

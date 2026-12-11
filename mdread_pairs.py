"""Tile-local MDread pair conversion with independent mix and dither controls."""
import numpy as np
_WEIGHT=np.array([2.,4.,1.])
_MASKS={'bayer2':[[0,2],[3,1]],'bayer4':[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]],'diagonal2':[[0,1],[1,0]],'diagonal4':[[0,2],[3,1]],'vertical2':[[0,0],[1,1]],'vertical4':[[0,1],[3,2]]}

def render(rgb,valid,pids,palettes,indices,preview,strength,distance,order,dither='off',dither_strength=0,step=34,first_index=1,dbs_callback=None):
    from js_pixels import available as js_available
    if js_available():
        from js_pixels import render as render_js
        if render_js('pairs',rgb,valid,pids,palettes,indices,preview,
                     len(palettes),palettes.shape[1],strength,distance,order,dither,dither_strength,step,first_index):
            return
    h,w=valid.shape;cols=w//2
    if not cols:return
    # Other advanced modes retain their existing pixel renderer as a first stage.
    source=rgb.copy()
    if dither in ('blue-noise','yliluoma','ostromoukhov','zhou-fang') and dither_strength:
        source=preview[...,:3].astype(np.float32)
    for p,colors in enumerate(palettes):
        colors=colors.astype(np.float32);pairs=[]
        for a in range(first_index,len(colors)):
            for b in range(a,len(colors)):
                if a==b or strength>0 and np.max(abs(colors[a]-colors[b]))<=distance*step:pairs.append((a,b))
        pairs=np.array(pairs);left=colors[pairs[:,0]];right=colors[pairs[:,1]];means=(left+right)/2
        penalty=np.sum((left-right)**2*_WEIGHT,axis=1)*(1-strength)*.25
        eligible=valid[:,:cols*2:2]&valid[:,1:cols*2:2]&(pids[:,:cols*2:2]==p)&(pids[:,1:cols*2:2]==p)
        target=(source[:,:cols*2:2]+source[:,1:cols*2:2])/2
        chosen=np.zeros((h,cols),np.uint8);cache={};curr=np.zeros((cols+2,3));nxt=np.zeros_like(curr)
        mask=np.array(_MASKS[dither],float) if dither in _MASKS else None
        if mask is not None:mask=(mask+.5)/(mask.max()+1)
        for y in range(h):
            direction=1 if y%2==0 else -1
            for x in (range(cols) if direction==1 else range(cols-1,-1,-1)):
                if not eligible[y,x]:continue
                value=target[y,x].copy()
                if dither=='floyd':value=np.clip(value+curr[x+1],0,step*(3 if step==85 else 7))
                key=tuple(value);plan=cache.get(key)
                if plan is None:
                    scores=np.sum((means-value)**2*_WEIGHT,axis=1)+penalty;base=int(np.argmin(scores));alt=base;ratio=0.;best=float(scores[base])
                    if mask is not None and dither_strength:
                        a,b=pairs[base];base_order=sorted((a,b),key=lambda i:(colors[i]@_WEIGHT,i))
                        for j,(c,d) in enumerate(pairs):
                            other=sorted((c,d),key=lambda i:(colors[i]@_WEIGHT,i))
                            if not any(i==k for i,k in zip(base_order,other)):continue
                            delta=means[j]-means[base];norm=np.sum(delta*delta*_WEIGHT)
                            if not norm:continue
                            t=np.clip(np.sum((value-means[base])*delta*_WEIGHT)/norm,0,1)*dither_strength
                            n=mask.size;t=round(float(t)*n)/n
                            mixed=means[base]+t*delta
                            score=np.sum((mixed-value)**2*_WEIGHT)+(1-t)*penalty[base]+t*penalty[j]+.06*t*(1-t)*norm
                            if score<best:best=float(score);alt=j;ratio=t
                    plan=(base,alt,ratio);cache[key]=plan
                base,alt,ratio=plan;j=alt if mask is not None and ratio>mask[y%len(mask),x%len(mask)] else base;chosen[y,x]=j
                if dither=='floyd' and dither_strength:
                    error=(value-means[j])*dither_strength
                    xx=x+direction
                    if 0<=xx<cols and eligible[y,xx]:curr[xx+1]+=error*7/16
                    if y+1<h:
                        for dx,weight in ((-direction,3/16),(0,5/16),(direction,1/16)):
                            xx=x+dx
                            if 0<=xx<cols and eligible[y+1,xx]:nxt[xx+1]+=error*weight
            curr,nxt=nxt,curr;nxt.fill(0)
        if dither=='dbs' and dither_strength and eligible.any():
            if dbs_callback is None:
                from quantizer import _dbs
            else:_dbs=dbs_callback
            virtual=np.concatenate((np.zeros((1,3)),means))[None,:,:]/step
            virtual_indices=chosen+1;virtual_preview=np.zeros((h,cols,4),np.uint8);virtual_preview[...,:3]=means[chosen]
            _dbs(target,eligible,np.zeros((h,cols),int),virtual,dither_strength,virtual_indices,virtual_preview)
            chosen=virtual_indices-1
        for y,x in zip(*np.nonzero(eligible)):
            a,b=pairs[chosen[y,x]];xx=2*x
            if order=='stripe':
                if colors[a]@_WEIGHT>colors[b]@_WEIGHT:a,b=b,a
            elif np.sum(((rgb[y,xx]-colors[b])**2+(rgb[y,xx+1]-colors[a])**2)*_WEIGHT)<np.sum(((rgb[y,xx]-colors[a])**2+(rgb[y,xx+1]-colors[b])**2)*_WEIGHT):a,b=b,a
            indices[y,xx:xx+2]=[a,b];preview[y,xx,:3]=colors[a];preview[y,xx+1,:3]=colors[b]

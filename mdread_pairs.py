"""MDread mean-pair conversion constrained to each assigned MD tile palette."""
import numpy as np

def render(rgb,valid,pids,palettes,indices,preview,strength,distance,order):
    weight=np.array([2.,4.,1.]);h,w=valid.shape
    for p,colors in enumerate(palettes):
        colors=colors.astype(np.float32);pairs=[]
        for a in range(1,len(colors)):
            for b in range(a,len(colors)):
                if a==b or np.max(abs(colors[a]-colors[b]))<=distance*34:pairs.append((a,b))
        pairs=np.array(pairs);left=colors[pairs[:,0]];right=colors[pairs[:,1]];means=(left+right)/2
        penalty=np.sum((left-right)**2*weight,axis=1)*(1-strength)*.25
        cache={}
        for y in range(h):
            for x in range(0,w-1,2):
                if not(valid[y,x] and valid[y,x+1] and pids[y,x]==p and pids[y,x+1]==p):continue
                target=(rgb[y,x]+rgb[y,x+1])/2;key=tuple(target)
                pair=cache.get(key)
                if pair is None:
                    best=np.argmin(np.sum((means-target)**2*weight,axis=1)+penalty);pair=tuple(pairs[best]);cache[key]=pair
                a,b=pair
                if order=='stripe':
                    if colors[a]@weight>colors[b]@weight:a,b=b,a
                elif np.sum(((rgb[y,x]-colors[b])**2+(rgb[y,x+1]-colors[a])**2)*weight)<np.sum(((rgb[y,x]-colors[a])**2+(rgb[y,x+1]-colors[b])**2)*weight):a,b=b,a
                indices[y,x:x+2]=[a,b];preview[y,x,:3]=colors[a];preview[y,x+1,:3]=colors[b]

"""Generate our deterministic 32x32 Ulichney void-and-cluster rank array.
No external pattern asset or runtime SciPy dependency is required.
"""
import numpy as np

def generate(size=32,seed=20261203):
    n=size*size;count=n//10
    d=np.minimum(np.arange(size),size-np.arange(size))
    kernel=np.exp(-(d[:,None]**2+d[None,:]**2)/(2*1.5**2))
    pattern=np.zeros((size,size),bool);pattern.flat[np.random.default_rng(seed).choice(n,count,replace=False)]=True
    def energy(p):return np.fft.ifft2(np.fft.fft2(p)*np.fft.fft2(kernel)).real
    def shift(i):return np.roll(np.roll(kernel,i//size,axis=0),i%size,axis=1)
    def cluster(p,e):return int(np.argmax(np.where(p,e,-np.inf)))
    def void(p,e):return int(np.argmin(np.where(~p,e,np.inf)))
    e=energy(pattern)
    for _ in range(10000):
        c=cluster(pattern,e);pattern.flat[c]=False;e-=shift(c)
        v=void(pattern,e);pattern.flat[v]=True;e+=shift(v)
        if c==v:break
    else:raise RuntimeError('Void-and-cluster did not converge')
    initial=pattern.copy();rank=np.full((size,size),-1,int)
    for r in reversed(range(count)):
        c=cluster(pattern,e);rank.flat[c]=r;pattern.flat[c]=False;e-=shift(c)
    pattern=initial.copy();e=energy(pattern)
    for r in range(count,n//2):
        v=void(pattern,e);rank.flat[v]=r;pattern.flat[v]=True;e+=shift(v)
    pattern=~pattern;e=energy(pattern)
    for r in range(n//2,n):
        c=cluster(pattern,e);rank.flat[c]=r;pattern.flat[c]=False;e-=shift(c)
    assert sorted(rank.ravel())==list(range(n))
    return rank

if __name__=='__main__':print(generate().tolist())

"""Do the modules of the Mega Drive agree with the originals? Always run before publishing a change to module-md.js.

  python3 test-notes-md.py http://127.0.0.1:8312/mdmusic/ [--write] original1 original2 ...

The song that the page writes is summed as the player does it (moduleSum: the same bytes that go to the DAC) and compared with the original played by ffmpeg
(libopenmpt), with the mark of test-notes.py, over 60 s. .92 and up is normal. A mark that falls by more than .02 fails.
MDMusic, GPL-3.0-or-later."""
import sys,json,subprocess,pathlib,base64,tempfile,wave
import numpy as np
from playwright.sync_api import sync_playwright
def parts(x,n=16384,h=2205):
    w=np.hanning(n);f=np.fft.rfftfreq(n,1/44100);q=(f>200)&(f<2500);k=np.round(48*np.log2(f[q]/440)).astype(int)%48
    o=np.array([np.bincount(k,np.sqrt(np.abs(np.fft.rfft(x[i:i+n]*w))[q]),48) for i in range(0,len(x)-n,h)]);o-=o.mean(1,keepdims=True);return o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-9)
def mark(A,R):
    o=[]
    for d in range(-12,13):
        x,y=A[max(0,d):],R[max(0,-d):];n=min(len(x),len(y));o.append(float((x[:n]*y[:n]).sum(1).mean()))
    return max(o)
write='--write' in sys.argv;a=[x for x in sys.argv[1:] if x!='--write'];S=60;ref=pathlib.Path(__file__).with_name('test-notes-md.json');old=json.loads(ref.read_text()) if ref.exists() else {};new=dict(old);bad=0;tmp=tempfile.mkdtemp()
with sync_playwright() as pw:
    p=pw.chromium.launch(channel='chrome',args=['--no-sandbox']).new_page();p.goto(a[0])
    for f in a[1:]:
        name=pathlib.Path(f).name;subprocess.run(['ffmpeg','-y','-v','error','-i',f,'-t',str(S),'-ac','1','-ar','44100',tmp+'/r.wav'],check=True)
        with wave.open(tmp+'/r.wav') as w:R=np.frombuffer(w.readframes(1<<30),'<i2').astype(float)
        i,b,rate=p.evaluate("async([n,s])=>{const t=await moduleTrack(n,Uint8Array.from(atob(s),c=>c.charCodeAt(0))),w=moduleSum(moduleMega(t.smp,false).bytes,true).out.subarray(0,Math.round(MD8.rate)*60);let o='';for(let i=0;i<w.length;i+=32768)o+=String.fromCharCode(...w.subarray(i,i+32768));return [t.mega,btoa(o),MD8.rate]}",[name,base64.b64encode(open(f,'rb').read()).decode()])
        d=np.frombuffer(base64.b64decode(b),'u1').astype(float)-128;x=np.interp(np.arange(int(len(d)*44100/rate))*rate/44100,np.arange(len(d)),d);m=round(mark(parts(x),parts(R)),3)
        was=old.get(name);fail=was is not None and m<was-.02;bad+=fail;new[name]=m;print(f'{name[:44]:44} {m:.3f} {"antes %.3f"%was if was else "nova"} fora {i["cut"]} s de {i["seconds"]} {"REPROVADA" if fail else "ok"}',flush=True)
if write:ref.write_text(json.dumps(new,indent=1,ensure_ascii=False)+'\n')
print('REPROVADAS %d'%bad if bad else 'PASS %d'%len(a[1:]));sys.exit(bool(bad))

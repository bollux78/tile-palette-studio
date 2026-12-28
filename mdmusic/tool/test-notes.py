"""Do the notes of a Master System ROM agree with the original song? Always run before publishing a change to the converters.

  python3 test-notes.py ROM.sms EMULATOR.py original1 original2 ...     (same order as in the ROM)
  --write saves the marks as the new reference, in test-notes.json; without it, a mark that falls by more than .03 fails.

Each song is heard for 22 s, with the YM2413 (and samples) and as the arrangement for the SN76489 alone, and compared with the original played by ffmpeg (libopenmpt: MOD, XM,
S3M, IT) or with a WAV of it. The mark is how alike the energy on 48 parts of the octave is at every moment: a part that is a
quarter of a tone out, or on wrong notes, brings it down. 1 is the same; .7 and up is normal. The version with FM must not be
more than .08 under the one of the SN76489 alone, which has three voices and lies at .55 to .75.
EMULATOR.py must have ouve(rom, song, seconds, wav, sn=False) -> samples at 44100 Hz.
MDMusic, GPL-3.0-or-later."""
import sys,json,subprocess,pathlib,importlib.util,io,contextlib,tempfile,wave
import numpy as np
write='--write' in sys.argv;a=[x for x in sys.argv[1:] if x!='--write'];rom,emu,songs=a[0],a[1],a[2:];S=22
sys.path.insert(0,str(pathlib.Path(emu).parent));spec=importlib.util.spec_from_file_location('emu',emu);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
ref=pathlib.Path(__file__).with_name('test-notes.json');old=json.loads(ref.read_text()) if ref.exists() else {};new=dict(old);tmp=tempfile.mkdtemp();bad=[]
def parts(x,n=16384,h=2205):
    w=np.hanning(n);f=np.fft.rfftfreq(n,1/44100);q=(f>200)&(f<2500);k=np.round(48*np.log2(f[q]/440)).astype(int)%48
    o=np.array([np.bincount(k,np.sqrt(np.abs(np.fft.rfft(x[i:i+n]*w))[q]),48) for i in range(0,len(x)-n,h)]);o-=o.mean(1,keepdims=True);return o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-9)
def mark(A,R):
    o=[]
    for d in range(-25,26):
        x,y=A[max(0,d):],R[max(0,-d):];n=min(len(x),len(y),380);o.append(float((x[:n]*y[:n]).sum(1).mean()))
    return max(o)
for i,f in enumerate(songs):
    name=pathlib.Path(f).name;subprocess.run(['ffmpeg','-y','-v','error','-i',f,'-t',str(S+2),'-ac','1','-ar','44100',tmp+'/r.wav'],check=True)
    with wave.open(tmp+'/r.wav') as w:R=parts(np.frombuffer(w.readframes(1<<30),'<i2').astype(float))
    r=[]
    for sn in (False,True):
        with contextlib.redirect_stdout(io.StringIO()):x=m.ouve(rom,i,S,tmp+'/q.wav',sn=sn)
        r.append(round(mark(parts(x),R),2))
    was=old.get(name);why=[] if was is None else [t for t,u,v in (('com FM',r[0],was[0]),('so SN7',r[1],was[1])) if u<v-.03]
    if r[0]<r[1]-.08:why.append('FM abaixo do SN7')
    if why:bad.append(name)
    print(f'{name[:44]:44} com FM {r[0]:.2f}  so SN7 {r[1]:.2f}  {"antes "+str(was) if was else "nova"}  {"REPROVADA: "+", ".join(why) if why else "ok"}');new[name]=r
if write:ref.write_text(json.dumps(new,indent=1,ensure_ascii=False))
print('REPROVADAS '+str(len(bad)) if bad else 'PASS '+str(len(songs)));sys.exit(bool(bad))

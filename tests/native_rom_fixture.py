"""Reference fixtures for native ROM/export serialization, no generated files committed."""
import base64,json,sys
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root))
import quantizer as md,sms_quantizer as sms,rom_test,scroll_rom,sms_rom,sms_scroll_rom,md_compression,sms_compression
out=Path(sys.argv[1]);fixtures=[]
def b64(a):return base64.b64encode(bytes(a)).decode()
def fixture(name,platform,w,h,n=16,structured=False,dynamic=False,base=0,colors=16,budget=None,lossy=False):
 engine=md if platform=='md' else sms;tw,th=(w+7)//8,(h+7)//8;rng=np.random.default_rng(w+h+n);patterns=rng.integers(1,colors,(n,8,8),dtype=np.uint8)
 if structured:patterns[:,2:]=patterns[:,:1]
 ids=np.arange(tw*th).reshape(th,tw)%n
 if dynamic:
  for y in range(th):
   for x in range(tw):ids[y,x]=(x//32)*200+((y*32+x%32)%200)
 pixels=patterns[ids].transpose(0,2,1,3).reshape(th*8,tw*8);palettes=rng.integers(0,8 if platform=='md' else 4,(1,colors,3),dtype=np.uint8)*(34 if platform=='md' else 85);pids=np.zeros((th,tw),np.int16)
 s=engine.Settings(palettes=1,colors=colors,iterations=3,base_tile=base,allow_lossy_tiles=lossy,**({'vram_budget_tiles':budget} if budget is not None else {}))
 if platform=='sms':s.rom_border='#000000'
 preview=Image.fromarray(palettes[0][pixels][:h,:w]).convert('RGBA');r=engine.Result(preview,palettes,pids,pixels,s,(w,h),(tw*8,th*8),[1.,.5],2.,0)
 mode='static' if (platform=='md' and (w,h) in ((256,224),(320,224))) or (platform=='sms' and (w,h)==(256,192)) else 'scroll';screen=256 if w==256 else 320
 info={}
 for compression in ('off','auto'):
  if platform=='md':data,i=rom_test.build_test_rom(r,compression) if mode=='static' else scroll_rom.build_scroll_rom(r,screen,compression)
  else:data,i=sms_rom.build_test_rom(r,compression) if mode=='static' else sms_scroll_rom.build_scroll_rom(r,compression)
  (out/(name+'-'+compression+'.bin')).write_bytes(data);info[compression]=i
 prefix='2 test-art' if platform=='sms' else 'test-art';exportError=None
 try:engine.export(r,out/name,prefix)
 except ValueError as error:exportError=str(error)
 fixtures.append(dict(name=name,platform=platform,mode=mode,screenWidth=screen,prefix=prefix,info=info,exportError=exportError,result=dict(width=w,height=h,pw=tw*8,ph=th*8,settings=vars(s),indices=b64(pixels.tobytes()),palettes=b64(palettes.tobytes()),tilePalettes=b64(pids.astype(np.uint8).tobytes()),preview=b64(np.asarray(preview).tobytes()),history=r.history,mean_squared_error=r.mean_squared_error)))
fixture('md-h32','md',256,224,n=16,base=7)
fixture('md-h40-lz','md',320,224,n=320,structured=True)
fixture('md-export-over-budget','md',256,224,n=6,budget=1)
fixture('md-export-lossy','md',256,224,n=6,colors=4,budget=2,lossy=True)
fixture('md-scroll-boot','md',320,320,n=18)
fixture('md-scroll-large','md',512,256,n=32)
fixture('sms-static-compact','sms',256,192,n=4,base=3)
fixture('sms-static-lz','sms',256,192,n=320,structured=True)
fixture('sms-export-lossy','sms',256,192,n=6,colors=4,budget=2,lossy=True)
fixture('sms-scroll-resident','sms',319,257,n=16,base=7)
fixture('sms-scroll-dynamic','sms',768,224,n=600,dynamic=True)
# Dynamic atlas export cannot fit448globally; use an explicit authorized budget
# reduction for export only, while the ROM fixture above keeps its exact cache.
# generate independent codec fixtures including overlap, literals and window wrap.
rng=np.random.default_rng(7)
for i,data in enumerate((b'',b'a'*9000,bytes(range(256))*60,rng.integers(0,256,2200,dtype=np.uint8).tobytes(),b'abcdef'*200+b'xyz'*500)):
 fixtures.append(dict(name='codec-'+str(i),result={},data=b64(data),codecs={k:b64(m.compress(data)) for k,m in [('md',md_compression),('sms',sms_compression)]}))
(out/'fixtures.json').write_text(json.dumps(fixtures))

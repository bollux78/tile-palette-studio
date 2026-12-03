"""Reproducible Z80 instruction-cost comparison (VDP waits excluded).
Run from the repository root: python benchmarks/sms_compression_timing.py.
Requires the optional z80 package. The experimental dynamic decoder is measured
for evidence only: automatic compression never selects it.
"""
import sys,numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root));sys.path.insert(0,str(root/'tests'))
from sms_emulator import SMSMachine
from test_sms_scroll import fixture
from sms_scroll_rom import build_scroll_rom,_compressed_atlas
class TimedSMS(SMSMachine):
 def until_loop(self):
  spent=0
  for _ in range(1000):
   self.cpu.ticks_to_stop=200000;events=self.cpu.run();spent+=200000-self.cpu.ticks_to_stop
   if events&self.cpu._BREAKPOINT_HIT:self.last_cycles=spent;return
  raise AssertionError('timeout')
 def timed_frame(self,key):
  self.frame(key);return self.last_cycles+17
for dynamic in (False,True):
 r=fixture(768,224,dynamic=dynamic)
 if dynamic:
  tiled=r.indices.reshape(28,8,96,8).transpose(0,2,1,3).copy();tiled[:,:,1:]=0;r.indices=tiled.transpose(0,2,1,3).reshape(224,768)
 raw,info=build_scroll_rom(r)
 auto,_=build_scroll_rom(r,'auto')
 candidates=[('raw',raw),('auto',auto)]
 if dynamic:
  n=info['unique_tiles'];planes=np.frombuffer(raw,np.uint8,count=n*32,offset=0x8000).reshape(n,8,4)
  world=np.frombuffer(raw,np.uint8,count=28*96*3,offset=0x4000).reshape(28*96,3)
  exp=_compressed_atlas(b'',planes,world,raw[0x3e00:0x3e20],raw,info)
  if exp:candidates.append(('experimental-dynamic-LZ',exp[0]))
 for name,rom in candidates:
  m=TimedSMS(rom);costs=[]
  for key,count in ((8,265),(2,20),(4,265),(1,20),(10,265),(5,265)):
   costs.extend(m.timed_frame(key) for _ in range(count))
  print('dynamic=',dynamic,name,'maxT=',max(costs),'meanT=',round(np.mean(costs),2),'p95=',np.percentile(costs,95),'max_ms=',round(max(costs)/3579545*1000,3),flush=True)

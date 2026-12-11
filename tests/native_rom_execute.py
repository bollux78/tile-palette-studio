"""Optional execution of the actual native-generated ROMs with CPU+VDP harnesses."""
import json,sys,importlib.util
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'tests'))
folder=Path(sys.argv[1]);fixtures=json.loads((folder/'fixtures.json').read_text())
md_ok=importlib.util.find_spec('unicorn') is not None;sms_ok=importlib.util.find_spec('z80') is not None
if md_ok:from md_emulator import MDViewer
if sms_ok:from sms_emulator import SMSMachine

def md_pixels(m,width):
    tx=width//8;stride=64 if width==320 else 32;out=np.zeros((224,width),np.uint8)
    for y in range(28):
        for x in range(tx):
            a=int.from_bytes(m.vram[0xc000+(y*stride+x)*2:0xc002+(y*stride+x)*2],'big')
            b=np.frombuffer(m.vram[(a&2047)*32:(a&2047)*32+32],np.uint8).reshape(8,4)
            tile=np.empty((8,8),np.uint8);tile[:,::2]=b>>4;tile[:,1::2]=b&15
            if a&0x800:tile=tile[:,::-1]
            if a&0x1000:tile=tile[::-1]
            out[y*8:y*8+8,x*8:x*8+8]=tile
    return out
for f in fixtures:
    if f.get('codecs'):continue
    if f['platform']=='md' and not md_ok or f['platform']=='sms' and not sms_ok:continue
    before=(folder/(f['name']+'-off-native.bin')).read_bytes();after=(folder/(f['name']+'-auto-native.bin')).read_bytes()
    if f['platform']=='md':
        old=MDViewer(before).run();new=MDViewer(after).run()
        assert old.cram==new.cram
        if f['mode']=='static':
            np.testing.assert_array_equal(md_pixels(old,f['result']['width']),md_pixels(new,f['result']['width']))
        else:
            assert old.vram==new.vram
            for key in [8]*12+[2]*12+[4]*12+[1]*12+[10]*8+[5]*8:
                assert old.frame(key)==new.frame(key)
                assert old.vram==new.vram and old.vsram==new.vsram and old.cram==new.cram
    else:
        if f['mode']=='static':
            # The legacy viewer has no tooling loop pointer; add one only in
            # the emulator copy, without touching executed machine instructions.
            def entry(rom):
                rom=bytearray(rom);idle=rom.find(b'\x18\xfe',0x100,0x300)
                rom[0x80:0x82]=idle.to_bytes(2,'little');return bytes(rom)
            before=entry(before);after=entry(after)
        old=SMSMachine(before);new=SMSMachine(after)
        assert old.vram==new.vram and old.cram==new.cram
        if f['mode']=='scroll':
            for key in [8]*12+[2]*12+[4]*12+[1]*12+[10]*8+[5]*8:
                old.frame(key);new.frame(key)
                assert old.vram==new.vram and old.cram==new.cram and old.camera==new.camera
    print('Native CPU / VDP execution PASS',f['name'])
if not md_ok:print('Optional 68000 execution skipped: install unicorn')
if not sms_ok:print('Optional Z80 execution skipped: install z80')

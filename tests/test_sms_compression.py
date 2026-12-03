import base64
import unittest
from unittest.mock import patch
from pathlib import Path
import numpy as np
from PIL import Image
from sms_compression import compress,decompress
from sms_rom import build_test_rom
from sms_scroll_rom import build_scroll_rom
from sms_quantizer import Settings,quantize,hardware_data
try:
    from sms_emulator import SMSMachine
except ImportError:
    SMSMachine=None
from test_sms_scroll import fixture


class SMSCompressionTests(unittest.TestCase):
    def test_codec_roundtrip_overlap_ring_and_random(self):
        rng=np.random.default_rng(6)
        for data in (b'',b'0'*18000,bytes(range(256))*60,rng.integers(0,256,17000,dtype=np.uint8).tobytes(),b'abcd'*200+b'xyz'*300):
            self.assertEqual(decompress(compress(data)),data)
        with self.assertRaises(ValueError):decompress(b'\x80\x00\x00\x00')

    def test_static_sizes_headers_and_checksums(self):
        r=quantize(Image.new('RGB',(256,192),(255,85,170)),Settings(iterations=1,base_tile=3))
        old,_=build_test_rom(r);rom,info=build_test_rom(r,'auto')
        self.assertEqual(len(old),32768);self.assertEqual(len(rom),8192)
        self.assertEqual(info['saved_bytes'],24576)
        self.assertEqual(info['compression'],'compact-raw')
        self.assertEqual(rom[-16:-8],b'TMR SEGA');self.assertEqual(rom[-1],0x4a)
        self.assertEqual(int.from_bytes(rom[-6:-4],'little'),sum(rom[:-16])&65535)
        if SMSMachine is not None:
            m=SMSMachine(rom)
            np.testing.assert_array_equal(m.render(),np.asarray(r.preview)[:,8:256,:3])

    def test_compact_raw_wins_over_lz_that_crosses_size_boundary(self):
        r=fixture(256,192);rng=np.random.default_rng(94)
        patterns=rng.integers(0,16,(166,8,8),dtype=np.uint8)
        ids=np.arange(768).reshape(24,32)%166
        r.indices=patterns[ids].transpose(0,2,1,3).reshape(192,256)
        r.preview=Image.fromarray(r.palettes_rgb[0][r.indices]).convert('RGBA')
        original,_=build_test_rom(r)
        # A valid literal-only stream deliberately expands the payload enough
        # to turn an 8KiB raw candidate into a 16KiB compressed candidate.
        def literals(data):
            return b''.join(bytes([len(data[i:i+127])])+data[i:i+127] for i in range(0,len(data),127))+bytes([0])
        with patch('sms_compression.compress',literals):
            rom,info=build_test_rom(r,'auto')
        self.assertEqual(info['compression'],'compact-raw')
        self.assertEqual(len(rom),8192)
        self.assertEqual(info['raw_rom_bytes'],32768)
        self.assertEqual(info['saved_bytes'],24576)
        self.assertEqual(rom[0x100:0x400],original[0x100:0x400])
        self.assertEqual(rom[-16:-8],b'TMR SEGA')
        self.assertEqual(int.from_bytes(rom[-6:-4],'little'),sum(rom[:-16])&65535)
        if SMSMachine is not None:
            m=SMSMachine(rom);tiles,tilemap,cram,_=hardware_data(r)
            self.assertEqual(bytes(m.vram[:len(tiles)]),tiles)
            self.assertEqual(bytes(m.vram[0x3800:0x3800+len(tilemap)]),tilemap)
            self.assertEqual(bytes(m.cram),cram)
            np.testing.assert_array_equal(m.render(),np.asarray(r.preview)[:,8:256,:3])

    @unittest.skipIf(SMSMachine is None,'Install z80 for executable decoder checks')
    def test_static_lz_ring_wrap_and_mixed_streams(self):
        # Hundreds of distinct planar tiles exercise history beyond 4096 bytes,
        # overlapping references, literal tails and the full emitted VDP stream.
        r=fixture(256,192)
        rng=np.random.default_rng(9)
        patterns=rng.integers(0,16,(320,8,8),dtype=np.uint8)
        patterns[:,2:]=patterns[:,:1]
        ids=np.arange(768).reshape(24,32)%320
        r.indices=patterns[ids].transpose(0,2,1,3).reshape(192,256)
        r.preview=Image.fromarray(r.palettes_rgb[0][r.indices]).convert('RGBA')
        rom,info=build_test_rom(r,'auto')
        self.assertEqual(info['compression'],'optimal-lz')
        m=SMSMachine(rom)
        np.testing.assert_array_equal(m.render(),np.asarray(r.preview)[:,8:256,:3])
        tiles,tilemap,cram,_=hardware_data(r)
        self.assertEqual(bytes(m.vram[r.settings.base_tile*32:r.settings.base_tile*32+len(tiles)]),tiles)
        self.assertEqual(bytes(m.vram[0x3800:0x3800+len(tilemap)]),tilemap)
        self.assertEqual(bytes(m.cram),cram)

    def test_auto_preserves_dynamic_atlas_and_refill_program(self):
        r=fixture(768,224,dynamic=True)
        tiled=r.indices.reshape(28,8,96,8).transpose(0,2,1,3).copy()
        tiled[:,:,1:]=0
        r.indices=tiled.transpose(0,2,1,3).reshape(224,768)
        r.preview=Image.fromarray(r.palettes_rgb[0][r.indices]).convert('RGBA')
        raw,_=build_scroll_rom(r);rom,info=build_scroll_rom(r,'auto')
        self.assertEqual(info['compression'],'off')
        self.assertEqual(rom,raw)

    @unittest.skipIf(SMSMachine is None,'Install z80 for executable decoder checks')
    def test_indexed_resident_atlas_exact_scroll(self):
        r=fixture(319,257,base=7)
        r.indices.reshape(33,8,40,8)[:,1:]=0
        r.preview=Image.fromarray(r.palettes_rgb[0][r.indices][:257,:319]).convert('RGBA')
        rom,info=build_scroll_rom(r,'auto')
        self.assertEqual(info['rom_bytes'],32768)
        m=SMSMachine(rom);reference=np.asarray(r.preview)[:,:,:3]
        for keys,count in ((10,50),(5,50)):
            for _ in range(count):
                m.frame(keys);x,y=m.camera
                np.testing.assert_array_equal(m.render(),reference[y:y+192,x:x+248])

    def test_no_saving_falls_back_to_uncompressed(self):
        r=fixture(768,224,dynamic=True)
        old,_=build_scroll_rom(r);rom,info=build_scroll_rom(r,'auto')
        self.assertEqual(info['compression'],'off');self.assertEqual(rom,old)

"""Executable scrolling-cost regression; mocked VDP wait time is excluded."""
import unittest
from test_sms_scroll import fixture
from sms_scroll_rom import build_scroll_rom
try:
    from sms_emulator import SMSMachine
except ImportError:
    SMSMachine=None


class TimedSMS(SMSMachine if SMSMachine is not None else object):
    def until_loop(self):
        spent=0
        for _ in range(1000):
            self.cpu.ticks_to_stop=200000
            events=self.cpu.run()
            spent+=200000-self.cpu.ticks_to_stop
            if events&self.cpu._BREAKPOINT_HIT:
                self.last_cycles=spent
                return
        raise AssertionError('Z80 did not return to main loop')

    def timed_frame(self,keys):
        self.frame(keys)
        # frame() first executes the main loop's CALL wait_vblank (17T) to
        # advance past its breakpoint, before until_loop() measures the rest.
        return self.last_cycles+17


@unittest.skipIf(SMSMachine is None,'Install z80 for instruction timing checks')
class SMSCompressionTimingTests(unittest.TestCase):
    def test_resident_scroll_has_identical_instruction_cost(self):
        r=fixture(768,224,base=7)
        raw,_=build_scroll_rom(r)
        compressed,info=build_scroll_rom(r,'auto')
        self.assertEqual(info['compression'],'indexed-optimal-lz')
        before,after=TimedSMS(raw),TimedSMS(compressed)
        samples=0
        for keys,count in ((8,265),(2,20),(4,265),(1,20),(10,265),(5,265)):
            for _ in range(count):
                self.assertEqual(before.timed_frame(keys),after.timed_frame(keys))
                self.assertEqual(before.camera,after.camera)
                samples+=1
        self.assertEqual(samples,1100)

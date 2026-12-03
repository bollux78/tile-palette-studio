"""68000 execution and VDP-memory harness for generated image ROMs."""
from unicorn import Uc,UC_ARCH_M68K,UC_MODE_BIG_ENDIAN,UC_HOOK_MEM_WRITE,UC_HOOK_CODE,UC_HOOK_MEM_READ
from unicorn.m68k_const import *

class MDViewer:
    def __init__(self,rom):
        self.cpu=Uc(UC_ARCH_M68K,UC_MODE_BIG_ENDIAN);self.cpu.ctl_set_cpu_model(UC_CPU_M68K_M68000)
        for address,size in ((0,max(0x10000,(len(rom)+4095)&~4095)),(0xff0000,0x10000),(0xa10000,0x10000),(0xc00000,0x10000)):
            self.cpu.mem_map(address,size)
        self.cpu.mem_write(0,rom);self.vram=bytearray(65536);self.cram=bytearray(128);self.vsram=bytearray(80)
        self.regs=[0]*24;self.address=0;self.target=self.vram;self.stopped=False;self.initializing=True;self.main_pc=None;self.keys=0;self.status_reads=0;self.instructions=0
        self.cpu.hook_add(UC_HOOK_MEM_WRITE,self.write,begin=0xc00000,end=0xc00007)
        self.cpu.hook_add(UC_HOOK_CODE,self.code)
        self.cpu.hook_add(UC_HOOK_MEM_READ,self.read,begin=0xa10003,end=0xc00005)
        self.cpu.reg_write(UC_M68K_REG_SR,0x2700)
        self.cpu.reg_write(UC_M68K_REG_A7,int.from_bytes(rom[:4],'big'))
        self.cpu.reg_write(UC_M68K_REG_PC,int.from_bytes(rom[4:8],'big'))
    def write(self,cpu,access,address,size,value,data):
        if address==0xc00004:
            if size==2 and value&0xc000==0x8000:self.regs[(value>>8)&31]=value&255
            elif size==4:
                self.address=((value>>16)&0x3fff)|((value&3)<<14)
                self.target=self.cram if value&0xc0000000==0xc0000000 else self.vsram if value&0x10 else self.vram
        elif address==0xc00000:
            for word in (value.to_bytes(size,'big')[i:i+2] for i in range(0,size,2)):
                for i,b in enumerate(word):self.target[(self.address+i)%len(self.target)]=b
                self.address=(self.address+self.regs[15])&65535
    def read(self,cpu,access,address,size,value,data):
        if address==0xc00004:
            self.status_reads+=1;cpu.mem_write(address,(8 if self.status_reads%2==0 else 0).to_bytes(2,'big'))
        elif address==0xa10003:cpu.mem_write(address,bytes([255^self.keys]))
    def code(self,cpu,address,size,data):
        if not self.initializing:
            if address==self.main_pc and self.instructions:
                self.stopped=True;cpu.emu_stop();return
            self.instructions+=1
            return
        if self.regs[1]&0x40 and (cpu.reg_read(UC_M68K_REG_SR)&0x700)==0:
            self.stopped=True;self.main_pc=address;cpu.emu_stop()
    def run(self):
        self.cpu.emu_start(self.cpu.reg_read(UC_M68K_REG_PC),0xffffff,count=12000000)
        if not self.stopped:raise AssertionError('68000 viewer failed to initialize')
        self.initializing=False
        return self
    def frame(self,keys=0):
        self.keys=keys;self.instructions=0;self.stopped=False;self.status_reads=0
        self.cpu.emu_start(self.main_pc,0xffffff,count=2000000)
        if not self.stopped:raise AssertionError('68000 frame failed to complete')
        return self.instructions

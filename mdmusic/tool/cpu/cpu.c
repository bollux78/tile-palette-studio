// MDMusic: the processors of the Mega Drive (68000 and Z80), without picture or sound chips. Runs the MIDI
// engine that goes into the ROM and writes down everything it sends to the YM2612 and to the PSG, with the time
// of each write. The developer package is made from these notes, so it plays what the ROM plays.
// Copyright (C) 2026 MDMusic, GPL-3.0-or-later. Musashi (MIT, Karl Stenerud) and z80 (MIT, Nicolas Allemand).
#include <stdint.h>
#include <string.h>
#include "m68k.h"
#include "z80.h"
#define FRAME 896040u // master clocks of an NTSC frame: 68000 = /7, Z80 = /15
#define LOG 393216
static uint8_t rom[0x400000], ram[0x10000], zram[0x2000];
static uint32_t out[LOG][3]; // frame, master clock inside it, kind << 24 | register or address << 8 | value
static uint32_t used, frame, bank;
static int zbus, zrun, th, vint; // zbus: the 68000 holds the bus of the Z80
static uint8_t reg[2];
static z80 z;
static uint32_t now68, zdone; // master clocks inside this frame

static void note(uint32_t t, int kind, int a, int v)
{
	if (used < LOG) { out[used][0] = frame; out[used][1] = t; out[used][2] = kind << 24 | (a & 0xffff) << 8 | (v & 255); used++; }
}
// kind 1: YM2612, address = part << 8 | register. 2: PSG. 3: Z80 memory written by the 68000.
static void ym(uint32_t t, int port, int v) { if (port & 1) note(t, 1, (port >> 1 & 1) << 8 | reg[port >> 1 & 1], v); else reg[port >> 1 & 1] = v; }
static uint8_t zread(void *u, uint16_t a)
{
	(void)u;
	if (a < 0x4000) return zram[a & 0x1fff];
	if (a >= 0x8000) { z.cyc += 3; return (bank | (a & 0x7fff)) < sizeof rom ? rom[bank | (a & 0x7fff)] : 255; } // the 68000 bus makes it wait
	return a < 0x6000 ? 0 : 255; // the YM2612 is always ready
}
static void zwrite(void *u, uint16_t a, uint8_t v)
{
	(void)u;
	if (a < 0x4000) zram[a & 0x1fff] = v;
	else if (a < 0x6000) ym(z.cyc * 15, a & 3, v);
	else if (a < 0x6100) bank = (bank >> 1 | (uint32_t)(v & 1) << 23) & 0xff8000;
	else if (a == 0x7f11) note(z.cyc * 15, 2, 0, v);
}
static uint8_t zin(z80 *p, uint8_t a) { (void)p; (void)a; return 255; }
static void zout(z80 *p, uint8_t a, uint8_t v) { (void)p; (void)a; (void)v; }
// The Z80 follows the 68000: it runs up to the same instant before anything between them changes.
static void zsync(uint32_t t)
{
	if (zrun && !zbus) while (z.cyc * 15 < t) z80_step(&z);
	else if (z.cyc * 15 < t) z.cyc = (t + 14) / 15;
}
static uint32_t clock68(void) { return now68 + m68k_cycles_run() * 7; }

unsigned int m68k_read_memory_8(unsigned int a)
{
	a &= 0xffffff;
	if (a < 0x400000) return rom[a];
	if (a >= 0xe00000) return ram[a & 0xffff];
	if (a >= 0xa00000 && a < 0xa10000) { zsync(clock68()); a &= 0x7fff; return a < 0x4000 ? zram[a & 0x1fff] : a < 0x6000 ? 0 : 255; }
	if (a == 0xa10001) return 0xa0;      // overseas, NTSC, first model
	if (a == 0xa10003 || a == 0xa10005) return th ? 0x7f : 0x33; // nothing pressed
	if (a == 0xa11100) return zbus ? 0 : 1;
	if (a >= 0xc00004 && a < 0xc00008) return a & 1 ? 0 : 0x34;
	return 0;
}
unsigned int m68k_read_memory_16(unsigned int a) { return m68k_read_memory_8(a) << 8 | m68k_read_memory_8(a + 1); }
unsigned int m68k_read_memory_32(unsigned int a) { return m68k_read_memory_16(a) << 16 | m68k_read_memory_16(a + 2); }
void m68k_write_memory_8(unsigned int a, unsigned int v)
{
	a &= 0xffffff; v &= 255;
	if (a >= 0xe00000) { ram[a & 0xffff] = v; return; }
	if (a >= 0xa00000 && a < 0xa10000) {
		uint32_t t = clock68(); zsync(t); a &= 0x7fff;
		if (a < 0x4000) { zram[a & 0x1fff] = v; note(t, 3, a & 0x1fff, v); }
		else if (a < 0x6000) ym(t, a & 3, v);
		else if (a == 0x7f11) note(t, 2, 0, v);
	} else if (a == 0xa10003) th = v & 64;
	else if (a == 0xa11100) { zsync(clock68()); zbus = v & 1; }
	else if (a == 0xa11200) { zsync(clock68()); if (!(v & 1)) { uint32_t c = z.cyc; zrun = 0; z.pc = 0; z.iff1 = z.iff2 = 0; z.halted = 0; z.cyc = c; } else zrun = 1; }
	else if (a == 0xc00011 || a == 0xc00013) note(clock68(), 2, 0, v);
}
void m68k_write_memory_16(unsigned int a, unsigned int v)
{
	a &= 0xfffffe;
	if (a >= 0xa00000 && a < 0xa10000) m68k_write_memory_8(a, v >> 8); // the Z80 side takes the high byte
	else if (a == 0xa11100 || a == 0xa11200) m68k_write_memory_8(a, v >> 8);
	else { m68k_write_memory_8(a, v >> 8); m68k_write_memory_8(a + 1, v); }
}
void m68k_write_memory_32(unsigned int a, unsigned int v) { m68k_write_memory_16(a, v >> 16); m68k_write_memory_16(a + 2, v); }
static int ack(int level) { (void)level; vint = 1; m68k_set_irq(0); return M68K_INT_ACK_AUTOVECTOR; }

#define API(n) __attribute__((export_name(#n)))
API(cpu_rom) uint8_t *cpu_rom(void) { return rom; }
API(cpu_ram) uint8_t *cpu_ram(void) { return ram; }
API(cpu_log) uint32_t *cpu_log(void) { return &out[0][0]; }
API(cpu_start) void cpu_start(void)
{
	memset(zram, 0, sizeof zram); used = frame = bank = 0; zbus = zrun = th = vint = 0; reg[0] = reg[1] = 0; now68 = 0;
	z80_init(&z); z.read_byte = zread; z.write_byte = zwrite; z.port_in = zin; z.port_out = zout;
	m68k_init(); m68k_set_cpu_type(M68K_CPU_TYPE_68000); m68k_set_int_ack_callback(ack); m68k_pulse_reset(); m68k_set_irq(0);
}
// Runs n frames and returns how many notes were taken; they are valid until the next call.
// Frames count from the first vertical interrupt the program accepts (frame 0 = before it).
API(cpu_run) uint32_t cpu_run(uint32_t n)
{
	used = 0;
	while (n--) {
		// A frame starts at the vertical interrupt.
		if (vint) frame++;
		m68k_set_irq(6);
		if (vint && !frame) frame = 1;
		while (now68 < FRAME) {
			int was = vint, c = (FRAME - now68 + 6) / 7; if (c > 488) c = 488;
			now68 += m68k_execute(c) * 7;
			if (!was && vint) frame = 1; // the program has just enabled interrupts: frame 1 is shorter
		}
		zsync(FRAME);
		now68 -= FRAME; z.cyc -= FRAME / 15;
	}
	return used < LOG ? used : 0xffffffffu;
}

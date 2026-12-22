#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "m68k.h"
static uint8_t mem[1<<24];
static unsigned offwrites, panelwrites, clearwords, cmd, plane, display;
static unsigned short vram[32768],cram[64]; static unsigned high, pending, vaddr, mode;
static void vdp(unsigned a,unsigned v) {
 if(a==0xc00004||a==0xc00006){
  if(!pending && (v&0xc000)==0x8000) return;
  if(!pending){high=v;pending=1;return;}
  vaddr=(high&0x3fff)|((v&3)<<14);mode=high>>14;pending=0;
 }else if(a==0xc00000||a==0xc00002){
  if(mode==1)vram[(vaddr&65535)>>1]=v;else if(mode==3)cram[(vaddr&127)>>1]=v;
  vaddr+=2;
 }
}
static void screenshot(const char *f){
 FILE *out=fopen(f,"wb");fprintf(out,"P6\n320 224\n255\n");
 for(int y=0;y<224;y++)for(int x=0;x<320;x++){
  unsigned t=vram[(0xa000+128*(y/8)+2*(x/8))/2],xx=(t&0x800)?7-x%8:x%8,yy=(t&0x1000)?7-y%8:y%8,p=(t&2047)*32+yy*4+xx/2;
  unsigned byte=(vram[p/2]>>((p&1)?0:8))&255,idx=(byte>>((xx&1)?0:4))&15;
  unsigned c=cram[((t>>13)&3)*16+idx];
  fputc((c&14)*255/14,out);fputc(((c>>4)&14)*255/14,out);fputc(((c>>8)&14)*255/14,out);
 }fclose(out);
}
unsigned int m68k_read_memory_8(unsigned int a){return mem[a&0xffffff];}
unsigned int m68k_read_memory_16(unsigned int a){return (m68k_read_memory_8(a)<<8)|m68k_read_memory_8(a+1);}
unsigned int m68k_read_memory_32(unsigned int a){return (m68k_read_memory_16(a)<<16)|m68k_read_memory_16(a+2);}
void m68k_write_memory_8(unsigned int a,unsigned int v){mem[a&0xffffff]=v;}
void m68k_write_memory_16(unsigned int a,unsigned int v){
 vdp(a,v);if(a==0xc00004||a==0xc00006){v&=65535;
  if(v==0x8104||v==0x8124)offwrites++; if(v==0x8124||v==0x8164)display=v;
  if(v==0x8228||v==0x8230)plane=v;
  if(v==0x4000)cmd=1;else if(cmd==1&&v==3)cmd=2;else cmd=0;
 }
 if(a==0xc00000||a==0xc00002){panelwrites++;if(cmd==2&&v==0)clearwords++;}
 m68k_write_memory_8(a,v>>8);m68k_write_memory_8(a+1,v);
}
void m68k_write_memory_32(unsigned int a,unsigned int v){if(a==0xc00004&&v==0x40000003)cmd=2;else cmd=0;m68k_write_memory_16(a,v>>16);m68k_write_memory_16(a+2,v);}
static void start(unsigned pc,unsigned a5,unsigned arg){
 offwrites=panelwrites=clearwords=cmd=0;
 m68k_set_reg(M68K_REG_SR,0x2700);m68k_set_reg(M68K_REG_SP,0xfffdf0);m68k_set_reg(M68K_REG_A5,a5);
 m68k_write_memory_32(0xfffdf0,0x2f000);m68k_write_memory_32(0xfffdf4,arg);
 m68k_set_reg(M68K_REG_PC,pc);
}
static void run(unsigned end){
 unsigned pcs[40]={0};
 for(unsigned i=0;i<1000000;i++){
  pcs[i%40]=m68k_get_reg(NULL,M68K_REG_PC);
  if(pcs[i%40]<0x300 && i>5){for(int j=0;j<40;j++)fprintf(stderr,"%x ",pcs[(i+1+j)%40]);fprintf(stderr,"\nSP %x\n",m68k_get_reg(NULL,M68K_REG_SP));abort();}
  if(m68k_get_reg(NULL,M68K_REG_PC)==end)return;
  m68k_execute(1);
 }
 fprintf(stderr,"timeout PC=%x expected=%x\n",m68k_get_reg(NULL,M68K_REG_PC),end);abort();
}
static void selectkind(int old,int kind,int view){
 m68k_write_memory_16(0xfffa1c,old);m68k_write_memory_8(0xfffa0e,view);
 m68k_write_memory_16(0x11000,1);m68k_write_memory_16(0xfffa04,0);
 m68k_write_memory_16(0x11010+12,kind);
 start(0x3fdee,0x11010,0);run(kind==1?0x3a042:0x2f000);
 assert(m68k_read_memory_16(0xfffa1c)==kind);
 assert(m68k_read_memory_8(0xfffa0e)==(old==kind?view:0));
 assert(m68k_read_memory_8(0xfffa12)==1);
 assert(plane==((old==kind&&view)?0x8230:0x8228));
 assert(offwrites==0);
 fprintf(stderr,"kind=%d>%d view=%d clearwords=%u panel=%u off=%u\n",old,kind,view,clearwords,panelwrites,offwrites);
 assert((old!=kind)==(clearwords>=2048));
 printf("PASS kind %d -> %d, view %d -> %d\n",old,kind,view,m68k_read_memory_8(0xfffa0e));
}
int main(int argc,char**argv){
 FILE*f=fopen(argv[1],"rb");assert(f);fread(mem,1,sizeof(mem),f);fclose(f);
 m68k_init();m68k_set_cpu_type(M68K_CPU_TYPE_68000);m68k_pulse_reset();
 start(0x3fd90,0,0);run(0x2f000);assert(m68k_read_memory_16(0xfffa1c)==0);
 start(0x3fda4,0,0);run(0x2f000);assert(offwrites==1);


 m68k_write_memory_16(0xfffa04,0);
 m68k_write_memory_16(0xfffa1c,4);
 m68k_write_memory_8(0xfffa0e,0);
 start(0x3fdee,0x11010,0);run(0x2f000);
 // Feed the same actual MOD channel level state used by the meter routine.
 for(int j=0;j<4;j++){m68k_write_memory_8(0xff1800+0x14+j*44+0x1e,1);m68k_write_memory_8(0xff1800+0x14+j*44+0x1b,64-j*16);}
 start(m68k_read_memory_32(0x3a5e0),0,0xff1800);run(0x2f000);
 screenshot("music-src/demo05ef-meter.ppm");
 // No cover, meter tiles in square, first track highlighted.
 assert((vram[(0xa000+9*128+2*2)/2]&0xe000)==0);
 assert((vram[(0xa000+10*128+2*2)/2]&0xe000)==0x4000);
 // B toggles only the display, with ordinary key release/rising edge.
 m68k_write_memory_8(0xfffa0f,0);
 start(0x39cc0,0,0x10);run(0x2f000);assert(display==0x8124);
 assert(m68k_read_memory_8(0xfffa26)==1);
 start(0x39cc0,0,0x10);run(0x2f000);assert(m68k_read_memory_8(0xfffa26)==1);
 start(0x39cc0,0,0);run(0x2f000);
 start(0x39cc0,0,0x10);run(0x2f000);assert(display==0x8164);
 assert(m68k_read_memory_8(0xfffa26)==0);
 // Switch to track 2, another album with real per-album image.
 m68k_write_memory_16(0xfffa04,1);
 start(0x3fdee,0x11050,0);run(0x3a042);
 unsigned rec=m68k_read_memory_32(0x11050+52);
 unsigned art=m68k_read_memory_32(rec+80);assert(art);
 for(unsigned i=0;i<400;i++)assert(vram[0x9c40/2+i]==m68k_read_memory_16(art+i*2));
 for(unsigned i=0;i<16;i++)assert(cram[48+i]==m68k_read_memory_16(art+800+i*2));
 for(unsigned y=0;y<5;y++)for(unsigned x=0;x<5;x++)assert(vram[(0xa000+(y+3)*128+2*(x+34))/2]==0x64e2+y*5+x);
 screenshot("music-src/demo05ef-cover.ppm");
 // A cover must not be overwritten by the MOD meter hook.
 start(m68k_read_memory_32(0x3a5e0),0,0xff1800);run(0x2f000);
 for(unsigned y=0;y<5;y++)for(unsigned x=0;x<5;x++)assert(vram[(0xa000+(y+3)*128+2*(x+34))/2]==0x64e2+y*5+x);
 // Switch detail and back: palette 3 restored.
 m68k_write_memory_8(0xfffa0f,0);
 start(0x39cc0,0,0x80);run(0x2f000);assert(m68k_read_memory_8(0xfffa0e)==1);
 start(0x39cc0,0,0);run(0x2f000);
 start(0x39cc0,0,0x80);run(0x2f000);assert(m68k_read_memory_8(0xfffa0e)==0);
 for(unsigned i=0;i<16;i++)assert(cram[48+i]==m68k_read_memory_16(art+800+i*2));
 // Without cover, non-MOD engines show a playback indicator. Actual MOD levels remain independent.
 m68k_write_memory_16(0xfffa04,12);
 start(0x3fdee,0x11010+12*64,0);run(0x2f000);
 assert(m68k_read_memory_32(m68k_read_memory_32(0x11010+12*64+52)+80)==0);
 for(unsigned y=0;y<5;y++)for(unsigned x=0;x<5;x++)assert(vram[(0xa000+(y+3)*128+2*(x+34))/2]==m68k_read_memory_16(0x1ba40+50+2*(y*5+x)));
 screenshot("music-src/demo05ef-activity.ppm");
 unsigned before=m68k_read_memory_16(0xfffa28);
 start(0x3943c,0,3);
 m68k_write_memory_32(0xfffdf8,0x39ed0);m68k_write_memory_32(0xfffdfc,1);run(0x2f000);
 assert(m68k_read_memory_8(0xfffa27)==1);
 for(int i=0;i<12;i++){start(0x39cc0,0,0);run(0x2f000);}
 assert(m68k_read_memory_16(0xfffa28)==before);
 screenshot("music-src/demo05ef-paused.ppm");
 start(0x3943c,0,3);
 m68k_write_memory_32(0xfffdf8,0x39edc);m68k_write_memory_32(0xfffdfc,1);run(0x2f000);
 assert(!m68k_read_memory_8(0xfffa27));
 for(int i=0;i<8;i++){start(0x39cc0,0,0);run(0x2f000);}
 assert(m68k_read_memory_16(0xfffa28)==before+8);
 puts("PASS: grid, gray/white, black screen, cover tilemap/CRAM, meter guard, detail transitions, playback indicator, pause");
 return 0;
}

// YMF278B (OPL4) for libvgm on top of ymfm by Aaron Giles (BSD-3-Clause), instead of the GPL-2.0 core.
#include <stdlib.h>
#include <string.h>
#include <vector>
#include "stdtype.h"
#include "emu/EmuStructs.h"
#include "emu/SoundDevs.h"
#include "emu/EmuCores.h"
#include "emu/snddef.h"
#include "emu/EmuHelper.h"
#include "ymfm/ymfm_opl.h"
namespace {
struct Chip:public ymfm::ymfm_interface{
 DEV_DATA dev;std::vector<uint8_t> rom,ram;ymfm::ymf278b core;uint8_t reg=0;bool muteFM=false;
 Chip():core(*this){dev.chipInf=this;}
 // The board (MoonSound) has the ROM in the first 2 MiB and RAM after it.
 uint8_t ymfm_external_read(ymfm::access_class t,uint32_t a)override{if(t!=ymfm::ACCESS_PCM)return 0;if(a<0x200000)return a<rom.size()?rom[a]:0;a-=0x200000;return a<ram.size()?ram[a]:0;}
 void ymfm_external_write(ymfm::access_class t,uint32_t a,uint8_t d)override{if(t==ymfm::ACCESS_PCM&&a>=0x200000&&a-0x200000<ram.size())ram[a-0x200000]=d;}
};
// libvgm hands over the DEV_DATA of the device.
inline Chip*chip(void*p){return (Chip*)((DEV_DATA*)p)->chipInf;}
void upd(void*p,UINT32 n,DEV_SMPL**o){Chip*c=chip(p);ymfm::ymf278b::output_data x;for(UINT32 i=0;i<n;i++){c->core.generate(&x);o[0][i]=x.data[4]*41/100;o[1][i]=x.data[5]*41/100;/* loudness of the openMSX core */}}
void wr(void*p,UINT8 a,UINT8 d){Chip*c=chip(p);if(!(a&1))c->reg=d;else if(c->muteFM&&a<5&&((c->reg>=0xb0&&c->reg<0xb9)||(c->reg==0xbd&&a==1)))d&=c->reg==0xbd?0xc0:0xdf;c->core.write(a,d);}
UINT8 rd(void*p,UINT8 a){return chip(p)->core.read(a);}
void szrom(void*p,UINT32 n){chip(p)->rom.assign(n,0);}
void szram(void*p,UINT32 n){chip(p)->ram.assign(n,0);}
void put(std::vector<uint8_t>&v,UINT32 o,UINT32 n,const UINT8*d){if(o<v.size())memcpy(&v[o],d,n<v.size()-o?n:v.size()-o);}
void wrrom(void*p,UINT32 o,UINT32 n,const UINT8*d){put(chip(p)->rom,o,n,d);}
void wrram(void*p,UINT32 o,UINT32 n,const UINT8*d){put(chip(p)->ram,o,n,d);}
void mute(void*p,UINT32 m){chip(p)->muteFM=m>>31;} // bit 31: the FM half
void stop(void*p){delete chip(p);}
void reset(void*p){chip(p)->core.reset();}
UINT8 start(const DEV_GEN_CFG*c,DEV_INFO*i);
DEVDEF_RWFUNC fn[]={{RWF_REGISTER|RWF_WRITE,DEVRW_A8D8,0,(void*)wr},{RWF_REGISTER|RWF_READ,DEVRW_A8D8,0,(void*)rd},{RWF_MEMORY|RWF_WRITE,DEVRW_BLOCK,0x524F,(void*)wrrom},{RWF_MEMORY|RWF_WRITE,DEVRW_MEMSIZE,0x524F,(void*)szrom},{RWF_MEMORY|RWF_WRITE,DEVRW_BLOCK,0x5241,(void*)wrram},{RWF_MEMORY|RWF_WRITE,DEVRW_MEMSIZE,0x5241,(void*)szram},{RWF_CHN_MUTE|RWF_WRITE,DEVRW_ALL,0,(void*)mute},{0,0,0,NULL}};
DEV_DEF def={"YMF278B","ymfm",0x594D464D,start,stop,reset,upd,NULL,mute,NULL,NULL,NULL,NULL,fn};
UINT8 start(const DEV_GEN_CFG*c,DEV_INFO*i){Chip*x=new Chip;INIT_DEVINF(i,&x->dev,c->clock/768,&def);return 0;}
const char*name(const DEV_GEN_CFG*){return "YMF278B";}
UINT16 chans(const DEV_GEN_CFG*){return 24;}
const char**names(const DEV_GEN_CFG*){return NULL;}
const DEVLINK_IDS*links(const DEV_GEN_CFG*){return NULL;}
}
extern "C" const DEV_DECL sndDev_YMF278B={DEVID_YMF278B,name,chans,names,links,{&def,NULL}};

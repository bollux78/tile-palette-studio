// Renders a VGM with libvgm for MDMusic: 32-bit stereo in, 16-bit mono out.
#include <stdlib.h>
#include <string.h>
#include "player/playera.hpp"
#include "player/vgmplayer.hpp"
#include "utils/MemoryLoader.h"
#include "emu/SoundDevs.h"
#include "emu/EmuCores.h"
#define API(n) extern "C" __attribute__((export_name(#n)))
static PlayerA *pl=nullptr;static DATA_LOADER *ld=nullptr;static unsigned char *buf=nullptr;static short out[4096*2];
// Sample ROM of the YMF278B, given by the user. rec_need: the last song asked for it.
static std::vector<unsigned char> rom;static int need=0;
API(rec_rom) unsigned char *rec_rom(unsigned n){rom.assign(n,0);return rom.data();}
API(rec_need) int rec_need(){return need;}
static DATA_LOADER *ask(void*,PlayerBase*,const char*){need=1;if(rom.empty())return nullptr;DATA_LOADER*l=MemoryLoader_Init(rom.data(),rom.size());if(l)DataLoader_Load(l);return l;}
API(rec_alloc) unsigned char *rec_alloc(unsigned n){free(buf);buf=(unsigned char*)malloc(n);return buf;}
API(rec_out) short *rec_out(){return out;}
// mode 1: only what the translators of the page do not play. mode 2: every sample chip.
API(rec_open) int rec_open(unsigned n,unsigned rate,int mode){
 if(pl){pl->Stop();pl->UnloadFile();delete pl;pl=nullptr;}
 if(ld){DataLoader_Deinit(ld);ld=nullptr;}
 need=0;pl=new PlayerA;pl->RegisterPlayerEngine(new VGMPlayer);pl->SetFileReqCallback(ask,nullptr);
 if(pl->SetOutputSettings(rate,2,16,4096))return 1;
 PlayerA::Config c=pl->GetConfiguration();c.masterVol=0x10000;c.loopCount=1;c.fadeSmpls=0;c.endSilenceSmpls=0;c.pbSpeed=1.0;pl->SetConfiguration(c);
 ld=MemoryLoader_Init(buf,n);if(!ld)return 2;DataLoader_SetPreloadBytes(ld,0x100);
 if(DataLoader_Load(ld))return 3;
 if(pl->LoadFile(ld))return 4;
 pl->SetLoopCount(1);
 if(pl->Start())return 5;
 if(mode){
  std::vector<PLR_DEV_INFO> d;pl->GetPlayer()->GetSongDeviceInfo(d);
  for(auto&x:d){
   PLR_MUTE_OPTS m;m.disable=0;m.chnMute[0]=m.chnMute[1]=0;
   switch(x.type){
   case DEVID_SN76496:case DEVID_YM2413:case DEVID_YM2612:case DEVID_YM2151:case DEVID_YM2203:case DEVID_YM3812:case DEVID_YM3526:case DEVID_YMF262:case DEVID_AY8910:case DEVID_NES_APU:case DEVID_GB_DMG:case DEVID_C6280:case DEVID_K051649:case DEVID_SAA1099:case DEVID_WSWAN:case DEVID_VBOY_VSU:case DEVID_K005289:case DEVID_MSM5232:case DEVID_MIKEY:case DEVID_POKEY:m.disable=0xff;m.chnMute[0]=m.chnMute[1]=~0u;break;
   case DEVID_SEGAPCM:case DEVID_MSM6295:case DEVID_MSM6258:if(mode==2)continue;m.disable=0xff;m.chnMute[0]=~0u;break;
   case DEVID_YM2608:m.chnMute[0]=mode==2?0x3f:0x3f|0x3f<<6;m.chnMute[1]=~0u;break;
   case DEVID_YM2610:m.chnMute[0]=0x3f;m.chnMute[1]=~0u;break;
   case DEVID_YMF278B:m.chnMute[0]=1u<<31;break;
   case DEVID_Y8950:m.chnMute[0]=0x3fff;break;
   default:continue;
   }
   pl->GetPlayer()->SetDeviceMuting(x.id,m);
  }
 }
 return 0;
}
// Bit mask of chips without an emulator; 0 when everything can be heard.
API(rec_missing) int rec_missing(){std::vector<PLR_DEV_INFO> d;pl->GetPlayer()->GetSongDeviceInfo(d);int m=0,i=0;for(auto&x:d){if(x.devDecl==nullptr||x.core==0)m|=1<<(i&31);i++;}return m;}
API(rec_render) int rec_render(unsigned frames){
 if(frames>4096)frames=4096;
 if(pl->GetState()&PLAYSTATE_END)return 0;
 unsigned got=pl->Render(frames*4,out)/4;return (int)got;
}

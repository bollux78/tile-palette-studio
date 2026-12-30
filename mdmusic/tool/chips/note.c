/* The sound of one note in the YM2612 or in the YM2413, to choose the instruments of a conversion by what is heard (sound-match.js).
 * MDMusic, GPL-3.0-or-later. The chips are Nuked-OPN2 and Nuked-OPLL, of Nuke.YKT (LGPL-2.1-or-later and GPL-2.0-or-later). */
#include <stdlib.h>
#include "ym3438.h"
#include "opll.h"
static ym3438_t A;static opll_t B;static float out[48000];static unsigned char in[4096];
unsigned char *input(void){return in;}
float *output(void){return out;}
/* in: n writes of port, register, value; port 254 = wait value*10 ms (register: high byte). Mean of every 2 samples of the chip.
 * Returns how many numbers there are in out, at rate/2. */
int play(int opll,int n){
 int N=opll?18:24,i,k,w=0,ph=0,wait=0,count=0;double left=0,rate=opll?3579545/72.:7670454/144.,sum=0;int half=0;unsigned char *p=in;
 if(opll)OPLL_Reset(&B,opll_type_ym2413);else{OPN2_Reset(&A);OPN2_SetChipType(ym3438_mode_ym2612);}
 for(;;){
  double s=0;
  while(w<n&&left<=0&&p[0]==254&&!ph&&!wait){left+=(p[1]*256+p[2])*.01*rate;p+=3;w++;}
  if(w>=n&&left<=0)break;
  for(k=0;k<N;k++){
   if(wait)wait--;
   else if(left<=0&&w<n&&p[0]!=254){
    if(!ph){if(opll)OPLL_Write(&B,0,p[1]);else OPN2_Write(&A,p[0]*2,p[1]);ph=1;wait=opll?4:6;}
    else{if(opll)OPLL_Write(&B,1,p[2]);else OPN2_Write(&A,p[0]*2+1,p[2]);ph=0;p+=3;w++;wait=opll?22:30;}
   }
   if(opll){int32_t b[2];OPLL_Clock(&B,b);s+=b[0]+b[1];}else{Bit16s b[2];OPN2_Clock(&A,b);s+=(b[0]+b[1])*.5;}
  }
  if(left>0)left-=1;
  sum+=s*(opll?16:11);if(half^=1)continue;
  if(count<48000)out[count++]=(float)(sum*.5);sum=0;
 }
 return count;
}

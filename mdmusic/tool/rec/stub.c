#include "stdtype.h"
#include "utils/StrUtils.h"
UINT8 CPConv_Init(CPCONV** r,const char*a,const char*b){*r=0;return 1;}
void CPConv_Deinit(CPCONV*c){}
UINT8 CPConv_StrConvert(CPCONV*c,size_t*n,char**o,size_t i,const char*s){return 1;}

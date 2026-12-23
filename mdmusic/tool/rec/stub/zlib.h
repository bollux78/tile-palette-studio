#pragma once
/* The page inflates files itself. */
typedef struct {const unsigned char*next_in;unsigned char*next_out;unsigned avail_in,avail_out;unsigned long total_out,total_in;void*zalloc,*zfree,*opaque;} z_stream;
#define Z_OK 0
#define Z_STREAM_END 1
#define Z_SYNC_FLUSH 2
#define Z_NULL 0
static inline int inflateInit2(z_stream*s,int w){(void)s;(void)w;return -1;}
static inline int inflate(z_stream*s,int f){(void)s;(void)f;return -1;}
static inline int inflateEnd(z_stream*s){(void)s;return 0;}
typedef unsigned char Bytef;
#define z_const const

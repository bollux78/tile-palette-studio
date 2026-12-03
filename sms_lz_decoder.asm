; Original streaming LZ decoder, Studio token format. IX=input; DE=ring head.
; Output goes directly to the currently selected VDP address. C000-CFFF is
; the 4096-byte history ring. No full-image RAM or VRAM workspace is needed.
 org 0
lz_decode:
 ld a,(ix+0)
 inc ix
 or a
 ret z
 bit 7,a
 jr nz,lz_match
 ld b,a
lz_literal:
 ld a,(ix+0)
 inc ix
 out (0xbe),a
 ld (de),a
 inc de
 ld a,d
 and 0x0f
 or 0xc0
 ld d,a
 djnz lz_literal
 jr lz_decode
lz_match:
 and 0x7f
 add a,3
 ld b,a
 ld l,(ix+0)
 ld h,(ix+1)
 inc ix
 inc ix
 push de
 ex de,hl
 or a
 sbc hl,de
 pop de
 ld a,h
 and 0x0f
 or 0xc0
 ld h,a
lz_copy:
 ld a,(hl)
 out (0xbe),a
 ld (de),a
 inc de
 ld a,d
 and 0x0f
 or 0xc0
 ld d,a
 inc hl
 ld a,h
 and 0x0f
 or 0xc0
 ld h,a
 djnz lz_copy
 jr lz_decode

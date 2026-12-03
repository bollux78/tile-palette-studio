/* A0=compressed input, A1=output, D0=uncompressed byte count (long).
 * Clobbers D0-D3/A0-A2; matches may overlap; byte reads allow odd streams. */
 .text
 .global decode
 decode:
 moveq #0,%d1
 move.b (%a0)+,%d1
 bmi match
 addq.w #1,%d1
 sub.l %d1,%d0
 subq.w #1,%d1
 literal_loop:
 move.b (%a0)+,(%a1)+
 dbra %d1,literal_loop
 bra check
 match:
 andi.w #127,%d1
 addq.w #3,%d1
 sub.l %d1,%d0
 moveq #0,%d2
 move.b (%a0)+,%d2
 lsl.w #8,%d2
 move.b (%a0)+,%d2
 movea.l %a1,%a2
 suba.l %d2,%a2
 subq.w #1,%d1
 match_loop:
 move.b (%a2)+,(%a1)+
 dbra %d1,match_loop
 check:
 tst.l %d0
 bne decode
 rts

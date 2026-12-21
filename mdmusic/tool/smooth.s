; Reference source for the 218-byte 68000 hook block in smooth.js.
; Installed at $3fd90; no change to the original audio code.
        org $3fd90
cold:
        clr.w $fffa04.l
        clr.w $fffa1c.l
        clr.b $fffa0e.l
        rts
screen:
        tst.w $fffa1c.l
        bne.w screen_return
        jsr $39188.l
        move.l #$40000010,$c00004.l
        move.w #0,$c00000.l
        move.w #0,$c00000.l
screen_return:
        rts
plane:
        tst.b $fffa0e.l
        beq.w list_plane
        move.w #$8230,$c00004.l
        rts
list_plane:
        move.w #$8228,$c00004.l
        rts
selection:
        move.w 12(a5),d0
        cmp.w $fffa1c.l,d0
        beq.w same
        move.w d0,$fffa1c.l
        clr.b $fffa0e.l
        jsr plane.l
        ; New format: show existing playlist and clear only the hidden detail.
        move.l #$40000003,$c00004.l
        move.w #$7ff,d0
clear:
        move.w #0,$c00000.l
        dbra d0,clear
        cmpi.w #1,12(a5)
        beq.w same
        jsr generic.l
same:
        jsr $39b3c.l
        move.b #1,$fffa12.l
        cmpi.w #1,12(a5)
        bne.w selection_return
        ; Skip generic detail drawing for MIDI, no extra stack arguments.
        addq.l #4,sp
        jsr $33144.l
        jmp $3a042.l
selection_return:
        rts
generic:
        movem.l d2-d6,-(sp)
        jmp $392ca.l

"""Standalone SMS Mode 4 test ROM, no runtime assembler required.

The legacy path is 32 KiB; optional lossless LZ selects 8/16/32 KiB images.

Z80 boot disables IRQs; uploads native patterns, CRAM and a 32x28 name table;
terminates the sprite list; enables the display. Only standard 256x192 mode.
"""
from sms_quantizer import hardware_data


def _build_raw_rom(result):
    if result.source_size != (256,192):
        raise ValueError('A ROM de teste Master System requer 256 × 192 pixels.')
    tiles,tilemap,cram,opt=hardware_data(result)
    rom=bytearray([0xff])*32768
    code=bytearray([0xf3,0x31,0xf0,0xdf])  # DI; LD SP,$DFF0
    def emit(*values):code.extend(values)
    def out(value,port):emit(0x3e,value,0xd3,port)
    def reg(index,value):out(value,0xbf);out(0x80|index,0xbf)
    # Screen off, Mode 4, name table $3800, sprite table $3F00.
    for i,v in enumerate([0x04,0x00,0x0e,0xff,0xff,0x7e,0x00,(0x0f if result.settings.rom_border is not None else 0x00),0x00,0x00,0xff]):reg(i,v)
    cursor=0x400
    def upload(data,address,cram_write=False):
        nonlocal cursor
        rom[cursor:cursor+len(data)]=data
        out(address&255,0xbf);out(((address>>8)&0x3f)|(0xc0 if cram_write else 0x40),0xbf)
        emit(0x21,cursor&255,cursor>>8,0x01,len(data)&255,len(data)>>8) # HL source; BC count
        emit(0x7e,0xd3,0xbe,0x23,0x0b,0x78,0xb1,0x20,0xf7) # copy until BC=0
        cursor+=len(data)
    upload(tiles,result.settings.base_tile*32)
    upload(cram,0,True)
    # Invisible extra rows use the first valid tile, preserving nonzero base.
    tilemap+=bytes([result.settings.base_tile&255,result.settings.base_tile>>8])*128
    upload(tilemap,0x3800)
    upload(bytes([0xd0]),0x3f00)
    reg(1,0x40)
    emit(0x18,0xfe)  # idle; IRQs remain disabled
    if len(code)>=0x66:  # reset boot jumps over NMI vector
        rom[:3]=bytes([0xc3,0x00,0x01])
        rom[0x100:0x100+len(code)]=code
    else:rom[:len(code)]=code
    rom[0x66:0x68]=bytes([0xed,0x45]) # RETN for Pause/NMI
    rom[0x7ff0:0x7ff8]=b'TMR SEGA'
    rom[0x7ff8:0x8000]=bytes([0,0,0,0,0,0,0,0x4c])
    checksum=sum(rom[:0x7ff0])&0xffff
    rom[0x7ffa:0x7ffc]=checksum.to_bytes(2,'little')
    return bytes(rom),{'unique_tiles':opt['unique_count'],'mode':'256x192'}


def build_test_rom(result,compression='off'):
    """Choose the smallest complete legal ROM; the old path remains available."""
    if compression not in ('off','auto'):
        raise ValueError('Compressão da ROM inválida.')
    raw,info=_build_raw_rom(result)
    if compression=='off':return raw,info
    from sms_compression import compress
    import base64
    from pathlib import Path
    tiles,tilemap,cram,_=hardware_data(result)
    tilemap+=bytes([result.settings.base_tile&255,result.settings.base_tile>>8])*128
    blobs=[tiles,cram,tilemap,bytes([0xd0])]
    compact,compact_info=_compact_raw(raw,info,0x400+sum(map(len,blobs)))
    encoded=[compress(data) for data in blobs]
    decoder=base64.b64decode(Path(__file__).with_name('sms_lz_decoder.b64').read_text())
    # Keep boot, NMI and optional tooling entry points independent of payload.
    code=bytearray([0xf3,0x31,0xf0,0xdf])
    def emit(*values):code.extend(values)
    def out(value,port):emit(0x3e,value,0xd3,port)
    def reg(index,value):out(value,0xbf);out(0x80|index,0xbf)
    for value in (0x9f,0xbf,0xdf,0xff):out(value,0x7f)
    for i,v in enumerate([0x04,0x00,0x0e,0xff,0xff,0x7e,0x00,(15 if result.settings.rom_border is not None else 0),0,0,0xff]):reg(i,v)
    cursor=0x400;payload=bytearray()
    for blob,address,is_cram in zip(encoded,(result.settings.base_tile*32,0,0x3800,0x3f00),(False,True,False,False)):
        out(address&255,0xbf);out(((address>>8)&63)|(0xc0 if is_cram else 0x40),0xbf)
        source=cursor+len(payload)
        emit(0xdd,0x21,source&255,source>>8) # LD IX, source
        emit(0x11,0x00,0xc0) # reset history: LD DE,$C000
        emit(0xcd,0x00,0x03) # CALL decoder at $0300
        payload.extend(blob)
    reg(1,0x40)
    idle=0x100+len(code);emit(0x18,0xfe)
    end=cursor+len(payload)
    size=next((n for n in (8192,16384,32768) if end<=n-16),32768)
    if end>size-16 or len(code)>0x200 or len(decoder)>0x100:
        return compact,compact_info
    rom=bytearray([255])*size
    rom[:3]=bytes([0xc3,0,1]);rom[0x66:0x68]=bytes([0xed,0x45])
    rom[0x80:0x82]=idle.to_bytes(2,'little')
    rom[0x100:0x100+len(code)]=code;rom[0x300:0x300+len(decoder)]=decoder
    rom[cursor:end]=payload
    header=size-16;rom[header:header+8]=b'TMR SEGA'
    rom[header+8:header+16]=bytes([0,0,0,0,0,0,0,{8192:0x4a,16384:0x4b,32768:0x4c}[size]])
    checksum=sum(rom[:header])&65535;rom[header+10:header+12]=checksum.to_bytes(2,'little')
    if len(rom)>=len(compact):
        return compact,compact_info
    return bytes(rom),{**info,'compression':'optimal-lz','raw_rom_bytes':len(raw),'rom_bytes':len(rom),
                       'saved_bytes':len(raw)-len(rom),'payload_raw_bytes':sum(map(len,blobs)),
                       'payload_encoded_bytes':len(payload)}


def _compact_raw(raw,info,used_end):
    """Trim only unused padding; preserve the original boot code and pointers."""
    size=next(n for n in (8192,16384,32768) if used_end<=n-16)
    details={**info,'compression':'compact-raw' if size<len(raw) else 'off',
             'raw_rom_bytes':len(raw),'rom_bytes':size,'saved_bytes':len(raw)-size,
             'payload_raw_bytes':used_end-0x400,'payload_encoded_bytes':used_end-0x400}
    if size==len(raw):return raw,details
    rom=bytearray(raw[:size])
    # Tooling-only main-loop pointer; does not change original executable code.
    idle=raw.find(bytes([0x18,0xfe]),0x100,0x400)
    if idle<0:raise ValueError('Carregador SMS sem ponto de espera válido.')
    rom[0x80:0x82]=idle.to_bytes(2,'little')
    header=size-16
    rom[header:header+8]=b'TMR SEGA'
    rom[header+8:header+16]=bytes([0,0,0,0,0,0,0,{8192:0x4a,16384:0x4b}[size]])
    rom[header+10:header+12]=(sum(rom[:header])&65535).to_bytes(2,'little')
    return bytes(rom),details

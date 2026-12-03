"""Lossless optimal-parse LZ for the 68000 ROM viewers (no runtime compiler).

Token 0..127: 1..128 literal bytes; token128..255: 3..130 copied bytes,
followed by a big-endian distance1..65535. Output length is supplied by caller.
The encoder considers every match in the window and minimizes stream byte cost.
"""
from bisect import bisect_left
from collections import defaultdict
import struct


def compress(data):
    data=bytes(data);n=len(data)
    positions=defaultdict(list)
    for i in range(n-2):positions[data[i:i+3]].append(i)
    costs=[0]*(n+1);choices=[None]*n
    for i in range(n-1,-1,-1):
        best=10**9;choice=None
        for length in range(1,min(128,n-i)+1):
            cost=1+length+costs[i+length]
            if cost<best:best=cost;choice=(length,0)
        maximum=0;distance=0
        if i+3<=n:
            bucket=positions[data[i:i+3]];end=bisect_left(bucket,i);start=bisect_left(bucket,max(0,i-65535),0,end)
            cap=min(130,n-i)
            for position in range(end-1,start-1,-1):
                j=bucket[position]
                if maximum and data[j:j+maximum+1]!=data[i:i+maximum+1]:continue
                lo=max(3,maximum);hi=cap
                while lo<hi:
                    mid=(lo+hi+1)//2
                    if data[j:j+mid]==data[i:i+mid]:lo=mid
                    else:hi=mid-1
                if lo>maximum:maximum=lo;distance=i-j
                if maximum==cap:break
        for length in range(3,maximum+1):
            cost=3+costs[i+length]
            if cost<best:best=cost;choice=(length,distance)
        costs[i]=best;choices[i]=choice
    out=bytearray();i=0
    while i<n:
        length,distance=choices[i]
        if distance:out.append(128+length-3);out.extend(struct.pack('>H',distance))
        else:out.append(length-1);out.extend(data[i:i+length])
        i+=length
    return bytes(out)


def decompress(data,length):
    out=bytearray();p=0
    while len(out)<length:
        token=data[p];p+=1
        if token<128:
            count=token+1;out.extend(data[p:p+count]);p+=count
        else:
            count=token-128+3;distance=int.from_bytes(data[p:p+2],'big');p+=2
            if not 0<distance<=len(out):raise ValueError('Invalid LZ distance')
            for _ in range(count):out.append(out[-distance])
    if len(out)!=length:raise ValueError('Invalid LZ length')
    return bytes(out)


def rom_size(end):
    return max(8192,1<<(end-1).bit_length())


def checksum(rom):
    struct.pack_into('>I',rom,0x1a4,len(rom)-1)
    value=sum(struct.unpack_from('>'+str((len(rom)-0x200)//2)+'H',rom,0x200))&65535
    struct.pack_into('>H',rom,0x18e,value)


def decoder_bytes():
    import base64
    from pathlib import Path
    return base64.b64decode(Path(__file__).with_name('md_lz.b64').read_text())


def compact_static(rom,data_start,end,patches,offsets,graphics_length,count,width,height):
    """Keep viewer bytecode, optionally unpack all graphics into work RAM."""
    raw=bytearray(rom[:rom_size(end)])
    payload=bytes(rom[data_start:end]);encoded=compress(payload)
    decoder=decoder_bytes();boot=data_start;routine=boot+34;stream=routine+len(decoder)
    if stream%2:stream+=1
    candidate=bytearray(rom_size(stream+len(encoded)))
    candidate[:data_start]=rom[:data_start]
    # Bootstrap runs before original reset. Its decoder uses only $FF1000..
    # $FFB000; the original viewer and interrupt handler retain their stack.
    code=bytes.fromhex('46fc270041f9')+struct.pack('>I',stream)
    code+=bytes.fromhex('43f9')+struct.pack('>I',0xff1000)
    code+=bytes.fromhex('203c')+struct.pack('>I',len(payload))
    code+=bytes.fromhex('4eb9')+struct.pack('>I',routine)
    code+=bytes.fromhex('4ef9')+struct.pack('>I',0x200)
    assert len(code)==34 and 0xff1000+len(payload)<0xfff000
    candidate[boot:boot+34]=code;candidate[routine:routine+len(decoder)]=decoder
    candidate[stream:stream+len(encoded)]=encoded
    struct.pack_into('>I',candidate,4,boot)
    for patch,source in zip(patches,offsets):struct.pack_into('>I',candidate,0x200+patch,0xff1000+source-data_start)
    use=len(candidate)<len(raw)
    selected=candidate if use else raw;checksum(selected)
    return bytes(selected),dict(tiles=graphics_length//32,image_tiles=count,width=width,height=height,
        size=len(selected),rom_bytes=len(selected),compression='optimal-lz' if use else 'compact-raw',
        original_rom_bytes=len(rom),uncompressed_rom_bytes=len(raw),payload_bytes=len(payload),
        stored_payload_bytes=len(encoded) if use else len(payload),saved_bytes=len(rom)-len(selected))


def compact_scroll(loader,packed,attrs,cram,commands,tx,ty,screen_width,original_size):
    """Decode only at reset. The scrolling inner loop is byte-for-byte original.

    If a complete decompressed payload cannot safely fit in work RAM, retain
    ROM-resident raw graphics; never insert per-frame decompression.
    """
    def header(rom,pointers):
        struct.pack_into('>HHHHLLLL',rom,0x1d0,tx,ty,screen_width//8,28,*pointers)
    base=(len(loader)+1)&~1
    blobs=(packed,attrs,cram,commands);payload=b''.join(blobs)
    raw=bytearray(rom_size(base+len(payload)));raw[:len(loader)]=loader
    raw[base:base+len(payload)]=payload
    offsets=[0,len(packed),len(packed)+len(attrs),len(packed)+len(attrs)+len(cram)]
    header(raw,[base+x for x in offsets]);best=raw;used='compact-raw';stored=len(payload)
    decoded_bytes=0
    for whole in (False,True):
        target=payload if whole else packed
        if len(target)>0xe000:continue
        encoded=compress(target);decoder=decoder_bytes();boot=base;routine=boot+34;stream=(routine+len(decoder)+1)&~1
        tail=b'' if whole else b''.join(blobs[1:]);tailptr=(stream+len(encoded)+1)&~1
        candidate=bytearray(rom_size(tailptr+len(tail)))
        if len(candidate)>=len(best):continue
        candidate[:len(loader)]=loader
        code=bytes.fromhex('46fc270041f9')+struct.pack('>I',stream)
        code+=bytes.fromhex('43f9')+struct.pack('>I',0xff1000)
        code+=bytes.fromhex('203c')+struct.pack('>I',len(target))
        code+=bytes.fromhex('4eb9')+struct.pack('>I',routine)
        code+=bytes.fromhex('4ef9')+struct.pack('>I',0x200)
        candidate[boot:boot+34]=code;candidate[routine:routine+len(decoder)]=decoder
        candidate[stream:stream+len(encoded)]=encoded;candidate[tailptr:tailptr+len(tail)]=tail
        pointers=[0xff1000+x for x in offsets] if whole else [0xff1000,tailptr,tailptr+len(attrs),tailptr+len(attrs)+len(cram)]
        header(candidate,pointers);struct.pack_into('>I',candidate,4,boot)
        best=candidate;used='boot-lz';stored=len(encoded)+len(tail);decoded_bytes=len(target)
    checksum(best)
    return bytes(best),dict(compression=used,rom_bytes=len(best),original_rom_bytes=original_size,
        uncompressed_rom_bytes=len(raw),payload_bytes=len(payload),stored_payload_bytes=stored,
        saved_bytes=original_size-len(best),decoded_at_boot_bytes=decoded_bytes,
        runtime_decompression=False)

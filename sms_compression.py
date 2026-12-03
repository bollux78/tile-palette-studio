"""Optimal-parsed, bounded-window LZ for the Studio's Z80 ROM loaders.

Tokens: 0=end, 1..127=literal byte count, 128..255=match length minus 3
plus 128, followed by a little-endian distance (1..4096). Match copying
allows overlap. Encoder searches the complete 4096-byte window, then uses
dynamic programming for minimum encoded size within this token grammar.
"""
from collections import defaultdict,deque
import struct


def compress(data):
    data=bytes(data);n=len(data);matches=[(0,0)]*n;chains=defaultdict(deque)
    for i in range(n-2):
        key=data[i:i+3];chain=chains[key]
        while chain and chain[0]<i-4096:chain.popleft()
        best=0;distance=0;limit=min(130,n-i)
        for pos in reversed(chain):
            length=3
            while length<limit and data[pos+length]==data[i+length]:length+=1
            if length>best:best=length;distance=i-pos
            if best==limit:break
        matches[i]=(best,distance);chain.append(i)
    costs=[0]*(n+1);steps=[None]*n
    for i in range(n-1,-1,-1):
        best=1<<60;choice=None
        for length in range(1,min(127,n-i)+1):
            cost=1+length+costs[i+length]
            if cost<best:best=cost;choice=(length,0)
        maximum,distance=matches[i]
        for length in range(3,maximum+1):
            cost=3+costs[i+length]
            if cost<best:best=cost;choice=(length,distance)
        costs[i]=best;steps[i]=choice
    result=bytearray();i=0
    while i<n:
        length,distance=steps[i]
        if distance:result.append(128+length-3);result.extend(struct.pack('<H',distance))
        else:result.append(length);result.extend(data[i:i+length])
        i+=length
    result.append(0)
    return bytes(result)


def decompress(data):
    result=bytearray();i=0
    while True:
        if i>=len(data):raise ValueError('Truncated SMS LZ stream')
        token=data[i];i+=1
        if not token:
            if i!=len(data):raise ValueError('Trailing SMS LZ data')
            return bytes(result)
        if token<128:
            if i+token>len(data):raise ValueError('Truncated SMS LZ literal')
            result.extend(data[i:i+token]);i+=token
        else:
            if i+2>len(data):raise ValueError('Truncated SMS LZ match')
            distance=int.from_bytes(data[i:i+2],'little');i+=2
            if not 1<=distance<=min(4096,len(result)):raise ValueError('Invalid SMS LZ distance')
            for _ in range(token-128+3):result.append(result[-distance])

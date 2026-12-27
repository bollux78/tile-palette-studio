# MIDI files with damaged or unusual headers. python3 mdmusic/tool/test-midi.py http://127.0.0.1:8311/mdmusic/
import sys,struct
from playwright.sync_api import sync_playwright
import songs
g=songs.midi();n=len(g);h,t=g[:14],g[14:];last=g.rindex(b'MTrk')
riff=lambda b,extra=b'':b'RIFF'+struct.pack('<I',len(b)+12+len(b)%2+len(extra))+b'RMIDdata'+struct.pack('<I',len(b))+b+b'\0'*(len(b)%2)+extra
C={'good.mid':g,'riff.mid':riff(g),'list.rmi':riff(g,b'LIST\4\0\0\0INFO'),'junk.mid':b'\0'*128+g,'tail.mid':g+b'\0'*7,'count.mid':h[:10]+b'\0\x09'+h[12:]+t,'format.mid':h[:8]+b'\0\0'+h[10:]+t,'chunk.mid':h+b'XFIH\0\0\0\4abcd'+t,'cut.mid':g[:-40]}
with sync_playwright() as pw:
 pg=pw.chromium.launch(channel='chrome',args=['--no-sandbox']).new_page();pg.goto(sys.argv[1]);pg.locator('#files').set_input_files([dict(name=k,buffer=b,mimeType='audio/midi') for k,b in C.items()]);pg.wait_for_function('!busy')
 r=dict(pg.evaluate('tracks.map(t=>[t.name,[...t.bytes]])'));assert not pg.locator('#msg').inner_text(),pg.locator('#msg').inner_text()
 for k in C:assert (bytes(r[k])==g) if k!='cut.mid' else len(r[k])>n-60,k
 print('PASS',len(C),'files')

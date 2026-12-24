from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,struct,gzip,sys,math,io,wave,hashlib
base=sys.argv[1]
smf=bytes.fromhex('4d546864000000060000000100604d54726b0000000c00993c6360893c0000ff2f00')
s=bytes(128+int(67*math.sin(x/4)) for x in range(7350))
cmd=bytes.fromhex('676600')+struct.pack('<I',len(s))+s+bytes.fromhex('522b8053b6c0e000000000')+bytes([131])*7350+bytes.fromhex('522b0066')
v=bytearray(64);v[:4]=b'Vgm '
for j,x in [(4,60+len(cmd)),(8,0x160),(24,22050),(44,7670454),(52,12)]:struct.pack_into('<I',v,j,x)
a=io.BytesIO()
with wave.open(a,'wb') as w:
 w.setparams((1,1,14700,0,'NONE',''));w.writeframes(s)
a16=io.BytesIO()
with wave.open(a16,'wb') as w:
 w.setparams((1,2,44100,0,'NONE',''));w.writeframes(b''.join(struct.pack('<h',int(20000*math.sin(i*2*math.pi*440/44100))) for i in range(22050)))
def file(n,b):return dict(name=n,buffer=b,mimeType='application/octet-stream')
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',args=['--no-sandbox'])
 page=browser.new_page();errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('response',lambda r:print('HTTP',r.status,r.url) if r.status>=400 else None)
 page.on('request',lambda r:errors.append(r.method) if r.method!='GET' else None)
 page.goto(base)
 assert page.locator('h1 img').evaluate("async el=>{await el.decode();return el.naturalWidth}")==1920
 assert page.locator('h1 img').get_attribute('alt')=='MDMusic Studio'
 assert page.locator('#chips li').count()>10
 xg2=bytes(page.evaluate("async v => Array.from(await convertVGM(new Uint8Array(v)))",list(v+cmd)))
 xgc=gzip.decompress(__import__('base64').b64decode((Path(__file__).parent/'tone.b64').read_text()))
 rf=bytearray(128);rf[:4]=b'Vgm '
 for off,x in [(8,0x151),(52,76),(108,12500000)]:struct.pack_into('<I',rf,off,x)
 rf+=bytes.fromhex('6766c1')+struct.pack('<IH',259,0)+bytes(range(128))*2+b'\xff'
 rf+=bytes.fromhex('b107c0b100ffb101ffb10304b108fe6144acb108ff66')
 struct.pack_into('<I',rf,4,len(rf)-4)
 extra=[file('test.'+ext,base64.b64decode((Path(__file__).parent/('test-'+ext+'.b64')).read_text())) for ext in ['mp3','ogg']]
 extra.append(file('cd.vgz',gzip.compress(rf)))
 page.evaluate("document.getElementById('codec').closest('details').open=true")
 page.select_option('#codec','pcm')
 page.locator('#files').set_input_files([file('track - a very long name to exercise horizontal title scrolling.mid',smf),file('beat.vgz',gzip.compress(v+cmd)),file('audio.wav',a.getvalue()),file('resampled.wav',a16.getvalue()),file('beat.vgm',bytes(v+cmd)),file('beat.xg2',xg2),file('tone.xgc',xgc)]+extra)
 page.wait_for_function('!busy')
 print('RESULT',page.locator('#msg').inner_text(),page.locator('#list').inner_text()[:140],errors)
 assert page.locator('.song').count()==10
 assert page.locator('.song .duration').count()==10
 assert page.evaluate('tracks.every(t=>trackDuration(t).ms!==null)')
 assert page.evaluate('trackDuration(tracks[2]).ms')==500
 assert page.evaluate('trackDuration(tracks[3]).ms')==500
 assert [label.split()[0] for label in page.locator('.song small').all_text_contents()]==['MID','VGZ','WAV','WAV','VGM','XG2','XGC','MP3','OGG','VGZ']
 for engine,size in [('4','4'),('4','8'),('6','8'),('6','15')]:
  page.select_option('#engine',engine);page.select_option('#limit',size)
  page.evaluate("""() => {
   window.progressSeen=[];
   new MutationObserver(()=>{if(document.getElementById('go').getAttribute('aria-busy')==='true')
    window.progressSeen.push(parseInt(document.getElementById('goFill').style.width)||0);
   }).observe(document.getElementById('goFill'),{attributes:true});
  }""")
  with page.expect_download(timeout=20000) as result:
   page.click('#go');page.wait_for_function('!busy');print('RESULT',engine,size,page.locator('#msg').inner_text(),errors)
  progress=page.evaluate('window.progressSeen')
  assert any(0<p<100 for p in progress) and progress==sorted(progress),progress
  assert page.locator('#goFill').evaluate('(el)=>el.style.width')=='100%'
  assert page.locator('#go').get_attribute('aria-busy')=='false'
  r=result.value.path().read_bytes()
  assert len(r)==int.from_bytes(r[420:424],'big')+1 and len(r)<=int(size)*1048576
  assert r[256:264]==(b'SEGA MEG' if size=='4' else b'SEGA SSF')
  assert sum(x[0] for x in struct.iter_unpack('>H',r[512:]))%65536==int.from_bytes(r[398:400],'big')
  # A VGM of samples alone (beat.vgz, beat.vgm) is recorded.
  assert [r[0x1101d+i*64] for i in range(10)]==[1,5,5,5,5,3,2,5,5,2]
  for i in range(10):
   p=0x11010+i*64
   assert struct.unpack_from('>I',r,p+56)[0]!=0xffffffff
   assert b':' in r[p+16:p+52]
  assert struct.unpack_from('>I',r,0x11010+2*64+56)[0]==500
  assert [r[0x11020+i*64:0x11020+i*64+36].split()[1] for i in range(10)]==[b'MID',b'VGZ',b'WAV',b'WAV',b'VGM',b'XG2',b'XGC',b'MP3',b'OGG',b'VGZ']
  for k in (7,8):
   off,n=struct.unpack_from('>II',r,0x11010+k*64)
   assert n>4000 and len(set(r[off:off+n]))>40
  assert r[0x10004]==3
  # Smooth runtime hooks must coexist with SSF and the expanded playlist.
  assert r[0x33044:0x3304c]==bytes.fromhex('4e714e714e714e71')
  assert r[0x39f26:0x39f2c]==bytes.fromhex('4eb90003fda4')
  assert r[0x39b46:0x39b4e]==bytes.fromhex('4e714e714e714e71')
  assert r[0x39f6a:0x39f70]==bytes.fromhex('4eb90003fdee')
  midi_init=0x866 if engine=='4' else 0x67c
  assert r[midi_init:midi_init+6]==bytes.fromhex('600000ee4e71')
  assert r[0x3fd90:0x3fd96]==bytes.fromhex('427900fffa04')
  assert r[0x394d0:0x394d2]==bytes.fromhex('700e')
  assert struct.unpack_from('>I',r,0x11008)[0]==0x11010
  title=struct.unpack_from('>I',r,0x11010+52)[0]
  chars,progress=struct.unpack_from('>HH',r,title)
  assert chars>36 and progress==3
  assert b'EXERCISE HORIZONTAL TITLE SCROLLING.MID' in r[title+88:title+88+chars]
  assert r[0x16000:0x16004]==bytes.fromhex('70003039')
  # The wallpaper has a place of its own, and the silence of the XGM driver stays empty.
  wall=struct.unpack_from('>I',r,0x17600)[0]
  assert wall>=0x40000 and struct.unpack_from('>H',r,wall)[0]==62 and struct.unpack_from('>H',r,wall+34+14)[0]==0x204
  assert not any(r[0x17e00:0x18000])
  assert r[288:305]==b'MDMUSIC STUDIO 05'
  f=0x2e8c if engine=='4' else 0x2d94
  assert hashlib.sha256(r[f:f+3072]).hexdigest()=='58b0b7395bafc2487bb734f27845f9c07553785fa6e88f1be2b0d854a07baae1'
  pos,n=struct.unpack_from('>II',r,0x11010+2*64)
  assert r[pos:pos+n]==s
  pos,n=struct.unpack_from('>II',r,0x11010+3*64)
  assert len(set(r[pos:pos+n]))>100
  assert max(r[pos:pos+n])>=245
 page.set_viewport_size({'width':375,'height':812})
 width=page.evaluate('document.documentElement.scrollWidth')
 print('RESULT viewport',width)
 assert width<=375
 assert not errors
 # Master System PSG: NTSC/PAL waits, all four channels and loop, on the XGM2 driver.
 page.click('#clear')
 psg=bytearray(64);psg[:4]=b'Vgm '
 # version 1.50, Sega VDP PSG, no YM2413/YM2612.
 struct.pack_into('<III',psg,8,0x150,3579545,0)
 struct.pack_into('<HBB',psg,40,9,16,0)
 commands=bytes.fromhex('50845010509050a8500850b250c0502050d350e750f4626361030072509f50bf50df50ff66')
 psg+=commands
 struct.pack_into('<I',psg,4,len(psg)-4)
 struct.pack_into('<I',psg,28,64-28)
 page.locator('#files').set_input_files([file('sms.vgm',bytes(psg)),file('sms.vgz',gzip.compress(psg))])
 page.wait_for_function('!busy')
 assert page.locator('.song').count()==2
 assert page.locator('.song .duration').all_text_contents()==['0:00','0:00']
 assert page.locator('.song small').all_text_contents()==[x+' SN76489 → XG2 · SN7 ORIGINAL / SN7 ENHANCED 1 / SN7 ENHANCED 2 · 5 KiB' for x in('VGM','VGZ')]
 x=bytes(page.evaluate('Array.from(tracks[0].bytes)'))
 # XG2, 60 Hz, packed, no samples, one page of FM and one of PSG that loops.
 assert x[:8]==bytes([16,8,0,0,1,0,1,0]) and set(x[10:256])=={255} and len(x)==768
 assert page.evaluate('[durationXG2(tracks[0].bytes).loop,xg2Unpack(tracks[0].bytes,512,true,false).cmds.filter(c=>!c.end&&c.data[0]>>4>7).length>0]')==[True,True]
 assert bytes(page.evaluate('Array.from(tracks[1].bytes)'))==x
 page.select_option('#engine','4');page.select_option('#limit','4')
 with page.expect_download(timeout=20000) as download:
  page.click('#go');page.wait_for_function('!busy')
 r=download.value.path().read_bytes()
 assert [r[0x1101d+i*64] for i in range(2)]==[3,3]
 addr,n=struct.unpack_from('>II',r,0x11010)
 assert r[addr:addr+n]==x
 # A header with a YM2413 that never plays is a PSG song.
 page.click('#clear')
 fm=bytearray(psg);struct.pack_into('<I',fm,16,3579545)
 page.locator('#files').set_input_files(file('sms-fm.vgm',fm))
 page.wait_for_function('!busy')
 assert page.locator('.song').count()==1 and page.evaluate('tracks[0].chip')=='SN76489'
 # With notes, they cannot be lost.
 page.click('#clear')
 fm[64:64]=bytes.fromhex('513020511022512014')
 struct.pack_into('<I',fm,4,len(fm)-4);struct.pack_into('<I',fm,28,0)
 page.locator('#files').set_input_files(file('sms-fm.vgm',bytes(fm)))
 page.wait_for_function('!busy')
 assert page.evaluate('tracks[0].chip')=='YM2413'
 assert page.evaluate('xg2Unpack(tracks[0].bytes,256+256*tracks[0].bytes[2],true,true).cmds.some(c=>c.data?.[0]>>4===2)')
 assert not errors
 print('RESULT Master System PSG VGM/VGZ OK')
 # Old VGM 1.01 files may be gzip-compressed despite a .vgm suffix.
 page.click('#clear')
 legacy=bytearray(psg[:64]);struct.pack_into('<I',legacy,8,0x101)
 legacy[40:44]=b'\0'*4
 legacy+=commands[:-1]+bytes([0x62])*200+bytes([0x66])
 struct.pack_into('<I',legacy,4,len(legacy)-4)
 page.locator('#files').set_input_files([file('legacy.vgm',bytes(legacy)),file('compressed.vgm',gzip.compress(legacy)),file('compressed.vgz',gzip.compress(legacy)),file('raw.vgz',bytes(legacy))])
 page.wait_for_function('!busy')
 assert page.locator('.song').count()==4
 assert page.evaluate('tracks.every(t=>t.kind===3&&t.bytes.length===tracks[0].bytes.length&&t.bytes.every((b,i)=>b===tracks[0].bytes[i]))')
 page.click('#clear')
 page.locator('#files').set_input_files(file('not-vgm.vgm',bytes([255])*200))
 page.wait_for_function('!busy')
 assert not page.locator('.song').count() and 'Cabeçalho VGM' in page.locator('#msg').inner_text()
 print('RESULT mislabeled gzip VGM and header validation OK')
 # MOD timing follows tempo and flow rather than the file size.
 page.click('#clear')
 mod=bytearray(2108);mod[950]=1;mod[1080:1084]=b'M.K.'
 mod[1084+2:1084+4]=bytes([15,100]) # F64: 100 BPM
 mod[1084+16+2:1084+16+4]=bytes([14,0x60]) # E60
 mod[1084+32+2:1084+32+4]=bytes([14,0x62]) # E62: two repeats
 mod[1084+48+2:1084+48+4]=bytes([11,0]) # B00: infinite song loop
 page.locator('#files').set_input_files(file('loop.mod',mod))
 page.wait_for_function('!busy')
 assert page.evaluate('trackDuration(tracks[0])')=={'ms':1200,'loop':True}
 assert page.locator('.song .duration').inner_text()=='0:01'
 print('RESULT MOD duration and loop OK')
 # Exercise repeated directory reads, nested paths and ignored files.
 page.click('#clear')
 page.evaluate("""async () => {
 const file=name=>({isFile:true,name,file:ok=>ok(new File([tracksForTest],name))})
 const tracksForTest=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,153,60,99,96,137,60,0,0,255,47,0])
 const dir=(name,...batch)=>({isDirectory:true,name,createReader:()=>({readEntries:ok=>ok(batch.shift()||[])})})
 const roots=['Alpha','Beta','Gamma'].map(n=>dir(n,[file('10.mid'),file('art.png')],[dir('02',[file('02.mid')])]))
 await add(droppedFiles({items:roots.map(root=>({kind:'file',webkitGetAsEntry:()=>root}))}))
 }""")
 assert page.locator('.song span').all_text_contents()==['02.mid','10.mid']*3
 assert page.locator('.albumTotal').all_text_contents()==['Alpha · 2 faixas · 0:01','Beta · 2 faixas · 0:01','Gamma · 2 faixas · 0:01']
 page.select_option('#engine','4');page.select_option('#limit','4')
 with page.expect_download(timeout=20000) as download:
  page.click('#go')
 r=download.value.path().read_bytes()
 for i in range(6):
  p=0x14000+64*i
  assert r[p+8]==(i//2*2+2)%6 and r[p+4]==(i//2*2-2)%6
  assert [b'ALPHA',b'BETA',b'GAMMA'][i//2] in r[p+16:p+64]
  assert r[p+16:p+64].rstrip(b'\0').endswith(b' 0:01')
 assert not errors
 print('RESULT albums OK')
 page.click('#clear')
 page.select_option('#codec','hq')
 page.locator('#files').set_input_files([file('hq.wav',a.getvalue())]+extra[:2])
 page.wait_for_function('!busy')
 assert page.locator('.song').count()==3
 with page.expect_download(timeout=20000) as download:
  page.click('#go');page.wait_for_function('!busy')
 r=download.value.path().read_bytes()
 for i in range(3):
  p,n,rate=struct.unpack_from('>III',r,0x11010+i*64)
  assert r[p:p+3]==b'DQ1' and r[p+6:p+8]==bytes.fromhex('3e80')
  assert rate>>24==10 and rate&65535==8000
  assert n-int.from_bytes(r[p+3:p+6],'big') in (9,10)
  if i==0:assert n==4010
 assert not errors
 print('RESULT DPCM-HQ OK')

 # 512 tracks in one SSF cart, including physical data above 4 MiB and album indices above 255.
 page.click('#clear')
 page.select_option('#engine','4');page.select_option('#limit','15')
 page.evaluate("""() => {
  const tr=new Uint8Array(20018),header=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,0]);
  tr.set([0,255,127,129,156,32]);tr.set([0,144,60,99,96,128,60,0,0,255,47,0],20006)
  const bytes=new Uint8Array(header.length+tr.length);bytes.set(header);bytes.set(tr,22);new DataView(bytes.buffer).setUint32(18,tr.length);
  const a={name:'First'},b={name:'Later'};
  for(let i=0;i<512;i++)tracks.push({name:'Track '+i+'.mid',bytes,kind:1,album:i<260?a:b});
  render()
 }""")
 with page.expect_download(timeout=30000) as download:
  page.click('#go');page.wait_for_function('!busy',timeout=30000)
 r=download.value.path().read_bytes()
 assert len(r)==15*1048576 and struct.unpack_from('>H',r,0x11000)[0]==512
 for i in range(512):
  addr,n=struct.unpack_from('>II',r,0x24000+i*64)
  assert r[addr:addr+4]==b'MThd' and n==20040
  if i==260:assert addr>4*1048576
 assert struct.unpack_from('>H',r,0x2c000+4)[0]==260
 assert not errors
 print('RESULT 512 SSF playlist OK')
 page.select_option('#limit','4')

 # Progress also completes when a playlist needs multiple cartridges.
 page.click('#clear')
 page.evaluate("""() => {
  const bytes=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,153,60,99,96,137,60,0,0,255,47,0]);
  for(let i=0;i<513;i++)tracks.push({name:'Track '+i+'.mid',bytes,kind:1});
  render()
 }""")
 page.click('#go');page.wait_for_function('!busy',timeout=30000)
 assert page.locator('#results a').count()==2
 assert page.locator('#goFill').evaluate('(el)=>el.style.width')=='100%'
 assert page.locator('#go').is_enabled()
 page.click('#clear')
 page.evaluate("tracks.push({name:'oversized.wav',bytes:new Uint8Array(5*1048576),kind:5,rate:14700});render()")
 page.click('#go');page.wait_for_function('!busy')
 assert page.locator('#goFill').evaluate('(el)=>el.style.width')=='0%'
 assert page.locator('#go').is_enabled() and page.locator('#msg').get_attribute('class')=='error'
 print('RESULT progress OK')

 # Large 06E collections use the fast planner; unavailable Fluid notes
 # must keep the entire melodic program on FM instead of aborting.
 page.click('#clear')
 page.select_option('#engine','6')
 page.select_option('#limit','15')
 page.evaluate("""() => {
  const bytes=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,15,0,192,55,0,144,101,100,96,128,101,0,0,255,47,0]);
  for(let i=0;i<13;i++)tracks.push({name:'Missing note '+i+'.mid',bytes,kind:1,album:{name:'Album'}});
  render()
 }""")
 with page.expect_download(timeout=30000) as download:
  page.click('#go');page.wait_for_function('!busy',timeout=30000)
 r=download.value.path().read_bytes()
 assert len(r)==15*1048576 and r[256:264]==b'SEGA SSF'
 assert int.from_bytes(r[0x11000:0x11002],'big')==13
 for i in range(13):
  entry=0x11010+i*64
  addr,n,rate,kind,id=struct.unpack_from('>IIIHH',r,entry)
  base=(rate&255)*0x80000
  assert addr>=base+0x8000 and r[addr:addr+4]==b'MThd'
  assert not (r[base+0x2008+id*40+55//8] & (1<<(55%8)))
 assert page.locator('#goFill').evaluate('(el)=>el.style.width')=='100%'
 assert not errors
 print('RESULT fast MIDI playlist OK')

 # Build a real multi-group SSF layout past the 4 MiB boundary, with an
 # explicit name. Padding each valid group avoids expensive audio rendering.
 page.click('#clear')
 page.fill('#romName','Meu Album')
 page.locator('#romName').blur()
 page.evaluate("""async () => {
  const stub=await loadAsset('midi6.bin');
  const bytes=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,153,60,99,96,137,60,0,0,255,47,0]);
  const list=Array.from({length:3},(_,i)=>({name:'Group '+i+'.mid',bytes,kind:1}));
  const groups=list.map(t=>{
   const q=MDMidi06.plan(t,()=>new Float32Array(200),new Set(),new Set(),4,true);
   const data=MDMidi06.pack(stub,[q],{fm:0,mode:0,fv:100,pv:100,windowLimit:0x3b8000});
   const rom=new Uint8Array(0x240000);rom.set(data);
   return {tracks:[t],rom};
  });
  const r=await build(list,{limit:8,engine:6,fm:0,allowed:new Set(),preparedGroups:groups,name:'Meu Album'});
  download(r.rom,'Meu Album.bin',true);
 }""")
 with page.expect_download(timeout=20000) as download:
  page.locator('#results a').click()
 assert download.value.suggested_filename=='Meu Album.bin'
 r=download.value.path().read_bytes()
 assert len(r)==8*1048576 and r[288:297]==b'MEU ALBUM' and r[336:345]==b'MEU ALBUM'
 assert r[0x11003]==1
 for i in range(3):
  addr,n,rate,kind,id=struct.unpack_from('>IIIHH',r,0x11010+i*64)
  base=(rate&255)*0x80000;assert id==0 and kind==1 and addr==base+0x8000
  seg,count=struct.unpack_from('>IH',r,base+0x2000)
  assert 0x88000<=seg<0x400000 and count>0
  assert r[addr:addr+4]==b'MThd'
  if i==2:assert addr>4*1048576
 assert not errors
 print('RESULT SSF groups and ROM name OK')
 # Actual UI filename for a selected playlist.
 page.fill('#romName','Meu Album')
 page.locator('#romName').blur()
 page.locator('#files').set_input_files(file('named.mid',smf))
 page.wait_for_function('!busy')
 with page.expect_download(timeout=20000) as download:
  page.click('#go');page.wait_for_function('!busy')
 assert download.value.suggested_filename=='Meu Album.bin'
 assert download.value.path().read_bytes()[288:297]==b'MEU ALBUM'

 # English: chosen with the flag, kept between visits; file names and results stay.
 page.set_viewport_size({'width':1200,'height':900})
 assert page.locator('#find a').evaluate_all('l=>l.map(a=>new URL(a.href).host)')==['vgmrips.net','www.smspower.org','chiptune.app']

 page.click('.language-picker [data-language=en]')
 assert page.locator('html').get_attribute('lang')=='en'
 assert page.locator('#goLabel').inner_text()=='Build again · 100%' and page.locator('#results a').count()==1
 assert 'ROM ready' in page.locator('#msg').inner_text() and page.locator('.song span').inner_text()=='named.mid'
 left=page.evaluate("""()=>{
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),out=[]
  for(let n;n=w.nextNode();)if(!n.parentElement.closest('script,style')&&/[ãõçáéíóúâêô]|\\b(de|para|com|música|faixa)\\b/i.test(n.nodeValue))out.push(n.nodeValue)
  return out}""")
 assert not left,left
 page.reload();assert page.locator('#drop strong').inner_text()=='＋ Drop songs, folders or a ZIP'
 page.locator('#files').set_input_files([file('faixa — não é.vgm',bytes([255])*200),file('named.mid',smf)])
 page.wait_for_function('!busy')
 assert page.locator('#msg').inner_text()=='faixa — não é.vgm — Invalid VGM header or VGM larger than 32 MiB'
 page.click('.language-picker [data-language=pt]')
 assert 'Cabeçalho VGM inválido' in page.locator('#msg').inner_text()
 assert page.locator('#drop strong').inner_text()=='＋ Arraste músicas, pastas ou ZIP'
 assert not errors
 print('RESULT Portuguese and English OK')
 # Local custom stubs: preserve extra FM bank on both engines and show its name.
 page.locator('#stubOptions').evaluate('(el)=>el.open=true')
 for engine,capacity in [(4,'4'),(6,'8')]:
  page.click('#clear')
  stub=bytearray(gzip.decompress((Path(__file__).parent.parent/('midi'+str(engine)+'.gz')).read_bytes()))
  off=0x20000+3*4128
  stub[off:off+4128]=stub[0x20000:0x20000+4128]
  stub[off+4:off+24]=b'PRIVATE TEST'.ljust(20,b'\0')
  stub[0x10004]=4
  page.locator('#customStub').set_input_files(file('custom-'+str(engine)+'.bin',stub))
  page.wait_for_function('!busy')
  assert page.locator('#engine').input_value()==str(engine)
  assert page.locator('#fm option').all_text_contents()[-1]=='PRIVATE TEST'
  assert '4 bancos FM' in page.locator('#stubStatus').inner_text()
  page.select_option('#fm',index=3)
  page.select_option('#limit',capacity)
  page.locator('#files').set_input_files(file('private.mid',smf))
  page.wait_for_function('!busy')
  with page.expect_download(timeout=30000) as download:
   page.click('#go');page.wait_for_function('!busy',timeout=30000)
  r=download.value.path().read_bytes()
  assert r[off:off+4128]==stub[off:off+4128]
  assert r[0x10004]==4 and r[0x10006]==3
  page.click('#resetStub')
  assert page.locator('#fm option').count()==3
 # The full FM table must not collide with 512-track SSF metadata.
 for engine in [4,6]:
  stub=bytearray(gzip.decompress((Path(__file__).parent.parent/('midi'+str(engine)+'.gz')).read_bytes()))
  for i in range(3,18):
   off=0x20000+i*4128
   stub[off:off+4128]=stub[0x20000:0x20000+4128]
   stub[off+4:off+24]=('PRIVATE %02d'%i).encode().ljust(20,b'\0')
  stub[0x10004]=18
  page.locator('#customStub').set_input_files(file('full.bin',stub))
  page.wait_for_function("document.getElementById('fm').options.length === 18")
  data=page.evaluate("""async ({engine,stub,smf})=>{
   const customStub=Uint8Array.from(stub),bytes=Uint8Array.from(smf)
   const tracks=Array.from({length:512},(_,i)=>({kind:1,name:'T'+i+'.mid',bytes}))
   const options={engine,customStub,limit:8,fm:17,allowed:new Set(),name:'FULL'}
   const parts=engine===6?await buildLargeMidiPlaylist(tracks,options):[await build(tracks,options)]
   return parts.map(({rom})=>{
    const v=new DataView(rom.buffer)
    return {n:v.getUint16(0x11000),fm:rom[0x10006],bankOK:rom.subarray(0x20000,0x32240).every((x,i)=>x===customStub[0x20000+i]),table:v.getUint32(0x39542)}
   })
  }""",dict(engine=engine,stub=list(stub),smf=list(smf)))
  assert sum(x['n'] for x in data)==512
  assert all(x['fm']==17 and x['bankOK'] and (x['n']<=128 or x['table']==0x60000) for x in data)
  page.click('#resetStub')
 print('RESULT private FULL 512-track SSF bank isolation OK')
 page.locator('#customStub').set_input_files(file('bad.bin',bytes(256)))
 page.wait_for_function('!busy')
 assert 'incompatível' in page.locator('#stubStatus').inner_text()
 assert not errors
 print('RESULT private 04G and 06E stubs OK')

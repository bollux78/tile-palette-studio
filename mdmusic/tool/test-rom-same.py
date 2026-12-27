# The ROMs and the conversions must not change by accident. Compares them with the hashes in rom-same.json.
# python3 mdmusic/tool/test-rom-same.py http://127.0.0.1:8311/mdmusic/ [--write]
import sys,json,pathlib
from playwright.sync_api import sync_playwright
import songs
here=pathlib.Path(__file__).parent;gold=here/'rom-same.json'
HASH="async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')"
with sync_playwright() as pw:
 page=pw.chromium.launch(channel='chrome',args=['--no-sandbox']).new_page();page.goto(sys.argv[1]);out={}
 page.locator('#files').set_input_files([dict(name=n,buffer=b,mimeType='application/octet-stream') for n,b in songs.all_songs().items()])
 page.wait_for_function('!busy',timeout=120000);print(page.locator('#msg').inner_text())
 out['songs']=page.evaluate('async()=>{const h='+HASH+';const o={};for(const t of tracks)o[t.name]=[t.kind,t.chip,await h(t.bytes),...await Promise.all((t.alts||[]).map(h))];return o}')
 for engine,limit in (('4','4'),('4','8'),('6','4'),('6','15')):
  for version,fm in (('1',0),('2',1)):
   page.select_option('#engine',engine);page.select_option('#limit',limit);page.select_option('#version',version);page.evaluate('n=>{document.getElementById("fm").selectedIndex=n}',fm)
   with page.expect_download(timeout=120000) as r:page.click('#go');page.wait_for_function('!busy',timeout=120000)
   b=r.value.path().read_bytes();import hashlib;out['%s-%s-%s-%d'%(engine,limit,version,fm)]=[len(b),hashlib.sha256(b).hexdigest()]
if '--write' in sys.argv:gold.write_text(json.dumps(out,indent=1)+'\n');print('written',len(out))
else:
 old=json.loads(gold.read_text());bad=[k for k in old if old[k]!=out.get(k)];assert not bad,bad
 print('PASS',len(old['songs']),'conversions and',len(old)-1,'ROMs are byte-identical')

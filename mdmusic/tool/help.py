# Writes ../help.html, the help of the page in Portuguese and English. Each block: (Portuguese, English). MDMusic, GPL-3.0-or-later.
import pathlib;HERE=str(pathlib.Path(__file__).resolve().parents[1])+'/'
P=[]
def sec(i,pt,en,*c):P.append((i,(pt,en),c))
p=lambda a,b:('p',a,b); ul=lambda *x:('ul',x); ol=lambda *x:('ol',x); tab=lambda h,*r:('tab',h,r); dl=lambda *x:('dl',x); img=lambda s,a,b,w='':('img',s,a,b,w); h3=lambda a,b:('h3',a,b); nota=lambda a,b:('nota',a,b)
sec('inicio','O que dá para fazer aqui','What you can make here',
 p('O MDMusic Studio transforma as suas músicas num <b>cartucho de música</b>: uma ROM de Mega Drive ou de Master System, com lista, capas e controles, para tocar no console, num flash cart ou num emulador.','MDMusic Studio turns your songs into a <b>music cartridge</b>: a Mega Drive or Master System ROM, with a playlist, covers and controls, to play on the console, a flash cart or an emulator.'),
 p('Não são gravações. O programa rearranja cada música para que <b>o chip de som do console</b> toque de verdade. Por isso uma ROM pequena leva dezenas de músicas, e por isso o resultado tem a cara do console, e não a de um MP3.','These are not recordings. The program rearranges each song so that <b>the sound chip of the console</b> really plays it. That is why a small ROM holds dozens of songs, and why the result sounds like the console and not like an MP3.'),
 img(('mega-drive.png','master-system.png'),'À esquerda, a ROM de Mega Drive com capa e fundo do álbum. À direita, a de Master System, feita com a mesma lista.','On the left, the Mega Drive ROM with the album cover and background. On the right, the Master System one, made from the same list.','rom'),
 p('Tudo acontece no seu navegador. As suas músicas não são enviadas para lugar nenhum.','Everything happens in your browser. Your songs are not sent anywhere.'))
sec('rapido','Sua primeira ROM em cinco passos','Your first ROM in five steps',
 ol(('Arraste músicas, uma pasta ou um ZIP para o quadro <b>＋ Arraste músicas, pastas ou ZIP</b>.','Drop songs, a folder or a ZIP on the box <b>＋ Drop songs, folders or a ZIP</b>.'),
 ('No topo, em <b>Console</b>, escolha Mega Drive ou Master System.','At the top, under <b>Console</b>, choose Mega Drive or Master System.'),
 ('Dê um nome à ROM. Se você adicionou uma pasta só, o nome dela já aparece.','Name the ROM. If you added a single folder, its name is already there.'),
 ('Aperte <b>Gerar ROM</b> e espere a barra terminar. O arquivo é baixado sozinho.','Press <b>Build ROM</b> and wait for the bar. The file downloads by itself.'),
 ('Aperte <b>▶ Testar ROM</b> para ouvir ali mesmo, sem instalar nada.','Press <b>▶ Test ROM</b> to listen right there, with nothing to install.')),
 p('As outras opções já vêm prontas para uso. Só mexa nelas quando quiser algo diferente.','The other options are ready to use. Change them only when you want something different.'),
 nota('Quer as duas ROMs? Gere uma, troque o console no topo e gere a outra. A lista continua lá.','Want both ROMs? Build one, switch the console at the top and build the other. The list stays there.'))
sec('albuns','Montar álbuns','Making albums',
 p('<b>Cada pasta vira um álbum.</b> Dentro de um ZIP vale o mesmo: cada pasta com músicas vira um álbum. Assim, para montar uma coletânea, organize as pastas no computador antes de arrastar.','<b>Each folder becomes an album.</b> The same goes for a ZIP: each folder with songs becomes an album. So, to make a collection, sort the folders on your computer before dropping them.'),
 ('pre','Minha coletânea/\n  Night Drive/\n    capa.png\n    01 - Neon Road.mid\n    02 - Last Exit.vgm\n  Space Garden/\n    capa.jpg\n    01 - First Seed.vgm','My collection/\n  Night Drive/\n    cover.png\n    01 - Neon Road.mid\n    02 - Last Exit.vgm\n  Space Garden/\n    cover.jpg\n    01 - First Seed.vgm'),
 ul(('<b>Ordem:</b> as músicas entram na ordem dos nomes. Numere os arquivos (01, 02, 03) para mandar na ordem. Na lista, ▲ e ▼ movem uma faixa.','<b>Order:</b> songs come in by file name. Number the files (01, 02, 03) to decide the order. In the list, ▲ and ▼ move a song.'),
 ('<b>Capa:</b> deixe uma imagem PNG, JPG ou GIF dentro da pasta. No Mega Drive ela vira a capa pequena e, escurecida, o fundo da tela daquele álbum.','<b>Cover:</b> leave a PNG, JPG or GIF picture in the folder. On the Mega Drive it becomes the small cover and, darkened, the background of that album.'),
 ('<b>Arquivos soltos</b> também funcionam: ficam juntos, sem álbum.','<b>Loose files</b> work too: they stay together, without an album.'),
 ('<b>×</b> tira a faixa da lista, e <b>Limpar</b> esvazia tudo. Seus arquivos no computador não são tocados.','<b>×</b> takes a song off the list, and <b>Clear</b> empties it. The files on your computer are not touched.'),
 ('<b>↓</b> salva só aquela música, já convertida para o Mega Drive.','<b>↓</b> saves just that song, already converted for the Mega Drive.')),
 img(('playlist-{}.webp',),'Uma lista com dois álbuns. Abaixo do nome aparece o que cada arquivo vai virar.','A list with two albums. Below the name you see what each file will become.'),
 p('No Master System as músicas aparecem numa lista única e numerada, na ordem dos álbuns. Capas e fundos são só do Mega Drive.','On the Master System the songs show in one numbered list, in album order. Covers and backgrounds are for the Mega Drive only.'))
sec('formatos','Que música posso usar, e o que ela vira','Which songs I can use, and what they become',
 p('Você não precisa escolher a conversão: o programa olha o arquivo e decide. A tabela mostra o que esperar.','You do not have to choose the conversion: the program looks at the file and decides. The table shows what to expect.'),
 tab((('Você põe','You add'),('No Mega Drive','On the Mega Drive'),('No Master System','On the Master System')),
 (('<b>MIDI</b><br>.mid, .midi, .rmi','<b>MIDI</b><br>.mid, .midi, .rmi'),('O console toca a partitura com instrumentos FM e bateria de verdade, em samples.','The console plays the score with FM instruments and real sampled drums.'),('Um arranjo para o SN7, com a bateria feita de ruído, e outro para o YM2413.','One arrangement for the SN7, with drums made of noise, and another for the YM2413.')),
 (('<b>VGM de Mega Drive</b><br>.vgm, .vgz','<b>Mega Drive VGM</b><br>.vgm, .vgz'),('Toca como no jogo. Ganha também uma versão Enhanced, com bateria mais forte.','Plays as in the game. It also gets an Enhanced version, with stronger drums.'),('Rearranjado para SN7 e para YM2413.','Rearranged for the SN7 and for the YM2413.')),
 (('<b>VGM de Master System e Game Gear</b>','<b>Master System and Game Gear VGM</b>'),('O som original, mais versões Enhanced com instrumentos FM, eco e bateria.','The original sound, plus Enhanced versions with FM instruments, echo and drums.'),('Toca igual ao original. Ganha também uma versão no outro chip.','Plays exactly as the original. It also gets a version for the other chip.')),
 (('<b>VGM de outros sistemas</b><br>arcade, NES, Game Boy, MSX, PC…','<b>VGM from other systems</b><br>arcade, NES, Game Boy, MSX, PC…'),('As notas passam para o som do Mega Drive. Se o chip só toca samples, a música é gravada e ocupa mais espaço.','The notes move to the Mega Drive sound. If the chip only plays samples, the song is recorded and takes more room.'),('As notas são rearranjadas. Músicas gravadas ficam de fora.','The notes are rearranged. Recorded songs stay out.')),
 (('<b>MP3, WAV, OGG</b>','<b>MP3, WAV, OGG</b>'),('Entra como gravação, com qualidade de cartucho. Ocupa cerca de 0,8 MiB por minuto.','Goes in as a recording, with cartridge quality. Takes about 0.8 MiB per minute.'),('Não entra.','Not used.')),
 (('<b>MOD</b><br>4 canais','<b>MOD</b><br>4 channels'),('Toca no próprio console, com os samples do arquivo.','Played by the console itself, with the samples of the file.'),('Não entra.','Not used.')),
 (('<b>XGC, XG2</b><br>do SGDK','<b>XGC, XG2</b><br>from SGDK'),('Entram prontos, sem conversão.','Go in ready, with no conversion.'),('Rearranjados para SN7 e para YM2413.','Rearranged for the SN7 and for the YM2413.'))),
 p('Na lista, <b>GRAVADO</b> marca a música que virou gravação. Os links em <b>Onde achar músicas</b>, na página inicial, levam a coleções grandes de VGM.','In the list, <b>RECORDED</b> marks a song that became a recording. The links under <b>Where to find music</b>, on the main page, lead to large VGM collections.'))
sec('versoes','Original, Enhanced, SN7 e YM2413','Original, Enhanced, SN7 and YM2413',
 p('Uma mesma faixa pode ir para a ROM em mais de uma versão, e você troca de versão no console, enquanto ouve.','The same song can go in the ROM in more than one version, and you switch between them on the console while listening.'),
 h3('No Mega Drive','On the Mega Drive'),
 dl((('Original','Original'),('A música como ela é. Vai sempre.','The song as it is. Always included.')),
 (('FM Enhanced','FM Enhanced'),('Para músicas de FM: troca a bateria do chip por samples de bateria.','For FM songs: replaces the drums of the chip with drum samples.')),
 (('SN7 Enhanced 1','SN7 Enhanced 1'),('Para músicas simples de Master System: ganha instrumentos FM e eco.','For simple Master System songs: adds FM instruments and echo.')),
 (('SN7 Enhanced 2','SN7 Enhanced 2'),('O mesmo, com bateria em samples.','The same, with sampled drums.'))),
 h3('No Master System','On the Master System'),
 dl((('SN7','SN7'),('O chip que todo Master System tem: três vozes e um ruído, o som clássico de 8 bits.','The chip in every Master System: three voices and a noise, the classic 8-bit sound.')),
 (('YM2413','YM2413'),('O chip FM do Master System japonês, também usado em adaptações. Som mais cheio, com bateria própria. Sem o chip, a ROM toca a versão SN7.','The FM chip of the Japanese Master System, also found in modified consoles. A fuller sound, with its own drums. Without the chip, the ROM plays the SN7 version.'))))
sec('mega','As opções do Mega Drive','The Mega Drive options',
 dl((('Capacidade','Capacity'),('4 MiB funciona em qualquer flash cart e emulador. 8 e 15 MiB levam mais músicas, mas pedem um cartucho compatível com ROMs grandes. Se a lista não couber, o programa divide em várias ROMs.','4 MiB works on any flash cart and emulator. 8 and 15 MiB hold more songs, but need a cartridge that accepts large ROMs. If the list does not fit, the program splits it into several ROMs.')),
 (('Engine MIDI','MIDI engine'),('<b>04G</b> é a leve: instrumentos FM e um kit de bateria. <b>06E</b> usa samples também para alguns instrumentos, soa mais rica e ocupa mais. Só vale para MIDI.','<b>04G</b> is the light one: FM instruments and a drum kit. <b>06E</b> also uses samples for some instruments, sounds richer and takes more room. For MIDI only.')),
 (('Banco FM inicial','Initial FM bank'),('São três coleções de instrumentos para MIDI. Na dúvida, fique com a primeira: dá para trocar no console, ouvindo.','Three sets of instruments for MIDI. If in doubt, keep the first: you can switch on the console, while listening.')),
 (('Versões de VGM na ROM','VGM versions in the ROM'),('Desmarque as que não quer, para a ROM ficar menor.','Uncheck the ones you do not want, for a smaller ROM.')),
 (('Músicas gravadas em PCM','Songs recorded as PCM'),('Desmarque para deixar de fora as gravações, que são as que mais ocupam espaço.','Uncheck to leave out the recordings, which take the most room.')),
 (('VGM · versão ao ligar o console','VGM · version at power-on'),('Qual versão toca primeiro.','Which version plays first.')),
 (('Fundo e visual','Background and visuals'),('Escolha o fundo dos álbuns sem imagem, ou use uma imagem sua. <b>Visual no player</b> inclui cenas que se mexem com a música.','Choose the background for albums without a picture, or use your own. <b>Visuals in the player</b> adds scenes that move with the music.')),
 (('Conversão de WAV, MP3 e OGG','WAV, MP3 and OGG conversion'),('Escolha <b>antes</b> de adicionar o arquivo. DPCM-HQ ocupa metade do espaço. Frequência maior soa melhor e ocupa mais.','Choose it <b>before</b> adding the file. DPCM-HQ takes half the room. A higher rate sounds better and takes more.')),
 (('Stub MIDI e ROM do YMF278B','MIDI stub and YMF278B ROM'),('São para casos especiais. Se você não sabe o que são, não precisa deles.','These are for special cases. If you do not know what they are, you do not need them.'))))
sec('master','As opções do Master System','The Master System options',
 dl((('SN7 e YM2413','SN7 and YM2413'),('Marque uma ou as duas. Com as duas, a mesma ROM serve para consoles com e sem o chip FM.','Check one or both. With both, the same ROM works on consoles with and without the FM chip.'))),
 p('Só isso. A ROM leva até 300 músicas. As faixas apagadas na lista são as que só existem como gravação e ficam na ROM de Mega Drive.','That is all. The ROM holds up to 300 songs. The dimmed songs in the list exist only as recordings, and stay in the Mega Drive ROM.'))
sec('testar','Testar, baixar e pôr no console','Testing, downloading and running on the console',
 ul(('<b>▶ Testar ROM</b> abre um emulador na própria página. Clique na tela dele para ligar o som. As teclas aparecem embaixo.','<b>▶ Test ROM</b> opens an emulator in the page. Click its screen to turn on the sound. The keys are shown below it.'),
 ('No emulador da página, o YM2413 já vem ligado.','In the emulator of the page, the YM2413 is already on.'),
 ('O arquivo <b>.bin</b> é para Mega Drive e o <b>.sms</b> para Master System. Copie para o cartão SD do seu flash cart ou abra no seu emulador.','The <b>.bin</b> file is for the Mega Drive and the <b>.sms</b> one for the Master System. Copy it to the SD card of your flash cart or open it in your emulator.'),
 ('Em outro emulador, a opção de FM do Master System pode vir desligada. Alguns, como o BlastEm, não têm esse chip e tocam só o SN7.','In another emulator, the Master System FM option may be off. Some, such as BlastEm, do not have that chip and play only the SN7.')),
 h3('Baixar as músicas','Download the songs'),
 p('No Mega Drive, o botão <b>Baixar músicas</b> entrega as mesmas músicas em arquivos, para usar fora da ROM. <b>VGM</b> toca em programas de computador e celular. <b>XGC</b> e <b>XG2</b> são para quem faz jogos com o SGDK.','For the Mega Drive, the <b>Download songs</b> button gives you the same songs as files, to use outside the ROM. <b>VGM</b> plays in computer and phone programs. <b>XGC</b> and <b>XG2</b> are for people who make games with SGDK.'))
sec('controles','Controles no console','Controls on the console',
 h3('Mega Drive','Mega Drive'),
 tab((('Botão','Button'),('O que faz','What it does')),
 (('↑ ↓','↑ ↓'),('Escolhe a música','Chooses the song')),(('← →','← →'),('Muda de álbum','Changes the album')),
 (('A','A'),('Toca. Na música que já está tocando, troca de versão','Plays. On the song that is already playing, switches the version')),
 (('B','B'),('Muda de tela','Changes the screen')),(('C','C'),('Pausa','Pauses')),(('C + ↑ ↓','C + ↑ ↓'),('Volume','Volume')),(('C + ← →','C + ← →'),('Liga e desliga a repetição','Turns repeat on and off')),(('C + B','C + B'),('Tela do player, com os visuais','Player screen, with the visuals')),(('Start','Start'),('Ajuda, em português e em inglês','Help, in Portuguese and in English'))),
 p('Com um MIDI tocando: <b>A + ← →</b> troca os instrumentos, <b>A + ↑ ↓</b> muda o volume do FM, <b>B + ↑ ↓</b> o da bateria, e <b>C + ← →</b> pula 10 segundos.','While a MIDI plays: <b>A + ← →</b> switches the instruments, <b>A + ↑ ↓</b> changes the FM volume, <b>B + ↑ ↓</b> the drum volume, and <b>C + ← →</b> skips 10 seconds.'),
 h3('Master System','Master System'),
 tab((('Botão','Button'),('O que faz','What it does')),
 (('↑ ↓','↑ ↓'),('Escolhe a música','Chooses the song')),(('← →','← →'),('Pula uma página da lista','Skips a page of the list')),(('1','1'),('Toca','Plays')),(('2','2'),('Troca entre YM2413 e SN7','Switches between YM2413 and SN7')),(('Pause','Pause'),('Pausa, no botão do próprio console','Pauses, with the button on the console'))),
 p('Nos dois consoles, músicas que se repetem tocam duas vezes e passam para a próxima.','On both consoles, songs that loop play twice and move on to the next one.'))
sec('duvidas','Dúvidas comuns','Common questions',
 dl((('A minha música não soa igual ao original','My song does not sound like the original'),('Um console de 8 ou 16 bits tem poucas vozes. Músicas cheias perdem notas de acompanhamento, e a melodia e o baixo têm prioridade. Experimente outra versão ou, no MIDI, outro banco FM.','An 8 or 16-bit console has few voices. Busy songs lose some backing notes, while the melody and the bass come first. Try another version or, for MIDI, another FM bank.')),
 (('A ROM ficou grande demais','The ROM is too big'),('Desmarque versões que não usa e as músicas gravadas. MP3 e WAV são os que mais pesam.','Uncheck the versions you do not use and the recorded songs. MP3 and WAV weigh the most.')),
 (('Um arquivo não entrou','A file did not go in'),('A mensagem embaixo da lista diz qual foi e o motivo. O resto da lista continua valendo.','The message below the list tells you which one and why. The rest of the list is fine.')),
 (('O Master System ficou sem som','The Master System is silent'),('Você deve estar na versão YM2413 num console sem o chip. Aperte o botão 2.','You are probably on the YM2413 version, on a console without the chip. Press button 2.')),
 (('Posso distribuir a ROM?','Can I share the ROM?'),('As ROMs que você gera são suas. As músicas e imagens continuam dos autores delas: para divulgar, use as suas ou as que têm permissão.','The ROMs you make are yours. The songs and pictures still belong to their authors: to share, use your own or those you are allowed to.'))))
UI={'pt':('Ajuda do MDMusic Studio','Como transformar as suas músicas num cartucho de Mega Drive ou Master System','Abrir o MDMusic','Nesta página'),'en':('MDMusic Studio help','How to turn your songs into a Mega Drive or Master System cartridge','Open MDMusic','On this page')}
def bloco(c,l):
    t=c[0];L=lambda x:x[l]
    if t=='p':return '<p>%s</p>'%c[1+l]
    if t=='nota':return '<p class="note">%s</p>'%c[1+l]
    if t=='h3':return '<h3>%s</h3>'%c[1+l]
    if t=='pre':return '<pre>%s</pre>'%c[1+l]
    if t in('ul','ol'):return '<%s>%s</%s>'%(t,''.join('<li>%s</li>'%L(x) for x in c[1]),t)
    if t=='dl':return '<dl>%s</dl>'%''.join('<div><dt>%s</dt><dd>%s</dd></div>'%(L(a),L(b)) for a,b in c[1])
    if t=='tab':return '<div class="scroll"><table class="c%d"><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>'%(len(c[1]),''.join('<th>%s</th>'%L(h) for h in c[1]),''.join('<tr>%s</tr>'%''.join('<td>%s</td>'%L(x) for x in r) for r in c[2]))
    if t=='img':return '<figure class="%s"><div>%s</div><figcaption>%s</figcaption></figure>'%(c[4],''.join('<img src="help/%s" alt="" loading="lazy">'%s.format('en' if l else 'pt') for s in c[1]),c[2+l])
o=''
for l,k in enumerate(('pt','en')):
    u=UI[k];o+='<article lang="%s"%s>\n<div class="intro"><h1>%s</h1><p>%s</p><a class="open" href="./">%s</a></div>\n<div class="cols"><nav aria-label="%s"><strong>%s</strong>%s</nav><div>\n'%('pt-BR' if k=='pt' else 'en','' if k=='pt' else ' hidden',u[0],u[1],u[2],u[3],u[3],''.join('<a href="#%s-%s">%s</a>'%(k,i,t[l]) for i,t,_ in P))
    o+=''.join('<section id="%s-%s"><h2>%s</h2>\n%s\n</section>\n'%(k,i,t[l],'\n'.join(bloco(c,l) for c in cs)) for i,t,cs in P)+'</div></div></article>\n'
CSS='''*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:16px}body{margin:0;background:#101217;color:#eceef3;font:16px/1.6 system-ui}main{max-width:1060px;margin:auto;padding:24px 24px 6vw}header{border-bottom:1px solid #343740;padding-bottom:12px}header img{display:block;width:100%;height:auto;border:1px solid #392325;border-radius:10px}.bar{display:flex;justify-content:space-between;align-items:center;margin-top:12px;font-size:14px}a{color:#ff6b6b}.flags{display:inline-flex;gap:4px}.flags button{display:inline-flex;padding:3px;border-radius:4px;background:transparent;border:1px solid transparent;cursor:pointer}.flags svg{display:block;width:25px;height:18px}.flags button[aria-pressed="true"]{border-color:#ff4646;background:#3a2429}
[hidden]{display:none!important}.intro{margin:36px 0 34px;max-width:640px}h1{font-size:clamp(28px,5vw,40px);line-height:1.15;margin:0 0 10px;text-wrap:balance}.intro p{font-size:18px;color:#b9c0ce;margin:0 0 20px}.open{display:inline-block;background:#ff4646;color:#101217;font-weight:700;text-decoration:none;padding:10px 18px;border-radius:9px}.open:hover{background:#ff6b6b}
.cols{display:grid;grid-template-columns:220px minmax(0,1fr);gap:48px}.cols>*{min-width:0}nav{position:sticky;top:16px;align-self:start;display:grid;font-size:14px;line-height:1.35}nav strong{margin-bottom:6px}nav a{color:#b9c0ce;text-decoration:none;padding:6px 0;border-top:1px solid #262932}nav a:hover{color:#ff6b6b}
section{margin-bottom:52px}h2{font-size:24px;line-height:1.25;margin:0 0 14px;text-wrap:balance}h3{font-size:17px;margin:28px 0 8px}p{margin:0 0 14px;max-width:68ch}li{margin:0 0 8px;max-width:66ch}ol,ul{padding-left:24px;margin:0 0 16px}ol li::marker{color:#ff4646;font-weight:700}
.note{background:#201b1e;border:1px solid #4b3034;border-radius:9px;padding:12px 16px}pre{background:#191c23;border:1px solid #31343c;border-radius:9px;padding:14px 18px;font:14px/1.6 ui-monospace,Consolas,monospace;overflow:auto;margin:0 0 16px}
dl{margin:0 0 16px}dl div{padding:12px 0;border-top:1px solid #262932}dt{font-weight:700}dd{margin:2px 0 0;color:#c9cfdb;max-width:68ch}
.scroll{overflow-x:auto;margin:0 0 16px}table{border-collapse:collapse;width:100%;font-size:15px;line-height:1.45}.c3{min-width:620px}th{text-align:left;color:#ff8080;font-size:14px}th,td{padding:10px 14px 10px 0;border-bottom:1px solid #262932;vertical-align:top}.c3 td:first-child{width:27%}.c2 td:first-child{width:110px;font-weight:700;white-space:nowrap}
figure{margin:22px 0}figure img{display:block;max-width:100%;height:auto;border:1px solid #31343c;border-radius:8px}figure.rom div{display:grid;grid-template-columns:320fr 268fr;gap:14px;align-items:start}figure.rom img{width:100%;image-rendering:pixelated}figcaption{font-size:14px;color:#a7afbf;margin-top:8px}
@media(max-width:760px){.cols{grid-template-columns:minmax(0,1fr);gap:28px}nav{position:static}figure.rom div{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}a:focus-visible,button:focus-visible{outline:2px solid #ffb0b0;outline-offset:2px}'''
import re
L=open(HERE+'language.js').read();F={k:re.search(k+r":'(<svg.*?</svg>)'",L,re.S)[1] for k in('pt','en')}
open(HERE+'help.html','w').write('''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MDMusic Studio · Ajuda / Help</title>
<!-- Made by tool/help.py: edit the texts there. Every text exists in Portuguese and in English. -->
<style>'''+CSS+'''
.window header>a,.window .bar>a,.window .open{display:none}.window header{border:0;padding:0}.window .bar{margin:0;justify-content:flex-end}.window .intro{margin:0 0 30px;max-width:none}.window main{max-width:none;padding:16px 28px 40px}.window .intro p{margin:0}@media(max-width:760px){.window main{padding:12px 12px 32px}}</style></head><body><main>
<header><a href="./"><img src="mdmusic-banner.webp" width="1920" height="320" alt="MDMusic Studio"></a><div class="bar"><a href="./">← MDMusic Studio</a><span class="flags" role="group" aria-label="Idioma / Language"><button data-l="pt" title="Português" aria-label="Português">'''+F['pt']+'''</button><button data-l="en" title="English" aria-label="English">'''+F['en']+'''</button></span></div></header>
'''+o+'''</main><script>
// The language is the one chosen on the main page; a link to a section opens in the language of the section.
const choose=(l,keep)=>{for(const a of document.querySelectorAll('article'))a.hidden=!a.lang.startsWith(l);for(const b of document.querySelectorAll('[data-l]'))b.setAttribute('aria-pressed',b.dataset.l===l);document.documentElement.lang=l==='en'?'en':'pt-BR';if(keep)try{localStorage.setItem('studio-language',l)}catch{}}
if(new URLSearchParams(location.search).has('window'))document.body.className='window'
let l='pt';try{if(localStorage.getItem('studio-language')==='en')l='en'}catch{}
const from=/^#(pt|en)-(.+)/.exec(location.hash);if(from){l=from[1]}choose(l);if(from)document.getElementById(location.hash.slice(1))?.scrollIntoView()
for(const b of document.querySelectorAll('[data-l]'))b.onclick=()=>choose(b.dataset.l,true)
</script></body></html>
''')

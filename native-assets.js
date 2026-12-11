/* Native hardware serialization. No Python or proxy arrays are used. */
(function(root){'use strict';
const U8=Uint8Array;
function fail(ok,message){if(!ok)throw Error(message)}
function roundEven(v){const f=Math.floor(v),r=v-f;return r<.5?f:r>.5?f+1:f+(f&1)}
function validate(r){const s=r.settings;fail(r.width>0&&r.height>0&&r.pw%8===0&&r.ph%8===0,'Dimensões inválidas');fail(r.indices.length===r.pw*r.ph&&r.tilePalettes.length===r.pw*r.ph/64,'Índices e dimensões do mapa incompatíveis.');fail(s.colors>=2&&s.colors<=16&&s.palettes>=1,'Paletas inválidas');for(const v of r.indices)fail(Number.isInteger(v)&&v>=0&&v<s.colors,'Índice de cor inválido.');for(const v of r.tilePalettes)fail(Number.isInteger(v)&&v>=0&&v<s.palettes,'Índice de paleta inválido.');}
function optimize(r,options={}){const s=r.settings;return root.StudioTiles.optimize(r.indices,r.tilePalettes,r.pw,r.ph,{palettes_rgb:r.palettes,palettes:s.palettes,colors:s.colors,...options})}
function rasterTiles(r){const tx=r.pw/8,ty=r.ph/8,out=new U8(tx*ty*64);for(let y=0;y<ty;y++)for(let x=0;x<tx;x++)for(let row=0;row<8;row++)out.set(r.indices.subarray((y*8+row)*r.pw+x*8,(y*8+row)*r.pw+x*8+8),((y*tx+x)*8+row)*8);return out}
function packed(tiles){const out=new U8(tiles.length/2);for(let i=0;i<out.length;i++)out[i]=(tiles[i*2]<<4)|tiles[i*2+1];return out}
function planar(tiles){const out=new U8(tiles.length/2);for(let t=0;t<tiles.length/64;t++)for(let y=0;y<8;y++)for(let b=0;b<4;b++){let v=0;for(let x=0;x<8;x++)v|=((tiles[t*64+y*8+x]>>b)&1)<<(7-x);out[t*32+y*4+b]=v}return out}
function words(values,little=false){const out=new U8(values.length*2),v=new DataView(out.buffer);for(let i=0;i<values.length;i++)v.setUint16(i*2,values[i],little);return out}
function cram(r,platform){const s=r.settings,md=platform==='md',out=new U8(md?128:32),v=new DataView(out.buffer),step=md?34:85,limit=md?7:3;for(let p=0;p<s.palettes;p++)for(let c=0;c<s.colors;c++){const i=(p*s.colors+c)*3,q=[0,1,2].map(j=>Math.max(0,Math.min(limit,roundEven(r.palettes[i+j]/step))));if(md)v.setUint16((p*16+c)*2,(q[2]<<9)|(q[1]<<5)|(q[0]<<1));else out[p*16+c]=q[0]|(q[1]<<2)|(q[2]<<4)}if(!md&&s.rom_border!=null){const hex=s.rom_border.replace('#',''),q=[0,2,4].map(i=>Math.max(0,Math.min(3,roundEven(parseInt(hex.slice(i,i+2),16)/85))));out[31]=q[0]|q[1]<<2|q[2]<<4}return out}
function hardwareData(r,platform='md'){validate(r);const s=r.settings,md=platform==='md',available=Math.min(s.vram_budget_tiles, (md?2048:448)-s.base_tile);fail(available>0,'Orçamento ou tile inicial inválido.');const opt=optimize(r,{budget:available,allow_lossy:!!s.allow_lossy_tiles,reserve_zero:md?true:!!s.transparent}),n=opt.unique_count,fits=n<=available&&s.base_tile+n<=(md?2048:448);if(!md)fail(fits,`${n} tiles únicos excedem o orçamento de ${available}. Ative a substituição de tiles similares, reduza a imagem ou aumente o orçamento.`);const attr=new Uint16Array(opt.mapping.length);for(let i=0;i<attr.length;i++)attr[i]=(opt.mapping[i]+s.base_tile)|(md?(opt.flips[i]|r.tilePalettes[i]<<13):((opt.flips[i]&0x0800)>>2)|((opt.flips[i]&0x1000)>>2)|(r.tilePalettes[i]<<11));return {tiles:md?packed(opt.tiles):planar(opt.tiles),tilemap:words(attr,!md),cram:cram(r,platform),optimized:opt,attrs:attr,fits,available}}
function paletteImage(r,platform){const s=r.settings,w=(platform==='sms'?16:s.colors)*24,h=(platform==='sms'?2:s.palettes)*24,data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=Math.floor(y/24),c=Math.floor(x/24),o=(y*w+x)*4;if(p<s.palettes&&c<s.colors){const i=(p*s.colors+c)*3;data[o]=r.palettes[i];data[o+1]=r.palettes[i+1];data[o+2]=r.palettes[i+2]}else if(platform!=='sms'){data[o]=36;data[o+1]=40;data[o+2]=51}data[o+3]=255}return {width:w,height:h,data}}
function usage(r){const s=r.settings,tx=r.pw/8,ty=r.ph/8,n=tx*ty;return {tiles_x:tx,tiles_y:ty,tiles:n,tile_bytes:n*32,vram_bytes:65536,base_tile:s.base_tile,budget_tiles:s.vram_budget_tiles,over_budget:n>s.vram_budget_tiles,over_index:n+s.base_tile>2048,vram_percent:100*n*32/65536,fits_vdp:n+s.base_tile<=2048}}
const JSONText=o=>JSON.stringify(o,null,2)+'\n';
async function exportFiles(r,prefix='art',platform='md'){
 const sms=platform==='sms';platform=sms?'sms':'md';const h=hardwareData(r,platform),s=r.settings,opt=h.optimized,tx=r.pw/8,ty=r.ph/8,n=tx*ty;prefix=String(prefix).replace(sms?/[^A-Za-z0-9_]/g:/[^\p{L}\p{N}_-]/gu,'')||'art';if(sms&&/^\d/.test(prefix))prefix='art_'+prefix;
 const files={};files[prefix+'.png']=await root.StudioImage.png({width:r.width,height:r.height,data:r.preview});files[prefix+'_palettes.png']=await root.StudioImage.png(paletteImage(r,platform));
 if(sms){files[prefix+'.tiles.sms.bin']=h.tiles;files[prefix+'.map.le.bin']=h.tilemap;files[prefix+'.palettes.sms.bin']=h.cram;
 const m={conversion:s.conversion,pair_strength:s.pair_strength,pair_distance:s.pair_distance,pair_order:s.pair_order,dither:s.dither,dither_strength:s.dither_strength,no_dither_colors:s.no_dither_colors,format:'Sega Master System Mode 4',source_size:[r.width,r.height],padded_size:[r.pw,r.ph],tiles_x:tx,tiles_y:ty,unique_tiles:opt.unique_count,base_tile:s.base_tile,lossy_merges:opt.lossy_merges,palette_count:s.palettes,colors_per_palette:s.colors,vram_bytes:16384,tile_limit:448,name_table_address:'0x3800 (192-line mode)',tiles:'8x8, 32 bytes, rows of 4 bitplanes, LSB plane first, left pixel bit 7',map:'little-endian 16-bit: index 0-8, H flip 9, V flip 10, palette 11, priority 12=0',cram:'32 bytes, 00BBGGRR, 2 palettes of 16 colors',border_color:s.rom_border??null,border_palette_index:s.rom_border!=null?31:16,alpha:'Background color 0 is opaque; optional source alpha maps to configured color 0.',note:'Two palettes for backgrounds use the sprite palette too. Larger maps require game-side streaming. Extended screen modes require SMS II VDP and a different VRAM layout.'};files[prefix+'.json']=JSONText(m);
 const header=['/* Native SMS Mode 4 assets. Include once. */','#include <SMSlib.h>'];for(const [name,bytes]of Object.entries({tiles:h.tiles,map:h.tilemap,palettes:h.cram})){header.push(`static const unsigned char ${prefix}_${name}[] = {`);for(let i=0;i<bytes.length;i+=16)header.push('  '+Array.from(bytes.subarray(i,i+16),v=>'0x'+v.toString(16).padStart(2,'0')).join(',')+',');header.push('};')}header.push(`#define ${prefix}_WIDTH_TILES ${tx}`,`#define ${prefix}_HEIGHT_TILES ${ty}`,`#define ${prefix}_BASE_TILE ${s.base_tile}`);files[prefix+'.h']=header.join('\n')+'\n';
 let ex=`/* Include ${prefix}.h in your game. Use while the display is off. */\n#include "${prefix}.h"\nvoid load_${prefix}(void) {\n    SMS_loadTiles(${prefix}_tiles, ${prefix}_BASE_TILE, sizeof(${prefix}_tiles));\n    SMS_loadBGPalette(${prefix}_palettes);\n    SMS_loadSpritePalette(${prefix}_palettes + 16);\n`;ex+=tx<=32&&ty<=24?`    SMS_loadTileMapArea(0, 0, ${prefix}_map, ${tx}, ${ty});\n`:'    /* Map larger than 256x192: stream visible rows/columns in your engine. */\n';files[prefix+'_example.c']=ex+'}\n';files[prefix+'_COMO_USAR.txt']=SMS_GUIDE;
 }else{const fits=h.fits,limits=usage(r);files[prefix+'.tiles.4bpp.bin']=h.tiles;if(fits)files[prefix+'.map.attr.be.bin']=h.tilemap;files[prefix+'.palettes.cram.be.bin']=h.cram;
 let csv='tile_x,tile_y,tile_index,palette_0_to_3,attribute_hex\r\n';for(let y=0;y<ty;y++)for(let x=0;x<tx;x++){const i=y*tx+x;csv+=[x,y,fits?opt.mapping[i]+s.base_tile:'INCOMPATIVEL',r.tilePalettes[i],fits?'0x'+h.attrs[i].toString(16).toUpperCase().padStart(4,'0'):'N/A'].join(',')+'\r\n'}files[prefix+'_tile_palettes.csv']=csv;
 const gpl=['GIMP Palette','Name: Tile Palette Studio — Mega Drive','Columns: 16','# RGB 8-bit approximations of 9-bit Genesis CRAM'];for(let p=0;p<s.palettes;p++)for(let j=0;j<s.colors;j++){const i=(p*s.colors+j)*3;gpl.push(Array.from(r.palettes.subarray(i,i+3),v=>String(v).padStart(3)).join(' ')+`   P${p}:${String(j).padStart(2,'0')}`)}files[prefix+'_palettes.gpl']=gpl.join('\n')+'\n';
 const m={format:'Mega Drive / Genesis, H32/H40 independent tile data',source_width:r.width,source_height:r.height,padded_width:r.pw,padded_height:r.ph,tile_width:8,tile_height:8,tiles_x:tx,tiles_y:ty,tile_count:n,unique_tile_count:opt.unique_count,lossless_unique:opt.lossless_unique,lossy_merges:opt.lossy_merges,tile_index_base:s.base_tile,vram:limits,tilemap_exported:fits,palette_count:s.palettes,colors_per_palette:s.colors,palette_zero_shared_rgb:s.background,alpha_reserved:s.transparent,alpha_threshold:s.alpha_threshold,dither:s.dither,dither_strength:s.dither_strength,conversion:s.conversion,pair_strength:s.pair_strength,pair_distance:s.pair_distance,pair_order:s.pair_order,no_dither_colors:s.no_dither_colors,iterations:s.iterations,weighted_error_history:r.history||[],rgb_mse:r.mean_squared_error||0,tiles:'8x8, 4bpp packed, high nibble first, 32 bytes/tile, row-major',map:'16-bit big-endian: palette bits 14-13, H/V flip bits 11-12, tile index bits 10-0, priority=0',cram:'4 x 16 16-bit big-endian entries, 0x0BGR (R bits 1-3, G bits 5-7, B bits 9-11)',note:'Not a complete ROM. VRAM available depends on the game. Oversize exports omit map.attr.be.bin to prevent 11-bit tile index overflow. Index zero is common across palettes.'};files[prefix+'.json']=JSONText(m);
 if(fits)files[prefix+'.res']=[`BIN ${prefix}_tiles "${prefix}.tiles.4bpp.bin" NONE`,`BIN ${prefix}_map "${prefix}.map.attr.be.bin" NONE`,`BIN ${prefix}_cram "${prefix}.palettes.cram.be.bin" NONE`].join('\n')+'\n';files[prefix+'_COMO_USAR.txt']=mdGuide(r,prefix,limits,fits);
 }return files
}
const SMS_GUIDE="TILE PALETTE STUDIO — MASTER SYSTEM\nTiles: formato planar Mode 4, 32 bytes/tile. Mapa: palavras little-endian.\nPaletas: 32 bytes CRAM (00BBGGRR), incluindo paleta de sprites.\nO header .h contém arrays C; o exemplo usa SMSlib/devkitSMS.\nO limite padrão de 448 tiles reserva VRAM a partir de 0x3800 para o tilemap.\nO orçamento e o tile inicial devem respeitar os recursos já usados pelo seu jogo.\nImagens maiores são assets para seu motor, não cabem de uma só vez na tela.\nTransparência do PNG não é transparência do plano de fundo no hardware.\nA ROM estática usa 256x192. A ROM com direcional mostra imagens maiores em uma área\nde 248x192 (faixa de 8 pixels à esquerda), até 4096 posições e 1024 px por eixo.\nCada região deve caber no orçamento de tiles; os demais padrões ficam na ROM.\n";
function mdGuide(r,prefix,limits,fits){const settings=r.settings,ntiles=r.pw*r.ph/64,tx=r.pw/8,ty=r.ph/8;return `TILE PALETTE STUDIO — COMO USAR O EXPORT (MEGA DRIVE)

Imagem: ${r.width}x${r.height} px; grade ${tx}x${ty}; ${ntiles} tiles.
VRAM bruta de tiles: ${(ntiles*32).toLocaleString("en-US")} bytes de 65.536 (total da VDP).
Orçamento configurado: ${settings.vram_budget_tiles} tiles (${settings.vram_budget_tiles*32} bytes).
Base de tiles: ${settings.base_tile}; teto do campo VDP: 2048 índices.
Compatível com índice VDP: ${fits?'SIM':'NÃO: excede 2048 índices; divida em bancos ou deduplique.'}
${limits.over_budget?'AVISO: acima do orçamento de VRAM informado.':''}

QUAL ARQUIVO USAR?
1) ${prefix}.png — imagem pronta para ver/editar/compartilhar.
2) ${prefix}.tiles.4bpp.bin — dados gráficos (32 bytes por tile, sem compressão).
3) ${prefix}.palettes.cram.be.bin — 64 cores CRAM, 128 bytes big-endian.
4) ${prefix}.map.attr.be.bin — mapa de atributos 16 bits big-endian; só existe
   quando o índice de tile cabe nos 11 bits (base + contagem <= 2048).
5) ${prefix}.res — declarações BIN para o compilador rescomp do SGDK,
   só gerado quando o tilemap é compatível.
6) ${prefix}.json — dimensões, índice base, limites e opções.
7) ${prefix}_tile_palettes.csv — inspecionar qual paleta cada tile utiliza.

PARA USAR NO SGDK:
- Copie os .bin e o .res para a pasta res/ do projeto.
- Adicione as três linhas do .res gerado ao res/resources.res do projeto
  (ou use o .res como recurso principal na configuração do seu makefile).
- No C, inclua o cabeçalho gerado pelo rescomp (resources.h ou equivalente).
- Carregue os tiles na VRAM a partir do índice ${settings.base_tile}.
- Carregue as quatro paletas na CRAM (respeitando as paletas já usadas no jogo).
- Escreva o tilemap com ${tx} colunas por ${ty} linhas no plano escolhido,
  respeitando as dimensões do plano e os índices reservados pelo jogo.
- Os .bin são dados brutos, NÃO uma ROM nem uma imagem SGDK IMAGE.
- CUIDADO: se o jogo usa HUD, sprites, planos ou framebuffer, eles também
  ocupam VRAM. O teto de 2048 é teórico, NÃO espaço livre garantido.
- Para uma ROM existente, o formato do conversor/engine pode ser diferente:
  integrar exige adaptar o loader ao formato do jogo.

OBS: PNG com tamanho arbitrário é válido para edição, mas uma imagem maior
que o plano de vídeo precisa ser dividida/rolada; a VDP não exibe automaticamente
uma imagem gigante de uma vez. Tiles idênticos e espelhados são deduplicados; substituições aproximadas são opcionais.
`}
root.StudioAssets=Object.freeze({exportFiles,hardwareData,cram,packed,planar,rasterTiles,optimize,validate,paletteImage,words,roundEven});
})(typeof globalThis!=='undefined'?globalThis:this);

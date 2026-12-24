const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
for(const f of ['pixel-renderer','studio-kernels','native-random','native-dither-tables','native-gamut','native-tiles','native-core','native-image'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'),{filename:f+'.js'});
const make=(w,h,pattern='gradient',seed=1)=>{const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;data.set(pattern==='transparent'?[0,0,0,0]:pattern==='flat'?[34,68,102,255]:[(x*5+seed*27)%256,(y*3+seed*17)%256,(x+y+seed*39)%256,pattern==='alpha'?(x+y)%256:255],i)}return {width:w,height:h,data}};
let ok=0,fail=0,failures=[];
function test(name,fn){const start=Date.now();try{fn();ok++;console.log('PASS',name,Date.now()-start+'ms')}catch(e){fail++;failures.push([name,e.message]);console.log('FAIL',name,e.message,Date.now()-start+'ms')}}
const src=make(844,311),base={width:304,height:112,resize:'LANCZOS',transparent:true,background:'#003300',palettes:3,colors:16,iterations:2,dither_strength:.68};
function run(img,opts){let p=StudioImage.resize(img,opts),r=StudioCore.quantize(p,opts);assert.equal(r.width,opts.width);assert.equal(r.height,opts.height);assert.equal(r.preview.length,r.width*r.height*4);assert(r.optimized.tiles.length>0);return r}
for(const [width,height] of [[304,112],[856,320],[844,311]])for(const fit_mode of ['canvas','contain','cover'])for(const keep_aspect of [false,true])test('size '+width+'x'+height+' '+fit_mode+' ratio='+keep_aspect,()=>run(src,{...base,width,height,fit_mode,keep_aspect}));
const dithers=['off','diagonal2','diagonal4','vertical2','vertical4','bayer2','bayer4','floyd','dbs','blue-noise','ostromoukhov','zhou-fang','yliluoma'];
for(const conversion of ['original','pairs','emerson'])for(const dither of dithers)for(const transparent of [false,true])test(conversion+'/'+dither+' alpha='+transparent,()=>run(make(48,32,'alpha'),{...base,width:48,height:32,conversion,dither,transparent}));
for(const pattern of ['flat','transparent','alpha','gradient'])for(const [width,height] of [[1,1],[7,13],[16,16],[48,32]])for(const palettes of [1,4])test(pattern+' '+width+'x'+height+' pal='+palettes,()=>run(make(width,height,pattern),{...base,width,height,palettes,fit_mode:'contain'}));
for(const [width,height] of [[256,448],[320,448],[304,112]])for(const fit_mode of ['canvas','contain','cover'])test('448i '+width+'x'+height+' '+fit_mode,()=>run(make(32,16),{...base,width,height,fit_mode,interlace:true}));
for(const resize of ['NEAREST','BILINEAR','BICUBIC','LANCZOS'])for(const pixel_aspect of [1,1.25,.8])test(resize+' PAR='+pixel_aspect,()=>run(src,{...base,width:80,height:32,resize,pixel_aspect}));
console.log('SUMMARY',ok,fail,JSON.stringify(failures));

assert.equal(ok,145);assert.equal(fail,4);assert.deepEqual(failures.map(x=>x[0]),['size 304x112 canvas ratio=false','448i 304x112 canvas','448i 304x112 contain','448i 304x112 cover']);

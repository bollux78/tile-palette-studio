/* Pixel preparation, separable resampling and PNG codec, without Canvas resampling. */
(function(root){'use strict';
const f=Math.fround,round=root.StudioPixels.roundEven,clip=x=>Math.max(0,Math.min(255,x));
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=data=>{let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const concat=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
async function stream(data,kind,decode=false){const pipe=new (decode?DecompressionStream:CompressionStream)(kind);return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(pipe)).arrayBuffer());}
function paeth(a,b,c){const p=a+b-c,x=Math.abs(p-a),y=Math.abs(p-b),z=Math.abs(p-c);return x<=y&&x<=z?a:y<=z?b:c;}
async function decodePNG(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let width,height,depth,type,interlace,palette,alpha;const chunks=[];
 for(let pos=8;pos+12<=bytes.length;){const n=view.getUint32(pos),tag=String.fromCharCode(...bytes.subarray(pos+4,pos+8));if(pos+n+12>bytes.length)throw Error('PNG truncado');const data=bytes.subarray(pos+8,pos+8+n);
  if(tag==='IHDR'){width=view.getUint32(pos+8);height=view.getUint32(pos+12);depth=data[8];type=data[9];interlace=data[12];}
  else if(tag==='PLTE')palette=data;else if(tag==='tRNS')alpha=data;else if(tag==='IDAT')chunks.push(data);else if(tag==='IEND')break;pos+=n+12;
 }
 if(!width||!height||width>8192||height>8192||width*height>16000000)throw Error('Dimensões inválidas (máximo 8192 por eixo e 16 MP).');
 const channels={0:1,2:3,3:1,4:2,6:4}[type];if(!channels||![1,2,4,8,16].includes(depth)||type===3&&!palette)throw Error('PNG não suportado');
 const raw=await stream(concat(chunks),'deflate',true),out=new Uint8ClampedArray(width*height*4),passes=interlace?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];let offset=0;
 for(const [x0,y0,dx,dy] of passes){const w=Math.max(0,Math.ceil((width-x0)/dx)),h=Math.max(0,Math.ceil((height-y0)/dy));if(!w||!h)continue;const stride=Math.ceil(w*channels*depth/8),bpp=Math.max(1,Math.ceil(channels*depth/8));let previous=new Uint8Array(stride);
  for(let y=0;y<h;y++){if(offset+stride+1>raw.length)throw Error('PNG truncado');const filter=raw[offset++],row=raw.slice(offset,offset+stride);offset+=stride;
   for(let i=0;i<stride;i++){const a=i>=bpp?row[i-bpp]:0,b=previous[i],c=i>=bpp?previous[i-bpp]:0;row[i]=(row[i]+(filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):filter===4?paeth(a,b,c):NaN))&255;}if(filter>4)throw Error('Filtro PNG inválido');
   const sample=k=>depth===16?(row[k*2]<<8)|row[k*2+1]:depth===8?row[k]:(row[Math.floor(k*depth/8)]>>(8-depth-(k*depth%8)))&((1<<depth)-1),to8=v=>depth===16?v>>8:depth===8?v:Math.round(v*255/((1<<depth)-1));
   for(let x=0;x<w;x++){const q=((y0+y*dy)*width+x0+x*dx)*4,k=x*channels;let r,g,b,a=255;
    if(type===3){const index=sample(k);r=palette[index*3];g=palette[index*3+1];b=palette[index*3+2];a=alpha&&index<alpha.length?alpha[index]:255;}
    // Preserve production Pillow 10.2's import policy: 16-bit grayscale clips
    // numeric samples to 255; multichannel 16-bit PNGs use their high bytes.
    // Its tRNS promotion compares converted 8-bit channels with low tRNS bytes,
    // including sub-byte grayscale. Keep this legacy behavior for exact migration.
    else if(type===0||type===4){const v=sample(k);r=g=b=type===0&&depth===16?Math.min(255,v):to8(v);if(type===4)a=to8(sample(k+1));else if(alpha&&r===alpha[1])a=0;}
    else {const rr=sample(k),gg=sample(k+1),bb=sample(k+2);r=to8(rr);g=to8(gg);b=to8(bb);if(type===6)a=to8(sample(k+3));else if(alpha&&r===alpha[1]&&g===alpha[3]&&b===alpha[5])a=0;}out.set([r,g,b,a],q);
   }previous=row;
  }
 }return {width,height,data:out};
}
async function decode(bytes){
 if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)return decodePNG(bytes);
 const bitmap=await createImageBitmap(new Blob([bytes]),{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'none'});try{if(bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>16000000)throw Error('Imagem maior que 16 MP.');const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);return {width:bitmap.width,height:bitmap.height,data:ctx.getImageData(0,0,bitmap.width,bitmap.height).data};}finally{bitmap.close();}
}
function cleanup(image,strength){
 const {width:w,height:h,data}=image,out=new Uint8ClampedArray(data),guide=new Uint8Array(w*h*3),sig=[f(6+18*strength),f(10+32*strength),f(10+32*strength)];
 // Pillow's RGB→YCbCr guide uses independently rounded 6-bit lookup
 // contributions (negative entries truncate after adding .5), then shifts.
 // A rounded floating matrix changes the bilateral classification by 1 level.
 const component=(value,coefficient)=>Math.trunc(value*coefficient*64+.5);
 for(let i=0;i<w*h;i++){const r=data[i*4],g=data[i*4+1],b=data[i*4+2];guide[i*3]=(component(r,.299)+component(g,.587)+component(b,.114))>>6;guide[i*3+1]=((component(r,-.16874)+component(g,-.33126)+32*b)>>6)+128;guide[i*3+2]=((32*r+component(g,-.41869)+component(b,-.08131))>>6)+128;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,total=[0,0,0];let sum=0;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const j=Math.max(0,Math.min(h-1,y+dy))*w+Math.max(0,Math.min(w-1,x+dx));let distance=0;for(let c=0;c<3;c++){const d=f((guide[j*3+c]-guide[i*3+c])/sig[c]);distance=f(distance+f(d*d));}const weight=f(f(Math.exp(f(f(-.5*distance)-f((dx*dx+dy*dy)/4.5))))*f(data[j*4+3]/255));sum=f(sum+weight);for(let c=0;c<3;c++)total[c]=f(total[c]+f(data[j*4+c]*weight));}
  for(let c=0;c<3;c++){const original=data[i*4+c],smooth=sum>0?f(total[c]/sum):original;out[i*4+c]=clip(round(f(original+f(f(smooth-original)*f(strength)))));}
 }return {width:w,height:h,data:out};
}
function prepare(image,edits={}){
 let src=image;const clean=Number(edits.jpeg_cleanup||0);if(!Number.isFinite(clean)||clean<0||clean>1)throw Error('Intensidade de redução de artefatos inválida.');if(clean)src=cleanup(src,clean);
 let {width,height,data}=src;const box=edits.crop;if(box){if(box.length!==4||!box.every(Number.isInteger)||box[0]<0||box[1]<0||box[2]>width||box[3]>height||box[2]<=box[0]||box[3]<=box[1])throw Error('Recorte fora dos limites da imagem original.');const nw=box[2]-box[0],nh=box[3]-box[1],cropped=new Uint8ClampedArray(nw*nh*4);for(let y=0;y<nh;y++)cropped.set(data.subarray(((y+box[1])*width+box[0])*4,((y+box[1])*width+box[2])*4),y*nw*4);width=nw;height=nh;data=cropped;}else data=new Uint8ClampedArray(data);
 function blend(base,factor){for(let i=0;i<width*height;i++)for(let c=0;c<3;c++){const j=i*4+c,b=typeof base==='number'?base:base[j];data[j]=clip(Math.trunc(f(b+f(f(data[j]-b)*f(factor)))));}}
 for(const [key,max] of [['brightness',2],['contrast',2],['sharpness',3]]){const factor=Number(edits[key]??1);if(!Number.isFinite(factor)||factor<0||factor>max)throw Error('Ajuste de imagem inválido: '+key);if(factor===1)continue;
  if(key==='brightness')blend(0,factor);else if(key==='contrast'){let sum=0;for(let i=0;i<width*height;i++)sum+=(data[i*4]*19595+data[i*4+1]*38470+data[i*4+2]*7471+32768)>>16;blend(Math.floor(sum/(width*height)+.5),factor);}
  else{const smooth=new Uint8ClampedArray(data);for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++)for(let c=0;c<3;c++){let sum=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)sum+=data[((y+dy)*width+x+dx)*4+c]*(dx===0&&dy===0?5:1);smooth[(y*width+x)*4+c]=clip(Math.floor(sum/13+.5));}blend(smooth,factor);}
 }return {width,height,data};
}
const filters={BILINEAR:[1,x=>Math.max(0,1-Math.abs(x))],BICUBIC:[2,x=>{x=Math.abs(x);return x<1?((1.5*x-2.5)*x)*x+1:x<2?((-.5*x+2.5)*x-4)*x+2:0;}],LANCZOS:[3,x=>{if(x===0)return 1;if(x<=-3||x>=3)return 0;const a=x*Math.PI;return Math.sin(a)/a*Math.sin(a/3)/(a/3);} ]};
function coefficients(input,output,start,end,method){start=f(start);end=f(end);const [support,filter]=filters[method],scale=f(end-start)/output,fs=Math.max(1,scale),radius=support*fs,result=[];
 for(let x=0;x<output;x++){const center=start+(x+.5)*scale,min=Math.max(0,Math.floor(center-radius+.5)),max=Math.min(input,Math.floor(center+radius+.5)),weights=[];let total=0;for(let i=min;i<max;i++){const weight=filter((i+.5-center)/fs);weights.push(weight);total+=weight;}result.push({min,weights:Int32Array.from(weights,v=>Math.trunc(v/total*4194304+(v<0?-.5:.5)))});}return result;
}
function resample(image,w,h,method='LANCZOS',box=[0,0,image.width,image.height]){
 const {width:sw,height:sh,data}=image;if(!['NEAREST',...Object.keys(filters)].includes(method))throw Error('Redimensionamento inválido');
 if(w===sw&&h===sh&&box.every((v,i)=>v===[0,0,sw,sh][i]))return {width:w,height:h,data:data.slice()};
 const out=new Uint8ClampedArray(w*h*4);
 if(method==='NEAREST'){for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sx=Math.min(sw-1,Math.max(0,Math.floor(box[0]+(x+.5)*(box[2]-box[0])/w))),sy=Math.min(sh-1,Math.max(0,Math.floor(box[1]+(y+.5)*(box[3]-box[1])/h)));out.set(data.subarray((sy*sw+sx)*4,(sy*sw+sx+1)*4),(y*w+x)*4);}return {width:w,height:h,data:out};}
 const premultiplied=new Uint8Array(data.length);for(let i=0;i<sw*sh;i++){const a=data[i*4+3];for(let c=0;c<3;c++)premultiplied[i*4+c]=Math.floor((data[i*4+c]*a+127)/255);premultiplied[i*4+3]=a;}
 const horizontal=coefficients(sw,w,box[0],box[2],method),vertical=coefficients(sh,h,box[1],box[3],method),temp=new Uint8Array(w*sh*4);
 for(let y=0;y<sh;y++)for(let x=0;x<w;x++){const {min,weights}=horizontal[x];for(let c=0;c<4;c++){let sum=2097152;for(let k=0;k<weights.length;k++)sum+=premultiplied[(y*sw+min+k)*4+c]*weights[k];temp[(y*w+x)*4+c]=clip(Math.floor(sum/4194304));}}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const {min,weights}=vertical[y];for(let c=0;c<4;c++){let sum=2097152;for(let k=0;k<weights.length;k++)sum+=temp[((min+k)*w+x)*4+c]*weights[k];out[(y*w+x)*4+c]=clip(Math.floor(sum/4194304));}}
 for(let i=0;i<w*h;i++){const a=out[i*4+3];if(a&&a!==255)for(let c=0;c<3;c++)out[i*4+c]=Math.min(255,Math.floor(out[i*4+c]*255/a));}return {width:w,height:h,data:out};
}
function resize(image,options){
 const {width:w,height:h,keep_aspect:keep=true,pixel_aspect:par=1,fit_mode:fit='contain',resize:method='LANCZOS',background='#000000',transparent=false}=options;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>16000000)throw Error('Dimensões inválidas para redimensionamento.');if(!Number.isFinite(par)||par<.25||par>4)throw Error('Aspecto de pixel inválido.');if(!['canvas','contain','cover'].includes(fit))throw Error('Ajuste ao quadro inválido.');
 let fitted;
 if(fit==='canvas'){
  if(image.width<=w&&image.height<=h)fitted=image;
  else if(keep){const scale=Math.min(w*par/image.width,h/image.height);fitted=resample(image,Math.min(w,Math.max(1,round(image.width*scale/par))),Math.min(h,Math.max(1,round(image.height*scale))),method);}
  else throw Error('A imagem não cabe sem redimensionar. Ative Manter proporção para reduzir até caber, ou aumente largura/altura.');
 }
 else if(keep&&fit==='cover'){const ratio=w*par/h;let box;if(image.width/image.height>ratio){const cw=image.height*ratio;box=[(image.width-cw)/2,0,(image.width+cw)/2,image.height];}else {const ch=image.width/ratio;box=[0,(image.height-ch)/2,image.width,(image.height+ch)/2];}fitted=resample(image,w,h,method,box);}
 else if(keep){const scale=Math.min(w*par/image.width,h/image.height),rw=Math.min(w,Math.max(1,round(image.width*scale/par))),rh=Math.min(h,Math.max(1,round(image.height*scale)));fitted=resample(image,rw,rh,method);}
 else fitted=resample(image,w,h,method);
 const data=new Uint8ClampedArray(w*h*4),bg=root.StudioCore.hex(background),px=Math.floor((w-fitted.width)/2),py=Math.floor((h-fitted.height)/2);
 if(!transparent)for(let i=0;i<w*h;i++)data.set([...bg,255],i*4);
 for(let y=0;y<fitted.height;y++)for(let x=0;x<fitted.width;x++){const i=(y*fitted.width+x)*4,j=((y+py)*w+x+px)*4;if(transparent)data.set(fitted.data.subarray(i,i+4),j);else {const a=fitted.data[i+3];for(let c=0;c<3;c++)data[j+c]=Math.floor((fitted.data[i+c]*a+bg[c]*(255-a)+127)/255);data[j+3]=255;}}
 return {width:w,height:h,data};
}
function chunk(tag,data){const t=new TextEncoder().encode(tag),out=new Uint8Array(data.length+12),view=new DataView(out.buffer);view.setUint32(0,data.length);out.set(t,4);out.set(data,8);view.setUint32(data.length+8,crc32(out.subarray(4,data.length+8)));return out;}
async function png(image){const {width,height,data}=image,head=new Uint8Array(13),v=new DataView(head.buffer);v.setUint32(0,width);v.setUint32(4,height);head[8]=8;head[9]=6;const stride=width*4,rows=new Uint8Array(height*(stride+1));
 for(let y=0;y<height;y++){const row=data.subarray(y*stride,(y+1)*stride),prev=y?data.subarray((y-1)*stride,y*stride):new Uint8Array(stride);let best=Infinity,bestRow;
  for(let filter=0;filter<5;filter++){const candidate=new Uint8Array(stride+1);candidate[0]=filter;let score=0;for(let i=0;i<stride;i++){const a=i>=4?row[i-4]:0,b=prev[i],c=i>=4?prev[i-4]:0,d=(row[i]-(filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c)))&255;candidate[i+1]=d;score+=Math.abs(d<128?d:d-256);}if(score<best){best=score;bestRow=candidate;}}
  rows.set(bestRow,y*(stride+1));
 }return concat([Uint8Array.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',await stream(rows,'deflate')),chunk('IEND',new Uint8Array())]);
}
root.StudioImage={decode,decodePNG,prepare,cleanup,resize,resample,png,crc32,concat,stream};if(typeof module==='object')module.exports=root.StudioImage;
})(globalThis);


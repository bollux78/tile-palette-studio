'use strict';
const assert=require('assert/strict'),p=require('../mdread/presets.js');
const pal=Array.from({length:16},(_,i)=>[i%8,Math.floor(i/2)%8,(7-i%8)]);pal[0]=[0,0,0];
const hex=c=>c.map(v=>Math.round(v*255/7).toString(16).padStart(2,'0')).join('').toUpperCase(),colors=pal.map(hex);
assert.deepEqual(p.parse(colors.join('\n')).palette,pal);assert.deepEqual(p.parse(colors.map(c=>'#'+c).join('\n')).palette,pal);
assert.deepEqual(p.parse('GIMP Palette\nName: Heretic\nColumns: 16\n'+pal.map(c=>c.map(v=>Math.round(v*255/7)).join(' ')).join('\n')).palette,pal);
const settings={profile:'mixed',wall:{mix:99,max:7,dither:'fs',amount:78,order:'stripe'},flat:{mix:84,max:6,dither:'none',amount:0,order:'stripe'},sky:{mix:90,max:5,dither:'bayer2',amount:34,order:'detail'},sprite:{mix:87,max:6,dither:'dbs',amount:93,order:'detail',passes:5},image:{brightness:114,contrast:92}};
const env='MDREAD_PAL="'+colors.slice(1).map((c,i)=>(i+1)+'='+c).join(';')+'"\nMDREAD_QUANT='+JSON.stringify(settings)+'\nMDREAD_WALL_Y=full\nMDREAD_WALL_SAMPLE=point';
const imported=p.parse(env,pal);assert.deepEqual(imported.palette,pal);assert.deepEqual(imported.settings,settings);assert.equal(imported.wallres,'full-point');
const preset={format:'mdread-studio-preset',version:1,colorSpace:'rgb3',palette:pal,settings,locks:Array(16).fill(true),iterations:17,wallres:'full-point',view:{tab:'graphics',zoom:'3',lights:'all',display:'both',native:false,smoothing:true,smoothmode:'linear',smoothstrength:54,inventory:'all',search:'WAND'}};
const out=p.parse(JSON.stringify(preset));for(const k of ['palette','settings','locks','iterations','wallres','view'])assert.deepEqual(out[k],preset[k]);
for(const bad of ['garbage','[]','{"settings":{}}',JSON.stringify({...preset,colorSpace:'unknown'}),JSON.stringify({...preset,version:999}),JSON.stringify({...preset,locks:[true]}),JSON.stringify({...preset,settings:{wall:{mix:101}}}),JSON.stringify({...preset,settings:{sprite:{dither:'javascript:bad'}}}),colors.slice(1).join('\n'),'MDREAD_PAL="1=GGGGGG"','MDREAD_PAL="1=FFFFFF;1=000000"'])assert.throws(()=>p.parse(bad,pal));
for(const [w,h] of [[160,10],[10,160],[40,40]]){const data=new Uint8ClampedArray(w*h*4),cols=w>=h*4?16:h>=w*4?1:4,rows=16/cols;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=Math.floor(y/(h/rows))*cols+Math.floor(x/(w/cols));data.set([...pal[i].map(v=>Math.round(v*255/7)),255],(y*w+x)*4);}assert.deepEqual(p.fromPixels({width:w,height:h,data}).palette,pal);}
console.log('MDread preset/ENV/GPL/HEX/PNG parsing, parameter validation and exact palette order PASS');

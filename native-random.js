/* NumPy's PCG64 stream for the Studio's fixed seed 42; no runtime dependency. */
(function(root){'use strict';
const mask=(1n<<128n)-1n,mask64=(1n<<64n)-1n,mult=47026247687942121848144207491837523525n;
class Random{
 constructor(seed=42){if(seed!==42)throw Error('Seed nativo disponível: 42');this.state=274674114334540486603088602300644985544n;this.inc=332724090758049132448979897138935081983n;this.half=null;this.byteWord=0;this.bytes=0;}
 raw(){this.state=(this.state*mult+this.inc)&mask;const v=((this.state>>64n)^this.state)&mask64,r=this.state>>122n;return ((v>>r)|(v<<((-r)&63n)))&mask64;}
 uint32(){if(this.half!==null){const v=this.half;this.half=null;return v;}const v=this.raw();this.half=Number(v>>32n);return Number(v&0xffffffffn);}
 random(){return Number(this.raw()>>11n)/9007199254740992;}
 integer(n){if(n<=1)return 0;const threshold=(4294967296-n)%n;let m=this.uint32()*n,lo=m%4294967296;while(lo<threshold){m=this.uint32()*n;lo=m%4294967296;}return Math.floor(m/4294967296);}
 choice(weights){let sum=0;for(const w of weights)sum+=w;if(!(sum>0))return this.integer(weights.length);const q=this.random();let acc=0;for(let i=0;i<weights.length;i++){acc+=weights[i]/sum;if(q<acc)return i;}return weights.length-1;}
 noise(count){const out=new Uint8Array(count);let word=0,remaining=0;for(let i=0;i<count;i++){if(!remaining){word=this.uint32();remaining=4;}out[i]=(word&255)>>1;word>>>=8;remaining--;}return out;}
}
function sum(a,start=0,n=a.length-start){if(n<8){let r=0;for(let i=0;i<n;i++)r=Math.fround(r+a[start+i]);return r;}if(n<=128){const r=Array.from(a.subarray(start,start+8));let i=8;for(;i<n-(n%8);i+=8)for(let j=0;j<8;j++)r[j]=Math.fround(r[j]+a[start+i+j]);let v=Math.fround(Math.fround(Math.fround(r[0]+r[1])+Math.fround(r[2]+r[3]))+Math.fround(Math.fround(r[4]+r[5])+Math.fround(r[6]+r[7])));for(;i<n;i++)v=Math.fround(v+a[start+i]);return v;}let m=Math.floor(n/2);m-=m%8;return Math.fround(sum(a,start,m)+sum(a,start+m,n-m));}
root.StudioRandom={Random,sum};if(typeof module==='object')module.exports=root.StudioRandom;
})(globalThis);

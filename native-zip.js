/* Standard ZIP, UTF-8 filenames and CRC32; browser-native DEFLATE when useful. */
(function(root){'use strict';
async function zip(files){const chunks=[],directory=[];let offset=0;const enc=new TextEncoder();
 for(const [name,value] of Object.entries(files)){const filename=enc.encode(name),data=typeof value==='string'?enc.encode(value):new Uint8Array(value);let payload=data,method=0;
  if(data.length>32){try{const z=await root.StudioImage.stream(data,'deflate');const raw=z.subarray(2,z.length-4);if(raw.length<data.length){payload=raw;method=8;}}catch{/* Stored ZIP remains universally readable. */}}
  const crc=root.StudioImage.crc32(data),head=new Uint8Array(30+filename.length),v=new DataView(head.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(8,method,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,payload.length,true);v.setUint32(22,data.length,true);v.setUint16(26,filename.length,true);head.set(filename,30);
  const central=new Uint8Array(46+filename.length),c=new DataView(central.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(10,method,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,payload.length,true);c.setUint32(24,data.length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);central.set(filename,46);
  chunks.push(head,payload);directory.push(central);offset+=head.length+payload.length;
 }
 const dir=root.StudioImage.concat(directory),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,dir.length,true);e.setUint32(16,offset,true);return root.StudioImage.concat([...chunks,dir,end]);
}
root.StudioZip={zip};if(typeof module==='object')module.exports=root.StudioZip;
})(globalThis);

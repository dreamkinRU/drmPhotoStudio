import {encodeStraightPng} from './hair-lab.mjs';

const labels=['background','hair','body-skin','face-skin','clothes','others'];
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
async function crc32(blob){let c=0xffffffff;const reader=blob.stream().getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;for(const b of value)c=crcTable[(c^b)&255]^(c>>>8);}}finally{reader.releaseLock();}return (c^0xffffffff)>>>0;}
function header(n){const a=new Uint8Array(n),v=new DataView(a.buffer);return {a,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)};}
export async function makeDiagnosticZip(entries){
 const parts=[],central=[],names=new Set();let offset=0,centralSize=0;
 if(entries.length>65535)throw RangeError('Too many ZIP entries');
 for(const [name,blob] of entries){
  if(!/^[a-zA-Z0-9._/-]+$/.test(name)||name.startsWith('/')||name.split('/').includes('..')||names.has(name))throw Error('Invalid ZIP entry');names.add(name);
  const b=new TextEncoder().encode(name),size=blob.size,crc=await crc32(blob);if(b.length>65535||size>0xffffffff||offset+30+b.length+size>0xffffffff)throw RangeError('ZIP32 size');
  const l=header(30);l.u32(0,0x04034b50);l.u16(4,20);l.u16(12,33);l.u32(14,crc);l.u32(18,size);l.u32(22,size);l.u16(26,b.length);
  const c=header(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(14,33);c.u32(16,crc);c.u32(20,size);c.u32(24,size);c.u16(28,b.length);c.u32(42,offset);
  parts.push(l.a,b,blob);central.push(c.a,b);offset+=30+b.length+size;centralSize+=46+b.length;
 }
 if(offset+centralSize+22>0xffffffff)throw RangeError('ZIP32 size');
 const e=header(22);e.u32(0,0x06054b50);e.u16(8,entries.length);e.u16(10,entries.length);e.u32(12,centralSize);e.u32(16,offset);
 return new Blob([...parts,...central,e.a],{type:'application/zip'});
}
function rgbaMask(plane,w,h,stride=1,channel=0){
 if(plane.length!==w*h*stride)throw RangeError('Diagnostic mask dimensions');const out=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){const k=i*4;out[k]=out[k+1]=out[k+2]=plane[i*stride+channel];out[k+3]=255;}return out;
}
export async function buildDiagnosticZip({file,source,current,initial,d74,cplus,d72,inputAlpha,masks,w,h,meta}){
 if(!file||!masks?.hair)throw Error('Diagnostic capture missing');
 const entries=[],add=(name,blob)=>entries.push([name,blob]);
 const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif','image/bmp':'bmp','image/heic':'heic','image/heif':'heif'})[file.type]||'bin';
 add('original.'+ext,file);
 const png=async(name,pixels,W=w,H=h)=>{if(pixels)add(name,await encodeStraightPng(pixels,W,H));};
 const mask=async(name,plane,W=w,H=h,stride=1,channel=0)=>{if(plane)await png(name,rgbaMask(plane,W,H,stride,channel),W,H);};
 await png('source-processing.png',source);await png('result-current.png',current);await png('result-initial.png',initial);
 await png('reference-d74.png',d74);await png('reference-cplus.png',cplus);await png('reference-d72.png',d72);
 await mask('masks/input-alpha.png',inputAlpha);await mask('masks/result-alpha.png',current,w,h,4,3);await mask('masks/hair-segmenter.png',masks.hair,w,h,4);
 const {global,local,roi,regionalClass}=masks;
 if(global||local){if(global?.length!==6||local?.length!==6||!roi||roi.x<0||roi.y<0||roi.width<1||roi.height<1||roi.x+roi.width>w||roi.y+roi.height>h)throw Error('Incomplete semantic capture');
  for(let i=0;i<labels.length;i++){await mask('masks/global-'+labels[i]+'.png',global[i]);await mask('masks/roi-'+labels[i]+'.png',local[i],roi.width,roi.height);}
  await mask('masks/regional-class.png',regionalClass);
 }
 const manifest={schema:'drmPhotoStudio.diagnostic.v1',width:w,height:h,original:{entry:'original.'+ext,mime:file.type||null,bytes:file.size,exactBytes:true},semantic:{labels,roi:roi||null,complete:!!(global&&local),confidence:'uint8 0..255, opaque grayscale PNG; ROI coordinates refer to source-processing.png',regionalClass:'0=unselected, 1=candidate, 2=protected'},pixels:'Straight RGBA PNG; source-processing uses decoded/resized canvas; original bytes are unchanged',...meta,entries:entries.map(([name,blob])=>({name,bytes:blob.size}))};
 add('manifest.json',new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}));return makeDiagnosticZip(entries);
}

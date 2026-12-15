import assert from 'node:assert/strict';
import {refineMatte,refineObjectMatte,removeHairSpill} from '../matte-refinement.mjs';
function pixel(rgb,alpha=255){return [...rgb,alpha];}
const src=new Uint8ClampedArray([...pixel([255,255,255]),...pixel([150,150,150]),...pixel([20,20,20])]);
const mask=new Uint8Array([0,128,255]),old=new Uint8ClampedArray(src);
const out=refineMatte(src,mask,3,1);
assert.deepEqual(src,old,'inputs must remain unchanged');
assert.equal(out[3],0);
assert.deepEqual([...out.slice(8)],[20,20,20,255]);
assert.ok(out[7]>=119&&out[7]<=137,'alpha correction bounded');
assert.deepEqual([...refineMatte(new Uint8ClampedArray([100,80,60,255]),new Uint8Array([50]),1,1)],[100,80,60,50],'isolated fine hair preserved');
assert.deepEqual([...refineMatte(new Uint8ClampedArray([10,20,30,100]),new Uint8Array([128]),1,1)],[10,20,30,50],'original transparency preserved');
assert.throws(()=>refineMatte(src,mask,0,1),RangeError);
assert.throws(()=>refineMatte(src,new Uint8Array(2),3,1),RangeError);
const w=120,h=80,rgba=new Uint8ClampedArray(w*h*4),m=new Uint8Array(w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=4*i,inside=x>=20&&x<100&&y>=10&&y<70;
  m[i]=inside?255:0;rgba[k]=inside?45:245;rgba[k+1]=inside?55:245;rgba[k+2]=inside?65:245;rgba[k+3]=255;
}
const large=refineMatte(rgba,m,w,h);
assert.equal(large[(35*w+50)*4+3],255);
assert.equal(large[(35*w+2)*4+3],0);
console.log('Adaptive Edge v3 regression PASS');

// Source-resolution stress test: preserve hard interior/exterior and record cost.
const sw=4000,sh=3000,sn=sw*sh,sr=new Uint8ClampedArray(sn*4),sm=new Uint8Array(sn);
for(let i=0;i<sn;i++){const inside=i%sw>1000&&i%sw<3000;sm[i]=inside?255:0;sr[i*4]=sr[i*4+1]=sr[i*4+2]=inside?30:240;sr[i*4+3]=255;}
const start=performance.now(),so=refineMatte(sr,sm,sw,sh);assert.equal(so.length,sn*4);assert.equal(so[3],0);assert.equal(so[2000*4+3],255);console.log('12MP synthetic timing ms',performance.now()-start,'memory',JSON.stringify(process.memoryUsage()));

// Known composite: dark strand on white, alpha 0.1. Preserve coverage while removing spill.
const hairSrc=new Uint8ClampedArray([255,255,255,255,232,232,232,255,25,25,25,255]);
const hairOut=refineMatte(hairSrc,new Uint8Array([0,26,255]),3,1);
assert.ok(hairOut[7]>=17&&hairOut[7]<=35,'fine strand alpha retained');
assert.ok(hairOut[4]<100,'low-alpha white spill removed');
assert.equal(hairOut[3],0);assert.equal(hairOut[11],255);
console.log('Low-alpha decontamination regression PASS');

// Fixed trimap must not invent disconnected foreground in a hard background.
const flat=new Uint8ClampedArray([255,255,255,255,25,25,25,255,255,255,255,255]);assert.equal(refineMatte(flat,new Uint8Array([0,255,0]),3,1)[11],0);

assert.deepEqual(refineMatte(rgba,m,w,h),refineObjectMatte(rgba,m,w,h),'hard object baseline byte identical');

assert.ok(removeHairSpill([110,100,90],[30,20,10],[230,220,210])[0]<40,'light spill removed');
assert.deepEqual(removeHairSpill([30,20,10],[30,20,10],[230,220,210]),[30,20,10]);
assert.deepEqual(removeHairSpill([220,210,200],[230,220,210],[30,20,10]),[220,210,200]);

 // Multi-strand trimap regression: an actual Laplacian solve must modify only
 // uncertain textured alpha while keeping definite foreground/background fixed.
 const hw=120,hh=120,hn=hw*hh,hr=new Uint8ClampedArray(hn*4),hm=new Uint8Array(hn);
 for(let y=0;y<hh;y++)for(let x=0;x<hw;x++){
  let a=0;if(y>75)a=1;else if(x>15&&x<100){const p=x%12;a=p===2||p===3?.6:p===4||p===5?.25:p===6||p===7?.95:0;}
  const k=4*(y*hw+x);hm[y*hw+x]=Math.round(255*a);
  for(let c=0;c<3;c++)hr[k+c]=Math.round(235*(1-a)+30*a);
  hr[k+3]=255;
 }
 const hf=refineMatte(hr,hm,hw,hh),ho=refineObjectMatte(hr,hm,hw,hh);
 let alphaChanges=0;
 for(let i=0;i<hn;i++){if(hf[4*i+3]!==ho[4*i+3])alphaChanges++;if(hm[i]===0||hm[i]===255)assert.equal(hf[4*i+3],ho[4*i+3],'trimap constraints preserved');}
 assert.ok(alphaChanges>20,'closed-form matting must solve textured partial-alpha regions');
 console.log('Closed-form hair Laplacian synthetic PASS',alphaChanges);

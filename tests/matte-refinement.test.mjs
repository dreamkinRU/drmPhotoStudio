import assert from 'node:assert/strict';
import {refineMatte} from '../matte-refinement.mjs';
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

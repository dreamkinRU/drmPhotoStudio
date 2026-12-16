// Conservative C+ synthetic invariants. Does not claim visual improvement.
import assert from 'node:assert/strict';
import {applyApprovedHairRgb,applyExperimentalHairRgb} from '../hair-dehalo.mjs';
const w=80,h=80,n=w*h;
const before=new Uint8ClampedArray(n*4),original=new Uint8ClampedArray(n*4),mask=new Uint8ClampedArray(n*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const k=4*(y*w+x);
 const hair=x>=25&&x<=48&&y>=10&&y<=70,edge=(x===25||x===48)&&hair;
 const alpha=hair?(edge?96:255):0;
 for(let c=0;c<3;c++){
  before[k+c]=hair?(edge?180:35):245;
  original[k+c]=hair?(edge?180:35):245;
  mask[k+c]=hair?220:0;
 }
 before[k+3]=alpha;
 original[k+3]=255;
 mask[k+3]=255;
}
const old=new Uint8ClampedArray(before),source=new Uint8ClampedArray(original),hair=new Uint8ClampedArray(mask);
const base=applyApprovedHairRgb(before,original,mask,w,h);
const result=applyExperimentalHairRgb(before,original,mask,w,h);
assert.deepEqual(before,old,'immutable baseline');
assert.deepEqual(original,source,'immutable original RGB');
assert.deepEqual(mask,hair,'immutable confidence mask');
assert.equal(result.metrics.alphaChanged,0);
let alpha=0,opaque=0,transparent=0,outside=0,rgbDiff=0;
for(let i=0;i<n;i++){
 const k=i*4;
 if(result.pixels[k+3]!==base.pixels[k+3])alpha++;
 if(result.pixels[k]!==base.pixels[k]||result.pixels[k+1]!==base.pixels[k+1]||result.pixels[k+2]!==base.pixels[k+2]){
  rgbDiff++;
  if(base.pixels[k+3]>=250)opaque++;
  if(base.pixels[k+3]<=5)transparent++;
  if(mask[k]<42)outside++;
 }
}
assert.deepEqual({alpha,opaque,transparent,outside},{alpha:0,opaque:0,transparent:0,outside:0});
assert.equal(rgbDiff,result.metrics.additionalRgbChanged);
assert.throws(()=>applyExperimentalHairRgb(before,new Uint8ClampedArray(3),mask,w,h),RangeError);
console.log('Hair C+ isolated RGB freeze PASS',JSON.stringify({vsApprovedRgbChanged:rgbDiff,...result.metrics}));

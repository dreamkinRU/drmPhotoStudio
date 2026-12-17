import assert from "node:assert/strict";
import {refineLocalHairBackground} from "../hair-local-bg-refine.mjs";
const w=9,h=9,n=w*h,rgba=new Uint8ClampedArray(n*4),source=new Uint8ClampedArray(n*4),hair=new Uint8ClampedArray(n*4);
for(let i=0;i<n;i++){const k=4*i;rgba[k]=rgba[k+1]=rgba[k+2]=220;rgba[k+3]=0;source[k]=source[k+1]=source[k+2]=220;source[k+3]=255;}
const fg=4*w+3,bg=4*w+5,edge=4*w+4;
for(let c=0;c<3;c++){rgba[4*fg+c]=source[4*fg+c]=35;source[4*bg+c]=220;source[4*edge+c]=128;}
rgba[4*fg+3]=255;hair[4*fg]=255;rgba[4*bg+3]=0;rgba[4*edge+3]=210;hair[4*edge]=80;
const result=refineLocalHairBackground(rgba,source,hair,w,h);
assert.ok(result.pixels[4*edge+3]<210,"beige contamination must lower uncertain alpha");
assert.equal(result.pixels[4*fg+3],255,"definite foreground alpha invariant");
assert.equal(result.pixels[4*bg+3],0,"definite background alpha invariant");
assert.ok(result.metrics.alphaChanged>0&&result.metrics.rgbChanged>0,"alpha and RGB refinement");
hair[4*edge]=220;
const strand=refineLocalHairBackground(rgba,source,hair,w,h);
assert.equal(strand.pixels[4*edge+3],210,"high-confidence strand protected");
assert.throws(()=>refineLocalHairBackground(rgba,source,new Uint8ClampedArray(4),w,h),RangeError);
console.log("D6 local background / strand protection PASS",result.metrics);

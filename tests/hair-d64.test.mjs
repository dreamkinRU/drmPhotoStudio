import assert from "node:assert/strict";
import {refineHairResidualAlpha} from "../hair-local-bg-refine.mjs";
const w=11,h=11,n=w*h,rgba=new Uint8ClampedArray(n*4),src=new Uint8ClampedArray(n*4),mask=new Uint8ClampedArray(n*4);
for(let i=0;i<n;i++){const k=4*i;rgba[k]=rgba[k+1]=rgba[k+2]=src[k]=src[k+1]=src[k+2]=230;rgba[k+3]=0;src[k+3]=255;}
const fg=5*w+2,bg=5*w+8,patch=5*w+5,strand=3*w+5;
for(let c=0;c<3;c++){src[4*fg+c]=rgba[4*fg+c]=30;src[4*patch+c]=src[4*strand+c]=130;}
rgba[4*fg+3]=255;mask[4*fg]=255;rgba[4*bg+3]=0;
rgba[4*patch+3]=220;mask[4*patch]=80;
rgba[4*strand+3]=210;mask[4*strand]=100;
for(const dx of [-1,1]){const k=4*(strand+dx);src[k]=src[k+1]=src[k+2]=35;}
const r=refineHairResidualAlpha(rgba,src,mask,w,h);
assert.ok(r.pixels[4*patch+3]<220,"light residual alpha should be reduced");
assert.equal(r.pixels[4*strand+3],210,"bright fine strand alpha must be protected");
for(let i=0;i<n;i++)for(let c=0;c<3;c++)assert.equal(r.pixels[4*i+c],rgba[4*i+c],`RGB byte ${4*i+c} must remain unchanged`);
assert.equal(r.pixels[4*fg+3],255,"opaque foreground alpha invariant");
assert.equal(r.pixels[4*bg+3],0,"transparent background alpha invariant");
assert.equal(r.metrics.rgbChanged,0);
assert.throws(()=>refineHairResidualAlpha(rgba,src,new Uint8ClampedArray(4),w,h),RangeError);
console.log("D6.4 residual alpha / bright strand / RGB invariants PASS",r.metrics);

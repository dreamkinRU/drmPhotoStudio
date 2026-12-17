import test from 'node:test';import assert from 'node:assert/strict';import {writableRegion,officialTrimap,mergeAlpha,reconstruct,verifyFreeze} from '../neural-d723.mjs';
test('trimap and F/B preserve immutable pixels',()=>{const w=96,h=96,n=w*h,raw=new Uint8Array(n),source=new Uint8ClampedArray(4*n),ref=new Uint8ClampedArray(4*n),hair=new Uint8ClampedArray(4*n),g=Array.from({length:6},()=>new Uint8Array(n)),l=Array.from({length:6},()=>new Uint8Array(n));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,r=Math.hypot(x-48,y-40),a=Math.round(Math.max(0,Math.min(1,(34-r)/12))*255),hh=r<38?220:0;raw[i]=a;g[0][i]=l[0][i]=255-hh;g[1][i]=l[1][i]=hh;hair[4*i]=hh;if(x>=44&&x<54&&y>=60&&y<75)g[2][i]=l[2][i]=255;for(let c=0;c<3;c++)source[4*i+c]=ref[4*i+c]=Math.round(a/255*[65,42,24][c]+(1-a/255)*[240,235,219][c]);source[4*i+3]=255;ref[4*i+3]=a}
 const ids=writableRegion(source,ref,raw,{hair,global:g,local:l,roi:{x:0,y:0,width:w,height:h}},w,h);assert.ok(ids.length>0);assert.ok(ids.every(i=>!g[2][i]&&ref[4*i+3]<250));assert.deepEqual([...new Set(officialTrimap(ref,w,h))].sort((a,b)=>a-b),[0,128,255]);const a=raw.map(x=>Math.max(0,x-3)),m=mergeAlpha(ref,a,ids),r=reconstruct(source,m,ids,w,h),v=verifyFreeze(ref,r.pixels,ids);assert.equal(v.outsideAllowed,0);assert.ok(v.alphaChanged>0&&v.rgbChanged>0);assert.ok(r.metrics.relativeResidual<=1e-6);assert.ok(r.pixels.every((x,i)=>i%4!==3||x===m[i]));const bad=r.pixels.slice();bad[0]^=1;assert.throws(()=>verifyFreeze(ref,bad,ids),/Freeze/);
});
test('uniform known trimap and empty foreground',()=>{const w=20,h=20,ref=new Uint8ClampedArray(w*h*4);assert.ok(officialTrimap(ref,w,h).every(v=>v===0));for(let i=3;i<ref.length;i+=4)ref[i]=255;assert.equal(officialTrimap(ref,w,h)[10*w+10],255);assert.equal(officialTrimap(ref,w,h)[0],128)});

import {findNeuralRoi} from '../neural-roi.mjs';
test('small portrait: local classifier agreement recovers sparse hair without touching face or transparent background',()=>{
 const w=80,h=80,n=w*h,source=new Uint8ClampedArray(n*4).fill(255),ref=source.slice(),raw=new Uint8Array(n),hair=new Uint8ClampedArray(n*4),g=Array.from({length:6},()=>new Uint8Array(n)),l=Array.from({length:6},()=>new Uint8Array(n));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,r=Math.hypot(x-40,y-27),a=Math.round(Math.max(0,Math.min(1,(13-r)/5))*255);ref[4*i+3]=raw[i]=a;const hc=r<13?170:0;hair[4*i]=hc;g[1][i]=r<13?35:0;l[1][i]=hc;g[0][i]=r>13?230:80;l[0][i]=255-hc;if(y>=29&&y<=36&&x>=36&&x<=44){g[3][i]=l[3][i]=220;ref[4*i+3]=raw[i]=255}}
 const roi=findNeuralRoi(g,ref,w,h);assert.ok(roi&&roi.x<=36&&roi.y<27&&roi.y+roi.height>36);
 const ids=writableRegion(source,ref,raw,{hair,global:g,local:l,roi:{x:0,y:0,width:w,height:h}},w,h);
 assert.ok(ids.length>0);assert.ok(ids.every(i=>ref[4*i+3]>0&&ref[4*i+3]<250&&g[3][i]<=38&&l[3][i]<=38));
 const modified=mergeAlpha(ref,raw.map(a=>Math.max(0,a-3)),ids);assert.equal(verifyFreeze(ref,modified,ids).outsideAllowed,0);
});
test('no supported hair: empty writable set, no fabricated ROI',()=>{
 const w=32,h=32,n=w*h,ref=new Uint8ClampedArray(n*4),source=ref.slice(),raw=new Uint8Array(n),hair=ref.slice(),g=Array.from({length:6},()=>new Uint8Array(n));g[0].fill(255);for(let i=3;i<source.length;i+=4)source[i]=255;
 assert.equal(findNeuralRoi(g,ref,w,h),null);assert.equal(writableRegion(source,ref,raw,{hair,global:g,local:g,roi:{x:0,y:0,width:w,height:h}},w,h).length,0);
});

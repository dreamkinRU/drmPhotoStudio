import test from "node:test";
import assert from "node:assert/strict";
import {prepareHairLab,renderHairLab,optimizeHairLab,LAB_PRESETS} from "../hair-lab.mjs";
const w=21,h=21,n=w*h,source=new Uint8ClampedArray(n*4),base=new Uint8ClampedArray(n*4);
const global=Array.from({length:6},()=>new Uint8Array(n)),local=Array.from({length:6},()=>new Uint8Array(n));
for(let i=0;i<n;i++){const k=i*4;source[k]=source[k+1]=source[k+2]=220;source[k+3]=255;base[k]=base[k+1]=base[k+2]=220;base[k+3]=0;global[0][i]=240;local[0][i]=240;}
const center=10*w+10,foreground=10*w+13,background=10*w+7,semantic=11*w+10;
for(const i of [center,semantic]){base[4*i+3]=180;global[1][i]=100;local[0][i]=240;local[1][i]=15;}
source[4*center]=source[4*center+1]=source[4*center+2]=190;
base[4*foreground+3]=255;global[1][foreground]=240;source[4*foreground]=source[4*foreground+1]=source[4*foreground+2]=40;
source[4*background]=source[4*background+1]=source[4*background+2]=220;
global[2][semantic]=240;
const prepared=prepareHairLab(base,source,global,local,w,h,{x:0,y:0,width:w,height:h});
test("D7.3 protects objects and hard-alpha regions while changing only uncertain hair alpha",()=>{
 const r=renderHairLab(prepared,LAB_PRESETS.balanced,false);
 assert.equal(r.metrics.rgbChanged,0);
 assert.ok(r.metrics.alphaChanged>0,"synthetic uncertain hair must be eligible");
 assert.ok(r.pixels[4*center+3]<180);
 assert.equal(r.pixels[4*semantic+3],180);
 assert.equal(r.pixels[4*foreground+3],255);
 assert.equal(r.pixels[4*background+3],0);
 for(let i=0;i<n;i++){const k=4*i;for(let c=0;c<3;c++)assert.equal(r.pixels[k+c],base[k+c]);}
 assert.equal(base[4*center+3],180,"cached input must not be mutated");
});
test("D7.3 profiles are deterministic and cached",()=>{
 const a=renderHairLab(prepared,LAB_PRESETS.strong),b=renderHairLab(prepared,LAB_PRESETS.strong);
 assert.deepEqual(a.pixels,b.pixels);
 assert.ok(a.metrics.alphaChanged>=0);
});
test("D7.3 RGB changes are explicitly opt-in",()=>{
 const r=renderHairLab(prepared,LAB_PRESETS.strong,true);
 assert.ok(r.metrics.rgbChanged>=0);
 assert.equal(r.pixels[4*semantic+3],180);
});
test("Auto Optimize evaluates exactly 40 candidates and returns four finalists",async()=>{
 const progress=[];const results=await optimizeHairLab(prepared,{onProgress:(step,total)=>progress.push([step,total])});
 assert.equal(progress.length,40);assert.deepEqual(progress.at(-1),[40,40]);assert.equal(results.length,4);
 assert.ok(results.every(x=>Number.isFinite(x.score)));
});

test("straight PNG retains RGB even at alpha zero and one",async()=>{
 const {encodeStraightPng}=await import("../hair-lab.mjs");
 const {inflateSync}=await import("node:zlib");
 const pixels=Uint8ClampedArray.of(123,45,67,0,234,17,99,1,18,29,39,127);
 const png=Buffer.from(await (await encodeStraightPng(pixels,3,1)).arrayBuffer());
 let pos=8,parts=[];while(pos<png.length){const n=png.readUInt32BE(pos),name=png.toString("ascii",pos+4,pos+8);if(name==="IDAT")parts.push(png.subarray(pos+8,pos+8+n));pos+=n+12;}
 assert.deepEqual([...inflateSync(Buffer.concat(parts))],[0,...pixels]);
});

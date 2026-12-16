import test from "node:test";
import assert from "node:assert/strict";
import {prepareHaloLab,renderHaloLab,optimizeHaloLab} from "../hair-halo-d74.mjs";
const w=41,h=41,n=w*h,source=new Uint8ClampedArray(n*4),base=new Uint8ClampedArray(n*4);
const g=Array.from({length:6},()=>new Uint8Array(n)),l=g.map(m=>m.slice()),at=(x,y)=>y*w+x;
for(let i=0;i<n;i++){source.set([220,220,220,255],4*i);base.set([220,220,220,0],4*i);g[0][i]=240;l[0][i]=240;}
for(let y=5;y<36;y++)for(let x=28;x<35;x++){const i=at(x,y);source.set([40,40,40,255],4*i);base.set([40,40,40,255],4*i);g[1][i]=240;}
for(let y=10;y<31;y++)for(let x=17;x<26;x++){const i=at(x,y);source.set([210,210,210,255],4*i);base.set([210,210,210,125],4*i);g[1][i]=85;l[1][i]=12;}
const halo=at(20,20),object=at(21,21),strand=at(22,16);g[2][object]=240;
for(let y=12;y<20;y++){const i=at(22,y);source.set([130,130,130,255],4*i);base[4*i+3]=200;}
const p=prepareHaloLab(base,source,g,l,w,h,{x:0,y:0,width:w,height:h});
test("D7.4 cleans diffuse halo, freezes objects and protects narrow strand",()=>{const r=renderHaloLab(p,{cleanup:100,alpha:100,dehalo:100,sensitivity:100,strandProtection:95,spatial:100});assert.ok(r.pixels[4*halo+3]<100);assert.equal(r.pixels[4*object+3],125);assert.equal(r.pixels[4*strand+3],200);assert.equal(r.metrics.rgbChanged,0);for(let i=0;i<n;i++){for(let c=0;c<3;c++)assert.equal(r.pixels[4*i+c],base[4*i+c]);assert.ok(r.pixels[4*i+3]<=base[4*i+3]);if(base[4*i+3]<=8||base[4*i+3]>=250)assert.equal(r.pixels[4*i+3],base[4*i+3]);}assert.equal(base[4*halo+3],125);});
test("D7.4 optimizer ranks 40 profiles",async()=>{const progress=[];const a=await optimizeHaloLab(p,{onProgress:(i,n)=>progress.push([i,n])});assert.equal(progress.length,40);assert.equal(a.length,4);assert.ok(a.every(x=>Number.isFinite(x.score)&&x.metrics.rgbChanged===0));assert.equal(base[4*halo+3],125);});

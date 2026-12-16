import test from "node:test";
import assert from "node:assert/strict";
import {prepareResidualLab,renderResidualLab,optimizeResidualLab} from "../hair-halo-d79.mjs";
const w=51,h=51,n=w*h,source=new Uint8ClampedArray(n*4),base=new Uint8ClampedArray(n*4),g=Array.from({length:6},()=>new Uint8Array(n)),l=g.map(m=>m.slice()),at=(x,y)=>y*w+x;
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=at(x,y),v=175+x;source.set([v,v,v,255],4*i);base.set([v,v,v,0],4*i);g[0][i]=240;l[0][i]=240;}
for(let y=4;y<47;y++)for(let x=31;x<43;x++){const i=at(x,y);source.set([35,35,35,255],4*i);base.set([35,35,35,255],4*i);g[1][i]=240;}
for(let y=9;y<42;y++)for(let x=19;x<29;x++){const i=at(x,y);base[4*i+3]=120;g[1][i]=80;l[1][i]=10;}
const object=at(23,25),halo=at(25,28),strand=at(22,16);g[2][object]=240;
for(let y=10;y<24;y++){const i=at(22,y);source.set([100,100,100,255],4*i);base[4*i+3]=190;}
const p=prepareResidualLab(base,source,g,l,w,h,{x:0,y:0,width:w,height:h});
test("D7.9 gradient halo, strand, protected semantic and RGBA invariants",()=>{const r=renderResidualLab(p,{cleanup:100,alpha:100,sensitivity:100,dehalo:100,strandProtection:100,spatial:100});assert.ok(r.pixels[4*halo+3]<120);assert.equal(r.pixels[4*object+3],120);assert.equal(r.pixels[4*strand+3],190);for(let i=0;i<n;i++){const a=base[4*i+3];for(let c=0;c<3;c++)assert.equal(r.pixels[4*i+c],base[4*i+c]);assert.ok(r.pixels[4*i+3]<=a);if(a<=8||a>=250)assert.equal(r.pixels[4*i+3],a);else assert.ok(r.pixels[4*i+3]>=9);}assert.equal(base[4*halo+3],120);});
test("D7.9 optimizer 40 profiles",async()=>{let count=0;const out=await optimizeResidualLab(p,{onProgress:()=>count++});assert.equal(count,40);assert.equal(out.length,4);assert.ok(out.every(v=>Number.isFinite(v.score)&&v.metrics.rgbChanged===0));});

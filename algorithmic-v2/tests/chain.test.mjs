import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/pipeline/run.js',import.meta.url),'utf8');

test('strict order, parameter forwarding, zero strength and invalid values',()=>{
 const called=[];
 const ctx={d9:src=>({pixels:src.slice(),metrics:{cf:{applied:false},ml:{applied:false}}}),
  chromaticCleanup:(src,w,h,pixels,head,value)=>{called.push(['chroma',value]);pixels[3]=0;return 1;},
  independentRGBHead:(src,w,h,pixels,value)=>{called.push(['head',value]);return {geometry:{x:1,y:1,width:1}};},
  shoulderBackdropCleanup:(src,w,h,pixels,geometry,value)=>{called.push(['shoulder',value,Boolean(geometry)]);pixels[3]=200;return {removed:1};}
 };
 const run=runInNewContext(source+'\nrunD13',ctx),pixels=new Uint8ClampedArray(16).fill(255);
 const result=run(pixels,2,2,{scheme:'portrait',chain:['head','shoulder','chroma'],chainParameters:{head:-8,shoulder:15,chroma:.85},chainStrengths:{head:0,chroma:50}});
 assert.deepEqual(called,[['shoulder',15,false],['chroma',.85]]);
 assert.deepEqual(Array.from(result.metrics.chain,x=>x.id),['head','shoulder','chroma']);
 assert.equal(result.metrics.chain[0].reason,'Strength 0%');
 assert.equal(result.pixels[3],100);
 for(const opts of [{chainParameters:{head:-15}},{chainStrengths:{head:NaN}},{chainParameters:{fake:1}},{chain:['head','head']},{chain:['head','anatomy']}])assert.throws(()=>run(pixels,2,2,{scheme:'portrait',...opts}),/Invalid|Out of range|mutually exclusive/);
});

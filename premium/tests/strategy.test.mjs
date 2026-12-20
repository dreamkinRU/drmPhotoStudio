import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/pipeline/run.js',import.meta.url),'utf8');
test('manual scheme selector runs standalone classic, uniform and group routes',()=>{
 const called=[];const fake=(src,name)=>{called.push(name);return {pixels:new Uint8ClampedArray(src),metrics:{route:name,cf:{applied:false,reason:'test'},ml:{applied:false}}};};
 const context={Date,Math,Uint8ClampedArray,Uint8Array,Int32Array,
  d9:src=>fake(src,'automatic-classic'),flatBackdrop:src=>fake(src,'automatic-uniform'),
  autoContours:()=>[[[0,0],[1,0],[1,1]],[[0,0],[1,0],[1,1]]],
  d12:src=>fake(src,'manual-contour'),chromaticCleanup:()=>0,textureCleanup:()=>({changed:0}),
  regionRefine:()=>({changed:0}),d20Fusion:()=>{throw Error('disabled')},humanGeometry22:()=>{throw Error('disabled')},
  independentRGBHead:()=>({added:0,removed:0,reason:'test stub'}),
  shoulderBackdropCleanup:()=>({removed:4,reason:'cleaned'}),
 };
 const runner=runInNewContext(source+'\nrunD13',context);
 const image=new Uint8ClampedArray(4*4*4);for(let i=3;i<image.length;i+=4)image[i]=255;
 for(const [scheme,route] of [['classic','automatic-classic'],['uniform','automatic-uniform'],['group','automatic-group'],['portrait','automatic-classic'],['smart','automatic-uniform']]){
  const result=runner(image,4,4,{scheme,d20:false,region:false,strokes:[]});
  assert.equal(result.metrics.route,route,scheme);assert.equal(result.metrics.scheme,scheme);
 }
 const cleaned=runner(image,4,4,{scheme:'portrait',shoulderClean:true,d20:false,region:false,strokes:[]});
 assert.ok(cleaned.metrics.rgbHead);
 assert.equal(cleaned.metrics.d22,undefined);
 assert.equal(cleaned.metrics.crown,undefined);
 assert.equal(cleaned.metrics.shoulderClean.removed,4);
 assert.ok(called.includes('automatic-classic'));assert.ok(called.includes('manual-contour'));
});
test('single-file build includes the manual scheme selector',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/id="scheme"/);assert.match(html,/id="reset"/);assert.match(html,/id="algorithm-controls"/);assert.match(html,/scheme:\$\('scheme'\)\.value/);
});

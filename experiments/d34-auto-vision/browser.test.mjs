import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const names=['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1'];
const out='d34-evidence';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1360,height:960},acceptDownloads:true});
await page.route(/^https?:/,r=>r.abort());
const report=[];
async function runVersion(version,inputPath,tag){
 await page.goto(pathToFileURL(path.resolve('experiments/'+version+'-auto-vision/index.html')).href);
 await page.locator('#photo').setInputFiles(inputPath);
 await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),null,{timeout:120000});
 const result=await page.evaluate(()=>{const c=document.querySelector('#result');return {state:document.querySelector('#status').dataset.state,status:document.querySelector('#status').textContent,metrics:window.d12Metrics,w:c.width,h:c.height,png:c.toDataURL(),alpha:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===3))};});
 assert.equal(result.state,'done',result.status);assert.ok(result.w>1&&result.h>1);
 const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;await download.saveAs(out+'/'+tag+'-'+version+'.png');
 await fs.writeFile(out+'/'+tag+'-'+version+'-canvas.png',Buffer.from(result.png.split(',')[1],'base64'));
 await page.screenshot({path:out+'/'+tag+'-'+version+'-ui.png'});
 return result;
}
function compare(a,b){
 let changed=0,added=0,removed=0;
 for(let i=0;i<a.alpha.length;i++){const x=a.alpha[i],y=b.alpha[i];if(x!==y){changed++;added+=+(y>x);removed+=+(y<x);}}
 return {changed,added,removed};
}
try{
 for(const name of names){
  const input='d34-input/originals/'+name+'.jpg';
  const base=await runVersion('d32',input,name);
  const cand=await runVersion('d34',input,name);
  assert.equal(base.w,cand.w);assert.equal(base.h,cand.h);
  const cmp=compare(base,cand);
  report.push({name,...cmp,d32:base.metrics,d34:cand.metrics});
  console.log(name,cmp);
 }
 // Owner fixture (approved for public repo): close-up portrait, edge-quality review target.
 const ownerInput='experiments/evidence/user-photo/original.jpg';
 const base=await runVersion('d32',ownerInput,'user-photo');
 const cand=await runVersion('d34',ownerInput,'user-photo');
 const cmp=compare(base,cand);
 report.push({name:'user-photo',...cmp,d32:base.metrics,d34:cand.metrics});
 console.log('user-photo',cmp);
 // Ref2 fixture (owner-approved): sweater portrait, indoor background.
 const ref2Input='experiments/evidence/ref2-sweater/original.png';
 const r2base=await runVersion('d32',ref2Input,'ref2-sweater');
 const r2cand=await runVersion('d34',ref2Input,'ref2-sweater');
 const r2cmp=compare(r2base,r2cand);
 report.push({name:'ref2-sweater',...r2cmp,d32:r2base.metrics,d34:r2cand.metrics});
 console.log('ref2-sweater',r2cmp);
 await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));
 console.log('=== D34 TESTS DONE ===');
}finally{await browser.close();}

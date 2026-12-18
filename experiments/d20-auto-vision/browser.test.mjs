import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const names=['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1'];
const out='d20-evidence';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1360,height:960},acceptDownloads:true});
await page.route(/^https?:/,r=>r.abort());
const report=[];
try{
 for(const name of names){
  const pair=[];
  for(const version of ['d19','d20']){
   await page.goto(pathToFileURL(path.resolve('experiments/'+version+'-auto-vision/index.html')).href);
   await page.locator('#photo').setInputFiles('d20-input/originals/'+name+'.jpg');
   await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),null,{timeout:120000});
   const result=await page.evaluate(()=>{const c=document.querySelector('#result');return {state:document.querySelector('#status').dataset.state,status:document.querySelector('#status').textContent,metrics:window.d12Metrics,w:c.width,h:c.height,png:c.toDataURL(),alpha:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===3))};});
   assert.equal(result.state,'done',result.status);assert.ok(result.w>1&&result.h>1);
   const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;await download.saveAs(out+'/'+name+'-'+version+'.png');
   await fs.writeFile(out+'/'+name+'-'+version+'-canvas.png',Buffer.from(result.png.split(',')[1],'base64'));
   await page.screenshot({path:out+'/'+name+'-'+version+'-ui.png'});pair.push(result);
  }
  assert.equal(pair[0].w,pair[1].w);assert.equal(pair[0].h,pair[1].h);
  let changed=0,added=0,removed=0;for(let i=0;i<pair[0].alpha.length;i++){let a=pair[0].alpha[i],b=pair[1].alpha[i];if(a!==b){changed++;added+=+(b>a);removed+=+(b<a);}}
  report.push({name,changed,added,removed,d19:pair[0].metrics,d20:pair[1].metrics});console.log(name,{changed,added,removed});
 }
 await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));
 assert.ok(report.some(r=>r.changed>0),'D20 must change actual output');
}finally{await browser.close();}

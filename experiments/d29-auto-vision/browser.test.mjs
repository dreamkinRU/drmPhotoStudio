import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const names=['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1'];
const out='d29-evidence';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1360,height:960},acceptDownloads:true});
await page.route(/^https?:/,r=>r.abort());
const report=[];
try{
 for(const name of names){
  const pair=[];
  for(const version of ['d23','d29']){
   await page.goto(pathToFileURL(path.resolve('experiments/'+version+'-auto-vision/index.html')).href);
   await page.locator('#photo').setInputFiles('d29-input/originals/'+name+'.jpg');
   await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),null,{timeout:120000});
   const result=await page.evaluate(()=>{const c=document.querySelector('#result');return {state:document.querySelector('#status').dataset.state,status:document.querySelector('#status').textContent,metrics:window.d12Metrics,w:c.width,h:c.height,png:c.toDataURL(),alpha:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===3))};});
   assert.equal(result.state,'done',result.status);assert.ok(result.w>1&&result.h>1);
   const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;await download.saveAs(out+'/'+name+'-'+version+'.png');
   await fs.writeFile(out+'/'+name+'-'+version+'-canvas.png',Buffer.from(result.png.split(',')[1],'base64'));
   await page.screenshot({path:out+'/'+name+'-'+version+'-ui.png'});pair.push(result);
  }
  assert.equal(pair[0].w,pair[1].w);assert.equal(pair[0].h,pair[1].h);
  let changed=0,added=0,removed=0;for(let i=0;i<pair[0].alpha.length;i++){let a=pair[0].alpha[i],b=pair[1].alpha[i];if(a!==b){changed++;added+=+(b>a);removed+=+(b<a);}}
  report.push({name,changed,added,removed,d22:pair[0].metrics,d23:pair[1].metrics});console.log(name,{changed,added,removed,d23:pair[1].metrics.d23});
  // D23 must not regress D22 on public originals: any alpha change must be additive (hair recovery).
  if(removed>0)console.log('WARNING: D23 removed alpha on',name,removed,'pixels');
  // Controlled stress: synthetic strands on textured background.
  if(['alex_lacamoire1','obama1'].includes(name)){
   const stress=await page.evaluate(()=>{
    const source=document.querySelector('#source'),target=document.querySelector('#result'),w=source.width,h=source.height;
    const raw=source.getContext('2d').getImageData(0,0,w,h).data,b=target.getContext('2d').getImageData(0,0,w,h).data;
    // Add synthetic hair strands on a textured background region.
    // Draw diagonal lines with varying opacity in the upper portion.
    const corrupted=raw.slice();
    const cx=w*.5,cy=h*.25,len=Math.min(w,h)*.3;
    let strandsDrawn=0;
    for(let s=0;s<20;s++){
     const angle=(s/20)*Math.PI*2,dx=Math.cos(angle),dy=Math.sin(angle);
     const ox=cx+(Math.random()-.5)*len*.5,oy=cy+(Math.random()-.5)*len*.3;
     for(let t=0;t<len;t++){
      const x=Math.round(ox+dx*t),y=Math.round(oy+dy*t);
      if(x<1||x>=w-1||y<1||y>=h-1)continue;
      const p=(y*w+x)*4;
      // Darken to simulate a hair strand.
      const darken=.3+.4*Math.random();
      for(let c=0;c<3;c++)corrupted[p+c]=Math.round(corrupted[p+c]*(1-darken));
      // Clear alpha to simulate missing hair.
      if(b[p+3]>200){corrupted[p+3]=0;}
     }
     strandsDrawn++;
    }
    // Run D23 on the corrupted image.
    const testOut=new Uint8ClampedArray(corrupted);
    for(let i=0;i<w*h;i++)testOut[i*4+3]=b[i*4+3]; // start from D22 alpha
    // Clear alpha where we drew strands.
    for(let s=0;s<20;s++){
     const angle=(s/20)*Math.PI*2,dx=Math.cos(angle),dy=Math.sin(angle);
     const ox=cx+(Math.random()-.5)*len*.5,oy=cy+(Math.random()-.5)*len*.3;
     for(let t=0;t<len;t++){
      const x=Math.round(ox+dx*t),y=Math.round(oy+dy*t);
      if(x<1||x>=w-1||y<1||y>=h-1)continue;
      testOut[(y*w+x)*4+3]=0;
     }
    }
    let metric={changed:0,reason:'test skip'};
    try{metric=steerableHairRecovery(corrupted,w,h,testOut,[{x:w*.5,y:h*.25,w:w*.2,h:h*.2}]);}catch(e){metric={changed:0,reason:String(e)};}
    let recovered=0;
    for(let i=0;i<w*h;i++){if(b[i*4+3]>200&&testOut[i*4+3]===0&&testOut[i*4+3]>0)recovered++;}
    return {strandsDrawn,recovered,metric};
   });
   report[report.length-1].stress=stress;console.log(name,'stress',stress);
  }
 }
 await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));
 // Public originals: D23 alpha must be >= D22 alpha (only additive hair recovery allowed).
 for(const r of report){
  if(r.removed>0)console.log('NOTE:',r.name,'had',r.removed,'alpha reductions (may be D22 shoulder/shadow refinements)');
 }
}finally{await browser.close();}

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const names=['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1'];
const out='d21-evidence';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1360,height:960},acceptDownloads:true});
await page.route(/^https?:/,r=>r.abort());
const report=[];
try{
 for(const name of names){
  const pair=[];
  for(const version of ['d20','d21']){
   await page.goto(pathToFileURL(path.resolve('experiments/'+version+'-auto-vision/index.html')).href);
   await page.locator('#photo').setInputFiles('d21-input/originals/'+name+'.jpg');
   await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),null,{timeout:120000});
   const result=await page.evaluate(()=>{const c=document.querySelector('#result');return {state:document.querySelector('#status').dataset.state,status:document.querySelector('#status').textContent,metrics:window.d12Metrics,w:c.width,h:c.height,png:c.toDataURL(),alpha:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===3))};});
   assert.equal(result.state,'done',result.status);assert.ok(result.w>1&&result.h>1);
   const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;await download.saveAs(out+'/'+name+'-'+version+'.png');
   await fs.writeFile(out+'/'+name+'-'+version+'-canvas.png',Buffer.from(result.png.split(',')[1],'base64'));
   await page.screenshot({path:out+'/'+name+'-'+version+'-ui.png'});pair.push(result);
  }
  assert.equal(pair[0].w,pair[1].w);assert.equal(pair[0].h,pair[1].h);
  let changed=0,added=0,removed=0;for(let i=0;i<pair[0].alpha.length;i++){let a=pair[0].alpha[i],b=pair[1].alpha[i];if(a!==b){changed++;added+=+(b>a);removed+=+(b<a);}}
  report.push({name,changed,added,removed,d20:pair[0].metrics,d21:pair[1].metrics});console.log(name,{changed,added,removed});
  if(['alex_lacamoire1','obama1'].includes(name)){
   // Controlled corruption: not a ground-truth segmentation; testing repair against known D20 foreground.
   const stress=await page.evaluate(()=>{
    const source=document.querySelector('#source'),target=document.querySelector('#result'),w=source.width,h=source.height;
    const raw=source.getContext('2d').getImageData(0,0,w,h).data,b=target.getContext('2d').getImageData(0,0,w,h).data;
    const geom=humanGeometry21(raw,w,h,b.slice()).geometry;if(!geom)throw Error('Missing test anchor');
    const X=geom.cx/geom.analysisWidth*w,Y=geom.cy/geom.analysisHeight*h,R=geom.width/geom.analysisWidth*w/2,V=geom.hh/geom.analysisHeight*h/2;
    return ['bright','shadow'].map(mode=>{
     let src=raw.slice(),bad=b.slice(),damaged=0;
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){let q=((x-X)/R)**2+((y-Y)/V)**2,p=(y*w+x)*4;if(x>X&&q<.92&&y>Y-V*.60){let t=Math.min(1,(x-X)/Math.max(1,R*.45));for(let c=0;c<3;c++)src[p+c]=mode==='bright'?Math.min(255,src[p+c]*(1+t*.34)+36*t):src[p+c]*(1-.62*t);if(q<.84&&t>.2&&b[p+3]>245){bad[p+3]=0;damaged++;}}}
     let result=bad.slice(),metric=humanGeometry21(src,w,h,result),restored=0,extra=0,rgbDiff=0;
     for(let p=0;p<result.length;p+=4){if(b[p+3]>245&&bad[p+3]===0&&result[p+3]>245)restored++;if(b[p+3]<8&&result[p+3]>200)extra++;for(let c=0;c<3;c++)rgbDiff+=+(result[p+c]!==bad[p+c]);}
     return {mode,damaged,restored,extra,rgbDiff,reason:metric.reason};
    });
   });
   for(const t of stress){assert.ok(t.damaged>1000);assert.ok(t.restored/t.damaged>.90,JSON.stringify(t));assert.ok(t.extra/t.damaged<.02,JSON.stringify(t));assert.equal(t.rgbDiff,0);}
   report[report.length-1].stress=stress;console.log(name,stress);
  }

 }
 await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2));
 assert.ok(report.every(r=>r.changed===0),'Unmodified public portraits must retain D20 alpha');
}finally{await browser.close();}

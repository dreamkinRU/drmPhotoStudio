// Real ONNX inference is run once per photograph in a browser.
// A: unmodified mask, B: pinned released v3 matte, C: candidate v5.
// Do not identify A/B/C as quality PASS without visual inspection.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:950,height:900}});
    const modelTimings=[];page.on('console',m=>{if(m.text().startsWith('Model timing '))modelTimings.push(m.text())});
    page.on('console',m=>{if(m.type()==='error')console.log('browser:',m.text())});
    page.on('pageerror',e=>console.log('pageerror:',e.message));
    await page.route('http://127.0.0.1:8765/**',async route=>{
      const u=new URL(route.request().url());
      if(u.pathname!=='/'&&u.pathname!=='/index.html')return route.continue();
      const response=await route.fetch();
      const html=await response.text();
      const original='import {refineMatte} from "./matte-refinement.mjs";';
      if(!html.includes(original))throw Error('Matte import location changed');
      const injected='import {refineMatte as productionRefineMatte} from "./matte-refinement.mjs";'+
        'const refineMatte=(rgba,mask,w,h)=>{window.__matteEvidence={rgba:new Uint8ClampedArray(rgba),mask:new Uint8Array(mask),w,h};return productionRefineMatte(rgba,mask,w,h)};';
      await route.fulfill({response,body:html.replace(original,injected)});
    });
    await page.goto('http://127.0.0.1:8765/?ep=wasm');
    await page.locator('#quality').selectOption('512');
    for(const name of ['portrait','object','hair-portrait']){
      await page.locator('#photo').setInputFiles('evidence/'+name+'.jpg');
      await page.locator('#run').click();
      await page.waitForFunction(()=>/^(Готово|Ошибка:)/.test(document.querySelector('#status').textContent),null,{timeout:720000});
      const status=await page.locator('#status').textContent();
      if(status!=='Готово')throw Error('Inference failed for '+name+': '+status);
      const data=await page.evaluate(async(name)=>{
        const {rgba,mask,w,h}=window.__matteEvidence||{};
        if(!rgba||!mask)throw Error('Missing captured actual inference matte');
        const {refineMatte:oldFn}=await import('./tests/matte-v1.mjs');
        const {refineMatte:newFn}=await import('./matte-refinement.mjs');
        const a=new Uint8ClampedArray(rgba);
        for(let i=0;i<mask.length;i++)a[4*i+3]=Math.round(a[4*i+3]*mask[i]/255);
        const b=oldFn(rgba,mask,w,h);
        if(name==='object'){const {refineObjectMatte}=await import('./matte-refinement.mjs');const frozen=refineObjectMatte(rgba,mask,w,h);const candidate=newFn(rgba,mask,w,h);for(let i=0;i<frozen.length;i++)if(candidate[i]!==frozen[i])throw Error('Object Freeze mismatch byte '+i);}
        const now=performance.now(),c=newFn(rgba,mask,w,h),v5ms=performance.now()-now;
        const toPng=d=>{const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h;cvs.getContext('2d').putImageData(new ImageData(d,w,h),0,0);return cvs.toDataURL('image/png').split(',')[1]};
        const metrics=(x,y)=>{let color=0,alpha=0,increased=0,decreased=0;for(let i=0;i<mask.length;i++){const k=i*4;if(x[k+3]!==y[k+3]){alpha++;if(x[k+3]>y[k+3])increased++;else decreased++;}if(x[k]!==y[k]||x[k+1]!==y[k+1]||x[k+2]!==y[k+2])color++;}return {colorPixels:color,alphaPixels:alpha,alphaIncreased:increased,alphaDecreased:decreased}};
        // Find an actual region with most partial-alpha pixels.
        let cx=Math.floor(w/2),cy=Math.floor(h/2),best=-1;
        const cw=Math.min(96,w),ch=Math.min(96,h),step=24;
        for(let y=0;y<=Math.min(h-ch,name==='hair-portrait'?Math.floor(h*.55):h-ch);y+=step)for(let x=0;x<=w-cw;x+=step){let count=0;for(let yy=y;yy<y+ch;yy+=3)for(let xx=x;xx<x+cw;xx+=3){const v=c[(yy*w+xx)*4+3];if(v>5&&v<250)count++;}if(count>best){best=count;cx=x;cy=y}}
        const zoom=d=>{const src=document.createElement('canvas');src.width=w;src.height=h;src.getContext('2d').putImageData(new ImageData(d,w,h),0,0);const dst=document.createElement('canvas');dst.width=cw*4;dst.height=ch*4;const ctx=dst.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(src,cx,cy,cw,ch,0,0,dst.width,dst.height);return dst.toDataURL('image/png').split(',')[1]};
        return {width:w,height:h,v5ms,partialRegionCount:best,crop:{x:cx,y:cy,width:cw,height:ch},compareAB:metrics(b,a),compareBC:metrics(c,b),png:{A:toPng(a),B:toPng(b),C:toPng(c)},zoom:{A:zoom(a),B:zoom(b),C:zoom(c)}};
      },name);
      if(name==='hair-portrait'&&Math.max(data.width,data.height)<1000)throw Error('Portrait fixture too small');
      const folder='evidence';
      for(const [letter,base64] of Object.entries(data.png))fs.writeFileSync(path.join(folder,name+'-'+letter+'.png'),Buffer.from(base64,'base64'));
      for(const [letter,base64] of Object.entries(data.zoom))fs.writeFileSync(path.join(folder,name+'-'+letter+'-4x.png'),Buffer.from(base64,'base64'));
      delete data.png;delete data.zoom;
      fs.writeFileSync(path.join(folder,name+'-metrics.json'),JSON.stringify(data,null,2));
      console.log('ABC evidence',name,data);
    }
    fs.writeFileSync('evidence/model-timings.json',JSON.stringify(modelTimings,null,2));
    await page.close();
    // Same browser context, cached weights, fresh worker per graph setting.
    const bench=[],masks=[],benchContext=await browser.newContext();for(const graph of ['all','basic','basic','all']){const p=await benchContext.newPage();try{await p.route('**/inference-worker.js',async route=>{const response=await route.fetch();const body=await response.text();await route.fulfill({response,body:body.replace('postMessage({values,size,mode,inferenceMs:', 'postMessage({status:"mask-evidence",maskEvidence:Array.from(values)});postMessage({values,size,mode,inferenceMs:')})});await p.addInitScript(()=>{const W=window.Worker;window.Worker=class extends W{constructor(...args){super(...args);this.addEventListener('message',e=>{if(e.data.maskEvidence)window.__logits=e.data.maskEvidence})}}});await p.goto('http://127.0.0.1:8765/?ep=wasm&graph='+graph);await p.locator('#quality').selectOption('512');p.on('console',m=>{if(m.text().startsWith('Model timing '))bench.push(JSON.parse(m.text().slice(13)))});await p.locator('#photo').setInputFiles('evidence/portrait.jpg');await p.locator('#run').click();await p.waitForFunction(()=>/^(Готово|Ошибка:)/.test(document.querySelector('#status').textContent),null,{timeout:720000});if(await p.locator('#status').textContent()!=='Готово')throw Error('Graph benchmark failed');const logits=await p.evaluate(()=>window.__logits);if(!logits||logits.length!==512*512)throw Error('Missing mask evidence');masks.push(logits);}finally{await p.close()}}await benchContext.close();const comparisons=masks.slice(1).map(a=>{let max=0,sum=0,flips=0;for(let i=0;i<a.length;i++){const x=1/(1+Math.exp(-a[i])),y=1/(1+Math.exp(-masks[0][i]));const d=Math.abs(x-y);max=Math.max(max,d);sum+=d;if((x>.5)!==(y>.5))flips++;}return {maxAlphaDelta:max,meanAlphaDelta:sum/a.length,thresholdFlips:flips}});fs.writeFileSync('evidence/graph-mask-comparison.json',JSON.stringify(comparisons,null,2));if(comparisons.some(x=>x.meanAlphaDelta>.001||x.thresholdFlips>262))throw Error('Graph mask equivalence failed');fs.writeFileSync('evidence/graph-benchmark.json',JSON.stringify(bench,null,2));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

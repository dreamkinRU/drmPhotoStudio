const {chromium}=require('playwright');
const fs=require('fs');
const {verifyNeuralExport}=require('./verify-neural-export.cjs');
const {verifyD800Export}=require('./verify-d800-export.cjs');
(async()=>{const browser=await chromium.launch();try{const page=await browser.newPage({acceptDownloads:true});const metrics=[];page.on('pageerror',e=>console.error('Browser page error:',e.stack||e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.error('Browser '+m.type()+': '+m.text());if(m.text().startsWith('Approved Hair C Dehalo')||m.text().startsWith('Hair Lab D7.4')||m.text().startsWith('Hair Lab D7.9')||m.text().startsWith('Neural D7.23')||m.text().startsWith('Algorithm D8.0 '))metrics.push(m.text())});const runEngine=async(engine)=>{
 const prior=await page.locator('#activity').getAttribute('data-run-id');
 await page.locator('#hairEngine').selectOption(engine);
 await page.locator('#run').click();
 await page.waitForFunction(({prior,engine})=>{const a=document.querySelector('#activity');return a.dataset.runId!==prior&&a.dataset.runEngine===engine&&a.dataset.completedRun===a.dataset.runId&&['done','error'].includes(a.dataset.runState)&&!document.querySelector('#run').disabled},{prior,engine},{timeout:720000});
 const info=await page.locator('#activity').evaluate(a=>({...a.dataset}));const status=await page.locator('#status').textContent();
 if(info.runState!=='done'||status!=='Готово')throw Error(engine+' failed: '+status+' '+JSON.stringify(info));
 return Number(info.runId);
};
await page.goto('http://127.0.0.1:8767/');await page.locator('#photo').setInputFiles('preview-fixture.jpg');await page.waitForFunction(()=>!document.querySelector('#run').disabled);for(const engine of ['cplus','d72','d73']){await runEngine(engine);if(await page.locator('#status').textContent()!=='Готово'){await page.screenshot({path:'preview-evidence/'+engine+'-FAILED.png',fullPage:true});throw Error(engine+' failed: '+await page.locator('#status').textContent());}const d=page.waitForEvent('download');await page.locator('#save').click();await (await d).saveAs('preview-evidence/'+engine+'.png');await page.screenshot({path:'preview-evidence/'+engine+'-ui.png'});}if(await page.locator('#hairCompare').getAttribute('hidden')!==null)throw Error('Hair Lab compare not visible');
await page.locator('#hairLab summary').click();
await page.locator('#labSliders input').first().evaluate(e=>{e.value='90';e.dispatchEvent(new Event('input',{bubbles:true}));});
await page.waitForFunction(()=>document.querySelector('#labInfo').textContent.includes('D7.3:'));
const d73Manual=page.waitForEvent('download');await page.locator('#save').click();await (await d73Manual).saveAs('preview-evidence/d73-manual.png');
await page.locator('#autoOptimize').click();
await page.waitForFunction(()=>document.querySelector('#labInfo').textContent.includes('40 профилей'),null,{timeout:120000});
if(await page.locator('#labFinalist option').count()!==4)throw Error('Expected four D7.3 finalists');
await page.locator('#labZoom').selectOption('8');
await page.screenshot({path:'preview-evidence/d73-hair-lab-ui.png',fullPage:true});
const d73Best=page.waitForEvent('download');await page.locator('#labApply').click();await page.locator('#save').click();await (await d73Best).saveAs('preview-evidence/d73-best.png');
await runEngine('d74');if(await page.locator('#status').textContent()!=='Готово')throw Error('D7.4 failed');
let d74=page.waitForEvent('download');await page.locator('#save').click();await (await d74).saveAs('preview-evidence/d74-manual.png');
await page.locator('#autoOptimize').click();await page.waitForFunction(()=>document.querySelector('#labInfo').textContent.includes('40 профилей'),null,{timeout:120000});
if(await page.locator('#labFinalist option').count()!==4)throw Error('Expected four D7.4 finalists');
d74=page.waitForEvent('download');await page.locator('#labApply').click();await page.locator('#save').click();await (await d74).saveAs('preview-evidence/d74-best.png');
await runEngine('d79');if(await page.locator('#status').textContent()!=='Готово')throw Error('D7.9 failed');
let d79=page.waitForEvent('download');await page.locator('#save').click();await (await d79).saveAs('preview-evidence/d79-manual.png');
await page.locator('#autoOptimize').click();await page.waitForFunction(()=>document.querySelector('#labInfo').textContent.includes('40 профилей'),null,{timeout:120000});
if(await page.locator('#labFinalist option').count()!==4)throw Error('Expected four D7.9 finalists');
d79=page.waitForEvent('download');await page.locator('#labApply').click();await page.locator('#save').click();await (await d79).saveAs('preview-evidence/d79-best.png');
const crops=await page.evaluate(async({oldPng,newPng,thirdPng})=>{
 const load=async(b64)=>{const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {im,p:ctx.getImageData(0,0,c.width,c.height).data};};
 const a=await load(oldPng),b=await load(newPng),d=await load(thirdPng),w=a.im.width,h=a.im.height;let best=-1,px=w/2|0,py=h/3|0;
 for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const k=4*(y*w+x),score=Math.max(Math.abs(a.p[k+3]-d.p[k+3]),Math.abs(b.p[k+3]-d.p[k+3]));if(score>best){best=score;px=x;py=y;}}
 const cw=Math.min(72,w),ch=Math.min(64,h),sx=Math.max(0,Math.min(w-cw,px-(cw>>1))),sy=Math.max(0,Math.min(h-ch,py-(ch>>1)));
 return [4,8].map(z=>{const c=document.createElement('canvas');c.width=3*cw*z;c.height=ch*z+24;const ctx=c.getContext('2d');ctx.fillStyle='#20242c';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='white';ctx.font='14px sans-serif';ctx.fillText('D7.3 Auto',8,17);ctx.fillText('D7.4 Auto',cw*z+8,17);ctx.fillText('D7.9 Auto',2*cw*z+8,17);for(let yy=24;yy<c.height;yy+=12)for(let xx=0;xx<c.width;xx+=12){ctx.fillStyle=((xx/12+(yy-24)/12)%2)?'#59616b':'#414854';ctx.fillRect(xx,yy,12,12);}ctx.imageSmoothingEnabled=false;ctx.drawImage(a.im,sx,sy,cw,ch,0,24,cw*z,ch*z);ctx.drawImage(b.im,sx,sy,cw,ch,cw*z,24,cw*z,ch*z);ctx.drawImage(d.im,sx,sy,cw,ch,2*cw*z,24,cw*z,ch*z);return {z,png:c.toDataURL('image/png').split(',')[1],sx,sy,cw,ch,maxAlphaDifference:best};});
},{oldPng:fs.readFileSync('preview-evidence/d73-best.png').toString('base64'),newPng:fs.readFileSync('preview-evidence/d74-best.png').toString('base64'),thirdPng:fs.readFileSync('preview-evidence/d79-best.png').toString('base64')});
for(const {z,png,...meta} of crops){fs.writeFileSync('preview-evidence/d79-compare-'+z+'00.png',Buffer.from(png,'base64'));fs.writeFileSync('preview-evidence/d79-crop-'+z+'00.json',JSON.stringify(meta));}
await page.locator('#labZoom').selectOption('8');await page.screenshot({path:'preview-evidence/d79-ui.png',fullPage:true});
if(process.env.D800_TEST==='1'){
 await page.locator('#diagCapture').evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))});
 const requestId=await runEngine('d800');
 const nm=metrics.filter(x=>x.startsWith('Algorithm D8.0 {')).map(x=>JSON.parse(x.slice('Algorithm D8.0 '.length))).find(x=>x.requestId===requestId);
 if(!nm||nm.skipped||nm.additionalModelBytes!==0||!(nm.alphaChanged+nm.rgbChanged>0))throw Error('D8.0 real output missing '+JSON.stringify(nm));
 const d=page.waitForEvent('download');await page.locator('#save').click();await (await d).saveAs('preview-evidence/d800.png');
 const dz=page.waitForEvent('download');await page.locator('#diagExport').evaluate(e=>e.click());const archive='preview-evidence/d800-diagnostic.zip';await (await dz).saveAs(archive);
 try{const check=await verifyD800Export(archive,'preview-evidence/d800.png',nm,'preview-evidence');fs.writeFileSync('preview-evidence/d800-metrics.json',JSON.stringify({...nm,exportCheck:check},null,2));console.log('D8.0 real browser acceptance '+JSON.stringify({...nm,exportCheck:check}));}finally{fs.rmSync(archive,{force:true})}
 await page.screenshot({path:'preview-evidence/d800-ui.png',fullPage:true});
}
if(process.env.D723_MODEL){
 if(!fs.existsSync(process.env.D723_MODEL))throw Error('Missing D7.23 public model');
 await page.locator('#hairEngine').selectOption('d723');await page.locator('#neuralModel').setInputFiles(process.env.D723_MODEL);
 await page.locator('#diagCapture').evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))});
 const requestId=await runEngine('d723');
 if(await page.locator('#status').textContent()!=='Готово')throw Error('D7.23: '+await page.locator('#status').textContent());
 if(!(await page.locator('#neuralInfo').textContent()).includes('Backend: wasm'))throw Error('D7.23 WASM execution not confirmed');
 const nm=metrics.filter(x=>x.startsWith('Neural D7.23 {')).map(x=>JSON.parse(x.slice('Neural D7.23 '.length))).find(x=>x.requestId===requestId);
 if(!nm||nm.provider!=='wasm'||nm.requestedProvider!=='wasm'||!(nm.writable>0)||nm.outsideAllowed!==0||nm.protectedChanged!==0||!(nm.inferenceMs>0)||!(nm.alphaChanged+nm.rgbChanged>0))throw Error('D7.23 real inference not confirmed: '+JSON.stringify(nm));
 console.log('D7.23 real WASM metrics '+JSON.stringify(nm));fs.writeFileSync('preview-evidence/d723-metrics.json',JSON.stringify(nm,null,2));
 const dn=page.waitForEvent('download');await page.locator('#save').click();await (await dn).saveAs('preview-evidence/d723.png');await page.screenshot({path:'preview-evidence/d723-ui.png',fullPage:true});
 const dz=page.waitForEvent('download');await page.locator('#diagExport').evaluate(e=>e.click());const diagnosticPath='preview-evidence/d723-diagnostic.zip';await (await dz).saveAs(diagnosticPath);
 try{const check=await verifyNeuralExport(diagnosticPath,'preview-evidence/d723.png',nm,'preview-evidence');fs.writeFileSync('preview-evidence/d723-freeze.json',JSON.stringify(check,null,2));console.log('D7.23 exported PNG freeze '+JSON.stringify(check));}finally{fs.rmSync(diagnosticPath,{force:true})}
}

if(process.env.D723_MODEL){
 // A smaller real public portrait embedded in a larger frame exercises weak ROI.
 const small=await page.evaluate(async b64=>{const im=new Image();im.src='data:image/jpeg;base64,'+b64;await im.decode();const c=document.createElement('canvas');c.width=1024;c.height=1024;const ctx=c.getContext('2d');ctx.fillStyle='#dedede';ctx.fillRect(0,0,1024,1024);const w=430,h=Math.round(w*im.height/im.width);ctx.drawImage(im,(1024-w)/2,1024-h,w,h);return c.toDataURL('image/png').split(',')[1]},fs.readFileSync('preview-fixture.jpg').toString('base64'));
 await page.locator('#photo').setInputFiles({name:'small-public-portrait.png',mimeType:'image/png',buffer:Buffer.from(small,'base64')});await page.waitForFunction(()=>!document.querySelector('#run').disabled);
 // Fault injection: GPU worker never answers; fallback must run actual WASM.
 let hungGpuRequests=0;
 const gpuRoute=/\/neural-d723-worker\.mjs\?.*provider=webgpu$/;
 await page.route(gpuRoute,async route=>{hungGpuRequests++;await route.fulfill({contentType:'text/javascript',body:'self.onmessage=()=>{};'})});
 await page.locator('#neuralBackend').selectOption('webgpu');
 const smallPrior=await page.locator('#activity').getAttribute('data-run-id');await page.locator('#run').click();
 await page.waitForFunction(prior=>{const a=document.querySelector('#activity');return a.dataset.runId!==prior&&a.dataset.completedRun===a.dataset.runId&&['done','error'].includes(a.dataset.runState)&&!document.querySelector('#run').disabled},smallPrior,{timeout:720000});
 const smallActivity=await page.locator('#activity').evaluate(a=>({...a.dataset})),smallStatus=await page.locator('#status').textContent(),smallNotice=await page.locator('#neuralInfo').textContent();
 if(smallActivity.runState!=='done'||await page.locator('#save').isDisabled())throw Error('Small portrait failed: '+smallStatus);
 let smallResult;
 if(smallStatus==='Готово'){
  const sm=metrics.filter(x=>x.startsWith('Neural D7.23 {')).map(x=>JSON.parse(x.slice('Neural D7.23 '.length))).find(x=>x.requestId===Number(smallActivity.runId));
  if(!sm||sm.provider!=='wasm'||sm.requestedProvider!=='webgpu'||!String(sm.fallback).includes('timeout')||hungGpuRequests!==1||!(sm.inferenceMs>0)||sm.outsideAllowed!==0||sm.protectedChanged!==0)throw Error('WebGPU timeout → real WASM not confirmed: '+JSON.stringify(sm));
  smallResult={outcome:'neural',metrics:sm};
 }else if(smallStatus==='Готово · без ViTMatte')throw Error('GPU watchdog did not produce actual WASM output: '+smallNotice);
 else throw Error('Unclassified small portrait result: '+smallStatus+' '+smallNotice);
 const smallDownload=page.waitForEvent('download');await page.locator('#save').click();await (await smallDownload).saveAs('preview-evidence/d723-small-portrait.png');
 fs.writeFileSync('preview-evidence/d723-small-portrait.json',JSON.stringify(smallResult,null,2));console.log('D7.23 small public portrait '+JSON.stringify(smallResult));
 // Exercise the real stop control against a second intentionally hung GPU worker.
 const stopPrior=await page.locator('#activity').getAttribute('data-run-id'),metricCount=metrics.filter(x=>x.startsWith('Neural D7.23 {')).length;
 await page.locator('#run').click();
 await page.waitForFunction(()=>document.querySelector('#neuralElapsed').textContent.startsWith('WEBGPU')&&!document.querySelector('#neuralStop').hidden,null,{timeout:120000});
 const cancelStarted=Date.now();await page.locator('#neuralStop').click();
 await page.waitForFunction(prior=>{const a=document.querySelector('#activity');return a.dataset.runId!==prior&&a.dataset.completedRun===a.dataset.runId&&a.dataset.runState==='done'&&!document.querySelector('#run').disabled},stopPrior,{timeout:15000});
 const cancelMs=Date.now()-cancelStarted,stopNotice=await page.locator('#neuralInfo').textContent();
 if(cancelMs>15000||await page.locator('#status').textContent()!=='Готово · без ViTMatte'||!stopNotice.includes('остановлено пользователем')||await page.locator('#save').isDisabled()||await page.locator('#neuralStop').isVisible()||metrics.filter(x=>x.startsWith('Neural D7.23 {')).length!==metricCount)throw Error('Stop did not preserve baseline without neural success: '+stopNotice);
 const stopDownload=page.waitForEvent('download');await page.locator('#save').click();await (await stopDownload).saveAs('preview-evidence/d723-cancelled.png');
 fs.writeFileSync('preview-evidence/d723-cancelled.json',JSON.stringify({cancelMs,notice:stopNotice,neuralCompleted:false,baselineExported:true},null,2));console.log('D7.23 browser cancellation PASS '+JSON.stringify({cancelMs,neuralCompleted:false,baselineExported:true}));
 await page.unroute(gpuRoute);await page.locator('#neuralBackend').selectOption('wasm');
 // Public synthetic object with no hair. A graceful baseline is not a neural PASS.
 const blank=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=256;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#eee';ctx.fillRect(0,0,256,256);ctx.fillStyle='#3568aa';ctx.fillRect(65,65,125,125);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#photo').setInputFiles({name:'no-hair.png',mimeType:'image/png',buffer:Buffer.from(blank,'base64')});await page.waitForFunction(()=>!document.querySelector('#run').disabled);
 const prior=await page.locator('#activity').getAttribute('data-run-id');await page.locator('#run').click();
 await page.waitForFunction(prior=>{const a=document.querySelector('#activity');return a.dataset.runId!==prior&&a.dataset.completedRun===a.dataset.runId&&a.dataset.runState==='done'&&!document.querySelector('#run').disabled},prior,{timeout:720000});
 const msg=await page.locator('#status').textContent(),notice=await page.locator('#neuralInfo').textContent();if(msg!=='Готово · без ViTMatte'||!notice.includes('ViTMatte пропущен')||await page.locator('#save').isDisabled())throw Error('No-hair graceful fallback not confirmed: '+msg+' '+notice);
 const dn=page.waitForEvent('download');await page.locator('#save').click();await (await dn).saveAs('preview-evidence/d723-no-hair.png');console.log('D7.23 no-hair UI fallback PASS (no neural inference claimed)');
}
if(!metrics.some(x=>x.includes('"engine":"D7.4"')))throw Error('D7.4 execution not confirmed');
if(!metrics.some(x=>x.includes('"engine":"D7.9"')))throw Error('D7.9 execution not confirmed');
fs.writeFileSync('preview-evidence/metrics.json',JSON.stringify(metrics,null,2));if(!metrics.some(x=>x.includes('\"engine\":\"D7.2\"')))throw Error('D7.2 execution not confirmed');if(!metrics.some(x=>x.includes('\"engine\":\"D7.3\"')))throw Error('D7.3 execution not confirmed');}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});

const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage();
 await page.goto('http://localhost:8765/');
 const rows=[];
 for(const item of JSON.parse(fs.readFileSync('real-fixtures/manifest.json'))){
 const result=await page.evaluate(async({name,size})=>{
 const load=async path=>{const im=new Image();im.src=path;await im.decode();return im};
 const im=await load('/real-fixtures/'+name+'.png'),truth=await load('/real-fixtures/'+name+'-truth.png');
 const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');ctx.drawImage(im,0,0,size,size);
 const pixels=ctx.getImageData(0,0,size,size).data;
 window.qualityWorker ||= new Worker('/inference-worker.js',{type:'module'});
 const t=performance.now();
 const r=await new Promise((resolve,reject)=>{const w=window.qualityWorker;w.onmessage=({data})=>{if(data.error)reject(Error(data.error));else if(data.values)resolve(data)};w.onerror=reject;w.postMessage({mode:'wasm',size,pixels},[pixels.buffer])});
 const mask=ctx.createImageData(size,size);
 for(let i=0;i<r.values.length;i++){if(!Number.isFinite(r.values[i]))throw Error('Nonfinite');const v=Math.round(255/(1+Math.exp(-r.values[i])));mask.data.set([v,v,v,255],i*4)}
 ctx.putImageData(mask,0,0);
 const d=document.createElement('canvas');d.width=im.width;d.height=im.height;const dc=d.getContext('2d');dc.imageSmoothingQuality='high';dc.drawImage(c,0,0,d.width,d.height);const p=dc.getImageData(0,0,d.width,d.height).data;
 dc.drawImage(truth,0,0);const a=dc.getImageData(0,0,d.width,d.height).data;
 let err=0,edge=0,n=0,inter=0,union=0;
 for(let i=0;i<a.length;i+=4){const e=Math.abs(p[i]-a[i])/255;err+=e;if(a[i]>0&&a[i]<255){edge+=e;n++}if(p[i]>=128||a[i]>=128)union++;if(p[i]>=128&&a[i]>=128)inter++}
 return {name,size,mae:err/(a.length/4),soft_mae:n?edge/n:null,iou:inter/Math.max(1,union),inferenceMs:r.inferenceMs,totalMs:performance.now()-t};
 },{name:item.name,size:Number(process.env.SIZE)});
 rows.push(result);console.log(JSON.stringify(result));
 }
 fs.writeFileSync('real-fixtures/metrics.json',JSON.stringify(rows,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

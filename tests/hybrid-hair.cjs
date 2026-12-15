const {chromium}=require('playwright');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:8766/');
 const results=await page.evaluate(async()=>{
 const {ImageSegmenter,FilesetResolver}=await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs');
 const t=performance.now(),files=await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm');
 const segmenter=await ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:'/evidence/hybrid/hair.tflite',delegate:'CPU'},runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false});
 const initMs=performance.now()-t,labels=segmenter.getLabels();
 const hairIndex=labels.findIndex(x=>x.toLowerCase()==='hair');
 if(hairIndex<0)throw Error('Missing hair label: '+labels.join(','));
 const load=async path=>{const im=new Image();im.src=path;await im.decode();return im;};
 const records=[];
 for(const name of ['portrait','hair-portrait']){
 const base=await load('/evidence/'+name+'-A.png'),original=await load('/evidence/'+name+'.jpg');
 const w=base.width,h=base.height,n=w*h,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(original,0,0,w,h);const rgb=ctx.getImageData(0,0,w,h);
 ctx.clearRect(0,0,w,h);ctx.drawImage(base,0,0);const rgba=ctx.getImageData(0,0,w,h);
 const begin=performance.now(),seg=segmenter.segment(original),inferenceMs=performance.now()-begin;
 const m=seg.confidenceMasks[hairIndex],prob=m.getAsFloat32Array(),mw=m.width,mh=m.height;
 const hc=document.createElement('canvas');hc.width=mw;hc.height=mh;const hx=hc.getContext('2d'),hd=hx.createImageData(mw,mh);
 for(let i=0;i<prob.length;i++){hd.data[4*i]=hd.data[4*i+1]=hd.data[4*i+2]=Math.round(255*prob[i]);hd.data[4*i+3]=255;}hx.putImageData(hd,0,0);seg.close();
 ctx.clearRect(0,0,w,h);ctx.drawImage(hc,0,0,w,h);const hp=ctx.getImageData(0,0,w,h).data;
 const out=new ImageData(new Uint8ClampedArray(rgba.data),w,h),start=performance.now();
 // Require nearby confident hair on opposite sides and nearby known background.
 // Low hair probability alone is never sufficient. Match original background
 // color, reject skin-like pixels, and limit changes to supported local gaps.
 let changed=0;const r=Math.max(3,Math.round(Math.max(w,h)/160));
 for(let y=2*r;y<h-2*r;y++)for(let x=2*r;x<w-2*r;x++){
 const i=y*w+x,k=4*i;if(rgba.data[k+3]<32||hp[k]>64)continue;
 const R=rgb.data[k],G=rgb.data[k+1],B=rgb.data[k+2];
 if(R>G+12&&R>B+18&&G>B+4)continue;
 let pairs=0;for(const [dx,dy] of [[r,0],[0,r],[r,r],[r,-r]])if(hp[4*((y+dy)*w+x+dx)]>180&&hp[4*((y-dy)*w+x-dx)]>180)pairs++;
 if(!pairs)continue;
 let bg=Infinity,fg=Infinity;
 for(let dy=-2*r;dy<=2*r;dy+=r)for(let dx=-2*r;dx<=2*r;dx+=r){
 const j=4*((y+dy)*w+x+dx),d=(R-rgb.data[j])**2+(G-rgb.data[j+1])**2+(B-rgb.data[j+2])**2;
 if(rgba.data[j+3]<12)bg=Math.min(bg,d);if(hp[j]>200)fg=Math.min(fg,d);
 }
 if(bg>900||fg<bg*2+400)continue;
 out.data[k+3]=Math.round(rgba.data[k+3]*Math.max(.05,hp[k]/255));changed++;
 }
 const refineMs=performance.now()-start;
 const png=(data,black=false)=>{ctx.clearRect(0,0,w,h);ctx.putImageData(data,0,0);if(black){ctx.globalCompositeOperation='destination-over';ctx.fillStyle='black';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';}return canvas.toDataURL('image/png').split(',')[1]};
 records.push({name,w,h,inferenceMs,refineMs,changed,baseBlack:png(rgba,true),hybridBlack:png(out,true),hybrid:png(out),hairMask:hc.toDataURL('image/png').split(',')[1]});
 }
 segmenter.close();return {initMs,labels,records,heapBytes:performance.memory?.usedJSHeapSize??null};
 });
 for(const r of results.records)for(const key of ['baseBlack','hybridBlack','hybrid','hairMask']){fs.writeFileSync('evidence/hybrid/'+r.name+'-'+key+'.png',Buffer.from(r[key],'base64'));delete r[key];}
 fs.writeFileSync('evidence/hybrid/metrics.json',JSON.stringify({...results,platform:'Linux Chromium mobile viewport; not physical phone',weightsBytes:fs.statSync('evidence/hybrid/hair.tflite').size},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

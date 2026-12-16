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
 const multi=await ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:'/evidence/hybrid/multiclass.tflite',delegate:'CPU'},runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false});
 const multiclassLabels=multi.getLabels();
 if(multiclassLabels.length<6)throw Error('Expected multiclass labels: '+multiclassLabels.join(','));
 const records=[];
 for(const name of ['portrait','hair-portrait']){
 const base=await load('/evidence/'+name+'-A.png'),original=await load('/evidence/'+name+'.jpg');
 const w=base.width,h=base.height,n=w*h,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(original,0,0,w,h);const rgb=ctx.getImageData(0,0,w,h);
 ctx.clearRect(0,0,w,h);ctx.drawImage(base,0,0);const rgba=ctx.getImageData(0,0,w,h);
 const begin=performance.now(),seg=segmenter.segment(original),inferenceMs=performance.now()-begin;
 const semanticMasks=seg.confidenceMasks.map((mask,index)=>{
 const c=document.createElement('canvas');c.width=mask.width;c.height=mask.height;
 const cx=c.getContext('2d'),d=cx.createImageData(c.width,c.height),p=mask.getAsFloat32Array();
 for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(255*p[i]);d.data[4*i+3]=255;}
 cx.putImageData(d,0,0);
 return {index,label:labels[index]??'unknown',width:c.width,height:c.height,png:c.toDataURL('image/png').split(',')[1]};
 });
 const multiStart=performance.now(),ms=multi.segment(original),multiclassMs=performance.now()-multiStart;
 const multiclassMasks=ms.confidenceMasks.map((mask,index)=>{
 const c=document.createElement('canvas');c.width=mask.width;c.height=mask.height;
 const cx=c.getContext('2d'),d=cx.createImageData(c.width,c.height),p=mask.getAsFloat32Array();
 for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(255*p[i]);d.data[4*i+3]=255;}
 cx.putImageData(d,0,0);
 return {index,label:multiclassLabels[index]??'unknown',width:c.width,height:c.height,png:c.toDataURL('image/png').split(',')[1]};
 });
 ms.close();
 const m=seg.confidenceMasks[hairIndex],prob=m.getAsFloat32Array(),mw=m.width,mh=m.height;
 const hc=document.createElement('canvas');hc.width=mw;hc.height=mh;const hx=hc.getContext('2d'),hd=hx.createImageData(mw,mh);
 for(let i=0;i<prob.length;i++){hd.data[4*i]=hd.data[4*i+1]=hd.data[4*i+2]=Math.round(255*prob[i]);hd.data[4*i+3]=255;}hx.putImageData(hd,0,0);seg.close();
 ctx.clearRect(0,0,w,h);ctx.drawImage(hc,0,0,w,h);const hp=ctx.getImageData(0,0,w,h).data;
 // ROI experiment: use the existing confident hair extent, padded by 20%.
 let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(hp[4*(y*w+x)]>180){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(x1<x0)throw Error('No confident hair ROI');
 const pad=Math.ceil(Math.max(x1-x0+1,y1-y0+1)*.2);
 x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
 const rw=x1-x0+1,rh=y1-y0+1,roi=document.createElement('canvas');roi.width=rw;roi.height=rh;
 const rc=roi.getContext('2d');rc.putImageData(rgb,-x0,-y0);
 const regionalStart=performance.now(),regional=multi.segment(roi),regionalMs=performance.now()-regionalStart;
 const regionalMasks=regional.confidenceMasks.map((mask,index)=>{
 const c=document.createElement('canvas');c.width=mask.width;c.height=mask.height;
 const cx=c.getContext('2d'),d=cx.createImageData(c.width,c.height),p=mask.getAsFloat32Array();
 for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(255*p[i]);d.data[4*i+3]=255;}
 cx.putImageData(d,0,0);
 return {index,label:multiclassLabels[index],width:c.width,height:c.height,png:c.toDataURL('image/png').split(',')[1]};
 });
 regional.close();
 const rt=performance.now(),rs=segmenter.segment(roi),roiMs=performance.now()-rt;
 const rm=rs.confidenceMasks[hairIndex],rp=rm.getAsFloat32Array(),rmw=rm.width,rmh=rm.height;
 const native=document.createElement('canvas');native.width=rmw;native.height=rmh;
 const nc=native.getContext('2d'),nd=nc.createImageData(rmw,rmh);
 for(let j=0;j<rp.length;j++){nd.data[4*j]=nd.data[4*j+1]=nd.data[4*j+2]=Math.round(255*rp[j]);nd.data[4*j+3]=255;}
 nc.putImageData(nd,0,0);rs.close();
 const local=document.createElement('canvas');local.width=rw;local.height=rh;const lc=local.getContext('2d');lc.drawImage(native,0,0,rw,rh);
 const lp=lc.getImageData(0,0,rw,rh).data;
 let abs=0,down=0,up=0;for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const d=lp[4*(y*rw+x)]-hp[4*((y+y0)*w+x+x0)];abs+=Math.abs(d);if(d<0)down++;if(d>0)up++;}
 const globalCrop=document.createElement('canvas');globalCrop.width=rw;globalCrop.height=rh;globalCrop.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(hp),w,h),-x0,-y0);
 const zoom=document.createElement('canvas');zoom.width=rw*4;zoom.height=rh*4;const zc=zoom.getContext('2d');zc.imageSmoothingEnabled=false;
 const zoomPng=c=>{zc.drawImage(c,0,0,zoom.width,zoom.height);return zoom.toDataURL('image/png').split(',')[1]};
 const roiEvidence={globalOutput:[mw,mh],localOutput:[rmw,rmh],roi:{x:x0,y:y0,width:rw,height:rh},roiMs,meanAbsoluteProbabilityDifference:abs/(rw*rh*255),lower:down,higher:up};
 const roiGlobal400=zoomPng(globalCrop),roiLocal400=zoomPng(local),roiOriginal400=zoomPng(roi);
 const out=new ImageData(new Uint8ClampedArray(rgba.data),w,h),start=performance.now();
 // Evidence only: first count which original v1 guard blocks candidates.
 // This pipeline does not change application sources.
 const r=Math.max(3,Math.round(Math.max(w,h)/160));
 const oldFunnel={lowHairWithAlpha:0,skinPass:0,oppositeHairPass:0,nearBackgroundAnchor:0,finalPass:0};
 for(let y=2*r;y<h-2*r;y++)for(let x=2*r;x<w-2*r;x++){
  const k=4*(y*w+x);if(rgba.data[k+3]<32||hp[k]>64)continue;oldFunnel.lowHairWithAlpha++;
  const R=rgb.data[k],G=rgb.data[k+1],B=rgb.data[k+2];
  if(R>G+12&&R>B+18&&G>B+4)continue;oldFunnel.skinPass++;
  let pairs=0;for(const [dx,dy] of [[r,0],[0,r],[r,r],[r,-r]])if(hp[4*((y+dy)*w+x+dx)]>180&&hp[4*((y-dy)*w+x-dx)]>180)pairs++;
  if(!pairs)continue;oldFunnel.oppositeHairPass++;
  let bg=Infinity,fg=Infinity;
  for(let dy=-2*r;dy<=2*r;dy+=r)for(let dx=-2*r;dx<=2*r;dx+=r){
   const j=4*((y+dy)*w+x+dx),d=(R-rgb.data[j])**2+(G-rgb.data[j+1])**2+(B-rgb.data[j+2])**2;
   if(rgba.data[j+3]<12)bg=Math.min(bg,d);if(hp[j]>200)fg=Math.min(fg,d);
  }
  if(bg===Infinity)continue;oldFunnel.nearBackgroundAnchor++;
  if(bg>900||fg<bg*2+400)continue;oldFunnel.finalPass++;
 }
 // V2 diagnostic: square-dilate only confidently recognized hair.
 // It is a visual hypothesis, not a production alpha solution.
 const hh=new Uint8Array(n),horizontal=new Uint8Array(n),near=new Uint8Array(n);
 for(let i=0;i<n;i++)hh[i]=hp[4*i]>180?1:0;
 for(let y=0;y<h;y++){
  let last=-2*r;for(let x=0;x<w;x++){let i=y*w+x;if(hh[i])last=x;if(x-last<=r)horizontal[i]=1;}
  last=w+2*r;for(let x=w-1;x>=0;x--){let i=y*w+x;if(hh[i])last=x;if(last-x<=r)horizontal[i]=1;}
 }
 for(let x=0;x<w;x++){
  let last=-2*r;for(let y=0;y<h;y++){let i=y*w+x;if(horizontal[i])last=y;if(y-last<=r)near[i]=1;}
  last=h+2*r;for(let y=h-1;y>=0;y--){let i=y*w+x;if(horizontal[i])last=y;if(last-y<=r)near[i]=1;}
 }
 const model=new Float32Array(h*3),valid=new Uint8Array(h),edge=Math.max(4,Math.floor(w/10));
 for(let y=0;y<h;y++){
  const sum=[0,0,0],sq=[0,0,0];let count=0;
  for(let x=0;x<w;x++){
   if(x>=edge&&x<w-edge)continue;
   let k=4*(y*w+x);if(rgba.data[k+3]>=16)continue;
   count++;
   for(let c=0;c<3;c++){let v=rgb.data[k+c];sum[c]+=v;sq[c]+=v*v;}
  }
  if(count<Math.max(12,Math.floor(w*.03)))continue;
  let maxSd=0;for(let c=0;c<3;c++){
   const mean=sum[c]/count;model[3*y+c]=mean;
   maxSd=Math.max(maxSd,Math.sqrt(Math.max(0,sq[c]/count-mean*mean)));
  }
  if(maxSd<=12)valid[y]=1;
 }
 const debug={v1Funnel:oldFunnel,hairNear:0,lowHairOpaqueNear:0,reliableBackground:0,backgroundColorMatch:0,skinProtected:0,changed:0,highHairChanged:0,outsideHairChanged:0,rowsWithReliableBackground:valid.reduce((s,v)=>s+v,0)};
 const candidatePixels=new ImageData(w,h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=4*i;
  if(!near[i])continue;debug.hairNear++;
  if(rgba.data[k+3]<32||hp[k]>64)continue;debug.lowHairOpaqueNear++;
  if(!valid[y])continue;debug.reliableBackground++;
  const R=rgb.data[k],G=rgb.data[k+1],B=rgb.data[k+2];
  const dr=R-model[3*y],dg=G-model[3*y+1],db=B-model[3*y+2];
  if(dr*dr+dg*dg+db*db>400)continue;debug.backgroundColorMatch++;
  if(R>G+12&&R>B+18&&G>B+4){debug.skinProtected++;continue;}
  // Explicit diagnostic hard rejection: if the row-color test is wrong, the
  // black-background PNG will reveal the resulting missing hair.
  out.data[k+3]=0;candidatePixels.data[k]=255;candidatePixels.data[k+1]=20;candidatePixels.data[k+2]=20;candidatePixels.data[k+3]=255;
  debug.changed++;if(hh[i])debug.highHairChanged++;if(!near[i])debug.outsideHairChanged++;
 }
 // RGB-only experiment against the actual existing C matte, not the raw A mask.
 const {removeHairSpill}=await import('/matte-refinement.mjs');
 const current=await load('/evidence/'+name+'-C.png');
 ctx.clearRect(0,0,w,h);ctx.drawImage(current,0,0,w,h);
 const before=ctx.getImageData(0,0,w,h),after=new ImageData(new Uint8ClampedArray(before.data),w,h);
 const dt=performance.now();let rgbChanged=0,alphaChanged=0;
 const radius=Math.min(32,Math.max(8,Math.round(Math.max(w,h)/80)));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=4*i,a=before.data[k+3];
  if(!near[i]||a<8||a>=250)continue;
  let f=-1,b=-1,fd=Infinity,bd=Infinity;
  for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2){
   const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
   const j=yy*w+xx,z=4*j,d=dx*dx+dy*dy;
   if(before.data[z+3]>=250&&hp[z]>180&&d<fd){f=z;fd=d;}
   if(before.data[z+3]<=5&&d<bd){b=z;bd=d;}
  }
  if(f<0||b<0)continue;
  const v=Array.from(before.data.slice(k,k+3)),fg=Array.from(rgb.data.slice(f,f+3)),bg=Array.from(rgb.data.slice(b,b+3));
  const recovered=removeHairSpill(v,fg,bg);
  for(let c=0;c<3;c++)after.data[k+c]=recovered[c];
  if(v.some((v,c)=>v!==after.data[k+c]))rgbChanged++;
 }
 for(let i=0;i<n;i++)if(before.data[4*i+3]!==after.data[4*i+3])alphaChanged++;
 if(alphaChanged)throw Error('RGB-only alpha invariant');
 const {applyApprovedHairRgb}=await import('/hair-dehalo.mjs');
 const actual=applyApprovedHairRgb(before.data,rgb.data,hp,w,h);
 for(let i=0;i<after.data.length;i++)if(actual.pixels[i]!==after.data[i])throw Error('Approved C does not reproduce original experiment '+name+' byte '+i);
 if(actual.metrics.rgbChanged!==rgbChanged||actual.metrics.alphaChanged!==0)throw Error('Approved C metrics mismatch');
 const {applyExperimentalHairRgb}=await import('/hair-dehalo.mjs');
 const plusStart=performance.now(),plus=applyExperimentalHairRgb(before.data,rgb.data,hp,w,h);
 const plusMs=performance.now()-plusStart;
 let plusRgbDiff=0,plusAlphaDiff=0,plusOpaqueDiff=0,plusBackgroundDiff=0,plusOutsideHair=0;
 for(let i=0;i<n;i++){
  const k=i*4;
  if(plus.pixels[k+3]!==after.data[k+3])plusAlphaDiff++;
  if(plus.pixels[k]!==after.data[k]||plus.pixels[k+1]!==after.data[k+1]||plus.pixels[k+2]!==after.data[k+2]){
   plusRgbDiff++;
   if(after.data[k+3]>=250)plusOpaqueDiff++;
   if(after.data[k+3]<=5)plusBackgroundDiff++;
   if(hp[k]<42)plusOutsideHair++;
  }
 }
 if(plusAlphaDiff||plusOpaqueDiff||plusBackgroundDiff||plusOutsideHair)throw Error('Hair C+ Freeze violated '+name+' '+JSON.stringify({plusAlphaDiff,plusOpaqueDiff,plusBackgroundDiff,plusOutsideHair}));
 if(plus.metrics.additionalRgbChanged!==plusRgbDiff)throw Error('Hair C+ metric mismatch '+name);
 const plusMetrics={...plus.metrics,vsApprovedRgbChanged:plusRgbDiff,alphaChangedVsApproved:plusAlphaDiff,opaqueRgbChanged:plusOpaqueDiff,backgroundRgbChanged:plusBackgroundDiff,outsideHairRgbChanged:plusOutsideHair,ms:plusMs};
 const plusData=new ImageData(plus.pixels,w,h);
 const dehaloMetrics={rgbChanged,alphaChanged,ms:performance.now()-dt};
 const changed=debug.changed;
 const refineMs=performance.now()-start;
 const png=(data,black=false)=>{ctx.clearRect(0,0,w,h);ctx.putImageData(data,0,0);if(black){ctx.globalCompositeOperation='destination-over';ctx.fillStyle='black';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';}return canvas.toDataURL('image/png').split(',')[1]};
 const dehaloBefore=png(before,true),dehaloAfter=png(after,true),dehaloTransparent=png(after);
 const cropBlack=data=>{png(data,true);roi.getContext('2d').drawImage(canvas,x0,y0,rw,rh,0,0,rw,rh);return zoomPng(roi);};
 const dehaloBefore400=cropBlack(before),dehaloAfter400=cropBlack(after);
 const plusBlack=png(plusData,true),plusTransparent=png(plusData);
 const plus400=cropBlack(plusData);
 const {refineLocalHairBackground,refineHairResidualAlpha}=await import('/hair-local-bg-refine.mjs');
 const d65Start=performance.now(),d65=refineLocalHairBackground(plus.pixels,rgb.data,hp,w,h),d65Ms=performance.now()-d65Start;
 let d65Rgb=0,d65Alpha=0,d65Outside=0,d65Protected=0;
 for(let k=0;k<4*n;k+=4){
  if([0,1,2].some(c=>d65.pixels[k+c]!==plus.pixels[k+c]))d65Rgb++;
  if(d65.pixels[k+3]!==plus.pixels[k+3]){d65Alpha++;if(hp[k]<24)d65Outside++;if(hp[k]>=150||plus.pixels[k+3]<=5||plus.pixels[k+3]>=250)d65Protected++;}
 }
 if(d65Outside||d65Protected||d65Alpha!==d65.metrics.alphaChanged)throw Error('D6.5 freeze violation');
 const d65Metrics={...d65.metrics,ms:d65Ms,rgbPixelsChanged:d65Rgb,outsideHairChanged:d65Outside,protectedChanged:d65Protected};
 const d65Data=new ImageData(d65.pixels,w,h);
 const d64Start=performance.now(),d64=refineHairResidualAlpha(d65.pixels,rgb.data,hp,w,h),d64Ms=performance.now()-d64Start;
 let d64Rgb=0,d64Alpha=0,d64Outside=0,d64Protected=0;
 for(let k=0;k<4*n;k+=4){
  if([0,1,2].some(c=>d64.pixels[k+c]!==d65.pixels[k+c]))d64Rgb++;
  if(d64.pixels[k+3]!==d65.pixels[k+3]){d64Alpha++;if(hp[k]<18)d64Outside++;if(hp[k]>=145||d65.pixels[k+3]<=5||d65.pixels[k+3]>=250)d64Protected++;}
 }
 if(d64Rgb||d64Outside||d64Protected||d64Alpha!==d64.metrics.alphaChanged)throw Error('D6.4 freeze violation '+name+' '+JSON.stringify({d64Rgb,d64Alpha,d64Outside,d64Protected,reportedAlpha:d64.metrics.alphaChanged}));
 const d64Metrics={...d64.metrics,ms:d64Ms,rgbPixelsChanged:d64Rgb,outsideHairChanged:d64Outside,protectedChanged:d64Protected};
 const d64Data=new ImageData(d64.pixels,w,h);
 const d65Before=png(plusData),d65After=png(d65Data),d65Before400=cropBlack(plusData),d65After400=cropBlack(d65Data);
 const d64Before=png(d65Data),d64After=png(d64Data),d64Before400=cropBlack(d65Data),d64After400=cropBlack(d64Data);
 const decodeMaps=async(maps,W,H)=>Promise.all(maps.map(async m=>{const im=new Image();im.src='data:image/png;base64,'+m.png;await im.decode();const c=document.createElement('canvas');c.width=W;c.height=H;const cx=c.getContext('2d');cx.drawImage(im,0,0,W,H);const d=cx.getImageData(0,0,W,H).data;return Uint8Array.from({length:W*H},(_,i)=>d[i*4]);}));
 const {regionalMatte}=await import('/hair-regional-matte.mjs');
 const gm=await decodeMaps(multiclassMasks,w,h),lm=await decodeMaps(regionalMasks,rw,rh);
 const d72=regionalMatte(plus.pixels,rgb.data,gm,lm,w,h,{x:x0,y:y0,width:rw,height:rh});
 const d72Data=new ImageData(d72.pixels,w,h);
 for(let i=0;i<n;i++)if(d72.region[i]!==1)for(let c=0;c<4;c++)if(d72.pixels[i*4+c]!==plus.pixels[i*4+c])throw Error('Regional freeze violation');
 const d72Before400=cropBlack(plusData),d72After400=cropBlack(d72Data);
 zoom.width=rw*8;zoom.height=rh*8;zc.imageSmoothingEnabled=false;
 const d72Before800=cropBlack(plusData),d72After800=cropBlack(d72Data);
 const d72After=png(d72Data);
 records.push({d72Metrics:d72.metrics,d72Before400,d72After400,d72Before800,d72After800,d72After,regionalMasks,regionalMs,multiclassMasks,multiclassMs,semanticMasks,d65Metrics,d65Before,d65After,d65Before400,d65After400,d64Metrics,d64Before,d64After,d64Before400,d64After400,dehaloMetrics,plusMetrics,plusBlack,plusTransparent,plus400,dehaloBefore,dehaloAfter,dehaloTransparent,dehaloBefore400,dehaloAfter400,name,w,h,inferenceMs,refineMs,changed,debug,roiEvidence,roiGlobal400,roiLocal400,roiOriginal400,baseBlack:png(rgba,true),hybridBlack:png(out,true),hybrid:png(out),candidateMap:png(candidatePixels),hairMask:hc.toDataURL('image/png').split(',')[1]});
 }
 multi.close();segmenter.close();return {initMs,labels,multiclassLabels,records,heapBytes:performance.memory?.usedJSHeapSize??null};
 });
 for(const r of results.records)for(const key of ['d72Before400','d72After400','d72Before800','d72After800','d72After','baseBlack','hybridBlack','hybrid','candidateMap','hairMask','roiGlobal400','roiLocal400','roiOriginal400','dehaloBefore','dehaloAfter','dehaloTransparent','dehaloBefore400','dehaloAfter400','plusBlack','plusTransparent','plus400','d65Before','d65After','d65Before400','d65After400','d64Before','d64After','d64Before400','d64After400']){fs.writeFileSync('evidence/hybrid/'+r.name+'-'+key+'.png',Buffer.from(r[key],'base64'));delete r[key];}
 for(const r of results.records)for(const m of r.semanticMasks){fs.writeFileSync('evidence/hybrid/'+r.name+'-semantic-'+m.index+'.png',Buffer.from(m.png,'base64'));delete m.png;}
 for(const r of results.records)for(const m of r.multiclassMasks){fs.writeFileSync('evidence/hybrid/'+r.name+'-multiclass-'+m.index+'.png',Buffer.from(m.png,'base64'));delete m.png;}
 for(const r of results.records)for(const m of r.regionalMasks){fs.writeFileSync('evidence/hybrid/'+r.name+'-regional-'+m.index+'.png',Buffer.from(m.png,'base64'));delete m.png;}
 fs.writeFileSync('evidence/hybrid/metrics.json',JSON.stringify({...results,platform:'Linux Chromium mobile viewport; not physical phone',weightsBytes:fs.statSync('evidence/hybrid/hair.tflite').size},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

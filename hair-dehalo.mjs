// drmPhotoStudio v0.5.0 — approved Hair RGB Dehalo, visual reference:
// GitHub Actions artifact 16917310259 / hybrid/hair-portrait-dehaloAfter.png.
// Reuses the existing v5 matte. Alpha and opaque object pixels are not modified here.
import {removeHairSpill} from "./matte-refinement.mjs";
import {regionalMatte} from "./hair-regional-matte.mjs";
import {prepareHairLab,renderHairLab} from "./hair-lab.mjs";
import {prepareHaloLab,renderHaloLab} from "./hair-halo-d74.mjs";
import {prepareResidualLab,renderResidualLab} from "./hair-halo-d79.mjs";
import {findNeuralRoi} from "./neural-roi.mjs";
const MODEL_SHA256="2628cf3ce5f695f604cbea2841e00befcaa3624bf80caf3664bef2656d59bf84";
const CDN="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
let segmenterPromise;
async function loadSegmenter(){
 if(!segmenterPromise)segmenterPromise=(async()=>{
  const [{ImageSegmenter,FilesetResolver},response]=await Promise.all([
   import(CDN+"/vision_bundle.mjs"),fetch(new URL("./hair.tflite",import.meta.url),{cache:"force-cache"})
  ]);
  if(!response.ok)throw Error("Hair segmenter weights HTTP "+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(x=>x.toString(16).padStart(2,"0")).join("");
  if(digest!==MODEL_SHA256)throw Error("Hair model SHA256 mismatch");
  const files=await FilesetResolver.forVisionTasks(CDN+"/wasm");
  const segmenter=await ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetBuffer:bytes,delegate:"CPU"},runningMode:"IMAGE",outputConfidenceMasks:true,outputCategoryMask:false});
  const labels=segmenter.getLabels(),hairIndex=labels.findIndex(x=>x.toLowerCase()==="hair");
  if(hairIndex<0){segmenter.close();throw Error("Hair label missing");}
  return {segmenter,hairIndex};
 })().catch(e=>{segmenterPromise=null;throw e;});
 return segmenterPromise;
}
// Pure reproduction of the RGB-only experiment in tests/hybrid-hair.cjs.
// hairMask is the 4-channel full-resolution resampled uint8 confidence mask.
export function applyApprovedHairRgb(before,originalRgb,hairMask,w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>20000000||before.length!==4*w*h||originalRgb.length!==4*w*h||hairMask.length!==4*w*h)throw new RangeError("Hair dehalo dimensions");
 const n=w*h,out=new Uint8ClampedArray(before),r=Math.max(3,Math.round(Math.max(w,h)/160));
 const hh=new Uint8Array(n),horizontal=new Uint8Array(n),near=new Uint8Array(n);
 for(let i=0;i<n;i++)hh[i]=hairMask[4*i]>180?1:0;
 for(let y=0;y<h;y++){
  let last=-2*r;for(let x=0;x<w;x++){const i=y*w+x;if(hh[i])last=x;if(x-last<=r)horizontal[i]=1;}
  last=w+2*r;for(let x=w-1;x>=0;x--){const i=y*w+x;if(hh[i])last=x;if(last-x<=r)horizontal[i]=1;}
 }
 for(let x=0;x<w;x++){
  let last=-2*r;for(let y=0;y<h;y++){const i=y*w+x;if(horizontal[i])last=y;if(y-last<=r)near[i]=1;}
  last=h+2*r;for(let y=h-1;y>=0;y--){const i=y*w+x;if(horizontal[i])last=y;if(last-y<=r)near[i]=1;}
 }
 const radius=Math.min(32,Math.max(8,Math.round(Math.max(w,h)/80)));
 let rgbChanged=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=i*4,a=before[k+3];
  if(!near[i]||a<8||a>=250)continue;
  let f=-1,b=-1,fd=Infinity,bd=Infinity;
  for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2){
   const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
   const j=yy*w+xx,z=4*j,d=dx*dx+dy*dy;
   if(before[z+3]>=250&&hairMask[z]>180&&d<fd){f=z;fd=d;}
   if(before[z+3]<=5&&d<bd){b=z;bd=d;}
  }
  if(f<0||b<0)continue;
  const v=Array.from(before.slice(k,k+3)),fg=Array.from(originalRgb.slice(f,f+3)),bg=Array.from(originalRgb.slice(b,b+3));
  const recovered=removeHairSpill(v,fg,bg);
  for(let c=0;c<3;c++)out[k+c]=recovered[c];
  if(v.some((v,c)=>v!==out[k+c]))rgbChanged++;
 }
 return {pixels:out,metrics:{rgbChanged,alphaChanged:0}};
}
// Hair C+ isolated RGB experiment. Does not modify matte alpha, segmentation,
// object pixels or the approved v0.5.0 function. Requires an RGB/alpha baseline
// and the EXACT same hair confidence mask as the approved run.
const sq=n=>n*n;
export function applyExperimentalHairRgb(before,originalRgb,hairMask,w,h){
 const result=applyApprovedHairRgb(before,originalRgb,hairMask,w,h);
 const out=result.pixels;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>20000000)throw new RangeError("C+ dimensions");
 const n=w*h,step=Math.max(2,Math.round(Math.max(w,h)/320));
 const changedBase=new Uint8Array(n),hairRegion=new Uint8Array(n);
 const luminance=(rgb,k)=>.2126*rgb[k]+.7152*rgb[k+1]+.0722*rgb[k+2];
 for(let i=0;i<n;i++){const k=i*4;changedBase[i]=(before[k]!==out[k]||before[k+1]!==out[k+1]||before[k+2]!==out[k+2])?1:0;hairRegion[i]=hairMask[k]>55?1:0;}
 // Reconsider only existing C low-alpha output or immediate hair-boundary pixels,
 // excluding definite background and foreground. No new alpha hallucination.
 let rgbChanged=0,additionalRgbChanged=0,protectedStrands=0,skippedUncertain=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=4*i,a=before[k+3],hair=hairMask[k];
  if(a<8||a>=250||hair<42)continue;
  // Confidence/alpha protection: hair centerlines should never be repainted
  // with neighboring colors or faded solely to compensate for light spill.
  if(a>=180&&hair>=180){protectedStrands++;continue;}
  // Local background and strand anchors from the same immutable C matte.
  const radius=Math.min(10,Math.max(4,Math.round(Math.max(w,h)/250)));
  let nearestBg=-1,db=Infinity,nearestFg=-1,df=Infinity;
  for(let dy=-radius;dy<=radius;dy+=step)for(let dx=-radius;dx<=radius;dx+=step){
   const X=x+dx,Y=y+dy;if(X<0||X>=w||Y<0||Y>=h)continue;
   const j=Y*w+X,p=4*j,d=dx*dx+dy*dy;
   if(before[p+3]<=5&&d<db){nearestBg=p;db=d;}
   if(before[p+3]>=250&&hairMask[p]>=175&&d<df){nearestFg=p;df=d;}
  }
  if(nearestBg<0||nearestFg<0){skippedUncertain++;continue;}
  const bgLum=luminance(originalRgb,nearestBg),fgLum=luminance(originalRgb,nearestFg);
  const oldLum=luminance(out,k);
  // Only reverse a demonstrably bright halo between dark hair and bright BG.
  if(bgLum-fgLum<42||oldLum-fgLum<32)continue;
  const src=[out[k],out[k+1],out[k+2]];
  const fg=[originalRgb[nearestFg],originalRgb[nearestFg+1],originalRgb[nearestFg+2]];
  const bg=[originalRgb[nearestBg],originalRgb[nearestBg+1],originalRgb[nearestBg+2]];
  let norm=0,dot=0,residual=0;
  for(let c=0;c<3;c++){const axis=bg[c]-fg[c];norm+=axis*axis;dot+=(src[c]-fg[c])*axis;}
  if(norm<2500)continue;
  const contamination=Math.max(0,Math.min(1,dot/norm));
  for(let c=0;c<3;c++)residual+=sq(src[c]-fg[c]-contamination*(bg[c]-fg[c]));
  if(contamination<.04||residual>norm*.035+64)continue;
  const trust=Math.min(.65,Math.max(0,(250-a)/250)*Math.max(0,(hair-42)/213));
  const strength=Math.min(contamination,trust);
  if(strength<=0)continue;
  let changed=false;
  for(let c=0;c<3;c++){
   // Conservative only-darkening foreground projection; avoids color inversion.
   const v=Math.max(fg[c],src[c]-strength*(bg[c]-fg[c]));
   const next=bg[c]>=fg[c]?Math.min(src[c],v):src[c];
   if(next!==out[k+c]){out[k+c]=next;changed=true;}
  }
  if(changed)additionalRgbChanged++;
 }
 for(let i=0;i<n;i++){const k=i*4;if(before[k]!==out[k]||before[k+1]!==out[k+1]||before[k+2]!==out[k+2])rgbChanged++;}
 return {pixels:out,metrics:{rgbChanged,alphaChanged:0,additionalRgbChanged,protectedStrands,skippedUncertain,baselineRgbChanged:result.metrics.rgbChanged}};
}

export async function applyApprovedHairToCanvas(sourceCanvas,matte,engine="cplus",capture=null){
 const w=sourceCanvas.width,h=sourceCanvas.height;
 if(matte.length!==w*h*4)throw new RangeError("Hair matte canvas dimensions");
 const originalRgb=sourceCanvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;
 const {segmenter,hairIndex}=await loadSegmenter();
 let source=sourceCanvas;
 if(Math.max(w,h)>2048){const canvas=document.createElement("canvas"),ratio=2048/Math.max(w,h);canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));canvas.getContext("2d").drawImage(sourceCanvas,0,0,canvas.width,canvas.height);source=canvas;}
 const segmentation=segmenter.segment(source);
 try{
  const mask=segmentation.confidenceMasks[hairIndex],prob=mask.getAsFloat32Array();
  const native=document.createElement("canvas");native.width=mask.width;native.height=mask.height;
  const context=native.getContext("2d"),data=context.createImageData(mask.width,mask.height);
  for(let i=0;i<prob.length;i++){data.data[4*i]=data.data[4*i+1]=data.data[4*i+2]=Math.round(255*prob[i]);data.data[4*i+3]=255;}
  context.putImageData(data,0,0);
  const full=document.createElement("canvas");full.width=w;full.height=h;const c=full.getContext("2d",{willReadFrequently:true});c.drawImage(native,0,0,w,h);
  const hairMask=c.getImageData(0,0,w,h).data;
  capture?.({hair:hairMask});
  const baseline=applyExperimentalHairRgb(matte,originalRgb,hairMask,w,h);
  if(engine==="cplus")return {...baseline,metrics:{...baseline.metrics,engine:"C+"}};
  if(engine!=="d72"&&engine!=="d73"&&engine!=="d74"&&engine!=="d79")throw Error("Unknown hair engine");
  return await applyRegional(sourceCanvas,originalRgb,baseline,hairMask,w,h,engine,capture);
 }finally{segmentation.close();}
}
let multiPromise;
async function loadMulti(){
 if(!multiPromise)multiPromise=(async()=>{
 const {ImageSegmenter,FilesetResolver}=await import(CDN+"/vision_bundle.mjs");
 const files=await FilesetResolver.forVisionTasks(CDN+"/wasm");
 const modelAssetPath=new URL("./multiclass.tflite",import.meta.url).href;
 const m=await ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath,delegate:"CPU"},runningMode:"IMAGE",outputConfidenceMasks:true,outputCategoryMask:false});
 const labels=m.getLabels();const expected=["background","hair","body-skin","face-skin","clothes","others"];
 if(labels.join(",")!==expected.join(",")){m.close();throw Error("Unexpected multiclass labels: "+labels.join(","));}
 return m;
 })().catch(e=>{multiPromise=null;throw e;});
 return multiPromise;
}
async function applyRegional(source,rgb,baseline,hair,w,h,engine="d72",capture=null){
 let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(hair[4*(y*w+x)]>180){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(x1<0)return {...baseline,metrics:{...baseline.metrics,engine:"D7.2",reason:"no-hair",alphaChanged:0}};
 const pad=Math.ceil(.2*Math.max(x1-x0+1,y1-y0+1));x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
 const rw=x1-x0+1,rh=y1-y0+1,m=await loadMulti();
 const roi=document.createElement("canvas");roi.width=rw;roi.height=rh;roi.getContext("2d").drawImage(source,x0,y0,rw,rh,0,0,rw,rh);
 function maps(input,W,H){const result=m.segment(input);try{return result.confidenceMasks.map(mask=>{const c=document.createElement("canvas");c.width=mask.width;c.height=mask.height;const ctx=c.getContext("2d"),d=ctx.createImageData(c.width,c.height),p=mask.getAsFloat32Array();for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(255*p[i]);d.data[4*i+3]=255;}ctx.putImageData(d,0,0);const full=document.createElement("canvas");full.width=W;full.height=H;const fc=full.getContext("2d");fc.drawImage(c,0,0,W,H);const a=fc.getImageData(0,0,W,H).data;return Uint8Array.from({length:W*H},(_,i)=>a[4*i]);});}finally{result.close();}}
 const g=maps(source,w,h),l=maps(roi,rw,rh),rect={x:x0,y:y0,width:rw,height:rh},r=regionalMatte(baseline.pixels,rgb,g,l,w,h,rect);
 capture?.({hair,global:g,local:l,roi:rect,regionalClass:r.region});
 if(engine==="d79"){
  const reference=renderHairLab(prepareHairLab(r.pixels,rgb,g,l,w,h,rect));
  const prior=renderHaloLab(prepareHaloLab(r.pixels,rgb,g,l,w,h,rect));
  const lab=prepareResidualLab(r.pixels,rgb,g,l,w,h,rect),result=renderResidualLab(lab);
  return {...result,labCache:lab,cplusPixels:baseline.pixels,d72Pixels:r.pixels,d73Reference:reference,d74Reference:prior,metrics:{...result.metrics,baselineRgbChanged:baseline.metrics.rgbChanged,d72AlphaChanged:r.metrics.alphaChanged}};
 }
 if(engine==="d74"){
  const reference=renderHairLab(prepareHairLab(r.pixels,rgb,g,l,w,h,rect));
  const lab=prepareHaloLab(r.pixels,rgb,g,l,w,h,rect),result=renderHaloLab(lab);
  return {...result,labCache:lab,cplusPixels:baseline.pixels,d72Pixels:r.pixels,d73Reference:reference,metrics:{...result.metrics,baselineRgbChanged:baseline.metrics.rgbChanged,d72AlphaChanged:r.metrics.alphaChanged}};
 }
 if(engine==="d73"){
  const lab=prepareHairLab(r.pixels,rgb,g,l,w,h,rect),result=renderHairLab(lab);
  return {...result,labCache:lab,cplusPixels:baseline.pixels,d72Pixels:r.pixels,metrics:{...result.metrics,baselineRgbChanged:baseline.metrics.rgbChanged,d72AlphaChanged:r.metrics.alphaChanged}};
 }
 return {pixels:r.pixels,metrics:{...baseline.metrics,...r.metrics,engine:"D7.2"}};
}


// Optional D7.23 recovery. Existing D7.4 pipeline and its pixels are untouched.
// Global face/hair locates a crop, then BOTH classifiers re-evaluate the crop.
export async function recoverNeuralMasks(source,reference,previous){
 const w=source.width,h=source.height,m=await loadMulti();
 const maps=(input,W,H)=>{const result=m.segment(input);try{return result.confidenceMasks.map(mask=>{const c=document.createElement("canvas");c.width=mask.width;c.height=mask.height;const ctx=c.getContext("2d"),d=ctx.createImageData(c.width,c.height),p=mask.getAsFloat32Array();for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(255*p[i]);d.data[4*i+3]=255}ctx.putImageData(d,0,0);const full=document.createElement("canvas");full.width=W;full.height=H;const fc=full.getContext("2d");fc.drawImage(c,0,0,W,H);const a=fc.getImageData(0,0,W,H).data;return Uint8Array.from({length:W*H},(_,i)=>a[4*i])})}finally{result.close()}};
 const g=previous?.global||maps(source,w,h),r=findNeuralRoi(g,reference,w,h);if(!r)return null;
 const {x,y,width:rw,height:rh}=r,crop=document.createElement('canvas');crop.width=rw;crop.height=rh;crop.getContext('2d').drawImage(source,x,y,rw,rh,0,0,rw,rh);
 const l=maps(crop,rw,rh);
 // Preserve protections from the original local map wherever it overlaps.
 if(previous?.local&&previous.roi){const o=previous.roi;for(let yy=Math.max(y,o.y);yy<Math.min(y+rh,o.y+o.height);yy++)for(let xx=Math.max(x,o.x);xx<Math.min(x+rw,o.x+o.width);xx++){const j=(yy-y)*rw+xx-x,k=(yy-o.y)*o.width+xx-o.x;for(let c=2;c<6;c++)l[c][j]=Math.max(l[c][j],previous.local[c][k])}}
 const {segmenter,hairIndex}=await loadSegmenter(),s=segmenter.segment(crop);
 try{const mask=s.confidenceMasks[hairIndex],p=mask.getAsFloat32Array(),c=document.createElement('canvas');c.width=mask.width;c.height=mask.height;const ctx=c.getContext('2d'),d=ctx.createImageData(c.width,c.height);for(let i=0;i<p.length;i++){d.data[4*i]=d.data[4*i+1]=d.data[4*i+2]=Math.round(p[i]*255);d.data[4*i+3]=255}ctx.putImageData(d,0,0);const full=document.createElement('canvas');full.width=rw;full.height=rh;const fc=full.getContext('2d');fc.drawImage(c,0,0,rw,rh);const a=fc.getImageData(0,0,rw,rh).data;
  const hair=previous?.hair?new Uint8ClampedArray(previous.hair):new Uint8ClampedArray(w*h*4);
  for(let j=0;j<rw*rh;j++){const i=(y+Math.floor(j/rw))*w+x+j%rw,v=a[4*j];hair[4*i]=hair[4*i+1]=hair[4*i+2]=v;hair[4*i+3]=255}
  return {hair,global:g,local:l,roi:r};
 }finally{s.close()}
}

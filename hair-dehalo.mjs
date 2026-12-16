// drmPhotoStudio v0.5.0 — approved Hair RGB Dehalo, visual reference:
// GitHub Actions artifact 16917310259 / hybrid/hair-portrait-dehaloAfter.png.
// Reuses the existing v5 matte. Alpha and opaque object pixels are not modified here.
import {removeHairSpill} from "./matte-refinement.mjs";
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
export async function applyApprovedHairToCanvas(sourceCanvas,matte){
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
  return applyApprovedHairRgb(matte,originalRgb,hairMask,w,h);
 }finally{segmentation.close();}
}

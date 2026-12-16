// D7.4: conservative background consistency cleanup; no RGB writes.
import {LAB_PRESETS,normalizeLabSettings} from "./hair-lab.mjs";
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const offsets=[];
for(let dy=-24;dy<=24;dy+=2)for(let dx=-24;dx<=24;dx+=2)if(dx||dy)offsets.push([dx,dy,dx*dx+dy*dy]);
offsets.sort((a,b)=>a[2]-b[2]);
const axes=[[1,0],[0,1],[1,1],[1,-1]];
export function prepareHaloLab(base,source,global,local,w,h,roi){
 const n=w*h,{x,y,width,height}=roi;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||n<1||n>20000000||base.length!==4*n||source.length!==4*n||global.length!==6||local.length!==6||x<0||y<0||width<1||height<1||x+width>w||y+height>h||global.some(m=>m.length!==n)||local.some(m=>m.length!==width*height))throw RangeError("D7.4 dimensions");
 const candidates=[];let protectedSemantic=0,protectedOpaque=0,protectedStrands=0;
 for(let yy=y;yy<y+height;yy++)for(let xx=x;xx<x+width;xx++){
  const i=yy*w+xx,k=4*i,j=(yy-y)*width+xx-x,a=base[k+3];
  if(a<=8||a>=250){protectedOpaque++;continue;}
  if(Math.max(global[2][i],global[3][i],global[4][i],global[5][i],local[2][j],local[3][j],local[4][j],local[5][j])>38){protectedSemantic++;continue;}
  const hair=global[1][i]/255,back=local[0][j]/255,localHair=local[1][j]/255;
  if(back<.50||localHair>.55||Math.max(hair,localHair)<.07)continue;
  if(localHair>.45||hair>.90&&a>150){protectedStrands++;continue;}
  let f=-1,b=-1,bd=0;
  for(const [dx,dy,d] of offsets){
   const X=xx+dx,Y=yy+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
   const q=Y*w+X,z=4*q;
   if(f<0&&base[z+3]>=250&&global[1][q]>180)f=z;
   if(b<0&&base[z+3]<=8&&global[0][q]>180){b=z;bd=d;}
   if(f>=0&&b>=0)break;
  }
  if(f<0||b<0)continue;
  let dot=0,den=0,backgroundError=0;
  for(let c=0;c<3;c++){const axis=source[f+c]-source[b+c],v=source[k+c]-source[b+c];den+=axis*axis;dot+=v*axis;backgroundError+=v*v;}
  if(den<900)continue;
  const estimate=clamp(dot/den);
  let error=0;for(let c=0;c<3;c++)error+=(source[k+c]-source[b+c]-estimate*(source[f+c]-source[b+c]))**2;
  const fit=clamp(1-error/Math.max(300,den*.10));
  if(fit<.55||estimate*255>=a-6)continue;
  const projection=(X,Y)=>{if(X<0||Y<0||X>=w||Y>=h)return null;const p=4*(Y*w+X);let v=0;for(let c=0;c<3;c++)v+=(source[p+c]-source[b+c])*(source[f+c]-source[b+c]);return {v:clamp(v/den),a:base[p+3]/255};};
  let ridge=0;
  for(const [dx,dy] of axes){
   const s1=projection(xx-dx,yy-dy),s2=projection(xx+dx,yy+dy),t1=projection(xx-dy,yy+dx),t2=projection(xx+dy,yy-dx);
   if(!s1||!s2||!t1||!t2)continue;
   const contrast=estimate-Math.max(s1.v,s2.v),alphaRidge=a/255-Math.max(s1.a,s2.a);
   if(Math.max(t1.v,t2.v)>=estimate*.65&&estimate>.045)ridge=Math.max(ridge,clamp(contrast/.13)*clamp(alphaRidge/.16+.25));
  }
  const strand=clamp(Math.max(ridge,localHair*.9,hair*.30));
  if(ridge>.75||strand>.70){protectedStrands++;continue;}
  const bgMatch=clamp(1-Math.sqrt(backgroundError/den)/.45);
  const confidence=fit*back*(1-localHair)*(.65+.35*bgMatch)*clamp(1-Math.sqrt(bd)/42,.4);
  candidates.push({k,a,back,localHair,strand,fit,bgMatch,confidence,excess:a-estimate*255,estimate});
 }
 return {base:new Uint8ClampedArray(base),w,h,roi,candidates,protectedSemantic,protectedOpaque,protectedStrands};
}
function evaluate(prepared,input,materialize){
 const t=performance.now(),s=normalizeLabSettings(input,false),pixels=materialize?new Uint8ClampedArray(prepared.base):null;
 let alphaChanged=0,alphaRemoved=0,haloResidual=0,strandLoss=0,haloBenefit=0,eligible=0;
 for(const p of prepared.candidates){
  const weight=p.confidence*(1-p.strand);let next=p.a;
  if(p.confidence>=.50-.28*s.sensitivity/100&&p.back>=.72-.20*s.sensitivity/100){
   eligible++;
   const protect=clamp(1-p.strand*(1.15+1.25*s.strandProtection/100));
   const strength=clamp(s.cleanup/100*(.55+.45*s.alpha/100)*(1+.5*s.dehalo/100)*(.55+.45*p.confidence)*protect*(1+.15*s.spatial/100));
   next=Math.max(Math.ceil(p.estimate*255),Math.round(p.a-p.excess*strength));
   if(p.bgMatch>.90&&p.back>.90&&p.localHair<.09&&p.strand<.14&&next<=10)next=0;
  }
  const removed=p.a-next;
  if(removed>0){if(pixels)pixels[p.k+3]=next;alphaChanged++;alphaRemoved+=removed;}
  haloResidual+=Math.max(0,next-p.estimate*255)*weight;haloBenefit+=removed*weight;
  strandLoss+=removed*(p.strand*p.strand+.5*p.localHair+.12*(1-p.fit));
 }
 return {pixels,metrics:{engine:"D7.4",alphaChanged,rgbChanged:0,alphaRemoved,haloResidual:Math.round(haloResidual),haloBenefit:Math.round(haloBenefit),strandLossProxy:Math.round(strandLoss),proxyScore:Math.round(haloBenefit-3*strandLoss-.06*alphaChanged),eligible,candidates:prepared.candidates.length,protectedSemantic:prepared.protectedSemantic,protectedOpaque:prepared.protectedOpaque,protectedStrands:prepared.protectedStrands,ms:performance.now()-t}};
}
export function renderHaloLab(prepared,input=LAB_PRESETS.balanced){return evaluate(prepared,input,true);}
export async function optimizeHaloLab(prepared,{onProgress,signal}={}){
 const b=LAB_PRESETS.balanced,scored=[];
 const run=async(settings,i)=>{if(signal?.aborted)throw Error("Hair optimize cancelled");const normalized=normalizeLabSettings(settings,false),r=evaluate(prepared,normalized,false);scored.push({settings:normalized,score:r.metrics.proxyScore,metrics:r.metrics});onProgress?.(i+1,40);if((i+1)%4===0)await new Promise(resolve=>typeof requestAnimationFrame==="function"?requestAnimationFrame(resolve):resolve());};
 for(let i=0;i<32;i++)await run({...b,cleanup:35+(i%4)*20,alpha:25+(Math.floor(i/4)%4)*20,strandProtection:75+Math.floor(i/16)*20,sensitivity:55+((i^(i>>2))&1)*25,dehalo:65+((i>>1)&1)*30},i);
 scored.sort((a,b)=>b.score-a.score);const best=scored[0].settings;
 for(let i=0;i<8;i++)await run({...best,cleanup:clamp(best.cleanup+(i%4-1.5)*7,0,100),alpha:clamp(best.alpha+(i<4?-11:11),0,100)},32+i);
 scored.sort((a,b)=>b.score-a.score);const seen=new Set();return scored.filter(x=>{const key=JSON.stringify(x.settings);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,4);
}

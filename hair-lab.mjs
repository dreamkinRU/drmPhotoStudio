// D7.3 Adaptive Hair Lab. All operations are local; no photograph is uploaded.
export const LAB_PRESETS={
 soft:{cleanup:35,strandProtection:95,dehalo:30,sensitivity:40,alpha:20,rgb:10,spatial:30},
 balanced:{cleanup:65,strandProtection:85,dehalo:60,sensitivity:50,alpha:35,rgb:25,spatial:45},
 strong:{cleanup:90,strandProtection:75,dehalo:90,sensitivity:65,alpha:65,rgb:45,spatial:65}
};
export const LAB_KEYS=Object.keys(LAB_PRESETS.balanced);
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
export function normalizeLabSettings(input={},rgbCorrection=false){
 const settings={};for(const key of LAB_KEYS){const value=Number(input[key]??LAB_PRESETS.balanced[key]);if(!Number.isFinite(value))throw new RangeError("Invalid hair setting "+key);settings[key]=clamp(Math.round(value),0,100);}
 return {...settings,rgbCorrection:!!rgbCorrection};
}
const lum=(data,k)=>.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];
export function prepareHairLab(base,source,global,local,w,h,roi){
 const n=w*h,{x,y,width,height}=roi;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||n<1||n>20000000||base.length!==4*n||source.length!==4*n||global.length!==6||local.length!==6||x<0||y<0||width<1||height<1||x+width>w||y+height>h||global.some(m=>m.length!==n)||local.some(m=>m.length!==width*height))throw new RangeError("Hair Lab dimensions");
 const candidates=[];let protectedSemantic=0,protectedOpaque=0,protectedStrands=0;
 for(let yy=y;yy<y+height;yy++)for(let xx=x;xx<x+width;xx++){
  const i=yy*w+xx,k=4*i,j=(yy-y)*width+xx-x,a=base[k+3];
  if(a<=8||a>=250){protectedOpaque++;continue;}
  if(Math.max(global[2][i],global[3][i],global[4][i],global[5][i],local[2][j],local[3][j],local[4][j],local[5][j])>38){protectedSemantic++;continue;}
  const hair=global[1][i]/255,back=local[0][j]/255,localHair=local[1][j]/255;
  const expanded=hair>=.10&&back>=.78&&localHair<=.18&&a<200;
  if(!expanded&&(hair<.15||back<.42||localHair>.55))continue;
  if(hair>.85&&a>170){protectedStrands++;continue;}
  let f=-1,b=-1,fd=1e9,bd=1e9;
  for(let dy=-18;dy<=18;dy+=3)for(let dx=-18;dx<=18;dx+=3){
   const X=xx+dx,Y=yy+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
   const q=Y*w+X,z=q*4,d=dx*dx+dy*dy;
   if(base[z+3]>=250&&global[1][q]>200&&d<fd){f=z;fd=d;}
   if(base[z+3]<=5&&global[0][q]>200&&d<bd){b=z;bd=d;}
  }
  if(f<0||b<0)continue;
  const contrast=lum(source,b)-lum(source,f);if(Math.abs(contrast)<12)continue;
  let dot=0,den=0,error=0;
  for(let c=0;c<3;c++){const axis=source[f+c]-source[b+c];dot+=(source[k+c]-source[b+c])*axis;den+=axis*axis;}
  if(den<650)continue;const estimate=clamp(dot/den);
  for(let c=0;c<3;c++){const prediction=source[b+c]+estimate*(source[f+c]-source[b+c]);error+=(source[k+c]-prediction)**2;}
  if(error>Math.max(500,den*.14)||estimate*255>=a-3)continue;
  if(expanded&&(error>den*.035||estimate*255>a-20))continue;
  let ridge=0;const light=lum(source,k);
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const X=xx+dx,Y=yy+dy;if(X>=0&&X<w&&Y>=0&&Y<h&&(light-lum(source,4*(Y*w+X)))*Math.sign(-contrast)>24)ridge++;}
  const brightRisk=ridge>=2&&hair>.3&&Math.abs(light-lum(source,f))<Math.abs(light-lum(source,b))?1:0;
  candidates.push({k,a,hair,back,localHair,estimate,brightRisk,expanded,bg:b,confidence:clamp(1-error/Math.max(500,den*.14)),halo:clamp((a-estimate*255)/100)});
 }
 return {base:new Uint8ClampedArray(base),source:new Uint8ClampedArray(source),w,h,roi,candidates,protectedSemantic,protectedOpaque,protectedStrands};
}
export function renderHairLab(prepared,input={},rgbCorrection=false){
 const started=typeof performance!=="undefined"?performance.now():Date.now(),s=normalizeLabSettings(input,rgbCorrection),pixels=new Uint8ClampedArray(prepared.base);
 let alphaChanged=0,rgbChanged=0,alphaRemoved=0,riskyRemoved=0,cleanBenefit=0;
 for(const p of prepared.candidates){
  if(p.back<.82-.32*s.sensitivity/100||p.localHair>.47-.22*s.sensitivity/100)continue;
  const protection=.96-.53*s.strandProtection/100;
  if(p.hair>protection||(p.brightRisk&&s.strandProtection>=60))continue;
  const trust=clamp((p.back-.42)/.55)*clamp((protection-p.hair)/Math.max(.15,protection));
  const spatial=clamp(1-p.localHair*(.3+.3*s.spatial/100),.2);
  const factor=s.cleanup/100*(.35+.65*s.alpha/100)*(.6+.4*s.dehalo/100)*trust*spatial*(1+1.5*p.halo*p.confidence*s.dehalo/100);
  const safeBoost=1+0.65*p.confidence*p.halo*clamp((p.back-.7)/.3)*(1-p.localHair)*(1-p.brightRisk);
  const residualBoost=p.expanded&&p.confidence>=.85&&p.back>=.85&&p.localHair<=.12&&!p.brightRisk?1+.35*p.halo:1;
  const next=Math.max(8,Math.round(p.a-(p.a-p.estimate*255)*clamp(factor*safeBoost*residualBoost)));if(next>=p.a-1)continue;
  pixels[p.k+3]=next;alphaChanged++;alphaRemoved+=p.a-next;riskyRemoved+=(p.a-next)*(p.hair*.7+p.localHair+p.brightRisk);cleanBenefit+=(p.a-next)*p.confidence*p.back*(1-p.localHair);
  if(s.rgbCorrection&&s.rgb>0&&next>=32){
   const level=Math.min(.75,s.rgb/100)*(.3+.7*trust),alpha=next/255;let changed=false;
   for(let c=0;c<3;c++){const old=prepared.base[p.k+c];const recovered=clamp((prepared.source[p.k+c]-(1-alpha)*prepared.source[p.bg+c])/Math.max(alpha,.16),0,255);const value=Math.round(clamp(old+level*(recovered-old),old-24,old+24));if(value!==pixels[p.k+c]){pixels[p.k+c]=value;changed=true;}}
   if(changed)rgbChanged++;
  }
 }
 const ms=(typeof performance!=="undefined"?performance.now():Date.now())-started;
 return {pixels,metrics:{engine:"D7.3",revision:"D7.8",alphaChanged,rgbChanged,alphaRemoved,protectedSemantic:prepared.protectedSemantic,protectedOpaque:prepared.protectedOpaque,protectedStrands:prepared.protectedStrands,candidates:prepared.candidates.length,expandedCandidates:prepared.candidates.filter(p=>p.expanded).length,proxyScore:Math.round(cleanBenefit-2*riskyRemoved-.03*alphaChanged),ms}};
}
export async function optimizeHairLab(prepared,{onProgress,signal}={}){
 const candidates=[],base=LAB_PRESETS.balanced;
 for(let i=0;i<32;i++)candidates.push({...base,cleanup:35+(i%4)*20,alpha:20+(Math.floor(i/4)%4)*20,strandProtection:55+(Math.floor(i/16)%2)*30,sensitivity:45+((i^(i>>2))&1)*30,dehalo:60+(((i>>1)^(i>>4))&1)*35});
 const count=prepared.candidates.length;
 const confidence=count?prepared.candidates.reduce((sum,p)=>sum+p.confidence*p.back*(1-p.localHair)*(1-p.brightRisk),0)/count:0;
 const sparse=count<400;
 const protectionFloor=confidence>.65?65:80;
 for(const settings of candidates){
  settings.strandProtection=Math.max(protectionFloor,settings.strandProtection);
  if(sparse&&confidence>.65){settings.sensitivity=Math.max(65,settings.sensitivity);settings.dehalo=Math.max(80,settings.dehalo);}
 }
 candidates[0]={...base};
 candidates[1]={...LAB_PRESETS.soft};
 candidates[2]={...LAB_PRESETS.strong,strandProtection:Math.max(75,protectionFloor)};
 const scored=[];
 const evaluate=async(settings,i)=>{if(signal?.aborted)throw Error("Hair optimize cancelled");const normalized=normalizeLabSettings(settings,false);const r=renderHairLab(prepared,normalized,false);scored.push({settings:normalized,score:r.metrics.proxyScore,metrics:{...r.metrics,portraitConfidence:confidence,sparseMask:sparse}});onProgress?.(i+1,40);if((i+1)%4===0)await new Promise(resolve=>typeof requestAnimationFrame==="function"?requestAnimationFrame(resolve):resolve());};
 for(let i=0;i<32;i++)await evaluate(candidates[i],i);
 scored.sort((a,b)=>b.score-a.score);const best=scored[0].settings;
 for(let i=0;i<8;i++)await evaluate({...best,cleanup:clamp(best.cleanup+(i%4-1.5)*8,0,100),alpha:clamp(best.alpha+(Math.floor(i/4)*2-1)*12,0,100)},32+i);
 scored.sort((a,b)=>b.score-a.score);const seen=new Set();return scored.filter(x=>{const key=JSON.stringify(x.settings);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,4);
}

export async function encodeStraightPng(pixels,w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||pixels.length!==w*h*4)throw RangeError("PNG dimensions");
 const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 const chunk=(name,data)=>{const out=new Uint8Array(data.length+12),v=new DataView(out.buffer);v.setUint32(0,data.length);out.set(new TextEncoder().encode(name),4);out.set(data,8);let crc=0xffffffff;for(let i=4;i<out.length-4;i++)crc=table[(crc^out[i])&255]^(crc>>>8);v.setUint32(out.length-4,(crc^0xffffffff)>>>0);return out;};
 const header=new Uint8Array(13),v=new DataView(header.buffer);v.setUint32(0,w);v.setUint32(4,h);header[8]=8;header[9]=6;
 const rows=new Uint8Array(h*(w*4+1));for(let y=0;y<h;y++)rows.set(pixels.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);
 const compressed=new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
 return new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),chunk("IHDR",header),chunk("IDAT",compressed),chunk("IEND",new Uint8Array())],{type:"image/png"});
}

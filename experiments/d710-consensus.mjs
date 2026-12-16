// D7.10: bounded consensus cleanup on D7.4/D7.9 outputs from the same D7.2 baseline.
export function consensusCleanup(base,d74,d79,w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||[base,d74,d79].some(p=>p.length!==4*w*h))throw RangeError('D7.10 dimensions');
 const t=performance.now(),pixels=new Uint8ClampedArray(d74),n=w*h;
 let consensus=0,extraChanged=0,extraRemoved=0,protectedRidges=0;
 const support=i=>{const k=i*4,a=base[k+3];return a>8&&a<250&&a-d74[k+3]>=5&&a-d79[k+3]>=5;};
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,k=4*i,a=base[k+3],b=d74[k+3],c=d79[k+3];
  if(!support(i)||b<=9)continue;
  consensus++;
  let count=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&support(i+dy*w+dx))count++;
  if(count<3)continue;
  // Avoid thin alpha ridges crossing the local neighborhood.
  let ridge=false;for(const d of [1,w,w+1,w-1])if(a-Math.max(base[4*(i-d)+3],base[4*(i+d)+3])>=20){ridge=true;break;}
  if(ridge){protectedRidges++;continue;}
  const extra=Math.min(16,Math.round(.25*Math.min(a-b,a-c)),b-9);
  if(extra<=0)continue;pixels[k+3]=b-extra;extraChanged++;extraRemoved+=extra;
 }
 let alphaChanged=0,rgbChanged=0,alphaRemoved=0;
 for(let i=0;i<n;i++){const k=i*4;alphaChanged+=pixels[k+3]!==base[k+3];alphaRemoved+=base[k+3]-pixels[k+3];rgbChanged+=pixels[k]!==base[k]||pixels[k+1]!==base[k+1]||pixels[k+2]!==base[k+2];}
 return {pixels,metrics:{engine:'D7.10',alphaChanged,rgbChanged,alphaRemoved,consensus,extraChanged,extraRemoved,protectedRidges,ms:performance.now()-t}};
}

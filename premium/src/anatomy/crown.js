/* Optional image-local crown recovery using existing D12 graph cut. No neural
 * weights, remote calls or fixture-specific coordinates. Manually selected only. */
function recoverPortraitCrown(src,w,h,out){
 const info={added:0,reason:'',ms:0},t=Date.now();
 const finish=reason=>{info.reason=reason;info.ms=Date.now()-t;return info;};
 if(w<160||h<160||w*h>12000000||src.length!==w*h*4||out.length!==src.length)return finish('unsupported dimensions');
 const stride=Math.max(1,Math.floor(w/1000)),rows=[];
 for(let y=0;y<Math.min(h,Math.round(h*.46));y++){
  let first=w,last=-1,n=0;
  for(let x=0;x<w;x+=stride)if(out[(y*w+x)*4+3]>127){if(first===w)first=x;last=x;n+=stride;}
  rows.push({first,last,n,span:last>=first?last-first+stride:0});
 }
 let y0=-1;
 for(let y=0;y<Math.min(rows.length-5,Math.round(h*.33));y++)if(rows.slice(y,y+5).every(r=>r.n>w*.065)){y0=y;break;}
 if(y0<0)return finish('no sustained upper silhouette');
 const vals=rows.slice(y0+Math.round(h*.07),Math.min(rows.length,y0+Math.round(h*.19)))
  .filter(r=>r.n>w*.12&&r.span>w*.16&&r.span<w*.47&&r.first>0&&r.last<w-1);
 if(vals.length<8)return finish('face width not reliable');
 const median=v=>{v.sort((a,b)=>a-b);return v[Math.floor(v.length/2)]||0;};
 const fw=median(vals.map(r=>r.span)),cx=median(vals.map(r=>(r.first+r.last)/2));
 if(fw<42||fw>w*.47||y0<fw*.3)return finish('unsupported head geometry');
 const luminance=(x,y)=>{const j=(y*w+x)*4;return .2126*src[j]+.7152*src[j+1]+.0722*src[j+2];};
 const sample=(xl,xr,yt,yb,onlyMask=false)=>{
  const values=[];for(let y=Math.max(0,Math.round(yt));y<Math.min(h,Math.round(yb));y+=Math.max(1,Math.round(fw/36)))
   for(let x=Math.max(0,Math.round(xl));x<Math.min(w,Math.round(xr));x+=Math.max(1,Math.round(fw/36)))
    if(!onlyMask||out[(y*w+x)*4+3]>127)values.push(luminance(x,y));
  return values.length>12?median(values):0;
 };
 const dark=sample(cx-fw*.18,cx+fw*.18,y0-fw*.31,y0-fw*.11);
 const face=sample(cx-fw*.12,cx+fw*.12,y0+fw*.25,y0+fw*.45);
 const top=sample(cx-fw*.12,cx+fw*.12,y0+fw*.025,y0+fw*.10,true);
 info.geometry={x:cx,y:y0,width:fw};info.brightness={hair:dark,face,top};
 if(face<55||dark<1||dark>face*.73)return finish('hair not distinguishable from face');
 if(top>0&&top<face*.56)return finish('crown already preserved');
 const cy=y0+fw*.15,rx=fw*.58,ry=fw*.51;
 const xa=Math.max(0,Math.floor(cx-rx*1.35)),xb=Math.min(w,Math.ceil(cx+rx*1.35));
 const ya=Math.max(0,Math.floor(cy-ry*1.55)),yb=Math.min(h,Math.ceil(cy+ry*1.45));
 const rw=xb-xa,rh=yb-ya;
 if(rw<55||rh<55||rw*rh>4500000)return finish('unsafe crown crop');
 const image=new Uint8ClampedArray(rw*rh*4);
 for(let y=0;y<rh;y++){const start=((ya+y)*w+xa)*4;image.set(src.subarray(start,start+rw*4),y*rw*4);}
 const points=Array.from({length:36},(_,k)=>{
  const rad=2*Math.PI*k/36;return [(cx+rx*Math.cos(rad)-xa)/rw,(cy+ry*Math.sin(rad)-ya)/rh];
 });
 let candidate;try{candidate=d12(image,rw,rh,{points,band:.13,closedForm:false,hair:true,rgbLock:true});}
 catch(e){return finish('graph cut: '+String(e.message||e));}
 const al=candidate.pixels,selected=new Uint8Array(rw*rh),queue=new Int32Array(rw*rh);let head=0,tail=0;
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
  const i=y*rw+x,X=x+xa,Y=y+ya,j=i*4;
  if(Y<y0-fw*.39||Y>cy+ry*1.08||Math.abs(X-cx)>rx*1.13)continue;
  if(al[j+3]<90)continue;selected[i]=1;
 }
 // Only accept the candidate component attached to surviving face pixels.
 for(let y=Math.max(0,Math.round(y0+fw*.13)-ya);y<Math.min(rh,Math.round(y0+fw*.29)-ya);y++)
  for(let x=Math.max(0,Math.round(cx-fw*.11)-xa);x<Math.min(rw,Math.round(cx+fw*.11)-xa);x++){
   const i=y*rw+x,j=((y+ya)*w+(x+xa))*4;
   if(selected[i]===1&&out[j+3]>200){selected[i]=2;queue[tail++]=i;}
  }
 if(!tail)return finish('no connected facial anchor');
 while(head<tail){const i=queue[head++],x=i%rw;
  const visit=j=>{if(selected[j]===1){selected[j]=2;queue[tail++]=j;}};
  if(x)visit(i-1);if(x<rw-1)visit(i+1);if(i>=rw)visit(i-rw);if(i<rw*(rh-1))visit(i+rw);
 }
 let count=0;
 for(let i=0;i<rw*rh;i++)if(selected[i]===2){
  const x=i%rw,y=(i/rw)|0,j=((ya+y)*w+(xa+x))*4,k=i*4,value=Math.min(src[j+3],al[k+3]);
  // Human Freeze: preserve every existing alpha pixel, including soft edges.
  if(out[j+3]===0&&value>0){out[j]=src[j];out[j+1]=src[j+1];out[j+2]=src[j+2];out[j+3]=value;count++;}
 }
 info.added=count;return finish(count?'restored':'no qualifying hair region');
}

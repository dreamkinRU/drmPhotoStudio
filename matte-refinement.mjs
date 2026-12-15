// Trimap-guided local matting. Deterministic, source-resolution, no extra model.
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
export function refineObjectMatte(rgba,mask,w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>20000000||rgba.length!==4*w*h||mask.length!==w*h)throw new RangeError('Matte dimensions');
 const n=w*h,out=new Uint8ClampedArray(rgba),trimap=new Uint8Array(n),a=new Float32Array(n),target=new Float32Array(n),weight=new Float32Array(n);
 const fg=new Int32Array(n).fill(-1),bg=new Int32Array(n).fill(-1),fd=new Uint8Array(n).fill(255),bd=new Uint8Array(n).fill(255);
 const radius=Math.min(32,Math.max(3,Math.round(Math.max(w,h)/160)));
 for(let i=0;i<n;i++){a[i]=target[i]=mask[i]/255;if(rgba[4*i+3]!==255)continue;if(mask[i]>=250){fg[i]=i;fd[i]=0;}if(mask[i]<=5){bg[i]=i;bd[i]=0;}}
 for(const [ys,ye,dy,xs,xe,dx] of [[0,h,1,0,w,1],[h-1,-1,-1,w-1,-1,-1]])for(let y=ys;y!==ye;y+=dy)for(let x=xs;x!==xe;x+=dx){
 const i=y*w+x;for(const [xx,yy] of [[x-dx,y],[x,y-dy],[x-dx,y-dy],[x+dx,y-dy]]){if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(fd[j]<radius&&fd[j]+1<fd[i]){fd[i]=fd[j]+1;fg[i]=fg[j];}if(bd[j]<radius&&bd[j]+1<bd[i]){bd[i]=bd[j]+1;bg[i]=bg[j];}}
 }
 for(let i=0;i<n;i++){const p=a[i],k=4*i;out[k+3]=Math.round(rgba[k+3]*p);if(rgba[k+3]!==255||fg[i]<0||bg[i]<0||p===0||p===1)continue;
 trimap[i]=1;const f=4*fg[i],b=4*bg[i];let d=0,t=0;for(let c=0;c<3;c++){const v=rgba[f+c]-rgba[b+c];d+=v*v;t+=(rgba[k+c]-rgba[b+c])*v;}if(d<900)continue;
 const q=clamp(t/d);let e=0;for(let c=0;c<3;c++)e+=(rgba[k+c]-rgba[b+c]-q*(rgba[f+c]-rgba[b+c]))**2;
 const confidence=clamp(1-e/(d*.08+100));weight[i]=confidence;target[i]=clamp((p+confidence*q)/(1+confidence),Math.max(0,p-.035),Math.min(1,p+.035));
 }
 // Solve a local edge-weighted quadratic energy with fixed trimap boundaries.
 for(let pass=0;pass<4;pass++)for(let j=0;j<n;j++){const i=pass%2?n-1-j:j;if(!trimap[i]||!weight[i])continue;const x=i%w,y=Math.floor(i/w),k=4*i,p=mask[i]/255;let sum=8*target[i],den=8;
 for(const [xx,yy] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(xx<0||xx>=w||yy<0||yy>=h)continue;const z=yy*w+xx;let d=0;for(let c=0;c<3;c++)d+=(rgba[k+c]-rgba[4*z+c])**2;const v=1/(1+d/400);sum+=v*a[z];den+=v;}a[i]=clamp(sum/den,Math.max(0,p-.035),Math.min(1,p+.035));}
 for(let i=0;i<n;i++){if(!trimap[i]||!weight[i])continue;const k=4*i,q=a[i],f=4*fg[i],b=4*bg[i];out[k+3]=Math.round(q*255);if(q<.015||q>.985)continue;
 // Regularized inverse compositing, anchored to reliable foreground.
 const lambda=.04+.2*(1-q)**2;for(let c=0;c<3;c++){const v=rgba[k+c],r=clamp((q*(v-(1-q)*rgba[b+c])+lambda*rgba[f+c])/(q*q+lambda),0,255);out[k+c]=v+(r-v)*weight[i];}
 }
 return out;
}

 // Conservative texture selector: require a broad uncertain band and directional
 // color variation. Hard contours and ambiguous regions retain Object Matting.
import {refineHairClosedForm} from "./closed-form-hair.mjs";
// Object pass is unchanged; closed-form solver only modifies selected hair patches.
export function refineMatte(rgba,mask,w,h){
 return refineHairClosedForm(rgba,mask,w,h,refineObjectMatte(rgba,mask,w,h));
}

export function removeHairSpill(rgb,f,b){
 const axis=b.map((v,c)=>v-f[c]);
 const luma=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
 if(luma(b)-luma(f)<35)return rgb;
 const norm=axis.reduce((s,v)=>s+v*v,0);
 const t=clamp(axis.reduce((s,v,c)=>s+v*(rgb[c]-f[c]),0)/norm);
 const residual=rgb.reduce((s,v,c)=>s+(v-f[c]-t*axis[c])**2,0);
 if(t<.025||residual>norm*.08+100)return rgb;
 return rgb.map((v,c)=>clamp(v-t*axis[c]*.95,0,255));
}

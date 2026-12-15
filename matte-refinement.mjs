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
 export function refineMatte(rgba,mask,w,h){
 const out=refineObjectMatte(rgba,mask,w,h);
 if(w<32||h<32)return out;
 const n=w*h;
 for(let y=8;y<h-8;y++)for(let x=8;x<w-8;x++){
 const i=y*w+x,k=4*i,p=mask[i]/255;
 if(p<.025||p>.85||rgba[k+3]!==255)continue;
 let uncertain=0,texture=0,fg=-1,bg=-1,df=Infinity,db=Infinity;
 for(let dy=-8;dy<=8;dy+=2)for(let dx=-8;dx<=8;dx+=2){
 const j=i+dy*w+dx;if(rgba[4*j+3]!==255)continue;
 const a=mask[j]/255,d=dx*dx+dy*dy;
 if(a>.08&&a<.92)uncertain++;
 if(a>=.985&&d<df){fg=j;df=d;}
 if(a<=.015&&d<db){bg=j;db=d;}
 if(a>.08&&a<.92){let v=0;for(let c=0;c<3;c++)v+=(rgba[4*j+c]-rgba[k+c])**2;if(v>900)texture++;}
 }
 if(uncertain<24||texture<12||fg<0||bg<0)continue;
 let contrast=0,dot=0;for(let c=0;c<3;c++){const d=rgba[4*fg+c]-rgba[4*bg+c];contrast+=d*d;dot+=(rgba[k+c]-rgba[4*bg+c])*d;}
 if(contrast<2500)continue;
 const q=clamp(dot/contrast);let error=0;for(let c=0;c<3;c++)error+=(rgba[k+c]-rgba[4*bg+c]-q*(rgba[4*fg+c]-rgba[4*bg+c]))**2;
 if(error>contrast*.025+50||q<.025||q>.95)continue;
 const a=clamp(.25*p+.75*q);out[k+3]=Math.round(255*a);
 const reg=.06+.18*(1-a)**2;
 for(let c=0;c<3;c++)out[k+c]=clamp((a*(rgba[k+c]-(1-a)*rgba[4*bg+c])+reg*rgba[4*fg+c])/(a*a+reg),0,255);
 // RGB-only spill correction along the local background-to-hair color axis.
 const F=[0,1,2].map(c=>rgba[4*fg+c]),B=[0,1,2].map(c=>rgba[4*bg+c]);
 const rgb=removeHairSpill([out[k],out[k+1],out[k+2]],F,B);
 for(let c=0;c<3;c++)out[k+c]=rgb[c];
 }
 return out;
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

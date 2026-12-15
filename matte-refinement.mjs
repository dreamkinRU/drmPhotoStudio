// Adaptive Edge v5 experimental: bounded guided alpha refinement with hair-safe decontamination.
// Input pixels and mask are never mutated. This remains a deterministic CPU pass.
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export function refineMatte(rgba,mask,w,h){
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>20000000)throw new RangeError('Matte dimensions');
  const n=w*h;
  if(rgba.length!==4*n||mask.length!==n)throw new RangeError('Matte dimensions');
  const out=new Uint8ClampedArray(rgba),alpha=new Float32Array(n);
  // Preserve the model mask. Nonopaque input must retain its original alpha.
  for(let i=0;i<n;i++)alpha[i]=mask[i]/255;
  // Precompute nearest reliable foreground/background anchors in eight directions.
  // O(8*N) time instead of a quadratic per-edge neighborhood search.
  const fg=new Int32Array(n).fill(-1),bg=new Int32Array(n).fill(-1);
  const fd=new Uint8Array(n).fill(255),bd=new Uint8Array(n).fill(255);
  const maxRadius=Math.min(48,Math.max(8,Math.round(Math.max(w,h)/80)));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,a=alpha[i];
    if(rgba[4*i+3]!==255)continue;
    if(a>=.985){fg[i]=i;fd[i]=0;}
    if(a<=.015){bg[i]=i;bd[i]=0;}
  }
  // Propagate candidates in both scan directions without cross-row leakage.
  for(const [ys,ye,yd,xs,xe,xd] of [[0,h,1,0,w,1],[h-1,-1,-1,w-1,-1,-1]]){
    for(let y=ys;y!==ye;y+=yd)for(let x=xs;x!==xe;x+=xd){
      const i=y*w+x;
      for(const [nx,ny] of [[x-xd,y],[x,y-yd],[x-xd,y-yd],[x+xd,y-yd]]){
        if(nx<0||nx>=w||ny<0||ny>=h)continue;
        const j=ny*w+nx;
        if(fd[j]<maxRadius&&fd[j]+1<fd[i]){fd[i]=fd[j]+1;fg[i]=fg[j];}
        if(bd[j]<maxRadius&&bd[j]+1<bd[i]){bd[i]=bd[j]+1;bg[i]=bg[j];}
      }
    }
  }
  let corrected=0;
  for(let i=0;i<n;i++){
    const k=4*i,p=alpha[i],inputA=rgba[k+3];
    out[k+3]=Math.round(inputA*p);
    if(inputA!==255||p>=.98||fg[i]<0||bg[i]<0||(p<.02&&fd[i]>Math.max(2,maxRadius/3)))continue;
    const fi=4*fg[i];let bi=4*bg[i];
    // A zero-mask strand cannot serve as its own background reference.
    if(bg[i]===i){const x=i%w,y=Math.floor(i/w);let best=0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){for(const r of [2,4,8]){const xx=x+dx*r,yy=y+dy*r;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(alpha[j]>.015||rgba[j*4+3]!==255||fd[j]<=fd[i])continue;let d=0;for(let c=0;c<3;c++)d+=(rgba[j*4+c]-rgba[fi+c])**2;if(d>best){best=d;bi=j*4;}}}if(!best)continue;}
    let contrast=0,projection=0;
    for(let c=0;c<3;c++){
      const delta=rgba[fi+c]-rgba[bi+c];
      contrast+=delta*delta;
      projection+=(rgba[k+c]-rgba[bi+c])*delta;
    }
    if(contrast<900||Math.max(fd[i],bd[i])>maxRadius)continue; // Insufficient color separation: preserve hair.
    let estimate=clamp(projection/contrast);
    // Refine the coarse prior using source-resolution directional color evidence.
    // A strand must agree with the foreground/background mixing line and have local support.
    let support=0,neighbors=0;const x=i%w,y=Math.floor(i/w);
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(rgba[4*j+3]!==255)continue;let dot=0;for(let c=0;c<3;c++)dot+=(rgba[4*j+c]-rgba[bi+c])*(rgba[fi+c]-rgba[bi+c]);support+=clamp(dot/contrast);neighbors++;}
    const local=neighbors?support/neighbors:estimate;
    let residual=0;for(let c=0;c<3;c++){const predicted=rgba[bi+c]+estimate*(rgba[fi+c]-rgba[bi+c]);residual+=(rgba[k+c]-predicted)**2;}
    const confidence=clamp(1-residual/(contrast*.12+100));
    if(p<.02&&(fd[i]>Math.max(2,maxRadius/3)||estimate<.35||confidence<.90||local<.15))continue;
    // Edge-aware confidence: prevent eroding thin strands and hard silhouettes.
    const proximity=clamp((maxRadius-Math.max(fd[i],bd[i])+1)/maxRadius);
    const strand=p<.12&&estimate>.35&&confidence>.90&&local>.15&&fd[i]<=Math.max(2,maxRadius/3);
    const correction=strand?clamp((estimate-p)*.85*proximity*confidence,0,.40):clamp((estimate-p)*.18*proximity*confidence,-.035,.035);
    const q=clamp(p+correction,Math.max(0,p-.18),Math.min(1,p+.40));
    out[k+3]=Math.round(inputA*q);
    // Remove background spill without eroding alpha. Regularize the inverse
    // composite toward the nearest trusted foreground at low opacity.
    if(q<.015||q>.985)continue;
    const rgb=[];let before=0,after=0;
    for(let c=0;c<3;c++){
      const v=rgba[k+c],f=rgba[fi+c],b=rgba[bi+c];
      const lambda=.025+(1-q)*(1-q)*.12;
      const recovered=clamp((q*(v-(1-q)*b)+lambda*f)/(q*q+lambda),0,255);
      rgb.push(recovered);before+=(v-f)**2;after+=(recovered-f)**2;
    }
    // Require a plausible foreground/background mixture and improvement.
    if(confidence>.65&&estimate<.98&&after<before*.9){
      const blend=clamp(confidence*(.55+.45*proximity));
      for(let c=0;c<3;c++)out[k+c]=rgba[k+c]*(1-blend)+rgb[c]*blend;
      corrected++;
    }
  }
  return out;
}

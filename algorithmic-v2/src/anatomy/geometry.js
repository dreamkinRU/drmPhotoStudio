/* D21: conservative close-up head recovery. Geometry and image-local evidence only.
   It is not a trained face detector. No reconstructed RGB, no template cut. */
function humanGeometry22(src,w,h,out){
 const start=performance.now(), sc=Math.min(1,280/Math.max(w,h)), W=Math.max(2,Math.round(w*sc)),H=Math.max(2,Math.round(h*sc)),N=W*H;
 const A=new Float32Array(N),L=new Float32Array(N),S=new Float32Array(N),C=new Float32Array(N),CR=new Float32Array(N),CB=new Float32Array(N);
 const clamp=(v,l=0,r=1)=>Math.max(l,Math.min(r,v)),median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]||0;
 const detail={changed:0,protectedPixels:0,reason:'',ms:0};const done=reason=>{detail.reason=reason;detail.ms=Math.round(performance.now()-start);return detail;};
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,n=0,r=0,g=0,b=0,a=0;for(let yy=Math.floor(y*h/H);yy<Math.floor((y+1)*h/H);yy++)for(let xx=Math.floor(x*w/W);xx<Math.floor((x+1)*w/W);xx++){let p=(yy*w+xx)*4;r+=src[p];g+=src[p+1];b+=src[p+2];a+=out[p+3];n++;}r/=n;g/=n;b/=n;A[i]=a/(255*n);L[i]=.2126*r+.7152*g+.0722*b;C[i]=Math.max(r,g,b)-Math.min(r,g,b);CR[i]=255*(r-g)/Math.max(30,r+g+b);CB[i]=255*(b-g)/Math.max(30,r+g+b);S[i]=+(r>52&&r-g>7&&r-b>12&&r-b<125&&g>b-8&&r-g>Math.max(5,(g-b)*.62));}
 // Locate sustained upper silhouette, independent of warm-pixel connected components.
 const rows=[];for(let y=0;y<H;y++){let lo=W,hi=-1,n=0;for(let x=0;x<W;x++)if(A[y*W+x]>.55){lo=Math.min(lo,x);hi=x;n++;}rows.push({lo,hi,n,span:hi-lo+1});}
 let top=-1;for(let y=0;y<H*.35;y++){if(rows[y].n>W*.045&&rows.slice(y,Math.min(H,y+5)).filter(r=>r.n>W*.045).length>=4){top=y;break;}}
 if(top<0)return done('no sustained upper silhouette');
 const cap=rows.slice(top+Math.max(2,Math.round(H*.035)),Math.min(H,top+Math.round(H*.145))).filter(r=>r.span>W*.10&&r.span<W*.83&&r.n/r.span>.52);
 if(cap.length<5)return done('no reliable hair cap');
 const cx=median(cap.map(r=>(r.lo+r.hi)/2)),capW=median(cap.map(r=>r.span));
 const left=[],right=[];for(let y=top+Math.round(H*.12);y<Math.min(H,top+H*.29);y++){let r=rows[y];if(r.n>W*.12&&r.lo>0&&r.hi<W-1){left.push(cx-r.lo);right.push(r.hi-cx);}}
 const radius=Math.max(median(left),median(right),capW*.6);const width=radius*2;
 if(width<W*.25||width>W*.92||cx-radius<0||cx+radius>=W||top+width*1.35>H*1.08)return done('not a supported close-up head');
 // Light-normalized paired eye evidence: dark local horizontal bands under both brows.
 const stride=W+1,I=new Float64Array((W+1)*(H+1)),J=new Float64Array(I.length);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,p=(y+1)*stride+x+1;I[p]=L[i]+I[p-1]+I[p-stride]-I[p-stride-1];J[p]=S[i]+J[p-1]+J[p-stride]-J[p-stride-1];}
 const box=(a,x,y,rx,ry)=>{let l=clamp(Math.round(x-rx),0,W-1),r=clamp(Math.round(x+rx)+1,1,W),t=clamp(Math.round(y-ry),0,H-1),b=clamp(Math.round(y+ry)+1,1,H);return (a[b*stride+r]-a[t*stride+r]-a[b*stride+l]+a[t*stride+l])/Math.max(1,(r-l)*(b-t));};
 const eye=(x,y)=>{let rx=Math.max(2,width*.052),ry=Math.max(1,width*.013),v=box(I,x,y,rx,ry),up=box(I,x,y-width*.065,rx,ry*1.5),dn=box(I,x,y+width*.07,rx,ry*1.7);return Math.max(0,Math.min(up-v,dn-v));};
 let best=null;for(let y=Math.round(top+width*.46);y<Math.min(H-3,top+width*.98);y+=1)for(let shift=-.10;shift<=.141;shift+=.04)for(let sep=.17;sep<=.281;sep+=.035){
  let x=cx+shift*width,l=x-sep*width,r=x+sep*width,e1=eye(l,y),e2=eye(r,y);if(Math.min(e1,e2)<5)continue;
  const skin=box(J,x,y+width*.15,width*.31,width*.15),match=Math.min(e1,e2)/(Math.max(e1,e2)+1),score=(Math.min(e1,e2)+.32*(e1+e2))*Math.min(1,skin/.26)*(.65+.35*match)*Math.exp(-5*Math.max(0,(y-top)/width-.70)**2);
  if(!best||score>best.score)best={x,y,l,r,e1,e2,skin,score};
 }
 if(!best||best.skin<.20||best.score<12)return done('paired eye/skin evidence insufficient');
 // Hair cap and eye line establish a head envelope, not a crop. Estimate vertical extent from face proportions.
 let hh=clamp((best.y-top)*2.12,width*1.28,width*1.78);
 const closeup=H>W*.95&&width>W*.43;let jaw=null;
 // An independently observed jaw-to-neck transition overrides an uncertain eye-height
 // estimate. Broad horizontal support avoids mistaking a mouth, beard detail or a shadow spot for the chin.
 if(closeup){
  for(let y=Math.round(top+width*1.20);y<=Math.min(H-9,Math.round(top+width*1.94));y++){
   const off=Math.max(3,width*.045),ry=Math.max(2,width*.024),rx=width*.22;
   let a=box(I,cx,y-off,rx,ry),b=box(I,cx,y+off,rx,ry),skin=box(J,cx,y+off,width*.19,ry),l=box(I,cx-width*.15,y+off,width*.11,ry)-box(I,cx-width*.15,y-off,width*.11,ry),r=box(I,cx+width*.15,y+off,width*.11,ry)-box(I,cx+width*.15,y-off,width*.11,ry);
   const score=(b-a)*Math.min(1,skin/.48)*Math.min(1,Math.max(0,Math.min(l,r))/18);
   if(b-a>26&&l>13&&r>13&&skin>.26&&(!jaw||score>jaw.score))jaw={y,score};
  }
  if(jaw&&jaw.score>30)hh=Math.max(hh,jaw.y-top+width*.045);
 }
 const cy=top+hh*.52,rx=radius*1.03,ry=hh*.50;detail.jawEvidence=jaw;
 detail.geometry={top,cx,width,cy,hh,eye:best,analysisWidth:W,analysisHeight:H};
 let crownAdded=0,crownRows=0,crownTop=top,crownBottom=top;
 const crownTexture=new Float32Array(N),crownLo=new Float32Array(H).fill(NaN),crownHi=new Float32Array(H).fill(NaN);
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;crownTexture[i]=Math.abs(L[i]-L[i-1])+Math.abs(L[i]-L[i+1])+Math.abs(L[i]-L[i-W])+Math.abs(L[i]-L[i+W]);}
 for(let y=Math.min(H-2,Math.max(2,Math.round(top+radius*.35)));y>=Math.max(1,Math.floor(top-radius*1.25));y--){
  const ids=[];for(let x=Math.max(1,Math.floor(cx-radius));x<=Math.min(W-2,Math.ceil(cx+radius));x++){const i=y*W+x;if(crownTexture[i]>3&&L[i]<100&&CR[i]<60&&CB[i]>-25)ids.push(x);}
  const center=ids.filter(x=>Math.abs(x-cx)<=Math.max(3,radius*.35)).length,lo=ids.length?ids[0]:-1,hi=ids.length?ids[ids.length-1]:-1,span=hi-lo+1;
  if(ids.length<6||center<3||span<6||ids.length<span*.12)continue;
  crownTop=Math.min(crownTop,y);crownBottom=Math.max(crownBottom,y);crownRows++;crownLo[y]=lo;crownHi[y]=hi;
 }
 if(crownRows>=4&&crownTop<top-2)for(let sy=Math.max(0,Math.floor(crownTop*h/H));sy<Math.min(h,Math.ceil(crownBottom*h/H));sy++){
  const v=clamp((sy+.5)*H/h-.5,0,H-1),y0=Math.floor(v);let upper=y0,lower=Math.min(H-1,y0+1);
  while(upper>=0&&!Number.isFinite(crownLo[upper]))upper--;while(lower<H&&!Number.isFinite(crownLo[lower]))lower++;
  if(upper<0||lower>=H||lower-upper>3)continue;
  const t=upper===lower?0:clamp((v-upper)/(lower-upper)),lo=crownLo[upper]*(1-t)+crownLo[lower]*t,hi=crownHi[upper]*(1-t)+crownHi[lower]*t;
  for(let sx=0;sx<w;sx++){const u=(sx+.5)*W/w-.5;if(u<lo||u>hi)continue;const p=(sy*w+sx)*4,fade=clamp(.35+Math.min(u-lo,hi-u)/2),a=Math.round(src[p+3]*fade);if(a>out[p+3]){out[p+3]=a;crownAdded++;}}
 }
 detail.crown={top:crownTop,bottom:crownBottom,rows:crownRows,added:crownAdded};detail.changed=crownAdded;
 let total=0,lost=0,leftLoss=0,rightLoss=0,leftN=0,rightN=0,warm=0,bright=0,shadow=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let z=((x-cx)/(rx*.82))**2+((y-cy)/(ry*.88))**2;if(z>1)continue;let i=y*W+x;total++;lost+=1-A[i];warm+=S[i];if(x<cx){leftN++;leftLoss+=1-A[i];}else{rightN++;rightLoss+=1-A[i];}if(A[i]<.35){bright+=+(L[i]>195);shadow+=+(L[i]<83);}}
 const loss=lost/Math.max(1,total),asym=Math.abs(leftLoss/Math.max(1,leftN)-rightLoss/Math.max(1,rightN));Object.assign(detail,{loss,asym,warm:warm/total,bright,shadow});
 if(loss<.10||asym<.10||warm/total<.20||bright+shadow<lost*.27)return done(crownAdded?'crown restored; facial dropout gate not met':'no large illumination-related facial dropout');
 // Retain every existing foreground pixel. Recover only missing alpha inside the head envelope,
 // supported either by the opposite half or by the interior facial geometry.
 const mirrorSide=leftLoss/Math.max(1,leftN)<rightLoss/Math.max(1,rightN)?-1:1;
 const boundL=new Float32Array(H),boundR=new Float32Array(H);
 for(let y=0;y<H;y++){let d=(y-cy)/ry,half=rx*Math.sqrt(Math.max(0,1-d*d));let l=cx-half,r=cx+half;
  if(half>radius*.40&&y<top+hh*.87){let edge=mirrorSide<0?rows[y].lo:rows[y].hi;let measured=mirrorSide<0?cx-edge:edge-cx;if(measured>half*.54&&measured<radius*1.17){let span=.78*measured+.22*half;l=cx-span;r=cx+span;}}
  boundL[y]=l;boundR[y]=r;
 }
 // Smooth the recovered outline along y; feather a narrow exterior transition.
 const smooth=(a,y)=>{let lo=Math.max(0,y-3),hi=Math.min(H-1,y+3),z=0,n=0;for(let t=lo;t<=hi;t++){let wt=4-Math.abs(t-y);z+=a[t]*wt;n+=wt;}return z/n;};
 const LL=Float32Array.from(boundL,(_,y)=>smooth(boundL,y)),RR=Float32Array.from(boundR,(_,y)=>smooth(boundR,y));
 // D21 edge support: choose the outer transition near the predicted missing-side
 // contour, then interpolate through fully clipped rows rather than tracing noise.
 const missing=-mirrorSide, bound=missing>0?RR:LL, observed=new Float32Array(H).fill(NaN), confidence=new Float32Array(H);
 const y0=Math.max(2,Math.round(top+hh*.18)),y1=Math.min(H-3,Math.round(top+hh*.79));
 const avg=(a,x,y)=>{let n=0,v=0;for(let dy=-2;dy<=2;dy++)for(let dx=-1;dx<=1;dx++){let X=x+dx,Y=y+dy;if(X<0||X>=W||Y<0||Y>=H)continue;v+=a[Y*W+X];n++;}return v/Math.max(1,n);};
 for(let y=y0;y<=y1;y++){let prediction=bound[y],bestEdge=-1,bestScore=0;
  let lo=clamp(Math.round(prediction-radius*.20),3,W-4),hi=clamp(Math.round(prediction+radius*.12),3,W-4);
  for(let x=lo;x<=hi;x++){let inside=x-3*missing,outside=x+3*missing;if(inside<0||outside<0||inside>=W||outside>=W)continue;
   let a=avg(L,inside,y),b=avg(L,outside,y),c=avg(C,inside,y),d=avg(C,outside,y),gradient=Math.abs(a-b)+.55*Math.abs(c-d);
   let score=gradient-1.6*Math.abs(x-prediction);if(score>bestScore&&gradient>14&&A[y*W+outside]<.45){bestScore=score;bestEdge=x;}
  }if(bestEdge>=0){observed[y]=bestEdge;confidence[y]=bestScore;}
 }
 const offsets=[];for(let y=y0;y<=y1;y++)if(Number.isFinite(observed[y])&&confidence[y]>6)offsets.push(observed[y]-bound[y]);
 const delta=offsets.length>=Math.max(6,(y1-y0)*.20)?clamp(median(offsets),-radius*.105,radius*.055):0;
 let refinedRows=0;for(let y=y0;y<=y1;y++){let t=Math.min(1,(y-y0+1)/15,(y1-y+1)/15);t=t*t*(3-2*t);bound[y]+=delta*t;if(delta)refinedRows++;}
 detail.refinedRows=refinedRows;detail.edgeOffset=delta;

 let changed=0,protectedPixels=0;
 for(let y=0;y<h;y++){let v=clamp((y+.5)*H/h-.5,0,H-1),Y=Math.floor(v),Y2=Math.min(H-1,Y+1),f=v-Y,l=LL[Y]*(1-f)+LL[Y2]*f,r=RR[Y]*(1-f)+RR[Y2]*f;if(v<top+hh*.075||v>top+hh*.99||r-l<4)continue;for(let x=0;x<w;x++){let u=(x+.5)*W/w-.5;if(u<l||u>r||((u-cx)*mirrorSide>radius*.10))continue;let mirror=Math.round(2*cx-u),j=Y*W+clamp(mirror,0,W-1);if(Math.abs(u-cx)>radius*.35&&A[j]<.55)continue;let p=(y*w+x)*4+3,edge=Math.min(u-l,r-u),fade=clamp(edge/1.35),alpha=Math.round(src[p]*fade);protectedPixels++;if(alpha>out[p]){out[p]=alpha;changed++;}}}
 // D22: shoulder/background separation uses shadow-invariant normalized chroma
 // and local exterior/interior samples. Operate only with independent chin evidence
 // and a large close-up; never cross the face/neck envelope.
 let shoulderAdded=0,shadowRemoved=0,shoulderSides=0; detail.shoulderDiagnostics=[];
 if(closeup&&jaw&&jaw.score>30){
  const yMin=clamp(Math.round(top+width*.98),3,H-5),yMax=clamp(Math.round(top+width*1.90),yMin+4,H-4),lower=clamp(Math.round(top+hh+width*.08),yMax+1,H-2);
  for(const side of [-1,1]){
   const edgeX=side<0?clamp(Math.round(cx-radius*.60),0,W-1):clamp(Math.round(cx+radius*.60),0,W-1);
   const cols=[];for(let x=side<0?0:W-1;side<0?x<=edgeX:x>=edgeX;x-=side)cols.push(x);
   if(cols.length<6||lower>=H-2)continue;
   // Collect spatially local color prototypes (not an absolute skin/wall threshold).
   const B=[],F=[];for(let x of cols)for(let y=Math.max(1,Math.round(top+width*.18));y<H-1;y+=2){
    let i=y*W+x;if(y<yMin&&A[i]<.08)B.push(i);if(y>=lower&&A[i]>.95)F.push(i);
   }
   let diag={side,B:B.length,F:F.length};detail.shoulderDiagnostics.push(diag);if(B.length<30||F.length<30)continue;
   const feat=i=>[CR[i],CB[i],L[i]];
   const sample=(ids)=>{const a=[];for(let k=0;k<ids.length;k+=Math.max(1,Math.ceil(ids.length/400)))a.push(feat(ids[k]));return a;};
   const bs=sample(B),fs=sample(F),med=a=>median(a);
   const bc=[0,1,2].map(c=>med(bs.map(v=>v[c]))),fc=[0,1,2].map(c=>med(fs.map(v=>v[c]))),ch=Math.hypot(bc[0]-fc[0],bc[1]-fc[1]),light=Math.abs(bc[2]-fc[2]);
   Object.assign(diag,{bc,fc,ch,light});if(ch<9&&light<42)continue;
   const lw=ch>=12?.18:.55,dist=(a,b)=>Math.hypot((a[0]-b[0])*2,(a[1]-b[1])*2,(a[2]-b[2])*lw);
   const nearest=(a,vs)=>{let b=Infinity,c=Infinity,d=Infinity;for(let v of vs){let n=dist(a,v);if(n<b){d=c;c=b;b=n;}else if(n<c){d=c;c=n;}else if(n<d)d=n;}return (b+c+d)/3;};
   const prob=new Float32Array(N);let correct=0,nTest=0;
   for(let i of B.filter((_,k)=>k%9===0)){let v=feat(i);correct+=+(nearest(v,bs)<nearest(v,fs));nTest++;}
   for(let i of F.filter((_,k)=>k%9===0)){let v=feat(i);correct+=+(nearest(v,fs)<nearest(v,bs));nTest++;}
   diag.accuracy=correct/Math.max(1,nTest);if(diag.accuracy<.82)continue;
   for(let x of cols)for(let y=Math.max(0,yMin-Math.ceil(width*.07)-4);y<=Math.min(H-1,yMax+Math.ceil(width*.07)+4);y++){let i=y*W+x,v=feat(i),b=nearest(v,bs),f=nearest(v,fs);prob[i]=clamp((b-f)/(Math.max(5,b+f)), -1,1);}
   // A smooth seam separates background above from shoulder below. Score both bands;
   // DP penalizes jagged changes and keeps source-supported edges, not mask brightness.
   const K=yMax-yMin+1,back=new Int16Array(cols.length*K),paths=new Float32Array(K),next=new Float32Array(K);
   for(let k=0;k<cols.length;k++){let x=cols[k];for(let z=0;z<K;z++){let y=yMin+z,above=0,below=0,rad=Math.max(3,Math.round(width*.065));for(let j=1;j<=rad;j++){above-=prob[(y-j)*W+x];below+=prob[(y+j)*W+x];}
      let score=(above+below)/rad;let p=0;for(let j=-1;j<=1;j++){let Y=y+j;p+=Math.abs(L[Y*W+x]-L[(Y+1)*W+x]);}score+=Math.min(.6,p/160);
      let best=-Infinity,from=z;if(k===0)best=0;else for(let t=Math.max(0,z-4);t<=Math.min(K-1,z+4);t++){let q=paths[t]-.20*Math.abs(z-t)-.045*(z-t)**2;if(q>best){best=q;from=t;}}
      next[z]=best+score;back[k*K+z]=from;
    }paths.set(next);}
   let z=0;for(let k=1;k<K;k++)if(paths[k]>paths[z])z=k;let line=new Float32Array(cols.length);for(let k=cols.length-1;k>=0;k--){line[k]=yMin+z;z=back[k*K+z];}
   let quality=0;for(let k=0;k<cols.length;k++){let y=line[k]|0,x=cols[k],r=Math.max(3,Math.round(width*.05));quality+=prob[(y+r)*W+x]-prob[(y-r)*W+x];}quality/=cols.length;
   Object.assign(diag,{quality,outer:line[0],inner:line[line.length-1]});if(quality<.27)continue;
   shoulderSides++;let sm=Float32Array.from(line,(_,k)=>{let s=0,n=0;for(let j=Math.max(0,k-4);j<=Math.min(line.length-1,k+4);j++){s+=line[j];n++;}return s/n;});
   for(let y=0;y<h;y++){let v=(y+.5)*H/h-.5;if(v<yMin-7||v>yMax+7)continue;for(let x=0;x<w;x++){let u=clamp((x+.5)*W/w-.5,0,W-1),k=side<0?u:W-1-u;if(k<0||k>cols.length-1)continue;let X=clamp(Math.round(u),0,W-1),Y=clamp(Math.round(v),0,H-1),i=Y*W+X,p=(y*w+x)*4+3;
     // Keep the head envelope and a narrow neck safety margin.
     if(v<top+hh*.98&&((u-cx)/(rx*1.02))**2+((v-cy)/(ry*1.02))**2<1)continue;
     let j=Math.floor(k),f=k-j,edge=sm[j]*(1-f)+sm[Math.min(j+1,sm.length-1)]*f,d=v-edge,fade=clamp(.5+d/2.5);
     // Explicit appearance agreement is required away from the newly located boundary.
     if(d<-.7&&prob[i]<-.10){let a=Math.min(out[p],Math.round(src[p]*fade));if(a<out[p]){out[p]=a;shadowRemoved++;}}
     else if(d>-.3&&(prob[i]>.06||d>1.0&&quality>.35)){let a=Math.max(out[p],Math.round(src[p]*fade));if(a>out[p]){out[p]=a;shoulderAdded++;}}
   }}
  }
 }
 detail.shoulderAdded=shoulderAdded;detail.shadowRemoved=shadowRemoved;detail.shoulderSides=shoulderSides;
 // Fill only fully enclosed alpha holes on the face interior, not open background.
 // The bounding box is in source resolution; preserve existing RGB exact.
 const x0=clamp(Math.floor((cx-rx*.82)*w/W),0,w-1),x1=clamp(Math.ceil((cx+rx*.82)*w/W),0,w-1),y2=clamp(Math.floor((cy-ry*.86)*h/H),0,h-1),y3=clamp(Math.ceil((cy+ry*.86)*h/H),0,h-1),bw=x1-x0+1,bh=y3-y2+1;
 let filled=0;if(bw*bh<=4000000){const seen=new Uint8Array(bw*bh),queue=new Int32Array(bw*bh);
  const pos=i=>((y2+Math.floor(i/bw))*w+x0+i%bw)*4+3;
  for(let i=0;i<seen.length;i++){if(seen[i]||out[pos(i)]>=245)continue;let head=0,tail=1,border=false,inside=true;seen[i]=1;queue[0]=i;
   while(head<tail){let j=queue[head++],x=j%bw,y=j/bw|0;let u=(x+x0+.5)*W/w-.5,v=(y+y2+.5)*H/h-.5;border||=x===0||x===bw-1||y===0||y===bh-1;inside&&=((u-cx)/(rx*.80))**2+((v-cy)/(ry*.85))**2<1;
    for(let k of [x?j-1:-1,x<bw-1?j+1:-1,j-bw,j+bw])if(k>=0&&k<seen.length&&!seen[k]&&out[pos(k)]<245){seen[k]=1;queue[tail++]=k;}}
   if(!border&&inside&&tail<Math.max(16,bw*bh*.012))for(let k=0;k<tail;k++){let p=pos(queue[k]);if(out[p]<src[p]){out[p]=src[p];filled++;}}
  }
 }
 detail.changed=changed+filled+shoulderAdded+shadowRemoved+crownAdded;detail.enclosedFill=filled;detail.protectedPixels=protectedPixels;return done(detail.changed?'geometric facial interior restored':'no missing interior');
}

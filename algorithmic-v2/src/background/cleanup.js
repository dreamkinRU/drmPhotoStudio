// D14: conservative uniform-background route. No semantic assumptions.
function flatBackdrop(src,w,h,opts={}){
 const t=Date.now(),n=w*h,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // A transparent input is already a matte. Do not remove additional pixels.
 let transparent=0;for(let i=3;i<src.length;i+=4)if(src[i]<255)transparent++;
 if(transparent>0)return {pixels:new Uint8ClampedArray(src),metrics:{width:w,height:h,cf:{applied:false,reason:'existing alpha'},ml:{applied:false,reason:'RGB preserved'},route:'existing-alpha',ms:Date.now()-t}};
 const step=Math.max(1,Math.floor(Math.max(w,h)/300)),border=[],sides=[[],[],[],[]];
 function add(x,y,side){let p=(y*w+x)*4,v=[src[p],src[p+1],src[p+2]];border.push(v);sides[side].push(v);}
 for(let x=0;x<w;x+=step){add(x,0,0);add(x,h-1,1);}for(let y=0;y<h;y+=step){add(0,y,2);add(w-1,y,3);}
 const median=v=>v.sort((a,b)=>a-b)[v.length>>1],B=[0,1,2].map(c=>median(border.map(v=>v[c]))),distance=(r,g,b)=>Math.hypot(r-B[0],g-B[1],b-B[2]);
 const errors=border.map(v=>distance(...v)).sort((a,b)=>a-b),noise=errors[Math.floor(errors.length*.95)];
 // Reject gradients, clutter, and frames dominated by foreground. Conservative automatic route only.
 if(noise>9||sides.some(s=>s.filter(v=>distance(...v)<=12).length<s.length*.88))return null;
 const low=Math.max(3,noise+2),high=Math.max(28,low*4),d=new Float32Array(n);let strong=0,clear=0;
 for(let i=0;i<n;i++){let p=i*4;d[i]=distance(src[p],src[p+1],src[p+2]);if(d[i]>=high)strong++;else if(d[i]<=low)clear++;}
 if(strong<Math.max(4,n*.002)||strong>n*.92||clear<n*.05)return null;
 const out=new Uint8ClampedArray(src);let soft=0,opaque=0,zero=0,projected=0,changedChannels=0;
 // Only local, strong, directionally compatible foreground samples may reconstruct a mixed boundary pixel.
 // Multiple disconnected objects and interior holes are naturally retained, without filling holes or using a center prior.
 const radius=7,dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,p=i*4,D=d[i];let a=D<=low?0:1;
  if(D>low){let edge=false;for(const [dx,dy] of dirs){let X=x+dx,Y=y+dy;if(X>=0&&X<w&&Y>=0&&Y<h&&d[Y*w+X]<=low){edge=true;break;}}
   // A narrow exterior band can contain partially transparent hair or antialiased edges.
   if(D<high||edge){let best=Infinity,ba=1;const cr=src[p]-B[0],cg=src[p+1]-B[1],cb=src[p+2]-B[2];
    for(const [dx,dy] of dirs)for(let k=1;k<=radius;k++){let X=x+dx*k,Y=y+dy*k;if(X<0||X>=w||Y<0||Y>=h)break;let j=Y*w+X;if(d[j]<high||d[j]<D*1.12)continue;let q=j*4,fr=src[q]-B[0],fg=src[q+1]-B[1],fb=src[q+2]-B[2],den=fr*fr+fg*fg+fb*fb;if(den<1)continue;let alpha=clamp((cr*fr+cg*fg+cb*fb)/den,0,1),res=(cr-alpha*fr)**2+(cg-alpha*fg)**2+(cb-alpha*fb)**2,cost=res/(D*D+1)+.012*k;if(alpha>.02&&alpha<.995&&res<=Math.max(9,D*D*.025)&&cost<best){best=cost;ba=alpha;}break;}
    if(best<Infinity){a=ba;projected++;if(opts.rgbLock===false&&a>.02&&a<.995){for(let c=0;c<3;c++){let v=Math.round(clamp((src[p+c]-(1-a)*B[c])/a,0,255));if(v!==out[p+c])changedChannels++;out[p+c]=v;}}}else if(D<high&&edge)a=clamp((D-low)/(high-low),0,1);
   }
  }
  const A=Math.round(a*255);out[p+3]=A;if(!A)zero++;else if(A===255)opaque++;else soft++;
 }
 return {pixels:out,metrics:{width:w,height:h,opaque,soft,transparent:zero,projected,noise,cf:{applied:false,reason:'uniform background projection'},ml:{applied:changedChannels>0,reason:changedChannels?'local color unmixing':'RGB preserved',changedChannels},route:'automatic-uniform',ms:Date.now()-t}};
}

// D14: remove a connected, chromatically coherent backdrop around a single head.
function chromaticCleanup(src,w,h,out,head,minCosine=.79){
 if(!head)return 0;const [cx,top,ww,hh]=head,n=w*h,limit=Math.min(h,Math.ceil((top+hh*1.88)*h)),left=(cx-ww*.38)*w,right=(cx+ww*.38)*w;
 const samples=[],step=Math.max(1,Math.floor(Math.min(w,h)/180));
 for(let y=0;y<h*.5;y+=step)for(let x=0;x<w;x+=step){if(x>w*.15&&x<w*.85)continue;let p=(y*w+x)*4;if(out[p+3]>7)continue;let r=src[p],g=src[p+1],b=src[p+2];samples.push([r-g,b-g,(r+g+b)/3]);}
 if(samples.length<30)return 0;const med=a=>a.sort((x,y)=>x-y)[a.length>>1],u=med(samples.map(v=>v[0])),v=med(samples.map(v=>v[1])),l=med(samples.map(v=>v[2])),m=Math.hypot(u,v);
 if(m<22||samples.filter(([a,b])=>Math.hypot(a,b)>10&&(a*u+b*v)/(Math.hypot(a,b)*m)>.85).length<samples.length*.83)return 0;
 // Avoid a background family that is also common in the central foreground (e.g. blue garment).
 function matches(p){let r=src[p],g=src[p+1],b=src[p+2],a=r-g,c=b-g,z=Math.hypot(a,c),lum=(r+g+b)/3;return z>Math.max(9,m*.13)&&(a*u+c*v)/Math.max(1,z*m)>minCosine&&lum>Math.max(60,l*.52)&&lum<Math.min(250,l*2.35);}
 let cnt=0,collision=0;for(let y=Math.max(0,Math.floor((top+hh*.15)*h));y<Math.min(h,(top+hh*.85)*h);y+=step)for(let x=Math.max(0,Math.floor(left));x<Math.min(w,right);x+=step){let p=(y*w+x)*4;if(out[p+3]>=240){cnt++;if(matches(p))collision++;}}
 if(cnt<30||collision/cnt>.025)return 0;
 const candidate=new Uint8Array(limit*w),queue=new Int32Array(candidate.length);let qh=0,qt=0;
 for(let y=0;y<limit;y++)for(let x=0;x<w;x++){let i=y*w+x,p=i*4;if(x>=left&&x<=right)continue;if(!matches(p))continue;candidate[i]=1;if(out[p+3]<8){candidate[i]=2;queue[qt++]=i;}}
 function visit(i){if(candidate[i]===1){candidate[i]=2;queue[qt++]=i;}}
 while(qh<qt){let i=queue[qh++],x=i%w,y=(i/w)|0;if(x)visit(i-1);if(x<w-1)visit(i+1);if(y)visit(i-w);if(y+1<limit)visit(i+w);}
 let removed=0;for(let k=0;k<qt;k++){let p=queue[k]*4+3;if(out[p])removed++;}
 // Fail closed on broad removals. Foreground protection is more important than cosmetic cleanup.
 if(removed>n*.035)return 0;
 for(let k=0;k<qt;k++)out[queue[k]*4+3]=0;return removed;
}

// D15: group-only, image-specific texture evidence with protected body cores.
function textureCleanup(src,w,h,out,contours,stage=3,minMargin=2){
 if(contours.length!==2)return {removed:0,reason:'requires two anchors'};
 const scale=Math.min(1,420/Math.max(w,h)),W=Math.max(2,Math.round(w*scale)),H=Math.max(2,Math.round(h*scale)),N=W*H;
 const R=new Float32Array(N*3),A=new Float32Array(N),L=new Float32Array(N),f=new Float32Array(N*9),stride=W+1,I=new Float64Array((W+1)*(H+1)),J=new Float64Array(I.length),U=new Float64Array(I.length),V=new Float64Array(I.length),D=new Uint16Array(N).fill(65535),Q=new Int32Array(N),core=new Uint8Array(N),bg=new Uint8Array(N),eligible=new Uint8Array(N);
 const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let k=y*W+x,n=0;for(let yy=Math.floor(y*h/H);yy<Math.floor((y+1)*h/H);yy++)for(let xx=Math.floor(x*w/W);xx<Math.floor((x+1)*w/W);xx++){let p=(yy*w+xx)*4;for(let c=0;c<3;c++)R[k*3+c]+=src[p+c];A[k]+=out[p+3];n++;}for(let c=0;c<3;c++)R[k*3+c]/=n;A[k]/=n;L[k]=(R[k*3]+R[k*3+1]+R[k*3+2])/3;let p=(y+1)*stride+x+1;I[p]=L[k]+I[p-1]+I[p-stride]-I[p-stride-1];J[p]=L[k]*L[k]+J[p-1]+J[p-stride]-J[p-stride-1];U[p]=R[k*3]-R[k*3+1]+U[p-1]+U[p-stride]-U[p-stride-1];V[p]=R[k*3+2]-R[k*3+1]+V[p-1]+V[p-stride]-V[p-stride-1];}
 function rect(a,x,y,r){let l=Math.max(0,x-r),t=Math.max(0,y-r),b=Math.min(H,y+r+1),rr=Math.min(W,x+r+1);return (a[b*stride+rr]-a[t*stride+rr]-a[b*stride+l]+a[t*stride+l])/((b-t)*(rr-l));}
 function neighbors(i,fn){let x=i%W,y=(i/W)|0;if(x)fn(i-1);if(x<W-1)fn(i+1);if(y)fn(i-W);if(y<H-1)fn(i+W);}
 let tail=0;for(let i=0;i<N;i++){let edge=false;neighbors(i,j=>{if((A[i]>220)!==(A[j]>220)||(A[i]<8)!==(A[j]<8))edge=true;});if(edge){D[i]=0;Q[tail++]=i;}}
 for(let head=0;head<tail;head++){let i=Q[head];neighbors(i,j=>{if(D[j]===65535){D[j]=D[i]+1;Q[tail++]=j;}});}
 const body=contours.map(c=>({head:(c[0][0]+c[1][0])/2,headW:(c[2][0]-c[11][0])/2,shoulder:c[4][1],cx:(c[4][0]+c[9][0])/2,bw:Math.abs(c[4][0]-c[9][0])/2})).sort((a,b)=>a.cx-b.cx);
 let B=[],F=[],bs=0,fs=0;const step=Math.max(1,Math.ceil(Math.sqrt(N/18000)));
 // Learn examples exclusively from confident exterior and geometrically central interior.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,p=i*3,k=i*9,r=R[p],g=R[p+1],b=R[p+2],z=y/H,u=x/W,mean=rect(I,x,y,3),mean2=rect(I,x,y,7);f[k]=r*.25;f[k+1]=g*.25;f[k+2]=b*.25;f[k+3]=rect(U,x,y,2)*2;f[k+4]=rect(V,x,y,2)*2;f[k+5]=mean*.7;f[k+6]=Math.sqrt(Math.max(0,rect(J,x,y,3)-mean*mean))*1.8;f[k+7]=Math.sqrt(Math.max(0,rect(J,x,y,7)-mean2*mean2))*1.8;f[k+8]=mean2*.5;
 let protectedCore=body.some(a=>z<a.shoulder?Math.abs(u-a.head)<a.headW*.48:Math.abs(u-a.cx)<a.bw*.57);core[i]=+(A[i]>220&&D[i]>5&&protectedCore);bg[i]=+(A[i]<8&&D[i]>4&&z<.78);if(x%step===0&&y%step===0){if(bg[i]){B.push(i);bs++;}if(core[i]){F.push(i);fs++;}}
 // Keep central body/head intact even if the foreground classifier is unsure.
 eligible[i]=+(A[i]>0&&!protectedCore&&z<.87);}
 if(B.length<50||F.length<50)return {removed:0,reason:'insufficient samples'};
 // Exact nearest-neighbor search with a balanced k-d tree, bounded samples and deterministic tie handling.
 function tree(ids,depth=0){if(!ids.length)return null;let axis=0,range=-1;for(let c=0;c<9;c++){let lo=Infinity,hi=-Infinity;for(let j of ids){let z=f[j*9+c];if(z<lo)lo=z;if(z>hi)hi=z;}if(hi-lo>range){range=hi-lo;axis=c;}}ids.sort((a,b)=>f[a*9+axis]-f[b*9+axis]||a-b);let mid=ids.length>>1;return {i:ids[mid],axis,l:tree(ids.slice(0,mid),depth+1),r:tree(ids.slice(mid+1),depth+1)};}
 const tb=tree(B),tf=tree(F),stack=[],bounds=[];function nearest(root,i){let a0=Infinity,a1=Infinity,a2=Infinity,a3=Infinity,a4=Infinity,k=i*9,top=0;stack[0]=root;bounds[0]=0;while(top>=0){let n=stack[top],bound=bounds[top--];if(!n||bound>=a4)continue;let p=n.i*9,d=0;for(let c=0;c<9;c++){let v=f[k+c]-f[p+c];d+=v*v;if(d>=a4)break;}if(d<a4){if(d<a0){a4=a3;a3=a2;a2=a1;a1=a0;a0=d;}else if(d<a1){a4=a3;a3=a2;a2=a1;a1=d;}else if(d<a2){a4=a3;a3=a2;a2=d;}else if(d<a3){a4=a3;a3=d;}else a4=d;}let v=f[k+n.axis]-f[p+n.axis],far=v<0?n.r:n.l,near=v<0?n.l:n.r;if(far&&v*v<a4){stack[++top]=far;bounds[top]=Math.max(bound,v*v);}if(near){stack[++top]=near;bounds[top]=bound;}}return (Math.sqrt(a0)+Math.sqrt(a1)+Math.sqrt(a2)+Math.sqrt(a3)+Math.sqrt(a4))/5;}
 const allowed=new Uint8Array(N),strength=new Float32Array(N);for(let i=0;i<N;i++){if(A[i]<8){allowed[i]=2;continue;}if(!eligible[i])continue;let b=nearest(tb,i),g=nearest(tf,i);strength[i]=g-b*1.2; if(b<20&&g>b*1.2+minMargin)allowed[i]=1;}
 // Only remove evidence connected to known transparent background, not isolated color matches.
 tail=0;for(let i=0;i<N;i++)if(allowed[i]===2)Q[tail++]=i;for(let head=0;head<tail;head++){let i=Q[head];neighbors(i,j=>{if(allowed[j]===1){allowed[j]=2;Q[tail++]=j;}});}
 // Fill short textured gaps bounded by accepted backdrop in opposite directions.
 const bridge=allowed.slice();for(let y=3;y<H-3;y++)for(let x=3;x<W-3;x++){let i=y*W+x;if(!eligible[i]||allowed[i]===2||strength[i]<-1)continue;let lr=false,ud=false;for(let r=1;r<=3;r++){if(allowed[i-r]===2&&allowed[i+r]===2)lr=true;if(allowed[i-r*W]===2&&allowed[i+r*W]===2)ud=true;}if(lr&&ud)bridge[i]=2;}allowed.set(bridge);
 // Suppress tiny unanchored remnants only when the component has a strong background majority.
 const seen=new Uint8Array(N),island=new Uint8Array(N);let islandCells=0;for(let i=0;i<N;i++){if(seen[i]||A[i]<8||allowed[i]===2)continue;let a=0,b=1,good=0,protectedCount=0;Q[0]=i;seen[i]=1;while(a<b){let j=Q[a++];if(!eligible[j]||core[j])protectedCount++;if(strength[j]>-3)good++;neighbors(j,k=>{if(!seen[k]&&A[k]>=8&&allowed[k]!==2){seen[k]=1;Q[b++]=k;}});}if(!protectedCount&&b<=Math.max(10,N*.004)&&good>=b*.8){for(let k=0;k<b;k++){island[Q[k]]=1;allowed[Q[k]]=2;}islandCells+=b;}}
 // D16: spatially supported background topology in the inter-anchor corridor.
 let topologyCells=0;const priorAllowed=allowed.slice(),votes=new Float64Array(I.length),hit=new Uint8Array(N),extra=new Uint8Array(N);
 // Learn a discriminating cool/warm chromatic direction from confident background versus protected cores.
 const meanCh=ids=>{let u=0,v=0;for(let i of ids){u+=R[i*3]-R[i*3+1];v+=R[i*3+2]-R[i*3+1];}return [u/ids.length,v/ids.length];};
 const bc=meanCh(B),fc=meanCh(F),du=bc[0]-fc[0],dv=bc[1]-fc[1],dn=Math.hypot(du,dv);
 if(dn>6){const project=(i)=>((R[i*3]-R[i*3+1])*du+(R[i*3+2]-R[i*3+1])*dv)/dn;
 const bvalues=B.map(project).sort((a,b)=>a-b),fvalues=F.map(project).sort((a,b)=>a-b),threshold=Math.max(bvalues[Math.floor(B.length*.22)],fvalues[Math.floor(F.length*.75)]);
 const lo=body[0],hi=body[1],sep=hi.head-lo.head;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,p=(y+1)*stride+x+1;hit[i]=+(project(i)>threshold&&f[i*9+6]>12);votes[p]=hit[i]+votes[p-1]+votes[p-stride]-votes[p-stride-1];}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,z=y/H,u=x/W;if(!eligible[i]||allowed[i]===2||u<lo.head+sep*.29||u>hi.head-sep*.22||z<Math.min(lo.shoulder,hi.shoulder)*.55||z>.72)continue;let support=rect(votes,x,y,5),local=rect(votes,x,y,2);if((support>.24&&local>.08&&f[i*9+7]>18)||(support>.38&&f[i*9+7]>15))extra[i]=1;}
 // Only allow connected patches; seed from existing exterior and accepted backdrop.
 tail=0;for(let i=0;i<N;i++)if(allowed[i]===2)Q[tail++]=i;for(let head=0;head<tail;head++){let i=Q[head];neighbors(i,j=>{if(extra[j]&&allowed[j]!==2){allowed[j]=2;Q[tail++]=j;topologyCells++;}});}
 }
 // Native alpha update. Preserve a narrow uncertain transition, not blocky full-resolution cuts.
 let removed=0,changed=0;const changes=[],XM=Int32Array.from({length:w},(_,x)=>clamp(Math.round((x+.5)*W/w-.5),0,W-1)),YM=Int32Array.from({length:h},(_,y)=>clamp(Math.round((y+.5)*H/h-.5),0,H-1)*W);function collect(){removed=0;changed=0;changes.length=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=YM[y]+XM[x],p=(y*w+x)*4+3;if(!out[p]||allowed[i]!==2||!eligible[i])continue;if(priorAllowed[i]!==2&&src[p-3]>src[p-2]+5&&src[p-3]>src[p-1]+12)continue;let a=out[p];if(stage>=3){let near=true;neighbors(i,j=>{if(allowed[j]!==2)near=false;});if(!near&&!island[i]){a=Math.round(a*.5);}else a=0;}else a=0;if(a===out[p])continue;changes.push([p,a]);changed++;if(!a)removed++;}}collect();if(changed>w*h*.045&&topologyCells){allowed.set(priorAllowed);topologyCells=0;collect();}
 if(changed>w*h*.045)return {removed:0,reason:'change budget exceeded',proposed:changed};for(const [p,a] of changes)out[p]=a;if(stage<4)return {removed,changed,backgroundSamples:bs,foregroundSamples:fs,islandCells,topologyCells};
 // D20: image-local appearance consensus, with separate recovery and cleanup.
 const own=i=>Math.abs(i%W/W-body[0].cx)<=Math.abs(i%W/W-body[1].cx)?0:1, localF=[F.filter(i=>own(i)===0),F.filter(i=>own(i)===1)].map(ids=>ids.length>=50?tree(ids):tf);
 const current=new Float32Array(N), cnt=new Uint16Array(N), dis=new Uint16Array(N).fill(65535), vote=new Float32Array(N), active=new Uint8Array(N);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=YM[y]+XM[x];current[i]+=out[(y*w+x)*4+3]/255;cnt[i]++;}
 for(let i=0;i<N;i++)current[i]/=Math.max(1,cnt[i]);
 tail=0;for(let i=0;i<N;i++){let edge=false;neighbors(i,j=>{if((current[i]>.5)!==(current[j]>.5))edge=true;});if(edge){dis[i]=0;Q[tail++]=i;}}
 for(let head=0;head<tail;head++){let i=Q[head];neighbors(i,j=>{if(dis[j]===65535){dis[j]=dis[i]+1;Q[tail++]=j;}});}
 for(let i=0;i<N;i++){let y=i/W|0,x=i%W,u=x/W,z=y/H;if(dis[i]>22||z>.94)continue;let b=nearest(tb,i),g=nearest(localF[own(i)],i);vote[i]=(b-g)/Math.max(5,b+g);
 let near=body.some(a=>z<a.shoulder?Math.abs(u-a.head)<a.headW*1.35:Math.abs(u-a.cx)<a.bw*1.35);
 if(near&&z<body[own(i)].shoulder+(1-body[own(i)].shoulder)*.68&&current[i]<.85&&vote[i]>.28&&g<18)active[i]=1;
 if(current[i]>.1&&vote[i]<-.26&&b<22&&eligible[i])active[i]=2;
 }
 const propose=new Uint8Array(N);
 for(let i=0;i<N;i++)if(active[i]){let x=i%W,y=i/W|0,n=0,k=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let X=x+dx,Y=y+dy;if(X<0||X>=W||Y<0||Y>=H)continue;n++;let j=Y*W+X;if(active[i]===1?vote[j]>.12:vote[j]<-.12)k++;}if(k/n>.65)propose[i]=active[i];}
 // Exterior-connected deletion and interior-connected recovery.
 const mark=new Uint8Array(N);tail=0;for(let i=0;i<N;i++)if(current[i]>.95){mark[i]=1;Q[tail++]=i;}for(let head=0;head<tail;head++)neighbors(Q[head],j=>{if(!mark[j]&&propose[j]===1){mark[j]=1;Q[tail++]=j;}});
 tail=0;for(let i=0;i<N;i++)if(current[i]<.02&&!mark[i]){mark[i]=2;Q[tail++]=i;}for(let head=0;head<tail;head++)neighbors(Q[head],j=>{if(mark[j]!==2&&propose[j]===2){mark[j]=2;Q[tail++]=j;}});
 const additions=new Float32Array(N),deletions=new Float32Array(N);
 for(let i=0;i<N;i++){if(!propose[i]||mark[i]!==propose[i])continue;let support=0,n=0;neighbors(i,j=>{support+=+(mark[j]===mark[i]);n++;});let mix=support/n;if(propose[i]===1)additions[i]=mix;else deletions[i]=mix;}
 // Bilinear edge reconstruction rather than a nearest-cell rectangle.
 const sample=(a,x,y)=>{let u=clamp((x+.5)*W/w-.5,0,W-1),v=clamp((y+.5)*H/h-.5,0,H-1),X=Math.floor(u),Y=Math.floor(v),xx=Math.ceil(u),yy=Math.ceil(v),dx=u-X,dy=v-Y;return (a[Y*W+X]*(1-dx)+a[Y*W+xx]*dx)*(1-dy)+(a[yy*W+X]*(1-dx)+a[yy*W+xx]*dx)*dy;};
 let recovered=0,cleaned=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let p=(y*w+x)*4+3,i=YM[y]+XM[x],add=sample(additions,x,y),del=sample(deletions,x,y);if(add>.05){let v=Math.round(src[p]*add);if(v>out[p]){out[p]=v;recovered++;}}if(del>.05){let v=Math.round(out[p]*(1-del));if(v<out[p]){out[p]=v;cleaned++;}}}
 // Remove minute disconnected fragments only; never remove a connected person.
 const visited=new Uint8Array(w*h),queue=new Int32Array(w*h);let islands=0;for(let i=0;i<w*h;i++)if(out[i*4+3]>0&&!visited[i]){let h0=0,t0=1,solid=0;queue[0]=i;visited[i]=1;while(h0<t0){let j=queue[h0++],x=j%w;solid+=+(out[j*4+3]>220);for(let k of [x?j-1:-1,x<w-1?j+1:-1,j-w,j+w])if(k>=0&&k<w*h&&!visited[k]&&out[k*4+3]>0){visited[k]=1;queue[t0++]=k;}}if(t0<Math.max(8,w*h*.0016)){for(let j=0;j<t0;j++)out[queue[j]*4+3]=0;islands+=t0;}}
  return {removed,changed,backgroundSamples:bs,foregroundSamples:fs,islandCells,topologyCells,recovered,cleaned,islands};
}

function regionRefine(src,w,h,out,contours,trial=0,minUnary=.60){
 const sc=Math.min(1,420/Math.max(w,h)),W=Math.max(2,Math.round(w*sc)),H=Math.max(2,Math.round(h*sc)),N=W*H,S=10,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 if(contours.length!==2)return {reason:'requires two automatic anchors',changed:0};
 const R=new Float32Array(N*3),A=new Float32Array(N),L=new Float32Array(N),lab=new Int32Array(N),dist=new Float32Array(N),centers=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,n=0;for(let yy=Math.floor(y*h/H);yy<Math.floor((y+1)*h/H);yy++)for(let xx=Math.floor(x*w/W);xx<Math.floor((x+1)*w/W);xx++){let p=(yy*w+xx)*4;for(let c=0;c<3;c++)R[3*i+c]+=src[p+c];A[i]+=out[p+3];n++;}for(let c=0;c<3;c++)R[3*i+c]/=n;A[i]/=n;L[i]=(R[3*i]+R[3*i+1]+R[3*i+2])/3;}
 const stride=W+1,I=new Float64Array((W+1)*(H+1)),J=new Float64Array(I.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,p=(y+1)*stride+x+1;I[p]=L[i]+I[p-1]+I[p-stride]-I[p-stride-1];J[p]=L[i]*L[i]+J[p-1]+J[p-stride]-J[p-stride-1];}function box(a,x,y,r){let l=Math.max(0,x-r),t=Math.max(0,y-r),b=Math.min(H,y+r+1),rr=Math.min(W,x+r+1);return (a[b*stride+rr]-a[t*stride+rr]-a[b*stride+l]+a[t*stride+l])/((b-t)*(rr-l));}
 const body=contours.map(c=>({head:(c[0][0]+c[1][0])/2,headW:Math.abs(c[2][0]-c[11][0])/2,shoulder:c[4][1],cx:(c[4][0]+c[9][0])/2,bw:Math.abs(c[4][0]-c[9][0])/2}));
 const protectedAt=(x,y)=>body.some(b=>y/H<b.shoulder?Math.abs(x/W-b.head)<b.headW*.62:Math.abs(x/W-b.cx)<b.bw*.62);
 for(let y=Math.min(H-1,S>>1);y<H;y+=S)for(let x=Math.min(W-1,S>>1);x<W;x+=S){let i=y*W+x;centers.push([x,y,R[3*i],R[3*i+1],R[3*i+2]]);}
 // SLIC-style local clustering. Assignment and centroid updates are deterministic.
 for(let pass=0;pass<4;pass++){dist.fill(Infinity);lab.fill(-1);for(let k=0;k<centers.length;k++){let [cx,cy,r,g,b]=centers[k];for(let y=Math.max(0,Math.floor(cy-2*S));y<=Math.min(H-1,Math.ceil(cy+2*S));y++)for(let x=Math.max(0,Math.floor(cx-2*S));x<=Math.min(W-1,Math.ceil(cx+2*S));x++){let i=y*W+x,p=i*3,d=(R[p]-r)**2+(R[p+1]-g)**2+(R[p+2]-b)**2+40*((x-cx)**2+(y-cy)**2);if(d<dist[i]){dist[i]=d;lab[i]=k;}}}let sums=centers.map(()=>[0,0,0,0,0,0]);for(let i=0;i<N;i++){let k=lab[i];if(k<0)return {reason:'unassigned cell',changed:0};let a=sums[k];a[0]+=i%W;a[1]+=(i/W)|0;for(let c=0;c<3;c++)a[c+2]+=R[3*i+c];a[5]++;}for(let k=0;k<centers.length;k++)if(sums[k][5])centers[k]=sums[k].slice(0,5).map(v=>v/sums[k][5]);}
 // Split disconnected pieces into distinct regions before constructing the adjacency graph.
 const ids=new Int32Array(N).fill(-1),Q=new Int32Array(N),regions=[];function nb(i,fn){let x=i%W,y=(i/W)|0;if(x)fn(i-1);if(x<W-1)fn(i+1);if(y)fn(i-W);if(y<H-1)fn(i+W);}
 for(let i=0;i<N;i++)if(ids[i]<0){let k=regions.length,h0=0,t=1;Q[0]=i;ids[i]=k;let z={n:0,r:0,g:0,b:0,l:0,l2:0,texture:0,context:0,contextVar:0,a:0,bg:0,fg:0,guard:0,x:0,y:0,adj:new Map()};while(h0<t){let j=Q[h0++],x=j%W,y=(j/W)|0,p=j*3;z.n++;z.r+=R[p];z.g+=R[p+1];z.b+=R[p+2];z.l+=L[j];z.l2+=L[j]*L[j];z.a+=A[j];z.bg+=+(A[j]<8);z.fg+=+(A[j]>245&&protectedAt(x,y));z.guard+=+protectedAt(x,y);z.x+=x;z.y+=y;let g=0,c=0;nb(j,v=>{g+=Math.abs(L[j]-L[v]);c++;if(ids[v]<0&&lab[v]===lab[j]){ids[v]=k;Q[t++]=v;}});z.texture+=g/Math.max(1,c);let m=box(I,x,y,7);z.context+=m;z.contextVar+=Math.sqrt(Math.max(0,box(J,x,y,7)-m*m));}for(const a of ['r','g','b','l','l2','texture','context','contextVar','a','bg','fg','guard','x','y'])z[a]/=z.n;z.feat=[z.r*.25,z.g*.25,z.b*.25,(z.r-z.g)*1.5,(z.b-z.g)*1.5,Math.sqrt(Math.max(0,z.l2-z.l*z.l))*1.6,z.texture*2,z.context*.9,z.contextVar*2];regions.push(z);}
 for(let i=0;i<N;i++){let a=ids[i];nb(i,j=>{let b=ids[j];if(j<i||a===b)return;let e=regions[a].adj.get(b)||[0,0];e[0]++;e[1]+=Math.abs(L[i]-L[j]);regions[a].adj.set(b,e);regions[b].adj.set(a,e);});}
 const bg=[],fg=[];for(let k=0;k<regions.length;k++){let z=regions[k];if(z.n>=12&&z.bg>.96&&z.y<H*.82)bg.push(k);if(z.n>=12&&z.fg>.93)fg.push(k);}
 if(bg.length<12||fg.length<12)return {reason:'insufficient region seeds',changed:0};
 const d=(a,b)=>{let s=0;for(let c=0;c<a.length;c++)s+=(a[c]-b[c])**2;return Math.sqrt(s);};function nearest(z,seed,skip=-1){let a=Infinity,b=Infinity,c=Infinity;for(let k of seed){if(k===skip)continue;let v=0,f=z.feat,g=regions[k].feat;for(let j=0;j<f.length;j++){v+=(f[j]-g[j])**2;if(v>=c)break;}if(v<a){c=b;b=a;a=v;}else if(v<b){c=b;b=v;}else if(v<c)c=v;}return (Math.sqrt(a)+Math.sqrt(b)+Math.sqrt(c))/3;}
 const bset=new Set(bg),fset=new Set(fg),prob=new Float32Array(regions.length),unary=new Float32Array(regions.length),base=new Float32Array(regions.length);let correct=0,tested=0;
 for(let k=0;k<regions.length;k++){let z=regions[k];if(!bset.has(k)&&!fset.has(k)&&(z.guard>.08||z.y>=H*.78||z.bg>.85)){unary[k]=prob[k]=z.bg>.85?1:0;continue;}let b=nearest(z,bg,k),f=nearest(z,fg,k),p=clamp(.5+(f-b)/Math.max(12,(f+b)*.8),0,1);if(bset.has(k)||fset.has(k)){tested++;correct+=+(bset.has(k)?p>.5:p<.5);}unary[k]=p;base[k]=b;prob[k]=bset.has(k)?1:fset.has(k)?0:p;}
 if(correct/tested<.70)return {reason:'poor seed separation',seedAccuracy:correct/tested,changed:0};
 // Graph diffusion, using contrast-weighted boundaries and fixed seeds.
 const edges=regions.map(z=>Array.from(z.adj,([j,[len,contrast]])=>[j,len*Math.exp(-contrast/Math.max(1,len)/18-d(z.feat,regions[j].feat)/45)]));let P=prob.slice(),T=P.slice();for(let t=0;t<10;t++){for(let k=0;k<regions.length;k++){if(bset.has(k)||fset.has(k)||regions[k].guard>.08||regions[k].bg>.85||regions[k].y>=H*.78){T[k]=prob[k];continue;}let z=regions[k],sum=0,ws=0;for(let [j,v] of edges[k]){sum+=v*P[j];ws+=v;}T[k]=ws?.55*unary[k]+.45*sum/ws:unary[k];}[P,T]=[T,P];}
 // Compare three conservative proposals. Score only extra evidence; reject protected regions and disconnected islands.
 const proposals=[];for(const threshold of [.64,.72,.80]){let keep=new Uint8Array(regions.length),q=[];for(let k=0;k<regions.length;k++){if(regions[k].bg>.85){keep[k]=2;q.push(k);}}for(let k=0;k<regions.length;k++){let z=regions[k];if(!keep[k]&&z.guard<.08&&z.y<H*.78&&P[k]>=threshold&&unary[k]>minUnary&&base[k]<28)keep[k]=1;}for(let j=0;j<q.length;j++)for(let k of regions[q[j]].adj.keys())if(keep[k]===1){keep[k]=2;q.push(k);}let gain=0,risk=0,cells=0;for(let k=0;k<regions.length;k++){let z=regions[k];if(keep[k]===2&&z.bg<=.85){cells+=z.n;gain+=z.n*z.a/255*(P[k]-.5);risk+=z.n*z.a/255*(1-P[k]);}}proposals.push({threshold,keep,gain,risk,cells,score:gain-.95*risk});}
 const best=trial?proposals[trial-1]:proposals.filter(x=>x.cells<N*.035&&x.score>0).sort((a,b)=>b.score-a.score)[0];if(!best||best.cells>N*.035)return {reason:'no safe region proposal',seedAccuracy:correct/tested,changed:0,proposals:proposals.map(({keep,...p})=>p)};
 // Project native alpha conservatively across the uncertain region boundary; do not touch RGB.
 let changes=[],removed=0;const XM=Int32Array.from({length:w},(_,x)=>Math.min(W-1,Math.floor((x+.5)*W/w))),YM=Int32Array.from({length:h},(_,y)=>Math.min(H-1,Math.floor((y+.5)*H/h))*W);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=YM[y]+XM[x],k=ids[i],z=regions[k],p=(y*w+x)*4;if(best.keep[k]!==2||z.bg>.85||!out[p+3]||protectedAt(i%W,(i/W)|0))continue;if(src[p]>src[p+1]+5&&src[p]>src[p+2]+12)continue;let solid=true;nb(i,j=>{if(best.keep[ids[j]]!==2)solid=false;});let a=solid?0:out[p+3];if(!solid){let bs=[],fs=[];const X=i%W,Y=(i/W)|0;for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){let xx=X+dx,yy=Y+dy;if(xx<0||xx>=W||yy<0||yy>=H)continue;let j=yy*W+xx,dd=dx*dx+dy*dy;if(A[j]<8&&best.keep[ids[j]]===2)bs.push([j,dd]);else if(A[j]>245&&best.keep[ids[j]]!==2)fs.push([j,dd]);}bs.sort((a,b)=>a[1]-b[1]);fs.sort((a,b)=>a[1]-b[1]);let error=Infinity,alpha=1;for(let [bi,bd] of bs.slice(0,4))for(let [fi,fd] of fs.slice(0,4)){let den=0,dot=0;for(let c=0;c<3;c++){let d=R[fi*3+c]-R[bi*3+c];den+=d*d;dot+=(src[p+c]-R[bi*3+c])*d;}if(den<900)continue;let u=clamp(dot/den,0,1),e=0;for(let c=0;c<3;c++)e+=(src[p+c]-R[bi*3+c]-u*(R[fi*3+c]-R[bi*3+c]))**2;e+=(bd+fd)*8;if(e<error){error=e;alpha=u;}}if(error<450&&alpha<.65)a=Math.min(out[p+3],Math.round(255*alpha));}if(a!==out[p+3]){changes.push([p+3,a]);removed+=+(a===0);}}
 if(changes.length>w*h*.035)return {reason:'native change budget',changed:0};for(let [p,a] of changes)out[p]=a;return {regions:regions.length,backgroundSeeds:bg.length,foregroundSeeds:fg.length,seedAccuracy:correct/tested,threshold:best.threshold,changed:changes.length,removed,proposals:proposals.map(({keep,...p})=>p)};
}

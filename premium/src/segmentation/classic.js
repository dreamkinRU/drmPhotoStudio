function algorithmicClosedForm(src,w,h,out,radius){
 const linear=new Float32Array(256);for(let i=0;i<256;i++){let a=i/255;linear[i]=a<=.04045?a/12.92:((a+.055)/1.055)**2.4;}
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const n=w*h, base=new Float32Array(n), dist=new Uint8Array(n).fill(255), id=new Int32Array(n).fill(-1),q=new Int32Array(n);let head=0,tail=0;
  for(let i=0;i<n;i++)base[i]=out[i*4+3]/255;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*w+x,a=base[i];if((a>0&&a<1)||(x&&((a>=.5)!==(base[i-1]>=.5)))||(y&&((a>=.5)!==(base[i-w]>=.5)))){dist[i]=0;q[tail++]=i;}}
  while(head<tail){let i=q[head++],x=i%w,y=(i/w)|0,d=dist[i]+1;if(d>radius)continue;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&dist[j]>d){dist[j]=d;q[tail++]=j;}}
  if(!tail||tail>220000)return {applied:false,reason:tail?'unknown band exceeds memory budget':'empty band',unknown:tail};
  for(let k=0;k<tail;k++)id[q[k]]=k;
  let A=new Float32Array(tail*25),rhs=new Float64Array(tail),vals=new Float64Array(27),ix=new Int32Array(9),mu=new Float64Array(3),xv=new Float64Array(tail),diag=new Float64Array(tail);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let count=0,z=0;mu.fill(0);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let i=(y+dy)*w+x+dx;ix[z++]=i;if(id[i]>=0)count++;}if(!count)continue;
   for(let j=0;j<9;j++)for(let c=0;c<3;c++){let a=linear[src[ix[j]*4+c]];vals[j*3+c]=a;mu[c]+=a/9;}
   let a00=1e-7,a01=0,a02=0,a11=1e-7,a12=0,a22=1e-7;
   for(let j=0;j<9;j++){let p=j*3,r=vals[p]-mu[0],g=vals[p+1]-mu[1],b=vals[p+2]-mu[2];vals[p]=r;vals[p+1]=g;vals[p+2]=b;a00+=r*r;a01+=r*g;a02+=r*b;a11+=g*g;a12+=g*b;a22+=b*b;}
   const det=a00*a11*a22+2*a01*a02*a12-a00*a12*a12-a11*a02*a02-a22*a01*a01;
   if(!(det>0))continue;
   const m00=(a11*a22-a12*a12)*9/det,m01=(a02*a12-a01*a22)*9/det,m02=(a01*a12-a02*a11)*9/det,m11=(a00*a22-a02*a02)*9/det,m12=(a01*a02-a00*a12)*9/det,m22=(a00*a11-a01*a01)*9/det;
   for(let j=0;j<9;j++){let row=id[ix[j]];if(row<0)continue;let p=j*3,r=vals[p],g=vals[p+1],b=vals[p+2],c0=m00*r+m01*g+m02*b,c1=m01*r+m11*g+m12*b,c2=m02*r+m12*g+m22*b;
    for(let k=0;k<9;k++){let value=(j===k?1:0)-(1+c0*vals[k*3]+c1*vals[k*3+1]+c2*vals[k*3+2])/9;if(id[ix[k]]>=0){let off=(((k/3)|0)-((j/3)|0)+2)*5+(k%3-j%3+2);A[row*25+off]+=value;}else rhs[row]-=value*base[ix[k]];}}
  }
  // Small screen term anchors ambiguous isolated components; this is a regularized CF variant.
  const lambda=.015;for(let i=0;i<tail;i++){A[i*25+12]+=lambda;diag[i]=Math.max(lambda,A[i*25+12]);xv[i]=base[q[i]];rhs[i]+=lambda*xv[i];}
  const r=new Float64Array(tail),z=new Float64Array(tail),p=new Float64Array(tail),ap=new Float64Array(tail);
  // D17: cache unknown-only adjacency once, preserving the original summation order.
  const adjacency=tail<=100000?new Int32Array(tail*25).fill(-1):null;
  if(adjacency)for(let k=0;k<tail;k++){let i=q[k],x=i%w,y=(i/w)|0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;adjacency[k*25+(dy+2)*5+dx+2]=id[i+dy*w+dx];}}
  function mul(v,dst){if(adjacency){for(let k=0;k<tail;k++){let s=0,p=k*25;for(let z=0;z<25;z++){let j=adjacency[p+z];if(j>=0)s+=A[p+z]*v[j];}dst[k]=s;}return;}for(let k=0;k<tail;k++){let i=q[k],x=i%w,y=(i/w)|0,s=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;let j=id[i+dy*w+dx];if(j>=0)s+=A[k*25+(dy+2)*5+dx+2]*v[j];}dst[k]=s;}}
  mul(xv,ap);let rho=0,norm=0;for(let i=0;i<tail;i++){r[i]=rhs[i]-ap[i];z[i]=r[i]/diag[i];p[i]=z[i];rho+=r[i]*z[i];norm+=rhs[i]*rhs[i];}const tolerance=Math.max(1e-12,norm*1e-8);let iter=0,err=Infinity;
  for(;iter<120;iter++){err=0;for(let i=0;i<tail;i++)err+=r[i]*r[i];if(err<tolerance)break;mul(p,ap);let den=0;for(let i=0;i<tail;i++)den+=p[i]*ap[i];if(!(den>0))break;let a=rho/den,newrho=0;for(let i=0;i<tail;i++){xv[i]+=a*p[i];r[i]-=a*ap[i];z[i]=r[i]/diag[i];newrho+=r[i]*z[i];}let beta=newrho/rho;for(let i=0;i<tail;i++)p[i]=z[i]+beta*p[i];rho=newrho;}
  if(!Number.isFinite(err)||err>Math.max(tolerance,norm*.0001))return {applied:false,reason:'PCG residual above threshold',unknown:tail,iterations:iter,residual:Math.sqrt(err/Math.max(norm,1e-12))};
  for(let k=0;k<tail;k++){let i=q[k],a=clamp(xv[k],0,src[i*4+3]/255);out[i*4+3]=Math.round(a*255);}
  return {applied:true,unknown:tail,iterations:iter,residual:Math.sqrt(err/Math.max(norm,1e-12))};
 }
function algorithmicForegroundRecovery(src,w,h,out,minAlpha=1){
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const factor=Math.min(1,Math.sqrt(2000000/(w*h))),w0=Math.max(2,Math.round(w*factor)),h0=Math.max(2,Math.round(h*factor)),levels=Math.ceil(Math.log2(Math.max(w0,h0)));let fp=new Float32Array(3),bp=new Float32Array(3),fc=0,bc=0;
  for(let i=0;i<w*h;i++){let a=out[4*i+3];if(a>229){fc++;for(let c=0;c<3;c++)fp[c]+=src[4*i+c]/255;}if(a<26){bc++;for(let c=0;c<3;c++)bp[c]+=src[4*i+c]/255;}}
  for(let c=0;c<3;c++){fp[c]/=fc+1e-5;bp[c]/=bc+1e-5;}
  let pw=1,ph=1;
  for(let lev=0;lev<=levels;lev++){let W=Math.round(w0**(lev/levels)),H=Math.round(h0**(lev/levels)),n=W*H,A=new Float32Array(n),I=new Float32Array(n*3),F=new Float32Array(n*3),B=new Float32Array(n*3);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,j=Math.floor(y*h/H)*w+Math.floor(x*w/W),k=Math.floor(y*ph/H)*pw+Math.floor(x*pw/W);A[i]=out[j*4+3]/255;for(let c=0;c<3;c++){I[i*3+c]=src[j*4+c]/255;F[i*3+c]=fp[k*3+c];B[i*3+c]=bp[k*3+c];}}
   let iters=W<=32&&H<=32?10:2;
   for(let it=0;it<iters;it++)for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,a=A[i],b=1-a,a00=a*a,a01=a*b,a11=b*b,j=i*3,r0=a*I[j],r1=a*I[j+1],r2=a*I[j+2],s0=b*I[j],s1=b*I[j+1],s2=b*I[j+2];for(const k of [x?i-1:i,x<W-1?i+1:i,y?i-W:i,y<H-1?i+W:i]){let d=1e-5+Math.abs(a-A[k]),p=k*3;a00+=d;a11+=d;r0+=d*F[p];r1+=d*F[p+1];r2+=d*F[p+2];s0+=d*B[p];s1+=d*B[p+1];s2+=d*B[p+2];}let d=a00*a11-a01*a01;F[j]=clamp((a11*r0-a01*s0)/d,0,1);F[j+1]=clamp((a11*r1-a01*s1)/d,0,1);F[j+2]=clamp((a11*r2-a01*s2)/d,0,1);B[j]=clamp((a00*s0-a01*r0)/d,0,1);B[j+1]=clamp((a00*s1-a01*r1)/d,0,1);B[j+2]=clamp((a00*s2-a01*r2)/d,0,1);}
   fp=F;bp=B;pw=W;ph=H;
  }
  let changed=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4,a=out[i+3];if(a<minAlpha||a===255)continue;let j=(Math.floor(y*ph/h)*pw+Math.floor(x*pw/w))*3;for(let c=0;c<3;c++){let v=Math.round(fp[j+c]*255);if(v!==out[i+c])changed++;out[i+c]=v;}}
  return {applied:true,workWidth:pw,workHeight:ph,changedChannels:changed};
 }
function d9(src,w,h,opts={}){
 const requestedLock=opts.rgbLock!==false;opts={...opts,rgbLock:true};
 const t=Date.now(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>12000000||src.length!==w*h*4)throw Error('Unsupported dimensions (2px–12 MP)');
 const s=Math.min(1,420/Math.max(w,h)),W=Math.max(2,Math.round(w*s)),H=Math.max(2,Math.round(h*s)),N=W*H,rgb=new Float32Array(N*3),D=new Float32Array(N),U=new Float32Array(N),L=new Uint8Array(N);
 let P=new Float32Array(N),T=new Float32Array(N);
 const sq=(a,b,c,x,y,z)=>(a-x)**2+(b-y)**2+(c-z)**2;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let k=(y*W+x)*3,n=0;for(let j=Math.floor(y*h/H);j<Math.floor((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.floor((x+1)*w/W);i++){let p=(j*w+i)*4;for(let c=0;c<3;c++)rgb[k+c]+=src[p+c];n++;}for(let c=0;c<3;c++)rgb[k+c]/=n;}
 function colors(samples){let C=[samples[0].slice()];while(C.length<7&&C.length<samples.length){let best=-1,idx=0;for(let i=0;i<samples.length;i++){let d=Math.min(...C.map(b=>sq(...samples[i],...b)));if(d>best){best=d;idx=i;}}if(best<64)break;C.push(samples[idx].slice());}for(let it=0;it<5;it++){let sums=C.map(()=>[0,0,0,0]);for(const a of samples){let j=0,best=Infinity;for(let k=0;k<C.length;k++){let d=sq(...a,...C[k]);if(d<best){best=d;j=k;}}for(let c=0;c<3;c++)sums[j][c]+=a[c];sums[j][3]++;}C=C.map((a,j)=>sums[j][3]?sums[j].slice(0,3).map(v=>v/sums[j][3]):a);}return C;}
 function dist(i,C){let k=i*3,d=Infinity;for(const c of C)d=Math.min(d,sq(rgb[k],rgb[k+1],rgb[k+2],...c));return Math.sqrt(d/3);}
 const b=Math.max(1,Math.round(Math.min(W,H)*.045)),step=Math.max(1,Math.floor(Math.sqrt(N/5000))),bg=[],ranked=[];
 function sample(i){return Array.from(rgb.subarray(i*3,i*3+3));}
 for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step)if((y<b&&(x<W*.30||x>W*.70))||((x<b||x>=W-b)&&y<H*.32))bg.push(sample(y*W+x));
 for(let y=0;y<H*.32;y+=step)bg.push(sample(y*W+W-1));
 const B=colors(bg),center=(x,y)=>Math.exp(-5*(((x+.5)/W-.5)**2+((y+.5)/H-.5)**2));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;D[i]=dist(i,B);if(x>=b&&x<W-b&&y>=b&&y<H-b&&x%step===0&&y%step===0)ranked.push([D[i]*(.45+.55*center(x,y)),i]);}
 ranked.sort((a,b)=>b[0]-a[0]);const peak=ranked[0]?.[0]||0;if(peak<9)throw Error('No reliable foreground: insufficient color separation');
 const fg=ranked.slice(0,Math.max(12,Math.ceil(ranked.length*.45))).filter(a=>a[0]>Math.max(9,peak*.16)).map(a=>sample(a[1]));if(!fg.length)throw Error('No foreground seeds');
 const F=colors(fg),strength=clamp(Number(opts.sensitivity??50),0,100);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;U[i]=clamp((D[i]-dist(i,F))/24+(center(x,y)-.55)*.60+(strength-50)/65,-5,5);if(D[i]<6)U[i]=Math.min(U[i],-2.5);if((x===0||x===W-1)&&y<H*.32||y===0&&(x<W*.30||x>W*.70))U[i]-=1.6;P[i]=1/(1+Math.exp(-U[i]));}
 function neighbors(i,fn){let x=i%W,y=(i/W)|0;if(x)fn(i-1);if(x<W-1)fn(i+1);if(y)fn(i-W);if(y<H-1)fn(i+W);}
 function weight(i,j){let a=i*3,b=j*3;return Math.exp(-sq(rgb[a],rgb[a+1],rgb[a+2],rgb[b],rgb[b+1],rgb[b+2])/2500);}
 for(let k=0;k<8;k++){for(let i=0;i<N;i++){let sum=0,ws=0;neighbors(i,j=>{let v=weight(i,j);sum+=v*(P[j]-.5);ws+=v;});T[i]=1/(1+Math.exp(-(U[i]+(ws?3.2*sum/ws:0))));}[P,T]=[T,P];}
 const seen=new Uint8Array(N),queue=new Int32Array(N),components=[];let total=0;
 for(let i=0;i<N;i++)if(P[i]>.52&&!seen[i]){let head=0,tail=1,score=0;queue[0]=i;seen[i]=1;while(head<tail){let p=queue[head++];score+=P[p]*(.65+.35*center(p%W,(p/W)|0));neighbors(p,j=>{if(!seen[j]&&P[j]>.52){seen[j]=1;queue[tail++]=j;}});}components.push({score,ids:queue.slice(0,tail)});}
 components.sort((a,b)=>b.score-a.score);if(!components.length)throw Error('No foreground component');
 for(const c of components)if(c.score>=components[0].score*.12&&c.ids.length>=Math.max(3,N*.0005))for(const i of c.ids){L[i]=1;total++;}
 // Fill bounded internal holes, not open background connected to the image frame.
 const closed=new Uint8Array(N),dilated=new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,hit=0;for(let dy=-2;dy<=2&&!hit;dy++)for(let dx=-2;dx<=2;dx++){let X=x+dx,Y=y+dy;if(X>=0&&X<W&&Y>=0&&Y<H&&L[Y*W+X]){hit=1;break;}}dilated[i]=hit;}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,hit=1;for(let dy=-2;dy<=2&&hit;dy++)for(let dx=-2;dx<=2;dx++){let X=x+dx,Y=y+dy;if(X>=0&&X<W&&Y>=0&&Y<H&&!dilated[Y*W+X]){hit=0;break;}}closed[i]=hit;}
 seen.fill(0);for(let i=0;i<N;i++)if(!closed[i]&&!seen[i]){let head=0,tail=1,borderTouch=false;queue[0]=i;seen[i]=1;while(head<tail){let j=queue[head++],x=j%W,y=(j/W)|0;if(!x||!y||x===W-1||y===H-1)borderTouch=true;neighbors(j,k=>{if(!closed[k]&&!seen[k]){seen[k]=1;queue[tail++]=k;}});}if(!borderTouch&&tail<=Math.min(.045*N,.12*total))for(let j=0;j<tail;j++){const k=queue[j];if(!L[k]){L[k]=1;total++;}}}
 for(let i=0;i<N;i++)if(closed[i]&&!L[i]){L[i]=1;total++;}
 if(total/N<.008||total/N>.96)throw Error('Ambiguous foreground coverage; adjust sensitivity');
 // D9.3: optional geometric portrait prior, data-dependent color graph cut. No trained classifier.
 let hairAnchors=[];
 function portraitRefine(){
  const warm=new Uint8Array(N),tmp=new Uint8Array(N),closedWarm=new Uint8Array(N),visited=new Uint8Array(N),anchors=[];
  for(let y=0;y<Math.floor(H*.43);y++)for(let x=0;x<W;x++){let k=(y*W+x)*3,r=rgb[k],g=rgb[k+1],b=rgb[k+2];warm[y*W+x]=+(r>55&&r>g+7&&g>b-3&&r-b>12&&r-b<125&&r<250);}
  function morph(a,b,dilate,r){for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=dilate?0:1;for(let dy=-r;dy<=r&&v!==+dilate;dy++)for(let dx=-r;dx<=r;dx++){let X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;if(a[Y*W+X]===+dilate){v=+dilate;break;}}b[y*W+x]=v;}}
  morph(warm,tmp,true,2);morph(tmp,closedWarm,false,2);morph(closedWarm,tmp,false,1);morph(tmp,closedWarm,true,1);
  for(let i=0;i<N;i++)if(closedWarm[i]&&!visited[i]){let head=0,tail=1,x0=W,y0=H,x1=0,y1=0,sx=0;queue[0]=i;visited[i]=1;while(head<tail){let j=queue[head++],x=j%W,y=(j/W)|0;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);sx+=x;neighbors(j,k=>{if(closedWarm[k]&&!visited[k]){visited[k]=1;queue[tail++]=k;}});}let ww=x1-x0+1,hh=y1-y0+1;if(tail>N*.008&&y0<H*.3&&x0>2&&x1<W-3&&ww>W*.07&&hh>H*.06&&ww/hh>.35&&ww/hh<2&&ww<W*.5&&hh<H*.43)anchors.push({x:sx/tail,y:y0,w:ww,h:hh,area:tail});}
  if(!anchors.length||anchors.length>3)return 0;
  const prior=new Float32Array(N),hard=new Int8Array(N),mask=new Uint8Array(N),texture=new Float32Array(N),sat=new Float32Array(N);
  for(let i=0;i<N;i++){let k=i*3,r=rgb[k],g=rgb[k+1],b=rgb[k+2];sat[i]=Math.max(r,g,b)-Math.min(r,g,b);let sum=0,count=0;neighbors(i,j=>{let q=j*3;sum+=Math.sqrt(sq(r,g,b,rgb[q],rgb[q+1],rgb[q+2])/3);count++;});texture[i]=sum/Math.max(1,count);}
  const tex=new Float32Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let sum=0,count=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let X=x+dx,Y=y+dy;if(X>=0&&X<W&&Y>=0&&Y<H){sum+=texture[Y*W+X];count++;}}tex[y*W+x]=sum/count;}
  let bottom=[];if(anchors.length>1){let l=sample((H-2)*W+1),r=sample((H-2)*W+W-2);if(sq(...l,...r)<2700&&Math.max(...l)-Math.min(...l)>35&&Math.max(...r)-Math.min(...r)>35){let samples=[];for(let y=Math.floor(H*.94);y<H;y++)for(let x=0;x<W;x++)if(x<W*.04||x>W*.96)samples.push(sample(y*W+x));bottom=colors(samples.map(a=>a.slice(0,3)));}}

  let bodyEvidence=0;for(let y=Math.floor(H*.78);y<H;y++)for(let x=0;x<W;x++)bodyEvidence+=L[y*W+x];
  const extendsBottom=bodyEvidence>W*H*.016;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,q=0,core=false;for(const a of anchors){let t=clamp((y-(a.y+a.h*.72))/a.h,0,1),width=a.w*(.76+1.12*t);if(y<a.y+a.h*.15)width*=Math.sqrt(Math.max(.10,1-((y-(a.y+a.h*.15))/(a.h*.65))**2));let v=y<a.y-a.h*.52?0:clamp((1.17-Math.abs(x-a.x)/Math.max(1,width))*2,0,1);if(!extendsBottom&&y>a.y+a.h*2.7)v*=clamp((a.y+a.h*3.4-y)/(a.h*.7),0,1);q=Math.max(q,v);let head=((x-a.x)/Math.max(a.w*.36,1))**2+((y-(a.y+a.h*.55))/Math.max(a.h*.45,1))**2<1;let torso=extendsBottom&&y>a.y+a.h*.95&&Math.abs(x-a.x)<a.w*.25&&y>H*.28;core||=head||torso;}prior[i]=q;hard[i]=core?1:q<.015?-1:0;mask[i]=+(core||(L[i]&&q>.25));if(bottom.length&&y>H*.68&&!core&&dist(i,bottom)<13&&sat[i]>35){hard[i]=-1;mask[i]=0;}}
  // Fit image-specific color clusters to current foreground and background, then optimize a Potts energy by max-flow/min-cut.
  const beta=(()=>{let sum=0,count=0;for(let i=0;i<N;i++)neighbors(i,j=>{if(j>i){let a=i*3,b=j*3;sum+=sq(rgb[a],rgb[a+1],rgb[a+2],rgb[b],rgb[b+1],rgb[b+2]);count++;}});return count/(2*Math.max(sum,1));})();
  function fit(kind,minY=0){const samples=[];for(let y=minY;y<H;y+=2)for(let x=0;x<W;x+=2){let i=y*W+x;if(mask[i]===kind&&(kind?prior[i]>.25:prior[i]<.85))samples.push([...sample(i),tex[i]]);}if(!samples.length)return null;const centers=colors(samples.map(a=>a.slice(0,3))),stats=centers.map(c=>({c,n:0,v:[0,0,0,0],tex:0,tex2:0}));for(const a of samples){let j=0,best=Infinity;for(let k=0;k<centers.length;k++){let d=sq(...a.slice(0,3),...centers[k]);if(d<best){best=d;j=k;}}let z=stats[j];z.n++;z.tex+=a[3];z.tex2+=a[3]*a[3];for(let c=0;c<3;c++)z.v[c]+=(a[c]-z.c[c])**2;}for(const z of stats){z.tex/=Math.max(1,z.n);z.v=z.v.map(v=>Math.max(64,v/Math.max(1,z.n)));z.v[3]=Math.max(5,z.tex2/Math.max(1,z.n)-z.tex*z.tex);z.log=.5*Math.log(z.v[0]*z.v[1]*z.v[2])-Math.log(Math.max(.005,z.n/samples.length));}return stats;}
  // Directed residual graph with integral capacities; add symmetric grid edges once.
  function cost(i,model){let k=i*3,best=Infinity;for(const z of model){let c=z.log;for(let a=0;a<3;a++)c+=(rgb[k+a]-z.c[a])**2/(2*z.v[a]);c+=(anchors.length>1?.9:0)*(.5*Math.log(z.v[3])+(tex[i]-z.tex)**2/(2*z.v[3]));best=Math.min(best,c);}return best;}
  function cut(A,B){const V=N+2,S=N,T=N+1,head=new Int32Array(V).fill(-1),to=new Int32Array(N*12+16),next=new Int32Array(to.length),cap=new Int32Array(to.length);let e=0;
   function edge(a,b,c,rev=0){to[e]=b;cap[e]=c;next[e]=head[a];head[a]=e++;to[e]=a;cap[e]=rev;next[e]=head[b];head[b]=e++;}
   for(let i=0;i<N;i++){let p=prior[i],df=cost(i,A),db=cost(i,B),bias=clamp((p-.5)*2,-1,1)*6;let low=Math.min(df,db),fg=Math.round(Math.min(300,(df-low)*12)+Math.max(0,-bias)),bg=Math.round(Math.min(300,(db-low)*12)+Math.max(0,bias));if(hard[i]===1){fg=0;bg=20000;}if(hard[i]===-1){fg=20000;bg=0;}edge(S,i,bg);edge(i,T,fg);let x=i%W,y=(i/W)|0;function pair(j){let a=i*3,b=j*3,v=Math.round(4+65*Math.exp(-beta*sq(rgb[a],rgb[a+1],rgb[a+2],rgb[b],rgb[b+1],rgb[b+2])));edge(i,j,v,v);}if(x<W-1)pair(i+1);if(y<H-1)pair(i+W);}
   const level=new Int32Array(V),cur=new Int32Array(V),q=new Int32Array(V);function bfs(){level.fill(-1);level[S]=0;let a=0,b=1;q[0]=S;while(a<b){let v=q[a++];for(let z=head[v];z!==-1;z=next[z]){let u=to[z];if(cap[z]>0&&level[u]<0){level[u]=level[v]+1;q[b++]=u;}}}return level[T]>=0;}
   function dfs(v,f){if(v===T)return f;for(let z=cur[v];z!==-1;z=next[z]){cur[v]=z;let u=to[z];if(cap[z]>0&&level[u]===level[v]+1){let got=dfs(u,Math.min(f,cap[z]));if(got){cap[z]-=got;cap[z^1]+=got;return got;}}}cur[v]=-1;return 0;}
   let rounds=0;while(bfs()){if(++rounds>900)return false;cur.set(head);while(dfs(S,1<<28));}for(let i=0;i<N;i++)mask[i]=+(level[i]>=0);return true;
  }
  for(let k=0;k<3;k++){const a=fit(1),b=fit(0);if(!a||!b||!cut(a,b))return 0;}
  // Only accept components connected to confident anchor interiors; do not retain isolated background islands.
  visited.fill(0);let count=0;const kept=new Uint8Array(N);for(let i=0;i<N;i++)if(mask[i]&&!visited[i]){let a=0,b=1,anchored=false;queue[0]=i;visited[i]=1;while(a<b){let j=queue[a++];if(hard[j]===1)anchored=true;neighbors(j,k=>{if(mask[k]&&!visited[k]){visited[k]=1;queue[b++]=k;}});}if(anchored)for(let j=0;j<b;j++){kept[queue[j]]=1;count++;}}
  if(count<N*.015||count>N*.94)return 0;// Preserve bounded object interiors; do not fill holes connected to exterior.
  const a=new Uint8Array(N),b=new Uint8Array(N);morph(kept,a,true,2);morph(a,b,false,2);for(let i=0;i<N;i++)if(b[i]&&!kept[i]&&prior[i]>.25&&hard[i]!==-1)kept[i]=1;
  visited.fill(0);for(let i=0;i<N;i++)if(!kept[i]&&!visited[i]){let h=0,t=1,touch=false,inside=true;queue[0]=i;visited[i]=1;while(h<t){let j=queue[h++],x=j%W,y=(j/W)|0;if(!x||!y||x===W-1||y===H-1)touch=true;if(prior[j]<.2||hard[j]===-1)inside=false;neighbors(j,k=>{if(!kept[k]&&!visited[k]){visited[k]=1;queue[t++]=k;}});}if(!touch&&inside&&t<N*.012)for(let k=0;k<t;k++)kept[queue[k]]=1;}
  // Lower frame recovery only when both corners establish a coherent chromatic background.
  if(anchors.length>1&&bottom.length){
   const initial=kept.slice(),carpet=new Uint8Array(N),groupMid=anchors.reduce((sum,k)=>sum+k.x,0)/anchors.length;for(let y=Math.floor(H*.65);y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;carpet[i]=+(dist(i,bottom)<26&&sat[i]>30);}
   for(let y=Math.floor(H*.70);y<H;y++){let start=y*W,le=0,re=0;for(let x=0;x<Math.max(3,Math.floor(W*.06));x++){le+=carpet[start+x];re+=carpet[start+W-1-x];}if(le<2&&re<2)continue;
    for(let x=0;x<W;){if(carpet[start+x]){x++;continue;}let a=x,hit=0;while(x<W&&!carpet[start+x]){hit+=kept[start+x];x++;}let z=x-a;if(z>3&&hit>=Math.max(3,z*.16))for(let j=a;j<x;j++){let i=start+j;const side=j<groupMid?0:1;let bounded=(side===0&&le>=2&&a>0)||(side===1&&re>=2&&x<W);if(bounded&&prior[i]>.15&&hard[i]!==-1)kept[i]=1;}}
   }
   // Fit the recovered lower body separately and extend it along actual image edges, not a row cutoff.
   const startY=Math.floor(H*.60),save=kept.slice(),added=new Int32Array(W);for(let i=0;i<N;i++)if(save[i]&&!initial[i])added[i%W]++;const corridor=new Uint8Array(W);for(let x=0;x<W;x++)for(let dx=-3;dx<=3;dx++)if(x+dx>=0&&x+dx<W&&added[x+dx]>=Math.max(3,H*.025))corridor[x]=1;mask.set(kept);
   for(let i=0;i<N;i++){const y=(i/W)|0;if(y<startY){hard[i]=kept[i]?1:-1;continue;}if(carpet[i]&&sat[i]>45){hard[i]=-1;mask[i]=0;continue;}if(prior[i]<.12||(!corridor[i%W]&&!save[i])){hard[i]=-1;mask[i]=0;continue;}if(kept[i]){let solid=true;neighbors(i,j=>{if(!kept[j])solid=false;});if(solid)hard[i]=1;}}
   const a=fit(1,startY),b=fit(0,startY);if(a&&b&&cut(a,b)){for(let i=startY*W;i<N;i++){if(hard[i]===-1&&carpet[i])kept[i]=0;else if(mask[i]&&prior[i]>.12&&corridor[i%W])kept[i]=1;}}
  }
  L.set(kept);total=kept.reduce((a,b)=>a+b,0);hairAnchors=anchors;return anchors.length;
 }
 let anchorsUsed=0;if(opts.portraitRefine!==false){try{anchorsUsed=portraitRefine();}catch(e){if(!(e instanceof RangeError))throw e;}}

 function nearest(kind){let dest=new Int32Array(N).fill(-1),head=0,tail=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){let i=y*W+x;if(L[i]!==kind)continue;let solid=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(L[(y+dy)*W+x+dx]!==kind)solid=false;if(solid){dest[i]=i;queue[tail++]=i;}}while(head<tail){let p=queue[head++];neighbors(p,j=>{if(dest[j]<0){dest[j]=dest[p];queue[tail++]=j;}});}return dest;}
 const nf=nearest(1),nb=nearest(0),out=new Uint8ClampedArray(src),linear=new Float32Array(256);let opaque=0,soft=0,transparent=0;
 for(let i=0;i<256;i++){let a=i/255;linear[i]=a<=.04045?a/12.92:((a+.055)/1.055)**2.4;}
 const lin=v=>linear[clamp(Math.round(v),0,255)],gamma=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
 // Cache the small set of foreground/background sample pairs per analysis cell.
 let cachedScalars=0;const pairCache=new Array(N),linearRGB=new Float64Array(rgb.length);for(let i=0;i<rgb.length;i++)linearRGB[i]=lin(rgb[i]);
 function pairs(i,X,Y,fi,bi){if(pairCache[i])return pairCache[i];let fs=[fi],bs=[bi],data=[];for(const [ox,oy] of [[-2,0],[2,0],[0,-2],[0,2]]){let q=clamp(Y+oy,0,H-1)*W+clamp(X+ox,0,W-1);if(nf[q]>=0&&!fs.includes(nf[q]))fs.push(nf[q]);if(nb[q]>=0&&!bs.includes(nb[q]))bs.push(nb[q]);}for(const f of fs)for(const b of bs){let fk=f*3,bk=b*3,F0=linearRGB[fk],F1=linearRGB[fk+1],F2=linearRGB[fk+2],B0=linearRGB[bk],B1=linearRGB[bk+1],B2=linearRGB[bk+2],dr=F0-B0,dg=F1-B1,db=F2-B2,den=dr*dr+dg*dg+db*db;if(den<.002)continue;let fd=(X-f%W)**2+(Y-Math.floor(f/W))**2,bd=(X-b%W)**2+(Y-Math.floor(b/W))**2;data.push(F0,F1,F2,B0,B1,B2,dr,dg,db,den,fd+bd);}if(cachedScalars+data.length<=1000000){pairCache[i]=data;cachedScalars+=data.length;}return data;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=clamp((x+.5)*W/w-.5,0,W-1),v=clamp((y+.5)*H/h-.5,0,H-1),X=Math.round(u),Y=Math.round(v),i=Y*W+X,p=(y*w+x)*4,fi=nf[i],bi=nb[i],other=L[i]?bi:fi,a=L[i];
 if(fi>=0&&bi>=0&&Math.hypot(X-other%W,Y-Math.floor(other/W))<=4){
 let x0=Math.floor(u),y0=Math.floor(v),x1=Math.ceil(u),y1=Math.ceil(v),dx=u-x0,dy=v-y0,prior=(L[y0*W+x0]*(1-dx)+L[y0*W+x1]*dx)*(1-dy)+(L[y1*W+x0]*(1-dx)+L[y1*W+x1]*dx)*dy;
 let cr=linear[src[p]],cg=linear[src[p+1]],cb=linear[src[p+2]],best=Infinity,projection=prior,confidence=0,br=0,bg=0,bb=0,fr=0,fg=0,fb=0;
 const data=pairs(i,X,Y,fi,bi);for(let z=0;z<data.length;z+=11){let F0=data[z],F1=data[z+1],F2=data[z+2],B0=data[z+3],B1=data[z+4],B2=data[z+5],dr=data[z+6],dg=data[z+7],db=data[z+8],den=data[z+9],alpha=clamp(((cr-B0)*dr+(cg-B1)*dg+(cb-B2)*db)/den,0,1),res=(cr-B0-alpha*dr)**2+(cg-B1-alpha*dg)**2+(cb-B2-alpha*db)**2,cost=res/(den+.01)+.006*(alpha-prior)**2+.0008*data[z+10]+.001/(den+.02);if(cost<best){best=cost;projection=alpha;confidence=den/(den+.006+8*res);br=B0;bg=B1;bb=B2;fr=F0;fg=F1;fb=F2;}}

 a=clamp(confidence*projection+(1-confidence)*prior,0,1);if(a<.018)a=0;if(a>.982)a=1;
 // A deep, high-confidence foreground core stays opaque; thin exterior strands may be recovered only near boundary.
 if(L[i]&&prior>.99&&Math.hypot(X-bi%W,Y-Math.floor(bi/W))>3)a=Math.max(a,.98);
 if(opts.rgbLock===false&&a>.02&&a<.995&&confidence>.35){const lambda=.025+(1-confidence)*.15,div=a*a+lambda,k=confidence*Math.min(1,(1-a)*5);function recover(c,b,f){return gamma(clamp((a*(c-(1-a)*b)+lambda*f)/div,0,1));}out[p]=src[p]*(1-k)+recover(cr,br,fr)*k;out[p+1]=src[p+1]*(1-k)+recover(cg,bg,fg)*k;out[p+2]=src[p+2]*(1-k)+recover(cb,bb,fb)*k;}}

 out[p+3]=Math.round(a*src[p+3]);if(out[p+3]===0)transparent++;else if(out[p+3]===255)opaque++;else soft++;}
 // Exterior dark-strand recovery, only against locally smooth bright backgrounds.
 let ridgeRecovered=0;
 if(opts.strandRefine!==false&&hairAnchors.length===1){const a=hairAnchors[0],x0=clamp(Math.floor((a.x-a.w*1.3)*w/W),0,w-1),x1=clamp(Math.ceil((a.x+a.w*1.3)*w/W),0,w-1),y0=clamp(Math.floor((a.y-a.h*.65)*h/H),0,h-1),y1=clamp(Math.ceil((a.y+a.h*1.18)*h/H),0,h-1),rw=x1-x0+1,rh=y1-y0+1,nr=rw*rh;
  const ridge=new Uint8Array(nr),visitedR=new Uint8Array(nr),qr=new Int32Array(nr);const axes=[[1,0,0,1],[0,1,1,0],[1,1,1,-1],[1,-1,1,1]];
  function Y(x,y){let p=(y*w+x)*4;return .2126*src[p]+.7152*src[p+1]+.0722*src[p+2];}
  for(let y=Math.max(6,y0);y<=Math.min(h-7,y1);y++)for(let x=Math.max(6,x0);x<=Math.min(w-7,x1);x++){let X=Math.round(clamp((x+.5)*W/w-.5,0,W-1)),Z=Math.round(clamp((y+.5)*H/h-.5,0,H-1)),i=Z*W+X,p=(y*w+x)*4,fi=nf[i],bi=nb[i],k=(y-y0)*rw+x-x0;if(L[i]||out[p+3]>180||fi<0||bi<0||Math.hypot(X-fi%W,Z-Math.floor(fi/W))>10)continue;
   let f=fi*3,b=bi*3,F=.2126*rgb[f]+.7152*rgb[f+1]+.0722*rgb[f+2],B=.2126*rgb[b]+.7152*rgb[b+1]+.0722*rgb[b+2];if(B-F<40)continue;
   let smooth=true;for(const [dx,dy] of [[-2,0],[2,0],[0,-2],[0,2]]){let q=clamp(Z+dy,0,H-1)*W+clamp(X+dx,0,W-1),bq=nb[q]*3;if(nb[q]<0||sq(rgb[b],rgb[b+1],rgb[b+2],rgb[bq],rgb[bq+1],rgb[bq+2])>500){smooth=false;break;}}if(!smooth)continue;
   let c=Y(x,y),best=0;for(const [dx,dy,tx,ty] of axes){for(const r of [2,3]){let l=Y(x-r*dx,y-r*dy),rgt=Y(x+r*dx,y+r*dy),response=Math.min(l,rgt)-c;if(response<2.8||Math.abs(l-rgt)>9||Math.abs((l+rgt)*.5-B)>14)continue;let support=0;for(const t of [-1,1]){let xx=x+t*tx,yy=y+t*ty,v=Y(xx,yy),fl=Math.min(Y(xx-r*dx,yy-r*dy),Y(xx+r*dx,yy+r*dy))-v;if(fl>1.8)support++;}if(!support)continue;let alpha=clamp(response/(B-F),0,.72);best=Math.max(best,alpha);}}
   if(best>.018)ridge[k]=Math.round(best*255);
  }
  let head=0,tail=0;for(let yy=0;yy<rh;yy++)for(let xx=0;xx<rw;xx++){let k=yy*rw+xx;if(!ridge[k])continue;let touch=false;for(let dy=-2;dy<=2&&!touch;dy++)for(let dx=-2;dx<=2;dx++){let X=x0+xx+dx,Y=y0+yy+dy;if(X>=0&&X<w&&Y>=0&&Y<h&&out[(Y*w+X)*4+3]>45){touch=true;break;}}if(touch){visitedR[k]=1;qr[tail++]=k;}}
  while(head<tail){let k=qr[head++],xx=k%rw,yy=Math.floor(k/rw);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let X=xx+dx,Y=yy+dy;if(X<0||X>=rw||Y<0||Y>=rh)continue;let j=Y*rw+X;if(ridge[j]&&!visitedR[j]){visitedR[j]=1;qr[tail++]=j;}}}
  for(let k=0;k<nr;k++)if(visitedR[k]){let x=x0+k%rw,y=y0+Math.floor(k/rw),p=(y*w+x)*4;let A=Math.round(ridge[k]*src[p+3]/255);if(A>out[p+3]+2){let old=out[p+3];out[p+3]=A;ridgeRecovered++;if(old===0){transparent--;soft++;}if(opts.rgbLock===false){let X=Math.round(clamp((x+.5)*W/w-.5,0,W-1)),Z=Math.round(clamp((y+.5)*H/h-.5,0,H-1)),i=Z*W+X,fi=nf[i];if(fi>=0){let blend=.75;for(let c=0;c<3;c++)out[p+c]=src[p+c]*(1-blend)+rgb[fi*3+c]*blend;}}}}
 }
 // D10: Levin et al. closed-form matting, compact unknown-only Laplacian / Jacobi PCG.
 // Adapted from PyMatting cf_laplacian and estimate_alpha_cf (MIT, 2020 PyMatting).
 function closedForm(){return algorithmicClosedForm(src,w,h,out,4);}
 // PyMatting estimate_foreground_ml (MIT, copyright 2020 PyMatting).
 // Port of Germer et al. 2020 multilevel foreground/background estimation, with bounded work resolution.
 function foregroundML(){return algorithmicForegroundRecovery(src,w,h,out);}
 const cf=opts.closedForm===true?closedForm():{applied:false,reason:'disabled'};
 // ML reconstructs foreground from original image, not previous dehalo.
 let ml={applied:false,reason:'RGB Lock'};if(!requestedLock)ml=foregroundML();
 opaque=soft=transparent=0;for(let i=0;i<w*h;i++){let a=out[i*4+3];if(a===0)transparent++;else if(a===255)opaque++;else soft++;}
 return {pixels:out,metrics:{width:w,height:h,analysisWidth:W,analysisHeight:H,foregroundFraction:total/N,opaque,soft,transparent,ms:Date.now()-t,anchorsUsed,headRegion:hairAnchors.length===1?[hairAnchors[0].x/W,hairAnchors[0].y/H,hairAnchors[0].w/W,hairAnchors[0].h/H]:null,ridgeRecovered,cf,ml,engine:'D10.1 mathematical candidate'}};
}

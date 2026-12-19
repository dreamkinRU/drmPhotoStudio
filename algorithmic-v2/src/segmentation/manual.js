function d12(src,w,h,opts={}){
 const t=Date.now(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>12000000||src.length!==w*h*4)throw Error('Размер вне диапазона 2 px – 12 MP');
 const points=opts.points;const contours=[points,...(opts.contours??[])];if(contours.length>16||contours.some(p=>!Array.isArray(p)||p.length<3||p.length>10000||p.some(q=>!Array.isArray(q)||q.length!==2||!q.every(Number.isFinite))))throw Error("Некорректный контур");if(!Array.isArray(points)||points.length<3||points.length>10000||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw Error('Обведите объект одной замкнутой линией');
 const s=Math.min(1,420/Math.max(w,h)),W=Math.max(2,Math.round(w*s)),H=Math.max(2,Math.round(h*s)),N=W*H,rgb=new Float32Array(N*3),mask=new Uint8Array(N),hard=new Int8Array(N),prior=new Float32Array(N),q=new Int32Array(N);
 const sq=(a,b)=>{let i=a*3,j=b*3;return (rgb[i]-rgb[j])**2+(rgb[i+1]-rgb[j+1])**2+(rgb[i+2]-rgb[j+2])**2;};
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let k=(y*W+x)*3,n=0;for(let j=Math.floor(y*h/H);j<Math.floor((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.floor((x+1)*w/W);i++){let p=(j*w+i)*4;for(let c=0;c<3;c++)rgb[k+c]+=src[p+c];n++;}for(let c=0;c<3;c++)rgb[k+c]/=n;}
 // Rasterize the user's approximate outline; it is the ONLY initial mask.
 for(const points of contours)for(let y=0;y<H;y++){let py=(y+.5)/H,cross=[];for(let i=0,j=points.length-1;i<points.length;j=i++){let a=points[i],b=points[j];if((a[1]>py)!==(b[1]>py))cross.push(a[0]+(py-a[1])*(b[0]-a[0])/(b[1]-a[1]));}cross.sort((a,b)=>a-b);for(let i=0;i+1<cross.length;i+=2){let l=Math.max(0,Math.ceil(cross[i]*W-.5)),r=Math.min(W-1,Math.floor(cross[i+1]*W-.5));for(let x=l;x<=r;x++)mask[y*W+x]=1;}}
 const total=mask.reduce((a,b)=>a+b,0);if(total<.008*N||total>.98*N)throw Error('Обводка должна отделять объект от фона');
 const distance=new Uint16Array(N).fill(65535);let end=0;function neighbors(i,fn){let x=i%W,y=(i/W)|0;if(x)fn(i-1);if(x<W-1)fn(i+1);if(y)fn(i-W);if(y<H-1)fn(i+W);}
 for(let i=0;i<N;i++){let edge=false;neighbors(i,j=>{if(mask[i]!==mask[j])edge=true;});if(edge){q[end++]=i;distance[i]=0;}}
 for(let k=0;k<end;k++){let i=q[k];neighbors(i,j=>{if(distance[j]===65535){distance[j]=distance[i]+1;q[end++]=j;}});}
 const band=clamp(Math.round(Math.min(W,H)*Number(opts.band??.065)),3,45);
 for(let i=0;i<N;i++){let d=distance[i];hard[i]=d>=band?(mask[i]?1:-1):0;prior[i]=(mask[i]?1:-1)*Math.min(1,d/band);}
 // Automatic local background prototypes from image border, independent of user marks.
 if(opts.autoGroup){
  const chroma=(i)=>{let k=i*3,r=rgb[k],g=rgb[k+1],b=rgb[k+2];return [r-g,b-g,(r+g+b)/3];};
  const zones=[[],[]];for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;if(y<H*.72&&((x<W*.025)||(y<H*.035)))zones[0].push(chroma(i));if(y>H*.91&&(x<W*.035||x>W*.965))zones[1].push(chroma(i));}
  const bodies=contours.map(c=>({x:(c[4][0]+c[9][0])/2,width:Math.abs(c[4][0]-c[9][0]),y:Math.min(c[4][1],c[9][1])})).sort((a,b)=>b.width-a.width),wide=bodies[0],dir=wide.x>=bodies[1].x?1:-1;
  const med=a=>{a.sort((a,b)=>a-b);return a[a.length>>1]||0;};const proto=zones.map(z=>[med(z.map(v=>v[0])),med(z.map(v=>v[1])),med(z.map(v=>v[2]))]);
  for(let i=0;i<N;i++){const y=(i/W)|0,x=i%W,[u,v,l]=chroma(i);const [a,b,c]=proto[0], [d,e,f]=proto[1];
   // Only activate a chromatic background family when its border samples are visibly chromatic.
   if(opts.stage>=3&&y<H*.78&&Math.hypot(a,b)>9&&Math.hypot(u-a,v-b)<8&&l>Math.max(30,c*.38)&&l<c*1.65&&(!mask[i]||distance[i]<band*2||x<W*.12)&&!(opts.stage>=5&&(x/W-wide.x)*dir>-.12*wide.width&&y/H>wide.y-.04&&mask[i]&&distance[i]>band*.5)){hard[i]=-1;mask[i]=0;prior[i]=-1;}
   if(opts.stage>=4&&y>H*.67&&Math.hypot(d,e)>35&&Math.hypot(u-d,v-e)<Math.max(18,Math.hypot(d,e)*.45)&&l<f*1.7){hard[i]=-1;mask[i]=0;prior[i]=-1;}
  }
 }
 // Corrections are actual hard foreground/background seed strokes.
 const explicit=new Int8Array(N);for(const stroke of opts.strokes??[]){if(![1,-1].includes(stroke.kind))continue;const r=clamp(Math.round(Number(stroke.radius)*Math.min(W,H)),1,30),ps=stroke.points??[];function stamp(x,y){x=Math.round(x);y=Math.round(y);for(let yy=Math.max(0,y-r);yy<=Math.min(H-1,y+r);yy++)for(let xx=Math.max(0,x-r);xx<=Math.min(W-1,x+r);xx++)if((xx-x)**2+(yy-y)**2<=r*r){let i=yy*W+xx;explicit[i]=stroke.kind;hard[i]=stroke.kind;mask[i]=+(stroke.kind===1);prior[i]=stroke.kind;}}for(let i=0;i<ps.length;i++){let p=ps[i],a=ps[i-1]??p,x=p[0]*W,y=p[1]*H,u=a[0]*W,v=a[1]*H,steps=Math.max(1,Math.ceil(Math.hypot(x-u,y-v)/Math.max(1,r*.5)));for(let j=0;j<=steps;j++)stamp(u+(x-u)*j/steps,v+(y-v)*j/steps);}}
 function fit(kind){let ids=[];for(let i=0;i<N;i+=2)if(mask[i]===kind)ids.push(i);if(!ids.length)throw Error('Не хватает примеров объекта или фона');const C=[ids[ids.length>>1]],K=5;while(C.length<K){let best=-1,bid=ids[0];for(let i of ids){let d=Infinity;for(let c of C)d=Math.min(d,sq(i,c));if(d>best){best=d;bid=i;}}if(best<16)break;C.push(bid);}let centers=C.map(i=>[rgb[i*3],rgb[i*3+1],rgb[i*3+2]]),assign=new Int8Array(ids.length);function delta(i,c){let j=i*3;return (rgb[j]-c[0])**2+(rgb[j+1]-c[1])**2+(rgb[j+2]-c[2])**2;}
 let stats;for(let it=0;it<6;it++){stats=centers.map(c=>({c:c.slice(),n:0,sum:[0,0,0],v:[0,0,0]}));for(let j=0;j<ids.length;j++){let i=ids[j],k=0,d=Infinity;for(let a=0;a<centers.length;a++){let v=delta(i,centers[a]);if(v<d){d=v;k=a;}}assign[j]=k;let z=stats[k];z.n++;for(let c=0;c<3;c++)z.sum[c]+=rgb[i*3+c];}for(let z of stats)if(z.n)z.c=z.sum.map(v=>v/z.n);centers=stats.map(z=>z.c);}
 for(let j=0;j<ids.length;j++){let z=stats[assign[j]],i=ids[j];for(let c=0;c<3;c++)z.v[c]+=(rgb[i*3+c]-z.c[c])**2;}for(let z of stats){z.v=z.v.map(v=>Math.max(64,v/Math.max(1,z.n)));z.log=.5*Math.log(z.v[0]*z.v[1]*z.v[2])-Math.log(Math.max(.001,z.n/ids.length));}return stats.filter(z=>z.n);}
 function cost(i,m){let best=Infinity;for(let z of m){let v=z.log;for(let c=0;c<3;c++)v+=(rgb[i*3+c]-z.c[c])**2/(2*z.v[c]);best=Math.min(best,v);}return best;}
 let sum=0,count=0;for(let i=0;i<N;i++)neighbors(i,j=>{if(j>i){sum+=sq(i,j);count++;}});const beta=count/(2*Math.max(1,sum));
 // Standard alternating Gaussian mixture / Potts graph-cut energy, with a bounded outline prior.
 function cut(A,B){const V=N+2,S=N,T=N+1,head=new Int32Array(V).fill(-1),to=new Int32Array(N*12+16),next=new Int32Array(to.length),cap=new Int32Array(to.length);let e=0;
 function edge(a,b,c,rev=0){to[e]=b;cap[e]=c;next[e]=head[a];head[a]=e++;to[e]=a;cap[e]=rev;next[e]=head[b];head[b]=e++;}
 for(let i=0;i<N;i++){let df=cost(i,A),db=cost(i,B),low=Math.min(df,db),bias=prior[i]*22;let fg=Math.round(Math.min(500,(df-low)*12)+Math.max(0,-bias)),bg=Math.round(Math.min(500,(db-low)*12)+Math.max(0,bias));if(hard[i]===1){fg=0;bg=20000;}if(hard[i]===-1){fg=20000;bg=0;}edge(S,i,bg);edge(i,T,fg);function pair(j){let v=Math.round(4+65*Math.exp(-beta*sq(i,j)));edge(i,j,v,v);}if(i%W<W-1)pair(i+1);if((i/W|0)<H-1)pair(i+W);}
 const level=new Int32Array(V),cur=new Int32Array(V),queue=new Int32Array(V);function bfs(){level.fill(-1);level[S]=0;let a=0,b=1;queue[0]=S;while(a<b){let v=queue[a++];for(let z=head[v];z!==-1;z=next[z]){let u=to[z];if(cap[z]>0&&level[u]<0){level[u]=level[v]+1;queue[b++]=u;}}}return level[T]>=0;}
 function dfs(v,f){if(v===T)return f;for(let z=cur[v];z!==-1;z=next[z]){cur[v]=z;let u=to[z];if(cap[z]>0&&level[u]===level[v]+1){let got=dfs(u,Math.min(f,cap[z]));if(got){cap[z]-=got;cap[z^1]+=got;return got;}}}cur[v]=-1;return 0;}
 let rounds=0;while(bfs()){if(++rounds>900)throw Error('Graph cut не сошёлся');cur.set(head);while(dfs(S,1<<28));}for(let i=0;i<N;i++)mask[i]=+(level[i]>=0);}
 // Locally grow a background scribble, without globally unlocking foreground.
 if(opts.group){const depth=new Uint8Array(N).fill(255),root=new Int32Array(N);let tail=0;for(let i=0;i<N;i++)if(explicit[i]===-1){depth[i]=0;root[i]=i;q[tail++]=i;}
 const limit=clamp(Math.round(Math.min(W,H)*.045),3,18);for(let k=0;k<tail;k++){const i=q[k];if(depth[i]>=limit)continue;neighbors(i,j=>{if(depth[j]!==255||explicit[j]===1||sq(i,j)>900||sq(root[i],j)>2304)return;depth[j]=depth[i]+1;root[j]=root[i];q[tail++]=j;if(!explicit[j]&&hard[j]!==-1){hard[j]=0;mask[j]=0;prior[j]=-.8;}});}}
 for(let k=0;k<3;k++)cut(fit(1),fit(0));
 const out=new Uint8ClampedArray(src),linear=new Float32Array(256);for(let i=0;i<256;i++){let a=i/255;linear[i]=a<=.04045?a/12.92:((a+.055)/1.055)**2.4;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=clamp((x+.5)*W/w-.5,0,W-1),v=clamp((y+.5)*H/h-.5,0,H-1),X=Math.floor(u),Y=Math.floor(v),xx=Math.ceil(u),yy=Math.ceil(v),dx=u-X,dy=v-Y,a=(mask[Y*W+X]*(1-dx)+mask[Y*W+xx]*dx)*(1-dy)+(mask[yy*W+X]*(1-dx)+mask[yy*W+xx]*dx)*dy;let i=(y*w+x)*4;out[i+3]=Math.round(src[i+3]*a);}
 // D10: Levin et al. closed-form matting, compact unknown-only Laplacian / Jacobi PCG.
 // Adapted from PyMatting cf_laplacian and estimate_alpha_cf (MIT, 2020 PyMatting).
 function closedForm(){
  const n=w*h, base=new Float32Array(n), dist=new Uint8Array(n).fill(255), id=new Int32Array(n).fill(-1),q=new Int32Array(n);let head=0,tail=0;
  for(let i=0;i<n;i++)base[i]=out[i*4+3]/255;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*w+x,a=base[i];if((a>0&&a<1)||(x&&((a>=.5)!==(base[i-1]>=.5)))||(y&&((a>=.5)!==(base[i-w]>=.5)))){dist[i]=0;q[tail++]=i;}}
  const radius=opts.hair===false?4:clamp(Math.round(2.5/Math.min(W/w,H/h)),4,12);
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
 // PyMatting estimate_foreground_ml (MIT, copyright 2020 PyMatting).
 // Port of Germer et al. 2020 multilevel foreground/background estimation, with bounded work resolution.
 function foregroundML(){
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
  let changed=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4,a=out[i+3];if(a===0||a===255)continue;let j=(Math.floor(y*ph/h)*pw+Math.floor(x*pw/w))*3;for(let c=0;c<3;c++){let v=Math.round(fp[j+c]*255);if(v!==out[i+c])changed++;out[i+c]=v;}}
  return {applied:true,workWidth:pw,workHeight:ph,changedChannels:changed};
 }

 const cf=opts.closedForm!==false?closedForm():{applied:false,reason:'disabled'};
 // Exact native-resolution correction, independent of graph-cut scale. Last stroke wins.
 let corrected=0;for(const st of opts.strokes??[]){if(![1,-1].includes(st.kind))continue;const rr=Math.max(.75,st.radius*Math.min(w,h)),ps=st.points??[];for(let k=0;k<ps.length;k++){const a=ps[k-1]??ps[k],b=ps[k],ax=a[0]*w-.5,ay=a[1]*h-.5,bx=b[0]*w-.5,by=b[1]*h-.5,dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy;for(let y=Math.max(0,Math.floor(Math.min(ay,by)-rr));y<=Math.min(h-1,Math.ceil(Math.max(ay,by)+rr));y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx)-rr));x<=Math.min(w-1,Math.ceil(Math.max(ax,bx)+rr));x++){const t=d?clamp(((x-ax)*dx+(y-ay)*dy)/d,0,1):0;if((x-ax-t*dx)**2+(y-ay-t*dy)**2<=rr*rr){const i=(y*w+x)*4+3,v=st.kind===1?src[i]:0;if(out[i]!==v)corrected++;out[i]=v;}}}}
 const ml=opts.rgbLock!==true?foregroundML():{applied:false,reason:'RGB Lock'};let opaque=0,soft=0,transparent=0;for(let i=3;i<out.length;i+=4){if(out[i]===0)transparent++;else if(out[i]===255)opaque++;else soft++;}return {pixels:out,metrics:{width:w,height:h,analysisWidth:W,analysisHeight:H,opaque,soft,transparent,cf,ml,ms:Date.now()-t,engine:'D12.2 multi-contour',band,corrected,contourCount:contours.length,group:!!opts.group,hair:opts.hair!==false}};
}

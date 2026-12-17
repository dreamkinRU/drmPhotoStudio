// D8.0 directional multiscale matting. Linear RGB, no additional model.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),L=Float64Array.from({length:256},(_,i)=>{const s=i/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4}),rgb=v=>{v=clamp(v,0,1);return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))},now=()=>globalThis.performance?.now()??Date.now();
const check=(v,m)=>{if(!v)throw Error(m)};
const offsets=[0,-5,5,-12,12,-24,24],neighbors=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
function dt1(f,n,d,idx,v,z){let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;for(let q=1;q<n;q++){let s;do{s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*(q-v[k]));if(s<=z[k])k--;else break}while(k>=0);v[++k]=q;z[k]=s;z[k+1]=Infinity}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;idx[q]=v[k];d[q]=(q-v[k])**2+f[v[k]]}}
function nearest(mask,w,h){const n=w*h,D=new Float64Array(n),X=new Int32Array(n),out=new Float64Array(n),I=new Int32Array(n),k=Math.max(w,h),f=new Float64Array(k),d=new Float64Array(k),idx=new Int32Array(k),v=new Int32Array(k),z=new Float64Array(k+1);for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=mask[y*w+x]?0:1e12;dt1(f,w,d,idx,v,z);for(let x=0;x<w;x++){D[y*w+x]=d[x];X[y*w+x]=idx[x]}}for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=D[y*w+x];dt1(f,h,d,idx,v,z);for(let y=0;y<h;y++){const p=y*w+x;out[p]=Math.sqrt(d[y]);I[p]=idx[y]*w+X[idx[y]*w+x]}}return {dist:out,idx:I}}
function reflect(x,n){if(n===1)return 0;while(x<0||x>=n)x=x<0?-x:2*n-x-2;return x}
function blur(src,w,h,s){const r=Math.round(4*s),k=Float64Array.from({length:2*r+1},(_,i)=>Math.exp(-((i-r)**2)/(2*s*s))),sum=k.reduce((a,b)=>a+b,0);for(let i=0;i<k.length;i++)k[i]/=sum;const tmp=new Float32Array(src.length),dst=new Float32Array(src.length),ix=new Int32Array(w*k.length),iy=new Int32Array(h*k.length);for(let x=0;x<w;x++)for(let j=0;j<k.length;j++)ix[x*k.length+j]=reflect(x+j-r,w);for(let y=0;y<h;y++)for(let j=0;j<k.length;j++)iy[y*k.length+j]=reflect(y+j-r,h)*w;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let j=0;j<k.length;j++)a+=src[y*w+ix[x*k.length+j]]*k[j];tmp[y*w+x]=a}for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let j=0;j<k.length;j++)a+=tmp[iy[y*k.length+j]+x]*k[j];dst[y*w+x]=a}return dst}
export function prepareD800(source,ref,raw,masks,W,H){
 const {hair,global:g,local:l,roi:r}=masks||{};check(r&&g?.length===6&&l?.length===6,'D8.0 semantic masks unavailable');const {x,y,width:w,height:h}=r,N=W*H,n=w*h;
 check([x,y,w,h,W,H].every(Number.isInteger)&&w>0&&h>0&&x>=0&&y>=0&&x+w<=W&&y+h<=H&&N<=12000000&&n<=4000000,'D8.0 ROI dimensions');
 check(source.length===4*N&&ref.length===4*N&&raw.length===N&&hair.length===4*N&&g.every(v=>v.length===N)&&l.every(v=>v.length===n),'D8.0 mask dimensions');
 const fg=new Uint8Array(n),bg=new Uint8Array(n),valid=new Uint8Array(n),ids=new Int32Array(n),C=new Float32Array(n*3),a=new Float32Array(n),P=new Float32Array(n*3);let nf=0,nb=0;
 for(let j=0;j<n;j++){const i=(y+Math.floor(j/w))*W+x+j%w;ids[j]=i;a[j]=ref[4*i+3]/255;for(let c=0;c<3;c++){C[3*j+c]=L[source[4*i+c]];P[3*j+c]=L[ref[4*i+c]]}if(source[4*i+3]!==255)continue;let protectedPixel=false;for(let c=2;c<6;c++)if(g[c][i]>38||l[c][j]>38)protectedPixel=true;if(protectedPixel)continue;valid[j]=1;const hh=hair[4*i]/255;fg[j]=+(ref[4*i+3]>=250&&raw[i]>=230&&(hh>=.45||l[1][j]/255>=.55));bg[j]=+(ref[4*i+3]<=5&&raw[i]<=20&&g[0][i]>=100&&l[0][j]>=140&&hh<.2);nf+=fg[j];nb+=bg[j]}
 const allowed=new Uint8Array(n),q=[];if(!nf||!nb)return {q,ids,allowed,nf,nb};const F=nearest(fg,w,h),B=nearest(bg,w,h);for(let j=0;j<n;j++){const i=ids[j];if(valid[j]&&ref[4*i+3]>0&&ref[4*i+3]<250&&Math.max(hair[4*i],g[1][i],l[1][j])/255>=.12&&F.dist[j]<=40&&B.dist[j]<=50){allowed[j]=1;q.push(j)}}
 check(q.length<=200000,'D8.0 writable region exceeds 200k pixels');return {q,ids,allowed,nf,nb,C,P,a,F,B,w,h}
}
export function d800(source,ref,raw,masks,W,H){
 const start=now(),p=prepareD800(source,ref,raw,masks,W,H),out=new Uint8ClampedArray(ref),{q,ids,allowed,nf,nb}=p;
 const metrics={engine:'D8.0',additionalModelBytes:0,writable:q.length,fgSamples:nf,bgSamples:nb,alphaChanged:0,rgbChanged:0,outsideAllowed:0,protectedChanged:0,newZero:0,brightProtected:0,brightRgbChanged:0};
 if(!q.length)return {pixels:out,metrics:{...metrics,skipped:true,reason:nf&&nb?'no-writable-hair':'no-reliable-seeds',ms:now()-start}};
 const {w,h,C,P,a,F,B}=p,n=w*h,m=q.length,Y=new Float32Array(n),Jxx=new Float32Array(n),Jyy=new Float32Array(n),Jxy=new Float32Array(n);
 const lum=(v,i)=>.2126*v[i]+.7152*v[i+1]+.0722*v[i+2];for(let j=0;j<n;j++)Y[j]=lum(C,j*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const at=(dx,dy)=>Y[reflect(y+dy,h)*w+reflect(x+dx,w)],dx=(at(1,-1)+2*at(1,0)+at(1,1)-at(-1,-1)-2*at(-1,0)-at(-1,1))/8,dy=(at(-1,1)+2*at(0,1)+at(1,1)-at(-1,-1)-2*at(0,-1)-at(1,-1))/8,j=y*w+x;Jxx[j]=dx*dx;Jyy[j]=dy*dy;Jxy[j]=dx*dy}
 const cx=new Float64Array(m),cy=new Float64Array(m),tx=new Float64Array(m),ty=new Float64Array(m),coh=new Float64Array(m),D=new Float32Array(n*4),bright=new Uint8Array(m);
 for(const s of [1,3,6]){const xx=blur(Jxx,w,h,s),yy=blur(Jyy,w,h,s),xy=blur(Jxy,w,h,s);for(let t=0;t<m;t++){const j=q[t],diff=xx[j]-yy[j],cross=2*xy[j],theta=.5*Math.atan2(cross,diff)+Math.PI/2,c=Math.hypot(diff,cross)/(xx[j]+yy[j]+1e-8);cx[t]+=c*Math.cos(2*theta);cy[t]+=c*Math.sin(2*theta)}}
 const fidx=new Int32Array(7),bidx=new Int32Array(7),fd=new Float64Array(7),bd=new Float64Array(7);
 for(let t=0;t<m;t++){const j=q[t],x=j%w,y=Math.floor(j/w),theta=.5*Math.atan2(cy[t],cx[t]),ux=tx[t]=Math.cos(theta),uy=ty[t]=Math.sin(theta),cc=coh[t]=Math.hypot(cx[t],cy[t])/3,old=a[j],k=3*j;
  const sample=(S,I,dist)=>{for(let v=0;v<7;v++){const d=offsets[v],X=clamp(Math.round(x+d*ux),0,w-1),Y=clamp(Math.round(y+d*uy),0,h-1),i=S.idx[Y*w+X],vx=i%w-x,vy=Math.floor(i/w)-y,par=vx*ux+vy*uy,nor=-vx*uy+vy*ux;I[v]=i*3;dist[v]=Math.sqrt(par*par+(1+2*cc)*nor*nor)}};
  sample(F,fidx,fd);sample(B,bidx,bd);let best=Infinity,bf=0,bb=0,ba=old,br=0,bv=0;
  for(let f=0;f<7;f++)for(let b=0;b<7;b++){const fi=fidx[f],bi=bidx[b];let v2=0,dot=0;for(let c=0;c<3;c++){const v=C[fi+c]-C[bi+c];v2+=v*v;dot+=(C[k+c]-C[bi+c])*v}const al=clamp((dot+.035*old)/(v2+.035),0,1);let res=0;for(let c=0;c<3;c++){const r=C[k+c]-C[bi+c]-al*(C[fi+c]-C[bi+c]);res+=r*r}const cost=res+.035*(al-old)**2+.00012*(fd[f]+bd[b])+.003/(v2+.02);if(cost<best){best=cost;bf=fi;bb=bi;ba=al;br=res;bv=v2}}
  const conf=bv/(bv+.06)*Math.exp(-br/.014)*Math.exp(-(F.dist[j]+B.dist[j])/90),reg=.075+(1-conf)*.10;let an=clamp(old+clamp(ba-old,-.26,.08)*conf,1/255,249/255);const rec=[0,0,0];let toward=0,den=0;
  for(let c=0;c<3;c++){rec[c]=clamp((an*(C[k+c]-(1-an)*C[bb+c])+reg*C[bf+c])/(an*an+reg),0,1);const v=C[bb+c]-C[bf+c];toward+=(P[k+c]-C[bf+c])*v;den+=v*v}
  const ol=lum(P,k),rl=lum(rec,0);if(rl<ol-.035){for(let f=0;f<7;f++){let dist=0;for(let c=0;c<3;c++)dist+=(C[fidx[f]+c]-P[k+c])**2;if(dist<.11**2&&lum(C,fidx[f])>=ol-.035&&fd[f]<32){bright[t]=1;break}}}
  const weight=bright[t]?0:conf*clamp(toward/(den+1e-6),0,1);if(bright[t])an=Math.max(an,old);
  for(let c=0;c<3;c++)D[4*j+c]=weight*(rec[c]-P[k+c]);D[4*j+3]=an-old;
 }
 for(let t=0;t<m;t++){const j=q[t],x=j%w,y=Math.floor(j/w),k=3*j,i=4*ids[j],acc=[D[4*j],D[4*j+1],D[4*j+2],D[4*j+3]];let sum=1;
  for(const [dy,dx] of neighbors){const z=clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1);if(!allowed[z])continue;let dist=0;for(let c=0;c<3;c++)dist+=(C[3*z+c]-C[k+c])**2;const normal=(-dx*ty[t]+dy*tx[t])**2,wt=Math.exp(-dist/.025-2*coh[t]*normal);for(let c=0;c<4;c++)acc[c]+=wt*D[4*z+c];sum+=wt}
  for(let c=0;c<3;c++)out[i+c]=bright[t]?ref[i+c]:rgb(P[k+c]+acc[c]/sum);out[i+3]=clamp(Math.round((a[j]+(bright[t]?Math.max(0,acc[3]/sum):acc[3]/sum))*255),1,249);
  metrics.alphaChanged+=+(out[i+3]!==ref[i+3]);metrics.rgbChanged+=+(out[i]!==ref[i]||out[i+1]!==ref[i+1]||out[i+2]!==ref[i+2]);metrics.brightProtected+=bright[t];
 }
 metrics.ms=now()-start;return {pixels:out,metrics};
}
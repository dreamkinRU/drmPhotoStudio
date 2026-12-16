
/* Local 3x3 closed-form matting Laplacian: L_ij =
 * delta_ij - (1+(I_i-mu)^T(Sigma+epsilon/9 I)^-1(I_j-mu))/9.
 * Solve only high-complexity trimap patches; object baseline is immutable.
 * No segmentation network or external runtime. */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function patchSolve(rgba,mask,W,x0,y0,tw,th){
 const n=tw*th,base=new Float32Array(n),fixed=new Uint8Array(n),color=new Float32Array(3*n);
 let nf=0,nb=0,nu=0;
 for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
  const p=y*tw+x,g=(y0+y)*W+x0+x,k=g*4,a=mask[g]/255;base[p]=a;
  color[3*p]=rgba[k]/255;color[3*p+1]=rgba[k+1]/255;color[3*p+2]=rgba[k+2]/255;
  if(mask[g]>=250){fixed[p]=1;nf++;}else if(mask[g]<=5){fixed[p]=1;nb++;}else nu++;
 }
 if(nu<12||nf<8||nb<8)return null;
 const count=(tw-2)*(th-2),ids=new Int32Array(9*count),means=new Float32Array(3*count),invs=new Float32Array(6*count);
 let wi=0;
 for(let y=1;y<th-1;y++)for(let x=1;x<tw-1;x++,wi++){
  const o=9*wi,m=3*wi,v=6*wi;
  let r=0,g=0,b=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const j=(y+dy)*tw+x+dx;ids[o+(dy+1)*3+dx+1]=j;r+=color[3*j];g+=color[3*j+1];b+=color[3*j+2];
  }
  r/=9;g/=9;b/=9;means[m]=r;means[m+1]=g;means[m+2]=b;
  let rr=0,gg=0,bb=0,rg=0,rb=0,gb=0;
  for(let j=0;j<9;j++){const p=ids[o+j],R=color[3*p]-r,G=color[3*p+1]-g,B=color[3*p+2]-b;
   rr+=R*R;gg+=G*G;bb+=B*B;rg+=R*G;rb+=R*B;gb+=G*B;
  }
  const eps=.0001,a=rr/9+eps/9,d=gg/9+eps/9,f=bb/9+eps/9,c=rg/9,e=rb/9,h=gb/9;
  const A=d*f-h*h,B=e*h-c*f,C=c*h-d*e,D=a*f-e*e,E=c*e-a*h,F=a*d-c*c,det=a*A+c*B+e*C;
  invs[v]=A/det;invs[v+1]=B/det;invs[v+2]=C/det;invs[v+3]=D/det;invs[v+4]=E/det;invs[v+5]=F/det;
 }
 const lap=arr=>{
  const res=new Float64Array(n);
  for(let w=0;w<count;w++){
   const o=9*w,m=3*w,v=6*w;let mean=0,dr=0,dg=0,db=0;
   for(let j=0;j<9;j++){const p=ids[o+j],z=arr[p];mean+=z;dr+=(color[3*p]-means[m])*z;dg+=(color[3*p+1]-means[m+1])*z;db+=(color[3*p+2]-means[m+2])*z;}
   mean/=9;
   const u=(invs[v]*dr+invs[v+1]*dg+invs[v+2]*db)/9,z=(invs[v+1]*dr+invs[v+3]*dg+invs[v+4]*db)/9,q=(invs[v+2]*dr+invs[v+4]*dg+invs[v+5]*db)/9;
   for(let j=0;j<9;j++){const p=ids[o+j];res[p]+=arr[p]-mean-(color[3*p]-means[m])*u-(color[3*p+1]-means[m+1])*z-(color[3*p+2]-means[m+2])*q;}
  }
  return res;
 };
 const known=new Float64Array(n),prior=new Float64Array(n),beta=.22;
 for(let i=0;i<n;i++)if(fixed[i])known[i]=base[i];else prior[i]=base[i];
 const fixedLap=lap(known),b=new Float64Array(n),x=new Float64Array(prior);
 for(let i=0;i<n;i++)if(!fixed[i])b[i]=-fixedLap[i]+beta*prior[i];
 const apply=v=>{const out=lap(v);for(let i=0;i<n;i++)out[i]=fixed[i]?0:out[i]+beta*v[i];return out;};
 const Ax=apply(x),res=new Float64Array(n),dir=new Float64Array(n);let rs=0;
 for(let i=0;i<n;i++){res[i]=fixed[i]?0:b[i]-Ax[i];dir[i]=res[i];rs+=res[i]*res[i];}
 const first=rs;
 for(let it=0;it<24&&rs>Math.max(1e-7,first*1e-5);it++){
  const Ad=apply(dir);let den=0;for(let i=0;i<n;i++)den+=dir[i]*Ad[i];if(den<=1e-15)break;
  const step=rs/den;let next=0;
  for(let i=0;i<n;i++){x[i]+=step*dir[i];res[i]-=step*Ad[i];next+=res[i]*res[i];}
  const rate=next/rs;for(let i=0;i<n;i++)dir[i]=res[i]+rate*dir[i];rs=next;
 }
 const solved=new Float32Array(n);for(let i=0;i<n;i++)solved[i]=fixed[i]?base[i]:clamp(x[i]);return solved;
}
export function refineHairClosedForm(rgba,mask,w,h,out){
 if(w<80||h<80)return out;
 const n=w*h,sum=new Float32Array(n),weights=new Float32Array(n);
 for(let cy=24;cy<h-24;cy+=24)for(let cx=24;cx<w-24;cx+=24){
  let partial=0,turns=0;
  for(let dy=-20;dy<=20;dy+=2){let last=-1;for(let dx=-20;dx<=20;dx+=2){const z=mask[(cy+dy)*w+cx+dx],v=z>128?1:0;if(z>5&&z<250)partial++;if(last>=0&&v!==last)turns++;last=v;}}
  for(let dx=-20;dx<=20;dx+=2){let last=-1;for(let dy=-20;dy<=20;dy+=2){const v=mask[(cy+dy)*w+cx+dx]>128?1:0;if(last>=0&&v!==last)turns++;last=v;}}
  if(partial<100||turns<14)continue;
  const tw=56,th=56,x0=Math.max(0,Math.min(w-tw,cx-28)),y0=Math.max(0,Math.min(h-th,cy-28));
  const solved=patchSolve(rgba,mask,w,x0,y0,tw,th);if(!solved)continue;
  for(let y=7;y<th-7;y++)for(let x=7;x<tw-7;x++){
   const g=(y0+y)*w+x0+x,a=mask[g];if(a<=5||a>=250||rgba[4*g+3]!==255)continue;
   const center=1-Math.max(Math.abs(x-27.5),Math.abs(y-27.5))/28,ww=Math.max(.02,center);
   sum[g]+=solved[y*tw+x]*ww;weights[g]+=ww;
  }
 }
 for(let i=0;i<n;i++){
  if(!weights[i])continue;const p=mask[i]/255,q=clamp(sum[i]/weights[i]),k=4*i,a=clamp(.15*p+.85*q);
  const newAlpha=Math.round(a*rgba[k+3]);if(out[k+3]===newAlpha)continue;
  out[k+3]=newAlpha;
  const x=i%w,y=Math.floor(i/w);let fg=-1,bg=-1,df=1e9,db=1e9;
  for(let dy=-7;dy<=7;dy+=2)for(let dx=-7;dx<=7;dx+=2){
   const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X,d=dx*dx+dy*dy;
   if(mask[j]>=250&&d<df){fg=j;df=d;}if(mask[j]<=5&&d<db){bg=j;db=d;}
  }
  if(fg<0||bg<0)continue;const lambda=.025+.1*(1-a)*(1-a);
  for(let c=0;c<3;c++)out[k+c]=clamp((a*(rgba[k+c]-(1-a)*rgba[4*bg+c])+lambda*rgba[4*fg+c])/(a*a+lambda),0,255);
 }
 return out;
}

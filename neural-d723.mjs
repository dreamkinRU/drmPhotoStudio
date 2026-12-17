// D7.23 experimental browser port. No I/O. Fixed-alpha coupled F/B.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const lin=Float64Array.from({length:256},(_,i)=>{const s=i/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4});
const srgb=v=>{v=clamp(v,0,1);return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))};
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
function erodeCross(mask,w,h){const out=new Uint8Array(mask.length);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;out[i]=mask[i]&mask[i-1]&mask[i+1]&mask[i-w]&mask[i+w]}return out}
// Exact squared Euclidean distance transform, finite sentinel for empty rows.
function edt1(f,n,d,v,z){let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
 for(let q=1;q<n;q++){let s;do{s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*(q-v[k]));if(s<=z[k])k--;else break}while(k>=0);k++;v[k]=q;z[k]=s;z[k+1]=Infinity}
 k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;d[q]=(q-v[k])**2+f[v[k]]}}
function edt(mask,w,h){const a=new Float64Array(mask.length),b=new Float64Array(mask.length),n=Math.max(w,h),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=mask[y*w+x]?0:1e12;edt1(f,w,d,v,z);for(let x=0;x<w;x++)a[y*w+x]=d[x]}for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=a[y*w+x];edt1(f,h,d,v,z);for(let y=0;y<h;y++)b[y*w+x]=d[y]}return b}
export function writableRegion(source,ref,raw,masks,w,h){
 const {hair,global:g,local:l,roi:r}=masks||{};check(r&&g?.length===6&&l?.length===6,'Полные семантические маски недоступны');
 const {x,y,width:rw,height:rh}=r,N=w*h,n=rw*rh;check(Number.isInteger(rw)&&Number.isInteger(rh)&&Number.isInteger(x)&&Number.isInteger(y)&&rw>0&&rh>0&&x>=0&&y>=0&&x+rw<=w&&y+rh<=h&&N<=12000000&&n<=4000000,'D7.23: превышен лимит ROI 4 Мп или неверные размеры');
 check(source.length===4*N&&ref.length===4*N&&raw.length===N&&hair.length===4*N&&g.every(v=>v.length===N)&&l.every(v=>v.length===n),'Размеры масок D7.23');
 const fg0=new Uint8Array(n),bg0=new Uint8Array(n),valid=new Uint8Array(n),support=new Uint8Array(n);
 for(let j=0;j<n;j++){const i=(y+Math.floor(j/rw))*w+x+j%rw,a=ref[4*i+3],hh=hair[4*i];let protectedPixel=false;for(let c=2;c<6;c++)if(g[c][i]>38||l[c][j]>38)protectedPixel=true;if(protectedPixel||source[4*i+3]!==255)continue;valid[j]=1;support[j]=+(hh>=14||g[1][i]>=18||l[1][j]>=24);fg0[j]=+(raw[i]>=250&&g[1][i]>=185&&hh>=180&&l[1][j]>=140&&a>=250);bg0[j]=+(raw[i]<=5&&g[0][i]>=185&&hh<=35&&l[0][j]>=150&&a<=5)}
 // Erode in full-image coordinates: outside ROI is false, as in Python.
 const fg=erodeCross(erodeCross(fg0,rw,rh),rw,rh),bg=erodeCross(erodeCross(bg0,rw,rh),rw,rh);
 const ids=[];
 if(fg.some(Boolean)&&bg.some(Boolean)){
  const df=edt(fg,rw,rh),db=edt(bg,rw,rh);
  for(let j=0;j<n;j++){const i=(y+Math.floor(j/rw))*w+x+j%rw;if(valid[j]&&!fg[j]&&!bg[j]&&support[j]&&df[j]<=3025&&db[j]<=3025&&ref[4*i+3]<250)ids.push(i)}
 }
 if(!ids.length){
  // Sparse hair: use local agreement of both hair classifiers, not global
  // high-confidence hair alone. Do not relax semantic protection or hard alpha.
  // Never create coverage in previously fully transparent pixels in this path.
  const f=new Uint8Array(n),b=new Uint8Array(n);let nf=0,nb=0;
  for(let j=0;j<n;j++){if(!valid[j])continue;const i=(y+Math.floor(j/rw))*w+x+j%rw,a=ref[4*i+3],hh=hair[4*i];
   f[j]=+(a>=250&&raw[i]>=230&&hh>=150&&l[1][j]>=160);
   b[j]=+(a<=5&&raw[i]<=20&&hh<=35&&l[0][j]>=180&&g[0][i]>=100);
   nf+=f[j];nb+=b[j];
  }
  if(nf>=4&&nb>=4){
   const df=edt(f,rw,rh),db=edt(b,rw,rh);
   for(let j=0;j<n;j++){const i=(y+Math.floor(j/rw))*w+x+j%rw,a=ref[4*i+3],hh=hair[4*i];
    if(valid[j]&&a>0&&a<250&&hh>=60&&l[1][j]>=65&&df[j]<=400&&db[j]<=1225)ids.push(i)}
  }
 }
 check(ids.length<=200000,'D7.23: более 200 000 неопределённых пикселей; уменьшите фото');return Int32Array.from(ids)
}
// rembg 10x10 erosion; foreground border false, background border true.
export function officialTrimap(ref,w,h){const N=w*h,t=new Uint8Array(N).fill(128),sum=new Uint8Array(N);
 for(const fg of [true,false]){
  const qualifies=(x,y)=>x<0||x>=w||y<0||y>=h?!fg:fg?ref[4*(y*w+x)+3]>240:ref[4*(y*w+x)+3]<10;
  for(let y=0;y<h;y++){let s=0;for(let x=-5;x<5;x++)s+=+qualifies(x,y);for(let x=0;x<w;x++){sum[y*w+x]=s;s+=+qualifies(x+5,y)-+qualifies(x-5,y)}}
  for(let x=0;x<w;x++){const at=y=>y<0||y>=h?(fg?0:10):sum[y*w+x];let s=0;for(let y=-5;y<5;y++)s+=at(y);for(let y=0;y<h;y++){if(s===100)t[y*w+x]=fg?255:0;s+=at(y+5)-at(y-5)}}
 }return t}
export function mergeAlpha(ref,alpha,ids){check(alpha.length*4===ref.length,'Alpha dimensions');const out=new Uint8ClampedArray(ref);for(const i of ids){check(Number.isInteger(i)&&i>=0&&4*i+3<ref.length&&ref[4*i+3]<250,'Invalid writable index');out[4*i+3]=alpha[i]}return out}
function dot(a,b){let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s}
export function reconstruct(source,ref,ids,w,h){
 const n=ids.length,N=w*h,out=new Uint8ClampedArray(ref);if(!n)return {pixels:out,metrics:{rgbChanged:0,iterations:[],relativeResidual:0}};
 const map=new Int32Array(N).fill(-1),p=new Float64Array(n),diag=new Float64Array(2*n),nb=new Int32Array(4*n).fill(-1),weights=new Float64Array(4*n),rhs=Array.from({length:3},()=>new Float64Array(2*n));
 for(let k=0;k<n;k++)map[ids[k]]=k;
 for(let k=0;k<n;k++){const i=ids[k],a=ref[4*i+3]/255,b=1-a;p[k]=a;diag[k]=a*a+.002;diag[n+k]=b*b+.002;
  for(let c=0;c<3;c++){const C=lin[source[4*i+c]];rhs[c][k]=(a+.002)*C;rhs[c][n+k]=(b+.002)*C}
  const adj=[i>=w?i-w:-1,i+w<N?i+w:-1,i%w?i-1:-1,i%w<w-1?i+1:-1];
  for(let e=0;e<4;e++){const j=adj[e];if(j<0)continue;const aj=ref[4*j+3]/255,wt=.03+Math.abs(a-aj),l=map[j];if(l>=0){nb[4*k+e]=l;weights[4*k+e]=wt;diag[k]+=wt;diag[n+k]+=wt}else{const off=aj>=.97?0:aj<=.03?n:-1;if(off<0)continue;diag[k+off]+=2*wt;for(let c=0;c<3;c++)rhs[c][k+off]+=2*wt*lin[source[4*j+c]]}}
 }
 const mult=(x,y)=>{for(let k=0;k<n;k++){const cross=p[k]*(1-p[k]);let f=diag[k]*x[k]+cross*x[n+k],b=diag[n+k]*x[n+k]+cross*x[k];for(let e=0;e<4;e++){const l=nb[4*k+e],v=weights[4*k+e];if(l>=0){f-=v*x[l];b-=v*x[n+l]}}y[k]=f;y[n+k]=b}};
 const iterations=[];let maxResidual=0;
 for(let c=0;c<3;c++){const b=rhs[c],x=new Float64Array(2*n),r=b.slice(),z=new Float64Array(2*n),d=new Float64Array(2*n),q=new Float64Array(2*n);for(let i=0;i<2*n;i++)d[i]=z[i]=r[i]/diag[i];let rz=dot(r,z),norm=Math.max(Math.sqrt(dot(b,b)),1e-12),rel=Math.sqrt(dot(r,r))/norm,it=0;
  while(rel>1e-7&&it<1500){mult(d,q);const den=dot(d,q);check(den>0&&Number.isFinite(den),'F/B solver indefinite');const step=rz/den;for(let i=0;i<2*n;i++){x[i]+=step*d[i];r[i]-=step*q[i];z[i]=r[i]/diag[i]}const next=dot(r,z),beta=next/rz;for(let i=0;i<2*n;i++)d[i]=z[i]+beta*d[i];rz=next;rel=Math.sqrt(dot(r,r))/norm;it++}
  mult(x,q);for(let i=0;i<2*n;i++)q[i]-=b[i];rel=Math.sqrt(dot(q,q))/norm;check(Number.isFinite(rel)&&rel<=1e-6,'F/B solver did not converge');iterations.push(it);maxResidual=Math.max(maxResidual,rel);for(let k=0;k<n;k++)if(p[k]>0&&p[k]<.98)out[4*ids[k]+c]=srgb(x[k]);
 }
 let rgbChanged=0;for(const i of ids)if(out[4*i]!==ref[4*i]||out[4*i+1]!==ref[4*i+1]||out[4*i+2]!==ref[4*i+2])rgbChanged++;
 return {pixels:out,metrics:{rgbChanged,iterations,relativeResidual:maxResidual}}
}
export function verifyFreeze(ref,out,ids){check(ref.length===out.length,'Result dimensions');const allowed=new Uint8Array(ref.length/4);for(const i of ids)allowed[i]=1;let alphaChanged=0,rgbChanged=0;for(let i=0;i<allowed.length;i++){const k=4*i,a=ref[k+3]!==out[k+3],c=ref[k]!==out[k]||ref[k+1]!==out[k+1]||ref[k+2]!==out[k+2];check(!(a||c)||allowed[i]&&ref[k+3]<250,'Object Freeze violation');alphaChanged+=+a;rgbChanged+=+c}return {alphaChanged,rgbChanged,outsideAllowed:0,protectedChanged:0}}

/* Independent, experimental RGB segmentation of the head and original hair.
 * Existing alpha is an anatomy anchor, never a crown-shaped fill template.
 * Pixels are classified from this photograph's RGB; no neural inference. */
function independentRGBHead(src,w,h,out,minScore=-14){
 const start=Date.now(),info={added:0,removed:0,soft:0,reason:'',ms:0};
 const done=reason=>{info.reason=reason;info.ms=Date.now()-start;return info;};
 if(w<160||h<160||w*h>12000000||src.length!==w*h*4||out.length!==src.length)return done('unsupported image');
 const clamp=(v,l,r)=>Math.max(l,Math.min(r,v)),median=a=>{a.sort((x,y)=>x-y);return a[a.length>>1]||0;};
 const rows=[],end=Math.min(h,Math.round(h*.48));
 for(let y=0;y<end;y++){let l=w,r=-1,n=0;for(let x=0;x<w;x++){let a=out[(y*w+x)*4+3];if(a>192){l=Math.min(l,x);r=x;n++;}}rows.push({l,r,n});}
 let top=-1;
 for(let y=0;y<Math.min(end-5,Math.floor(h*.38));y++)if(rows.slice(y,y+5).every(r=>r.n>w*.055&&r.r-r.l<w*.60)){top=y;break;}
 if(top<0)return done('no reliable head anchor');
 const band=rows.slice(top+Math.floor(h*.035),Math.min(end,top+Math.floor(h*.16)))
  .filter(r=>r.n>w*.10&&r.r-r.l>w*.11&&r.r-r.l<w*.52&&r.l>2&&r.r<w-3);
 if(band.length<8)return done('uncertain head geometry');
 const cx=median(band.map(r=>(r.l+r.r)/2)),fw=median(band.map(r=>r.r-r.l+1));
 if(fw<42||fw>w*.52)return done('unreliable head width');
 info.geometry={x:cx,y:top,width:fw};
 const x0=clamp(Math.floor(cx-fw*1.03),0,w-1),x1=clamp(Math.ceil(cx+fw*1.03),1,w),
       y0=clamp(Math.floor(top-fw*.58),0,h-1),y1=clamp(Math.ceil(top+fw*.55),1,h);
 const W=x1-x0,H=y1-y0,N=W*H;
 if(N<1500||N>1000000||y1<=y0)return done('unsafe head crop');
 const feat=new Float32Array(N*3),hairSamples=[],backgroundSamples=[],seed=new Uint8Array(N),background=new Uint8Array(N);
 const step=Math.max(2,Math.floor(fw/70));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const X=x0+x,Y=y0+y,p=(Y*w+X)*4,i=y*W+x,k=i*3,r=src[p],g=src[p+1],b=src[p+2];
  feat[k]=.30*r+.59*g+.11*b;feat[k+1]=1.6*(r-g);feat[k+2]=1.6*(g-b);
  const middle=Math.abs(X-cx)<fw*.18&&Y>top-fw*.29&&Y<top-fw*.13;
  const outer=(Math.abs(X-cx)>fw*.82||Y<top-fw*.51)&&Y<top+fw*.20;
  if(middle)seed[i]=1;
  if(outer)background[i]=1;
  if(x%step===0&&y%step===0){
   if(middle)hairSamples.push([feat[k],feat[k+1],feat[k+2]]);
   if(outer)backgroundSamples.push([feat[k],feat[k+1],feat[k+2]]);
  }
 }
 if(hairSamples.length<16||backgroundSamples.length<16)return done('insufficient RGB hair/background samples');
 function clusters(samples,K){
  const n=samples.length,centers=[samples[Math.floor(n/2)].slice()],sq=(a,b)=>{let d=0;for(let j=0;j<3;j++)d+=(a[j]-b[j])**2;return d;};
  for(let k=1;k<K;k++){
   let best=-1,pick=null;
   for(let j=0;j<n;j++){let v=Math.min(...centers.map(c=>sq(c,samples[j])));if(v>best){best=v;pick=samples[j];}}
   if(best<1)break;centers.push(pick.slice());
  }
  for(let it=0;it<6;it++){
   const sums=centers.map(()=>[0,0,0,0]);
   for(const a of samples){let index=0,d=Infinity;for(let j=0;j<centers.length;j++){let t=sq(a,centers[j]);if(t<d){d=t;index=j;}}
    const s=sums[index];for(let z=0;z<3;z++)s[z]+=a[z];s[3]++;
   }
   for(let j=0;j<centers.length;j++)if(sums[j][3])for(let z=0;z<3;z++)centers[j][z]=sums[j][z]/sums[j][3];
  }
  return centers;
 }
 const FG=clusters(hairSamples,6),BG=clusters(backgroundSamples,8),avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const separation=avg(hairSamples.map(c=>Math.sqrt(Math.min(...BG.map(b=>(c[0]-b[0])**2+(c[1]-b[1])**2+(c[2]-b[2])**2)))));
 if(separation<8)return done('RGB hair and backdrop not separable');
 const score=new Float32Array(N),initial=new Uint8Array(N),fixed=new Uint8Array(N);
 for(let i=0;i<N;i++){
  const k=i*3;let df=Infinity,db=Infinity;
  for(const c of FG){let d=(feat[k]-c[0])**2+(feat[k+1]-c[1])**2+(feat[k+2]-c[2])**2;if(d<df)df=d;}
  for(const c of BG){let d=(feat[k]-c[0])**2+(feat[k+1]-c[1])**2+(feat[k+2]-c[2])**2;if(d<db)db=d;}
  score[i]=Math.sqrt(db)-Math.sqrt(df);
  if(seed[i]){fixed[i]=1;initial[i]=1;}
  else if(background[i]){fixed[i]=2;initial[i]=0;}
  else initial[i]=+(score[i]>0);
 }
 // Short-range color-sensitive consensus; never use an ellipse or a synthetic hair outline.
 let label=initial,next=new Uint8Array(N);
 for(let it=0;it<10;it++){
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x;if(fixed[i]){next[i]=+(fixed[i]===1);continue;}
   let sum=0,count=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    let X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;sum+=label[Y*W+X];count++;
   }
   next[i]=+(score[i]*.6+(sum/count-.5)*16>0);
  }
  [label,next]=[next,label];
 }
 // Erode/dilate a small measured component to reject spurious dark wall streaks.
 const opened=new Uint8Array(N),disk=[];
 for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++)if(dx*dx+dy*dy<=16)disk.push([dx,dy]);
 for(let y=4;y<H-4;y++)for(let x=4;x<W-4;x++){
  const i=y*W+x;if(!label[i])continue;
  let valid=true;for(const [dx,dy] of disk)if(!label[(y+dy)*W+x+dx]){valid=false;break;}
  if(valid)opened[i]=1;
 }
 const dilated=new Uint8Array(N);
 for(let y=4;y<H-4;y++)for(let x=4;x<W-4;x++)if(opened[y*W+x])
  for(const [dx,dy] of disk)dilated[(y+dy)*W+x+dx]=1;
 // Keep only source-supported regions joined to the original RGB hair seed.
 const seen=new Uint8Array(N),queue=new Int32Array(N);let head=0,tail=0;
 for(let i=0;i<N;i++)if(seed[i]&&dilated[i]&&!seen[i]){seen[i]=1;queue[tail++]=i;}
 if(tail<12)return done('no connected hair evidence');
 while(head<tail){
  const i=queue[head++],x=i%W,y=(i/W)|0;
  for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])
   if(j>=0&&dilated[j]&&!seen[j]){seen[j]=1;queue[tail++]=j;}
 }
 if(tail>fw*fw*1.65)return done('unsafe connected RGB region');
 let proposed=0,low=0;
 for(let i=0;i<N;i++)if(seen[i]){
  const X=x0+(i%W),Y=y0+Math.floor(i/W),p=(Y*w+X)*4,a=out[p+3];
  if(Y>=top+fw*.52||src[p+3]===0||score[i]<minScore)continue;
  const confidence=Math.max(.2,Math.min(1,.6+score[i]/24));
  const value=Math.min(src[p+3],Math.round(255*confidence));
  if(value>a){proposed++;if(score[i]<0)low++;}
 }
 if(proposed<fw*.4||low>proposed*.40)return done('insufficient confident connected RGB foreground');
 for(let i=0;i<N;i++)if(seen[i]){
  const X=x0+(i%W),Y=y0+Math.floor(i/W),p=(Y*w+X)*4,a=out[p+3];
  if(Y>=top+fw*.52||src[p+3]===0||score[i]<minScore)continue;
  const confidence=Math.max(.2,Math.min(1,.6+score[i]/24));
  const value=Math.min(src[p+3],Math.round(255*confidence));
  if(value>a){
   for(let c=0;c<3;c++)out[p+c]=src[p+c];
   out[p+3]=value;info.added++;if(value<255)info.soft++;
  }
 }
 // RGB-continuous internal hairline bridges: both observed ends must be intact.
 // Never invent an outer silhouette, alter existing face pixels, or copy pixels from elsewhere.
 let bridged=0;
 const left=clamp(Math.floor(cx-fw*.50),0,w-1),right=clamp(Math.ceil(cx+fw*.50),0,w);
 const lo=clamp(Math.floor(top-fw*.27),1,h-2),hi=clamp(Math.ceil(top+fw*.34),lo+1,h-1);
 for(let x=left;x<right;x++){
  let y=lo;
  while(y<hi){
   const a=out[(y*w+x)*4+3];if(a>=128){y++;continue;}
   const begin=y;while(y<hi&&out[(y*w+x)*4+3]<128)y++;
   const end=y-1,len=end-begin+1;
   if(begin<=lo||end>=hi-1||len>fw*.16)continue;
   if(out[((begin-1)*w+x)*4+3]<80||out[((end+1)*w+x)*4+3]<80)continue;
   let sum=0,large=0;
   for(let Y=begin;Y<=end+1;Y++){
    const a=((Y-1)*w+x)*4,b=(Y*w+x)*4;
    const dist=Math.hypot(src[b]-src[a],src[b+1]-src[a+1],src[b+2]-src[a+2]);
    sum+=dist;if(dist>75)large++;
   }
   if(sum/(len+1)>30||large>2)continue;
   for(let Y=begin;Y<=end;Y++){
    const p=(Y*w+x)*4,value=src[p+3];
    if(value>out[p+3]){
     for(let c=0;c<3;c++)out[p+c]=src[p+c];
     out[p+3]=value;bridged++;info.added++;
    }
   }
  }
 }
 info.bridgeAdded=bridged;
 // Remove only backdrop-supported boundary pixels outside the protected central face.
 // Protect source-supported skin connected to the existing face, independently of hair color.
 const skinSamples=[];
 for(let Y=top+Math.round(fw*.18);Y<Math.min(y1,top+fw*.43);Y+=step)for(let X=Math.max(x0,Math.round(cx-fw*.23));X<Math.min(x1,cx+fw*.23);X+=step){
  const p=(Y*w+X)*4,k=((Y-y0)*W+X-x0)*3;
  if(out[p+3]>230&&src[p]>src[p+2]+12&&src[p]>src[p+1]+4)skinSamples.push([feat[k],feat[k+1],feat[k+2]]);
 }
 const skin=new Uint8Array(N);
 if(skinSamples.length>=12){
  const model=clusters(skinSamples,5),q=new Int32Array(N);let a=0,b=0;
  const distance=(k,C)=>Math.sqrt(Math.min(...C.map(c=>(feat[k]-c[0])**2+(feat[k+1]-c[1])**2+(feat[k+2]-c[2])**2)));
  for(let i=0;i<N;i++){const X=x0+i%W,Y=y0+Math.floor(i/W),p=(Y*w+X)*4;
   if(Y<top-fw*.10||Y>top+fw*.52||Math.abs(X-cx)>fw*.59||background[i]||!src[p+3])continue;
   const ds=distance(i*3,model),db=distance(i*3,BG);
   if(ds<28&&ds+12<db){skin[i]=1;if(out[p+3]>230&&Math.abs(X-cx)<fw*.23){skin[i]=2;q[b++]=i;}}
  }
  while(a<b){const i=q[a++],x=i%W,y=Math.floor(i/W);for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])if(j>=0&&skin[j]===1){skin[j]=2;q[b++]=j;}}
  let restored=0;for(let i=0;i<N;i++)if(skin[i]===2){const p=((y0+Math.floor(i/W))*w+x0+i%W)*4;if(out[p+3]<128&&out[p+3]<src[p+3]){out[p+3]=src[p+3];for(let c=0;c<3;c++)out[p+c]=src[p+c];restored++;}}
  info.skinRestored=restored;
 }
 const trim=new Uint8Array(N);
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  const i=y*W+x,X=x+x0,Y=y+y0,p=(Y*w+X)*4;
  if(Y>=top || Math.abs(X-cx)<fw*.32 || score[i]>-8 || seen[i] || skin[i]===2 || !out[p+3])continue;
  let exterior=0;for(const j of [i-1,i+1,i-W,i+W]){
   const q=((y0+Math.floor(j/W))*w+x0+j%W)*4;
   if(out[q+3]<32)exterior++;
  }
  if(exterior)trim[i]=1;
 }
 for(let i=0;i<N;i++)if(trim[i]){
  const p=((y0+Math.floor(i/W))*w+x0+i%W)*4+3;
  out[p]=Math.round(out[p]*.25);info.removed++;
 }
 return done(info.added?'RGB-connected original hair restored':'no validated RGB change');
}

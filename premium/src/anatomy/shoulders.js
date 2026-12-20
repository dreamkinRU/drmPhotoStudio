/* Optional shoulder cleanup: image-local RGB background vs garment evidence.
 * Only exterior-connected pixels may be cleared, and RGB is never modified.
 * No geometric fill and no trained models. */
function shoulderBackdropCleanup(src,w,h,out,headReference,minMargin=10){
 const t=Date.now(),info={removed:0,components:0,reason:'',ms:0};
 const done=reason=>{info.reason=reason;info.ms=Date.now()-t;return info;};
 if(w<160||h<160||w*h>12000000||src.length!==w*h*4||out.length!==src.length)return done('unsupported image');
 const clamp=(v,l,r)=>Math.max(l,Math.min(r,v)),median=a=>{a.sort((x,y)=>x-y);return a[a.length>>1]||0;};
 let cx,fw,top;
 if(headReference&&Number.isFinite(headReference.x)&&Number.isFinite(headReference.y)&&Number.isFinite(headReference.width)){
  cx=headReference.x;top=headReference.y;fw=headReference.width;
 }else{
  const rows=[];for(let y=0;y<Math.min(h,Math.round(h*.46));y++){
   let first=w,last=-1,n=0;for(let x=0;x<w;x++)if(out[(y*w+x)*4+3]>127){if(first===w)first=x;last=x;n++;}
   rows.push({first,last,n,span:last>=first?last-first:0});
  }
  top=-1;for(let y=0;y<Math.min(Math.floor(h*.33),rows.length-5);y++)
   if(rows.slice(y,y+5).every(r=>r.n>w*.065)){top=y;break;}
  if(top<0)return done('no sustained silhouette');
  const band=rows.slice(top+Math.floor(h*.07),Math.min(rows.length,top+Math.floor(h*.19)))
    .filter(r=>r.n>w*.12&&r.span>w*.16&&r.span<w*.47&&r.first>0&&r.last<w-1);
  if(band.length<8)return done('unsupported head geometry');
  fw=median(band.map(r=>r.span));cx=median(band.map(r=>(r.first+r.last)/2));
 }
 if(!Number.isFinite(fw)||fw<42||fw>w*.52||top<0)return done('unreliable head anchor');
 const y0=clamp(Math.floor(top+fw*.70),0,h-2),y1=clamp(Math.ceil(top+fw*2.00),y0+1,h);
 for(const side of [-1,1]){
  const x0=side<0?clamp(Math.floor(cx-fw*1.90),0,w-1):clamp(Math.floor(cx+fw*.65),0,w-1);
  const x1=side<0?clamp(Math.ceil(cx-fw*.65),x0+1,w):clamp(Math.ceil(cx+fw*1.90),x0+1,w);
  const W=x1-x0,H=y1-y0,N=W*H;if(N<400||N>2000000)continue;
  const bg=[],fg=[],fgLight=[],step=Math.max(2,Math.floor(fw/65));
  for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step){
   const p=((y+y0)*w+x+x0)*4,color=[src[p],src[p+1],src[p+2]],lum=(color[0]+color[1]+color[2])/3;
   if(y<fw*.22&&out[p+3]<30)bg.push(color);
   if(y>H-fw*.28&&out[p+3]>240){fg.push(color);fgLight.push(lum);}
  }
  if(bg.length<16||fg.length<16)continue;
  const lumF=median(fgLight),lumB=median(bg.map(c=>(c[0]+c[1]+c[2])/3));
  if(lumF-lumB<50)continue;
  function palette(samples,K){
   const C=[samples[Math.floor(samples.length/2)].slice()];
   const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
   for(let k=1;k<K;k++){
    let best=-1,pick;
    for(const a of samples){const d=Math.min(...C.map(c=>dist(c,a)));if(d>best){best=d;pick=a;}}
    if(best<4)break;C.push(pick.slice());
   }
   for(let it=0;it<6;it++){
    const sums=C.map(()=>[0,0,0,0]);
    for(const a of samples){let ix=0,best=Infinity;for(let j=0;j<C.length;j++){let d=dist(a,C[j]);if(d<best){best=d;ix=j;}}
     const s=sums[ix];for(let c=0;c<3;c++)s[c]+=a[c];s[3]++;
    }
    for(let j=0;j<C.length;j++)if(sums[j][3])for(let c=0;c<3;c++)C[j][c]=sums[j][c]/sums[j][3];
   }
   return C;
  }
  const B=palette(bg,8),F=palette(fg,8),candidate=new Uint8Array(N),seen=new Uint8Array(N),queue=new Int32Array(N);
  const near=(r,g,b,C)=>{let d=Infinity;for(const c of C){let q=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2;if(q<d)d=q;}return Math.sqrt(d);};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let i=y*W+x,p=((y+y0)*w+x+x0)*4,r=src[p],g=src[p+1],b=src[p+2];
   const db=near(r,g,b,B),df=near(r,g,b,F),lum=(r+g+b)/3;
   if(db+minMargin<df&&db<53&&lum<lumF*.82)candidate[i]=1;
  }
  let head=0,tail=0;
  for(let x=0;x<W;x++)if(candidate[x]){seen[x]=1;queue[tail++]=x;}
  while(head<tail){
   const i=queue[head++],x=i%W,y=(i/W)|0;
   for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])
    if(j>=0&&candidate[j]&&!seen[j]){seen[j]=1;queue[tail++]=j;}
  }
  let removed=0;for(let i=0;i<N;i++)if(seen[i]){
   const x=x0+(i%W),y=y0+Math.floor(i/W),p=(y*w+x)*4+3;
   if(out[p]!==0){out[p]=0;removed++;}
  }
  info.removed+=removed;if(removed)info.components++;
 }
 // Below the shoulder, follow source-RGB exterior evidence from the frame
 // toward the sleeve. Stop before source-supported garment; dark garments
 // or low contrast fail closed. No absolute background palette or RGB edits.
 let sleeveRemoved=0;
 for(const side of [-1,1]){
  const edge=side<0?0:w-1,inner=clamp(Math.round(cx+side*fw*.62),0,w-1);
  if(edge===inner)continue;
  for(let y=clamp(Math.floor(top+fw*1.65),1,h);y<h;y++){
   const medianColor=x=>{
    const v=[[],[],[]];
    for(let Y=Math.max(0,y-3);Y<=Math.min(h-1,y+3);Y++){
     const p=(Y*w+x)*4;for(let c=0;c<3;c++)v[c].push(src[p+c]);
    }
    return v.map(median);
   };
   const bc=medianColor(edge),fc=medianColor(inner);
   const mean=v=>(v[0]+v[1]+v[2])/3,bLum=mean(bc),fLum=mean(fc);
   if(fLum-bLum<65||fLum<130)continue;
   const distance=(r,g,b,c)=>Math.hypot(r-c[0],g-c[1],b-c[2]);
   for(let x=edge;side<0?x<inner:x>inner;x-=side){
    const p=(y*w+x)*4,r=src[p],g=src[p+1],b=src[p+2],bDist=distance(r,g,b,bc),fDist=distance(r,g,b,fc);
    if(bDist+minMargin+8>fDist||(r+g+b)/3>fLum*.77)break;
    if(out[p+3]){out[p+3]=0;info.removed++;sleeveRemoved++;}
   }
  }
 }
 info.sleeveRemoved=sleeveRemoved;
 return done(info.removed?'RGB-connected exterior background removed':'no confident exterior background');
}

/* Optional local shoulder/background cleanup. Image-derived geometry and color
 * exemplars only; no model, hardcoded fixture pixels or network. Disabled by
 * default. Changes alpha only and operates outside the head/face region. */
function shoulderBackdropCleanup(src,w,h,out,headReference){
 const info={removed:0,components:0,reason:'',ms:0},t=Date.now();
 const done=(reason)=>{info.reason=reason;info.ms=Date.now()-t;return info;};
 if(w<160||h<160||w*h>12000000||src.length!==w*h*4||out.length!==src.length)return done('unsupported image');
 const clamp=(v,l,r)=>Math.max(l,Math.min(r,v));
 const median=v=>{if(!v.length)return 0;v.sort((a,b)=>a-b);return v[v.length>>1]};
 const rows=[];
 for(let y=0;y<Math.min(h,Math.round(h*.46));y++){
  let first=w,last=-1,n=0;
  for(let x=0;x<w;x++)if(out[(y*w+x)*4+3]>127){if(first===w)first=x;last=x;n++;}
  rows.push({n,first,last,span:last>=first?last-first:0});
 }
 let y0=-1;
 for(let y=0;y<Math.min(Math.floor(h*.33),rows.length-5);y++){
  if(rows.slice(y,y+5).every(r=>r.n>w*.065)){y0=y;break;}
 }
 if(y0<0)return done('no sustained silhouette');
 const candidates=rows.slice(y0+Math.floor(h*.07),Math.min(rows.length,y0+Math.floor(h*.19)))
   .filter(r=>r.n>w*.12&&r.span>w*.16&&r.span<w*.47&&r.first>0&&r.last<w-1);
 if(candidates.length<8)return done('unsupported head geometry');
 const fw=median(candidates.map(r=>r.span));
 const cx=median(candidates.map(r=>(r.first+r.last)/2));
 if(!Number.isFinite(fw)||fw<42||fw>w*.47||y0<fw*.3){
  if(!headReference||!Number.isFinite(headReference.x)||!Number.isFinite(headReference.y)||!Number.isFinite(headReference.width))return done('unreliable head width');
 }
 const headY=headReference&&Number.isFinite(headReference.y)?headReference.y:y0;
 const headW=headReference&&Number.isFinite(headReference.width)?headReference.width:fw;
 const headX=headReference&&Number.isFinite(headReference.x)?headReference.x:cx;
 const minY=clamp(Math.floor(headY+headW*.99),0,h-2),maxY=clamp(Math.floor(headY+headW*2.03),minY+1,h);
 const rgbDist=(r,g,b,c)=>Math.hypot(r-c[0],g-c[1],b-c[2]);
 for(const side of [-1,1]){
  const left=side<0?clamp(Math.floor(headX-headW*1.65),0,w):clamp(Math.floor(headX+headW*.76),0,w);
  const right=side<0?clamp(Math.floor(headX-headW*.76),0,w):clamp(Math.floor(headX+headW*1.65),0,w);
  const ww=right-left,hh=maxY-minY;if(ww<10||hh<10||ww*hh>4500000)continue;
  const tops=new Int32Array(ww),smooth=new Int32Array(ww);
  for(let x=0;x<ww;x++){
   let y=minY;for(;y<maxY;y++)if(out[(y*w+x+left)*4+3]>127)break;
   tops[x]=y;
  }
  const radius=Math.max(2,Math.floor(headW*.18));
  for(let x=0;x<ww;x++){
   const values=[];for(let i=Math.max(0,x-radius);i<=Math.min(ww-1,x+radius);i++)values.push(tops[i]);
   smooth[x]=median(values);
  }
  const seed=new Uint8Array(ww*hh),candidate=new Uint8Array(ww*hh);
  for(let x=0;x<ww;x++){
   const med=smooth[x],top=tops[x];
   if(top<med-5){
    const bg=[],fg=[];
    for(const dx of [-3,0,3]){
     const X=clamp(left+x+dx,0,w-1);
     for(let Y=Math.max(minY,med-44);Y<Math.max(minY,med-10);Y+=4){
      const p=(Y*w+X)*4;if(out[p+3]<8)bg.push([src[p],src[p+1],src[p+2]]);
     }
     for(let Y=Math.min(h-1,med+8);Y<Math.min(h-1,med+55);Y+=4){
      const p=(Y*w+X)*4;if(out[p+3]>230)fg.push([src[p],src[p+1],src[p+2]]);
     }
    }
    if(bg.length>=4&&fg.length>=4){
     const bc=[0,1,2].map(c=>median(bg.map(v=>v[c]))),fc=[0,1,2].map(c=>median(fg.map(v=>v[c])));
     const fLum=(fc[0]+fc[1]+fc[2])/3,bLum=(bc[0]+bc[1]+bc[2])/3;
     if(fLum-bLum>=35){
      for(let y=top;y<Math.min(maxY,med-2);y++){
       const i=(y-minY)*ww+x,j=(y*w+left+x)*4;
       if(out[j+3]===0)continue;
       const r=src[j],g=src[j+1],b=src[j+2],distanceB=rgbDist(r,g,b,bc),distanceF=rgbDist(r,g,b,fc);
       if(distanceB<distanceF*.85&&(r+g+b)/3<fLum*.82)seed[i]=1;
      }
     }
    }
   }
   for(let y=minY;y<Math.min(maxY,med-2);y++){
    const j=(y*w+left+x)*4;if(out[j+3]>0)candidate[(y-minY)*ww+x]=1;
   }
  }
  const queue=new Int32Array(ww*hh),areaLimit=headW*headW*.2;
  for(let i=0;i<candidate.length;i++){
   if(candidate[i]!==1)continue;
   let head=0,tail=1,hits=0;queue[0]=i;candidate[i]=2;
   while(head<tail){const k=queue[head++];hits+=seed[k];const x=k%ww;
    const visit=j=>{if(candidate[j]===1){candidate[j]=2;queue[tail++]=j;}};
    if(x>0)visit(k-1);if(x+1<ww)visit(k+1);if(k>=ww)visit(k-ww);if(k+ww<candidate.length)visit(k+ww);
   }
   if(hits>=2&&tail<areaLimit&&hits/tail>.15){
    for(let n=0;n<tail;n++){
     const k=queue[n],x=k%ww,y=(k/ww)|0,p=((minY+y)*w+left+x)*4;
     if(out[p+3]!==0){out[p+3]=0;info.removed++;}
    }
    info.components++;
   }
  }
 }
 return done(info.removed?'cleaned':'no supported background component');
}

// Conservative local matte refinement; input RGBA is never mutated.
export function refineMatte(rgba, mask, w, h) {
  const n=w*h;
  if(rgba.length!==4*n || mask.length!==n) throw new RangeError('Matte dimensions');
  const out=new Uint8ClampedArray(rgba), a=new Float32Array(n);
  for(let i=0;i<n;i++) a[i]=mask[i]/255;
  const lum=i=>(.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2])/255;
  for(let i=0;i<n;i++){
    const p=a[i], k=4*i;
    if(p<=.01 || p>=.99 || rgba[k+3]!==255){
      out[k+3]=Math.round(rgba[k+3]*p); continue;
    }
    const x=i%w,y=Math.floor(i/w);
    let fg=-1,bg=-1,fd=26,bd=26;
    for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
      const d=dx*dx+dy*dy;
      if(d>25||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
      const j=i+dy*w+dx;
      if(rgba[4*j+3]!==255)continue;
      if(a[j]>=.99&&d<fd){fg=j;fd=d;}
      if(a[j]<=.01&&d<bd){bg=j;bd=d;}
    }
    let q=p;
    if(fg>=0&&bg>=0&&p>=.35){
      const f=lum(fg),b=lum(bg),g=lum(i);
      if(Math.abs(f-b)>.08){
        const estimate=Math.max(0,Math.min(1,(g-b)/(f-b)));
        // Never erode uncertain strands; bounded upward correction only.
        q=Math.min(1,p+Math.min(.04,Math.max(0,estimate-p)*.2));
      }
      let before=0,after=0;const recovered=[];
      for(let c=0;c<3;c++){
        const v=rgba[k+c], ref=rgba[4*fg+c];
        const z=Math.max(0,Math.min(255,(v-(1-p)*rgba[4*bg+c])/p));
        recovered.push(z);before+=(v-ref)**2;after+=(z-ref)**2;
      }
      if(after<before)for(let c=0;c<3;c++)out[k+c]=.5*(rgba[k+c]+recovered[c]);
    }
    out[k+3]=Math.round(rgba[k+3]*q);
  }
  return out;
}

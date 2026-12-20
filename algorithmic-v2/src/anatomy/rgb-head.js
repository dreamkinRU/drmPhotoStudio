/* Independent, conservative RGB segmentation of the complete head.
 * The existing alpha is a seed, not a silhouette template. No neural models.
 * RGB channels are immutable; edits are committed only after confidence gates. */
function independentRGBHead(src,w,h,out){
 const t=Date.now(),info={added:0,removed:0,soft:0,reason:'',ms:0},done=reason=>{info.reason=reason;info.ms=Date.now()-t;return info;};
 if(w<160||h<160||w*h>12000000||src.length!==w*h*4||out.length!==src.length)return done('unsupported image');
 const rows=[],end=Math.min(h,Math.round(h*.48));
 for(let y=0;y<end;y++){let l=w,r=-1,n=0;for(let x=0;x<w;x++){let a=out[(y*w+x)*4+3];if(a>192){l=Math.min(l,x);r=x;n++;}}rows.push({l,r,n});}
 let top=-1;for(let y=0;y<Math.min(end-5,Math.floor(h*.38));y++)if(rows.slice(y,y+5).every(r=>r.n>w*.055&&r.r-r.l<w*.60)){top=y;break;}
 if(top<0)return done('no reliable head anchor');
 const median=a=>{a.sort((x,y)=>x-y);return a[a.length>>1];};
 const band=rows.slice(top+Math.floor(h*.035),Math.min(end,top+Math.floor(h*.16))).filter(r=>r.n>w*.10&&r.r-r.l>w*.11&&r.r-r.l<w*.52&&r.l>2&&r.r<w-3);
 if(band.length<8)return done('uncertain head geometry');
 const cx=median(band.map(r=>(r.l+r.r)/2)),fw=median(band.map(r=>r.r-r.l+1));
 if(fw<42||fw>w*.52)return done('unreliable head width');
 const x0=Math.max(0,Math.floor(cx-fw*.95)),x1=Math.min(w,Math.ceil(cx+fw*.95));
 const y0=Math.max(0,Math.floor(top-fw*.56)),y1=Math.min(h,Math.ceil(top+fw*1.35));
 const W=x1-x0,H=y1-y0,N=W*H;if(N<1000||N>1800000)return done('unsupported head crop');
 const bg=[],fg=[],step=Math.max(2,Math.floor(fw/22));
 for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
  const p=(y*w+x)*4,a=out[p+3],color=[src[p],src[p+1],src[p+2]];
  const edge=x<x0+step*2||x>=x1-step*2||y<y0+step*2;
  const center=Math.abs(x-cx)<fw*.28&&y>top+fw*.18&&y<top+fw*.88;
  if(edge&&a<12)bg.push(color);
  if(center&&a>245)fg.push(color);

 }
 // Learn hair only after the background palette is complete.
 const hair=[];
 for(let y=y0;y<Math.min(y1,top+fw*.20);y+=step)for(let x=x0;x<x1;x+=step){
  if(Math.abs(x-cx)>=fw*.48)continue;
  const p=(y*w+x)*4,c=[src[p],src[p+1],src[p+2]];
  if(bg.length>=8&&Math.min(...bg.map(b=>Math.hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2])))>55)hair.push(c);
 }
 fg.push(...hair);
 if(bg.length<8||fg.length<8)return done('insufficient RGB seeds');
 // Distant fg/bg palette samples are not trustworthy: require separability.
 const distance=(p,c)=>Math.hypot(src[p]-c[0],src[p+1]-c[1],src[p+2]-c[2]);
 const near=(p,colors)=>{let d=Infinity;for(let i=0;i<colors.length;i++){let q=distance(p,colors[i]);if(q<d)d=q;}return d;};
 let separation=0;for(const c of fg)separation+=Math.min(...bg.map(b=>Math.hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2])));
 if(separation/fg.length<26)return done('RGB foreground/background ambiguous');
 // Classification in native pixels. Class 1 = confident foreground, 2 = confident background.
 const cls=new Uint8Array(N),connected=new Uint8Array(N),queue=new Int32Array(N);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const X=x0+x,Y=y0+y,p=(Y*w+X)*4,i=y*W+x,b=near(p,bg),f=near(p,fg);
  if(b+16<f&&b<48)cls[i]=2;
  else if(f+12<b&&f<65)cls[i]=1;
 }
 // Only exterior-connected background may be removed.
 let head=0,tail=0;for(let i=0;i<N;i++){const x=i%W,y=(i/W)|0;if(cls[i]===2&&(x===0||x===W-1||y===0)){connected[i]=1;queue[tail++]=i;}}
 while(head<tail){const i=queue[head++],x=i%W,y=(i/W)|0;for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])if(j>=0&&cls[j]===2&&!connected[j]){connected[j]=1;queue[tail++]=j;}}
 // Head shape is recovered solely from RGB-connected evidence adjacent to
 // existing hair or head. Never synthesize a cap/ellipse or overwrite the face.
 let proposed=0,removable=0;
 const edits=[];
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
  const X=x0+x,Y=y0+y,i=y*W+x,p=(Y*w+X)*4,a=out[p+3];
  // The face and lower head are immutable; top scalp is likewise never erased.
  const upper=Y<top+fw*.18,inside=Math.abs(X-cx)<fw*.75;
  if(!upper||!inside)continue;
  const f=near(p,fg),b=near(p,bg);
  let neighbor=false;for(const j of [i-1,i+1,i-W,i+W]){const xx=x0+(j%W),yy=y0+((j/W)|0),k=(yy*w+xx)*4;if(out[k+3]>192||cls[j]===1){neighbor=true;break;}}
  if(a<160&&cls[i]===1&&neighbor&&f+20<b&&f<46){
   // Avoid thick artificial crowns by limiting recovery to a thin fringe.
   let local=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const j=i+dy*W+dx;if(cls[j]===1)local++;}
   if(local>=4){edits.push([p+3,Math.max(a,Math.min(255,Math.round(255*Math.min(1,(b-f)/Math.max(1,b*.65)))))]);proposed++;}
  }else if(a>0&&a<210&&connected[i]&&b+20<f&&b<35){edits.push([p+3,Math.min(a,Math.round(a*.35))]);removable++;}
 }
 // A weak or huge proposed edit is less safe than the unmodified baseline.
 if(!edits.length)return done('no confident RGB boundary');
 if(removable>fw*fw*.04)return done('unsafe head change rejected');
 for(const [index,a] of edits){if(a===out[index])continue;if(a>out[index])info.added++;else info.removed++;if(a>0&&a<255)info.soft++;out[index]=a;}
 return done('RGB-connected head boundary refined');
}

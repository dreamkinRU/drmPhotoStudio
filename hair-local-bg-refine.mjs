// D6: local background-colored residue cleanup for uncertain hair pixels.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lum=(p,k)=>.2126*p[k]+.7152*p[k+1]+.0722*p[k+2];
export function refineLocalHairBackground(rgba,source,hairMask,w,h){
 const n=w*h;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||n>20000000||rgba.length!==4*n||source.length!==4*n||hairMask.length!==4*n)throw new RangeError("D6 dimensions");
 const out=new Uint8ClampedArray(rgba);let x0=w,y0=h,x1=-1,y1=-1;
 for(let i=0;i<n;i++)if(hairMask[4*i]>=24){const x=i%w,y=Math.floor(i/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 if(x1<0)return {pixels:out,metrics:{alphaChanged:0,rgbChanged:0,protectedStrands:0,skipped:0}};
 const pad=72;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
 const rw=x1-x0+1,rh=y1-y0+1,m=rw*rh,fg=new Int32Array(m).fill(-1),bg=new Int32Array(m).fill(-1),fd=new Uint16Array(m).fill(65535),bd=new Uint16Array(m).fill(65535);
 const global=i=>((y0+Math.floor(i/rw))*w+x0+i%rw);
 for(let i=0;i<m;i++){const g=global(i),k=4*g,a=rgba[k+3],hc=hairMask[k];if(a>=250&&hc>=180){fg[i]=g;fd[i]=0;}if(a<=5){bg[i]=g;bd[i]=0;}}
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=y*rw+x;for(const [dx,dy,cost] of [[-1,0,3],[0,-1,3],[-1,-1,4],[1,-1,4]]){const xx=x+dx,yy=y+dy;if(xx<0||xx>=rw||yy<0||yy>=rh)continue;const j=yy*rw+xx;if(fd[j]+cost<fd[i]){fd[i]=fd[j]+cost;fg[i]=fg[j];}if(bd[j]+cost<bd[i]){bd[i]=bd[j]+cost;bg[i]=bg[j];}}}
 for(let y=rh-1;y>=0;y--)for(let x=rw-1;x>=0;x--){const i=y*rw+x;for(const [dx,dy,cost] of [[1,0,3],[0,1,3],[1,1,4],[-1,1,4]]){const xx=x+dx,yy=y+dy;if(xx<0||xx>=rw||yy<0||yy>=rh)continue;const j=yy*rw+xx;if(fd[j]+cost<fd[i]){fd[i]=fd[j]+cost;fg[i]=fg[j];}if(bd[j]+cost<bd[i]){bd[i]=bd[j]+cost;bg[i]=bg[j];}}}
 let alphaChanged=0,rgbChanged=0,protectedStrands=0,skipped=0;
 for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++){const i=y*rw+x,g=global(i),k=4*g,a=rgba[k+3],hc=hairMask[k];if(a<=5||a>=250||hc<24)continue;if(hc>=150){protectedStrands++;continue;}const f=fg[i],b=bg[i];if(f<0||b<0||fd[i]>72||bd[i]>72){skipped++;continue;}const fk=4*f,bk=4*b,contrast=lum(source,bk)-lum(source,fk);if(contrast<24)continue;
 const vr=[source[fk]-source[bk],source[fk+1]-source[bk+1],source[fk+2]-source[bk+2]],norm=vr[0]*vr[0]+vr[1]*vr[1]+vr[2]*vr[2];if(norm<900)continue;
 const dot=(source[k]-source[bk])*vr[0]+(source[k+1]-source[bk+1])*vr[1]+(source[k+2]-source[bk+2])*vr[2],estimate=clamp(dot/norm);
 const residual=Math.hypot(source[k]-(source[bk]+estimate*vr[0]),source[k+1]-(source[bk+1]+estimate*vr[1]),source[k+2]-(source[bk+2]+estimate*vr[2]));if(residual>Math.max(18,Math.sqrt(norm)*.14)||estimate>=a/255-.055)continue;
 let mean=0,mean2=0,count=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const q=4*((y0+y+dy)*w+x0+x+dx),v=lum(source,q);mean+=v;mean2+=v*v;count++;}mean/=count;const variance=Math.max(0,mean2/count-mean*mean);if(variance>6000){protectedStrands++;continue;}
 const next=Math.max(0,Math.min(a,Math.round((estimate+.045)*255)));if(next>=a-2)continue;out[k+3]=next;alphaChanged++;const na=next/255,regularizer=.12+.18*(1-na);
 for(let c=0;c<3;c++){const recovered=clamp((source[k+c]-(1-na)*source[bk+c])/Math.max(na,.16),0,255),value=recovered*(1-regularizer)+source[fk+c]*regularizer;if(Math.abs(out[k+c]-value)>1){out[k+c]=Math.round(value);rgbChanged++;}}
 }
 for(let i=0;i<n;i++){const k=4*i;if(rgba[k+3]<=5||rgba[k+3]>=250)if(out[k+3]!==rgba[k+3])throw Error("D6 modified definite alpha");}
 return {pixels:out,metrics:{alphaChanged,rgbChanged,protectedStrands,skipped,region:{x:x0,y:y0,width:rw,height:rh}}};
}

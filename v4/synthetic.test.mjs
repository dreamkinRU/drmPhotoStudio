function d9(src,w,h,opts={}){
 const t=Date.now(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>12000000||src.length!==w*h*4)throw Error('Unsupported dimensions (2px–12 MP)');
 const s=Math.min(1,420/Math.max(w,h)),W=Math.max(2,Math.round(w*s)),H=Math.max(2,Math.round(h*s)),N=W*H,rgb=new Float32Array(N*3),D=new Float32Array(N),U=new Float32Array(N),L=new Uint8Array(N);
 let P=new Float32Array(N),T=new Float32Array(N);
 const sq=(a,b,c,x,y,z)=>(a-x)**2+(b-y)**2+(c-z)**2;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let k=(y*W+x)*3,n=0;for(let j=Math.floor(y*h/H);j<Math.floor((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.floor((x+1)*w/W);i++){let p=(j*w+i)*4;for(let c=0;c<3;c++)rgb[k+c]+=src[p+c];n++;}for(let c=0;c<3;c++)rgb[k+c]/=n;}
 function colors(samples){let C=[samples[0].slice()];while(C.length<7&&C.length<samples.length){let best=-1,idx=0;for(let i=0;i<samples.length;i++){let d=Math.min(...C.map(b=>sq(...samples[i],...b)));if(d>best){best=d;idx=i;}}if(best<64)break;C.push(samples[idx].slice());}for(let it=0;it<5;it++){let sums=C.map(()=>[0,0,0,0]);for(const a of samples){let j=0,best=Infinity;for(let k=0;k<C.length;k++){let d=sq(...a,...C[k]);if(d<best){best=d;j=k;}}for(let c=0;c<3;c++)sums[j][c]+=a[c];sums[j][3]++;}C=C.map((a,j)=>sums[j][3]?sums[j].slice(0,3).map(v=>v/sums[j][3]):a);}return C;}
 function dist(i,C){let k=i*3,d=Infinity;for(const c of C)d=Math.min(d,sq(rgb[k],rgb[k+1],rgb[k+2],...c));return Math.sqrt(d/3);}
 const b=Math.max(1,Math.round(Math.min(W,H)*.045)),step=Math.max(1,Math.floor(Math.sqrt(N/5000))),bg=[],ranked=[];
 function sample(i){return Array.from(rgb.subarray(i*3,i*3+3));}
 for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step)if(x<b||y<b||x>=W-b||y>=H-b)bg.push(sample(y*W+x));
 for(let x=0;x<W;x+=step)bg.push(sample((H-1)*W+x));for(let y=0;y<H;y+=step)bg.push(sample(y*W+W-1));
 const B=colors(bg),center=(x,y)=>Math.exp(-5*(((x+.5)/W-.5)**2+((y+.5)/H-.5)**2));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;D[i]=dist(i,B);if(x>=b&&x<W-b&&y>=b&&y<H-b&&x%step===0&&y%step===0)ranked.push([D[i]*(.45+.55*center(x,y)),i]);}
 ranked.sort((a,b)=>b[0]-a[0]);const peak=ranked[0]?.[0]||0;if(peak<9)throw Error('No reliable foreground: insufficient color separation');
 const fg=ranked.slice(0,Math.max(12,Math.ceil(ranked.length*.20))).filter(a=>a[0]>Math.max(9,peak*.25)).map(a=>sample(a[1]));if(!fg.length)throw Error('No foreground seeds');
 const F=colors(fg),strength=clamp(Number(opts.sensitivity??50),0,100);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;U[i]=clamp((D[i]-dist(i,F))/24+(center(x,y)-.55)*.60+(strength-50)/65,-5,5);if(D[i]<6)U[i]=Math.min(U[i],-2.5);if(x===0||x===W-1||y===0||y===H-1)U[i]-=1.6;P[i]=1/(1+Math.exp(-U[i]));}
 function neighbors(i,fn){let x=i%W,y=(i/W)|0;if(x)fn(i-1);if(x<W-1)fn(i+1);if(y)fn(i-W);if(y<H-1)fn(i+W);}
 function weight(i,j){let a=i*3,b=j*3;return Math.exp(-sq(rgb[a],rgb[a+1],rgb[a+2],rgb[b],rgb[b+1],rgb[b+2])/2500);}
 for(let k=0;k<8;k++){for(let i=0;i<N;i++){let sum=0,ws=0;neighbors(i,j=>{let v=weight(i,j);sum+=v*(P[j]-.5);ws+=v;});T[i]=1/(1+Math.exp(-(U[i]+(ws?3.2*sum/ws:0))));}[P,T]=[T,P];}
 const seen=new Uint8Array(N),queue=new Int32Array(N),components=[];let total=0;
 for(let i=0;i<N;i++)if(P[i]>.52&&!seen[i]){let head=0,tail=1,score=0;queue[0]=i;seen[i]=1;while(head<tail){let p=queue[head++];score+=P[p]*(.65+.35*center(p%W,(p/W)|0));neighbors(p,j=>{if(!seen[j]&&P[j]>.52){seen[j]=1;queue[tail++]=j;}});}components.push({score,ids:queue.slice(0,tail)});}
 components.sort((a,b)=>b.score-a.score);if(!components.length)throw Error('No foreground component');
 for(const c of components)if(c.score>=components[0].score*.12&&c.ids.length>=Math.max(3,N*.0005))for(const i of c.ids){L[i]=1;total++;}
 if(total/N<.008||total/N>.96)throw Error('Ambiguous foreground coverage; adjust sensitivity');
 function nearest(kind){let dest=new Int32Array(N).fill(-1),head=0,tail=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){let i=y*W+x;if(L[i]!==kind)continue;let solid=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(L[(y+dy)*W+x+dx]!==kind)solid=false;if(solid){dest[i]=i;queue[tail++]=i;}}while(head<tail){let p=queue[head++];neighbors(p,j=>{if(dest[j]<0){dest[j]=dest[p];queue[tail++]=j;}});}return dest;}
 const nf=nearest(1),nb=nearest(0),out=new Uint8ClampedArray(src),linear=new Float32Array(256);let opaque=0,soft=0,transparent=0;
 for(let i=0;i<256;i++){let a=i/255;linear[i]=a<=.04045?a/12.92:((a+.055)/1.055)**2.4;}
 const lin=v=>linear[clamp(Math.round(v),0,255)],gamma=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=clamp((x+.5)*W/w-.5,0,W-1),v=clamp((y+.5)*H/h-.5,0,H-1),X=Math.round(u),Y=Math.round(v),i=Y*W+X,p=(y*w+x)*4,fi=nf[i],bi=nb[i],other=L[i]?bi:fi,a=L[i];
 if(fi>=0&&bi>=0&&Math.hypot(X-other%W,Y-Math.floor(other/W))<=4){let fk=fi*3,bk=bi*3,fr=lin(rgb[fk]),fg=lin(rgb[fk+1]),fb=lin(rgb[fk+2]),br=lin(rgb[bk]),bg=lin(rgb[bk+1]),bb=lin(rgb[bk+2]),cr=linear[src[p]],cg=linear[src[p+1]],cb=linear[src[p+2]],dr=fr-br,dg=fg-bg,db=fb-bb,den=dr*dr+dg*dg+db*db,proj=den>1e-5?clamp(((cr-br)*dr+(cg-bg)*dg+(cb-bb)*db)/den,0,1):P[i],res=(cr-br-proj*dr)**2+(cg-bg-proj*dg)**2+(cb-bb-proj*db)**2,conf=den/(den+.02+4*res);
 let x0=Math.floor(u),y0=Math.floor(v),x1=Math.ceil(u),y1=Math.ceil(v),dx=u-x0,dy=v-y0,prior=(L[y0*W+x0]*(1-dx)+L[y0*W+x1]*dx)*(1-dy)+(L[y1*W+x0]*(1-dx)+L[y1*W+x1]*dx)*dy;
 a=clamp(conf*proj+(1-conf)*prior,0,1);if(a<.018)a=0;if(a>.982)a=1;
 if(opts.rgbLock===false&&a>.06&&a<.995){let k=Math.min(.75,conf);out[p]=src[p]*(1-k)+gamma(clamp((cr-(1-a)*br)/a,0,1))*k;out[p+1]=src[p+1]*(1-k)+gamma(clamp((cg-(1-a)*bg)/a,0,1))*k;out[p+2]=src[p+2]*(1-k)+gamma(clamp((cb-(1-a)*bb)/a,0,1))*k;}}
 out[p+3]=Math.round(a*src[p+3]);if(out[p+3]===0)transparent++;else if(out[p+3]===255)opaque++;else soft++;}
 return {pixels:out,metrics:{width:w,height:h,analysisWidth:W,analysisHeight:H,foregroundFraction:total/N,opaque,soft,transparent,ms:Date.now()-t,engine:'D9 mathematical candidate'}};
}
function synthetic(){
 const w=256,h=192,data=new Uint8ClampedArray(w*h*4),truth=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let p=y*w+x,a=Math.max(0,Math.min(1,(1-Math.hypot((x-129)/68,(y-98)/75))*44));truth[p]=a;let bg=[34+Math.round(y/20),146+Math.round(x/40),185],fg=[188,62,47];for(let c=0;c<3;c++)data[p*4+c]=a*fg[c]+(1-a)*bg[c];data[p*4+3]=255;}
 const {pixels,metrics}=d9(data,w,h);let inter=0,union=0,rgbDiff=0,mae=0;for(let i=0;i<w*h;i++){let p=pixels[4*i+3]/255;inter+=p>=.5&&truth[i]>=.5?1:0;union+=p>=.5||truth[i]>=.5?1:0;mae+=Math.abs(p-truth[i]);for(let c=0;c<3;c++)if(pixels[4*i+c]!==data[4*i+c])rgbDiff++;}
 const iou=inter/union;let rejected=false;try{d9(new Uint8ClampedArray(w*h*4).fill(127),w,h);}catch(e){rejected=true;}return {iou,alphaMAE:mae/(w*h),rgbDiff,uniformRejected:rejected,metrics};
}
const r=synthetic();console.log(JSON.stringify(r,null,2));if(r.iou<.92||r.rgbDiff||!r.metrics.soft||!r.uniformRejected)process.exitCode=1;

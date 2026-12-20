/* D20: independent full-frame, seeded graph candidate. No model or external dependencies.
 * The face anchor is a heuristic, not a semantic detector. All engines share the
 * same image-specific seeds; agreement is not a probability of correctness. */
function d20Fusion(src,w,h,base,opts={}){
 const start=performance.now(), clamp=(v,l=0,r=1)=>Math.max(l,Math.min(r,v));
 const scale=Math.min(1,210/Math.max(w,h)), W=Math.max(2,Math.round(w*scale)),H=Math.max(2,Math.round(h*scale)),N=W*H;
 const R=new Float32Array(N*3), A=new Float32Array(N), warm=new Uint8Array(N), lum=new Float32Array(N);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,n=0;
  for(let yy=Math.floor(y*h/H);yy<Math.floor((y+1)*h/H);yy++)for(let xx=Math.floor(x*w/W);xx<Math.floor((x+1)*w/W);xx++){let p=(yy*w+xx)*4;for(let c=0;c<3;c++)R[3*i+c]+=src[p+c];A[i]+=base[p+3]/255;n++;}
  for(let c=0;c<3;c++)R[3*i+c]/=n;A[i]/=n;let [r,g,b]=R.subarray(3*i,3*i+3);lum[i]=.2126*r+.7152*g+.0722*b;
  warm[i]=+(r>68&&r<249&&r-g>10&&r-b>19&&r-g>Math.max(9,(g-b)*.72)&&r-b<125&&g>b-9);
 }
 const nb=(i,f)=>{let x=i%W;if(x)f(i-1);if(x<W-1)f(i+1);if(i>=W)f(i-W);if(i<N-W)f(i+W);};
 const cd=(i,j)=>{let p=i*3,q=j*3;return (R[p]-R[q])**2+(R[p+1]-R[q+1])**2+(R[p+2]-R[q+2])**2;};
 const q=new Int32Array(N),seen=new Uint8Array(N),closed=new Uint8Array(N),tmp=new Uint8Array(N);
 function morph(a,b,d){for(let i=0;i<N;i++){let x=i%W,y=(i/W)|0,v=1-d;for(let dy=-1;dy<=1&&v!==d;dy++)for(let dx=-1;dx<=1;dx++){let X=x+dx,Y=y+dy;if(X>=0&&X<W&&Y>=0&&Y<H&&a[Y*W+X]===d){v=d;break;}}b[i]=v;}}
 morph(warm,tmp,1);morph(tmp,closed,0);
 const anchors=[];
 for(let i=0;i<N;i++)if(closed[i]&&!seen[i]){
  let s=0,t=1,x0=W,x1=0,y0=H,y1=0,sx=0,sy=0,skin=0;q[0]=i;seen[i]=1;
  while(s<t){let j=q[s++],x=j%W,y=(j/W)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sx+=x;sy+=y;skin+=warm[j];nb(j,k=>{if(closed[k]&&!seen[k]){seen[k]=1;q[t++]=k;}});}
  let ww=x1-x0+1,hh=y1-y0+1,cx=sx/t,cy=sy/t;
  if(t<N*.0018||t>N*.13||ww<W*.065||ww>W*.47||hh<H*.045||hh>H*.40||ww/hh<.40||ww/hh>1.8||cx<W*.10||cx>W*.90||cy<H*.12||cy>H*.90||skin/t<.48||t/(ww*hh)<.36)continue;
  // Distinct hair/eye/edge evidence relative to surrounding skin, not merely warm color.
  let edge=0,dark=0,cnt=0,skinL=0;for(let k=0;k<t;k++)skinL+=lum[q[k]];skinL/=t;
  for(let y=Math.max(0,Math.floor(y0-hh*.48));y<=Math.min(H-1,Math.floor(y0+hh*.72));y++)for(let x=Math.max(0,Math.floor(cx-ww*.66));x<=Math.min(W-1,Math.ceil(cx+ww*.66));x++){let j=y*W+x;cnt++;dark+=+(lum[j]<skinL-26);if(x+1<W)edge+=Math.min(50,Math.abs(lum[j]-lum[j+1]));}
  const contrast=dark/Math.max(1,cnt),texture=edge/Math.max(1,cnt);
  if(contrast<.035||texture<1.6)continue;
  let score=Math.sqrt(t/N)*Math.min(1,contrast/.15)*Math.min(1,texture/5)*Math.exp(-1.5*((cx/W-.5)**2));
  const fh=Math.min(hh,ww*1.37),fy=y0+fh*.55;
  anchors.push({x:cx,y:fy,x0,x1,y0,y1,w:ww,h:fh,score:score*(cy/H>.85?.75:1),contrast,texture});
 }
 anchors.sort((a,b)=>b.score-a.score);
 const detail={anchors:anchors.slice(0,4),candidates:[],changed:0,added:0,removed:0,selected:'D18',ms:0};
 const done=(reason,pixels=base)=>{detail.reason=reason;detail.ms=Math.round(performance.now()-start);return {pixels,metrics:detail};};
 if(!anchors.length)return done('no full-frame anchor');
 const a=anchors[0];
 // No vertical-position gate: evaluate every reliable independent single anchor.
 if(!opts.d20Trial&&(a.score<.024||anchors.some((b,i)=>i>0&&b.score>a.score*.85&&Math.abs(b.x-a.x)>a.w*.9&&Math.abs(b.y-a.y)<a.h*.65)))return done('ambiguous or weak independent anchor');
 const prior=new Float32Array(N),seed=new Int8Array(N),texture=new Float32Array(N);
 let seedF=[],seedB=[],topLeak=0,topN=0,torsoLoss=0,torsoN=0;
 for(let i=0;i<N;i++){let x=i%W,y=(i/W)|0,dx=Math.abs(x-a.x),dy=y-a.y, width=a.w*(.68+1.9*clamp((dy-a.h*.30)/(a.h*1.25)));let head= ((x-a.x)/(a.w*.68))**2+((y-(a.y-a.h*.09))/(a.h*.93))**2;
  let p=dy<-a.h*.9?.01:dy<a.h*.45?clamp(1.13-head,.02,.99):clamp(1.18-dx/Math.max(1,width),.035,.97);
  // Broad arm envelope allows lateral foreground below the shoulders.
  if(dy>a.h*.85)p=Math.max(p,.34*clamp((dy-a.h*.6)/(a.h*.7)));
  prior[i]=p;let sum=0,cnt=0;nb(i,j=>{sum+=Math.sqrt(cd(i,j)/3);cnt++;});texture[i]=sum/Math.max(1,cnt);
  const coreHead=head<.40&&warm[i],coreBody=dy>a.h*.72&&dy<a.h*2.35&&dx<a.w*.32;
  const upper=y<a.y0-a.h*.72,outer=dy<a.h*.36&&dx>a.w*1.42;
  if(upper||outer){seed[i]=-1;seedB.push(i);if(upper){topLeak+=A[i];topN++;}}
  else if(coreHead||coreBody){seed[i]=1;seedF.push(i);if(coreBody){torsoLoss+=1-A[i];torsoN++;}}
 }
 if(seedF.length<N*.003||seedB.length<N*.035)return done('insufficient independent seeds');
 detail.seedForeground=seedF.length;detail.seedBackground=seedB.length;detail.topLeak=topLeak/Math.max(1,topN);detail.torsoLoss=torsoLoss/Math.max(1,torsoN);

 // Appearance distribution: deterministic image-local k-means prototypes (RGB + local texture).
 function fit(list){let pts=list.filter((_,i)=>i%Math.max(1,Math.ceil(list.length/1800))===0),cent=[pts[0]].map(i=>[R[3*i],R[3*i+1],R[3*i+2],texture[i]*.7]);
  const dist=(i,c)=>(R[3*i]-c[0])**2+(R[3*i+1]-c[1])**2+(R[3*i+2]-c[2])**2+(texture[i]*.7-c[3])**2;
  while(cent.length<10){let idx=-1,best=0;for(let i of pts){let z=Infinity;for(let c of cent)z=Math.min(z,dist(i,c));if(z>best){best=z;idx=i;}}if(idx<0||best<180)break;cent.push([R[3*idx],R[3*idx+1],R[3*idx+2],texture[idx]*.7]);}
  for(let t=0;t<5;t++){let sums=cent.map(()=>[0,0,0,0,0]);for(let i of pts){let k=0,b=Infinity;for(let j=0;j<cent.length;j++){let d=dist(i,cent[j]);if(d<b){b=d;k=j;}}let s=sums[k];s[0]+=R[3*i];s[1]+=R[3*i+1];s[2]+=R[3*i+2];s[3]+=texture[i]*.7;s[4]++;}for(let j=0;j<cent.length;j++)if(sums[j][4])cent[j]=sums[j].slice(0,4).map(v=>v/sums[j][4]);}
  return i=>{let v=Infinity;for(let c of cent)v=Math.min(v,dist(i,c));return Math.sqrt(v/3);};
 }
 const df=fit(seedF),db=fit(seedB),unary=new Float32Array(N),degree=new Float32Array(N),adj=new Int32Array(N*4).fill(-1),weights=new Float32Array(N*4);
 for(let i=0;i<N;i++){let f=df(i),b=db(i),p=prior[i],color=clamp(.5+(b-f)/Math.max(22,(b+f)*.8));unary[i]=clamp(.68*color+.32*p+(A[i]-.5)*.10);
  let k=i*4;nb(i,j=>{let v=.002+Math.exp(-cd(i,j)/1100-Math.abs(texture[i]-texture[j])/16);adj[k]=j;weights[k++]=v;degree[i]+=v;});
 }
 // D19.1: low-frequency normalized graph Laplacian embedding by orthogonal iteration.
 const roots=Float64Array.from(degree,Math.sqrt), modes=[];
 const norm=v=>{let s=0;for(let x of v)s+=x*x;s=Math.sqrt(s)||1;for(let i=0;i<N;i++)v[i]/=s;};
 norm(roots);
 function orth(v){for(let u of [roots,...modes]){let dot=0;for(let i=0;i<N;i++)dot+=u[i]*v[i];for(let i=0;i<N;i++)v[i]-=dot*u[i];}norm(v);}
 for(let k=0;k<3;k++){let v=Float64Array.from({length:N},(_,i)=>(k===0?unary[i]-.5:k===1?i%W/W-.5:Math.floor(i/W)/H-.5)*Math.sqrt(degree[i])),t=new Float64Array(N);orth(v);
  for(let it=0;it<32;it++){for(let i=0;i<N;i++){let s=0;for(let z=i*4;z<i*4+4;z++){let j=adj[z];if(j>=0)s+=weights[z]*v[j]/Math.sqrt(degree[i]*degree[j]);}t[i]=.5*(v[i]+s);}orth(t);[v,t]=[t,v];}modes.push(v);}
 const means=[seedB,seedF].map(list=>modes.map(v=>list.reduce((s,i)=>s+v[i]/Math.sqrt(degree[i]),0)/list.length));
 const spectral=new Float32Array(N);
 for(let i=0;i<N;i++){let b=0,f=0;for(let k=0;k<modes.length;k++){let v=modes[k][i]/Math.sqrt(degree[i]);b+=(v-means[0][k])**2;f+=(v-means[1][k])**2;}spectral[i]=clamp(.58*unary[i]+.42*b/Math.max(1e-12,b+f));}
 // D19.2: Dirichlet random walker with a small unary/Tikhonov term, PCG solver.
 const p=unary.slice(),r=new Float64Array(N),z=new Float64Array(N),d=new Float64Array(N),ap=new Float64Array(N),rhs=new Float64Array(N),diag=new Float64Array(N);
 for(let i=0;i<N;i++){if(seed[i]){p[i]=+(seed[i]>0);continue;}let lam=.10*degree[i]+.015;diag[i]=degree[i]+lam;rhs[i]=lam*unary[i];for(let e=i*4;e<i*4+4;e++){let j=adj[e];if(j>=0&&seed[j]>0)rhs[i]+=weights[e];}}
 function mul(v,out){for(let i=0;i<N;i++){if(seed[i]){out[i]=0;continue;}let a=diag[i]*v[i];for(let e=i*4;e<i*4+4;e++){let j=adj[e];if(j>=0&&!seed[j])a-=weights[e]*v[j];}out[i]=a;}}
 mul(p,ap);let rz=0,bnorm=0;for(let i=0;i<N;i++)if(!seed[i]){r[i]=rhs[i]-ap[i];z[i]=r[i]/diag[i];d[i]=z[i];rz+=r[i]*z[i];bnorm+=rhs[i]**2;}
 let it=0,rel=Infinity;for(;it<95&&rz>1e-16;it++){mul(d,ap);let den=0;for(let i=0;i<N;i++)den+=d[i]*ap[i];if(den<=1e-18)break;let alpha=rz/den,rr=0,next=0;for(let i=0;i<N;i++)if(!seed[i]){p[i]+=alpha*d[i];r[i]-=alpha*ap[i];z[i]=r[i]/diag[i];rr+=r[i]**2;next+=r[i]*z[i];}rel=Math.sqrt(rr/Math.max(1e-12,bnorm));if(rel<1e-5)break;let beta=next/rz;for(let i=0;i<N;i++)d[i]=z[i]+beta*d[i];rz=next;}
 detail.walker={iterations:it+1,relativeResidual:rel};
 // D19.3: two multi-source geodesic distance transforms with color/edge traversal cost.
 function geo(kind){const ds=new Float32Array(N).fill(Infinity),heap=[],vals=[];
  function push(i,v){let k=heap.length;heap.push(i);vals.push(v);while(k){let j=(k-1)>>1;if(vals[j]<=v)break;heap[k]=heap[j];vals[k]=vals[j];k=j;}heap[k]=i;vals[k]=v;}
  function pop(){let i=heap[0],v=vals[0],j=heap.pop(),a=vals.pop();if(heap.length){let k=0;while(k*2+1<heap.length){let b=k*2+1;if(b+1<heap.length&&vals[b+1]<vals[b])b++;if(vals[b]>=a)break;heap[k]=heap[b];vals[k]=vals[b];k=b;}heap[k]=j;vals[k]=a;}return [i,v];}
  for(let i of kind>0?seedF:seedB){ds[i]=0;push(i,0);}while(heap.length){let [i,v]=pop();if(v>ds[i]+.001)continue;for(let e=i*4;e<i*4+4;e++){let j=adj[e];if(j<0||seed[j]===-kind)continue;let prob=kind>0?unary[j]:1-unary[j],cost=1+Math.sqrt(cd(i,j))/15+4*(1-prob)**2,nd=v+cost;if(nd+.0001<ds[j]){ds[j]=nd;push(j,ds[j]);}}}return ds;
 }
 const gf=geo(1),gb=geo(-1),g=new Float32Array(N),fused=new Float32Array(N);
 for(let i=0;i<N;i++){g[i]=seed[i]?+(seed[i]>0):!Number.isFinite(gb[i])?1:!Number.isFinite(gf[i])?0:gb[i]/Math.max(1e-6,gf[i]+gb[i]);fused[i]=.20*spectral[i]+.43*clamp(p[i])+.37*g[i];}
 // D19.5: evaluate independent candidate contours against anchor, appearance, spatial and boundary evidence.
 // Keep only connected foreground components containing an actual foreground seed.
 function mask(field,threshold,conservative=false){let m=new Uint8Array(N);for(let i=0;i<N;i++)m[i]=seed[i]&&!(conservative&&seed[i]<0&&Math.floor(i/W)>=a.y0-a.h*.72)?+(seed[i]>0):+(field[i]>=threshold);seen.fill(0);for(let i=0;i<N;i++)if(m[i]&&!seen[i]){let s=0,t=1,has=false;q[0]=i;seen[i]=1;while(s<t){let j=q[s++];has||=seed[j]===1;nb(j,k=>{if(m[k]&&!seen[k]){seen[k]=1;q[t++]=k;}});}if(!has)for(let k=0;k<t;k++)m[q[k]]=0;}return m;}
 function score(m){let un=0,edge=0,area=0,miss=0,leak=0;for(let i=0;i<N;i++){area+=m[i];if(seed[i]===1)miss+=1-m[i];if(seed[i]===-1)leak+=m[i];un+=m[i]?1-unary[i]:unary[i];for(let e=i*4;e<i*4+4;e++){let j=adj[e];if(j>i&&m[i]!==m[j])edge+=weights[e];}}return {energy:(un+edge*.65+miss*8+leak*5)/N,area:area/N,miss,leak};}
 const old=Uint8Array.from(A,x=>+(x>=.5)),oldScore=score(old);
 // Anchor-preserving fusion: keep the credible silhouette already present below the
 // anchor; use graph consensus only where the previous mask is contradicted.
 const hybrid=fused.slice();for(let i=0;i<N;i++){let x=i%W,y=(i/W)|0,dx=Math.abs(x-a.x),dy=y-a.y;
  if(seed[i])continue;
  const near=dy<a.h*.45?dx<a.w*.90&&y>=a.y0-a.h*.72:dx<a.w*(1.15+1.9*clamp((dy-a.h*.35)/a.h))||warm[i];
  if(old[i]&&near&&(unary[i]>.18||p[i]>.33||g[i]>.38||(dy<a.h*.45&&dx<a.w*.90)))hybrid[i]=Math.max(hybrid[i],.78);
  if(!old[i]&&dy>a.h*.42&&dx<a.w*.55&&p[i]>.40&&g[i]>.43)hybrid[i]=Math.max(hybrid[i],.66);
 }

 const anchored=Float32Array.from(A,(v,i)=>{let y=(i/W)|0;return y<a.y0-a.h*.72?0:v;});
 const topOnly=Uint8Array.from(anchored,x=>+(x>=.5));
 let candidates=[['top-only',anchored,.50],['anchored-baseline',anchored,.50],['spectral',spectral,.56],['random-walker',p,.52],['geodesic',g,.52],['fusion',hybrid,.53],['consensus',fused,.53]].map(([name,field,threshold])=>{let m=name==='top-only'?topOnly:mask(field,threshold,name==='anchored-baseline');let s=score(m),loss=0,protectedN=0;for(let i=0;i<N;i++){let x=i%W,y=(i/W)|0;if(old[i]&&y>=a.y0-a.h*.66&&Math.abs(x-a.x)<a.w*(y<a.y+a.h*.5?.95:2.6)&&unary[i]>.18){protectedN++;loss+=1-m[i];}}return {name,m,...s,protectedLoss:loss/Math.max(1,protectedN),rank:s.energy+.48*loss/Math.max(1,protectedN)};});
 detail.baseline=oldScore;detail.candidates=candidates.map(({m,...x})=>x);
 candidates.sort((a,b)=>a.rank-b.rank);
 let best=opts.d20Trial&&opts.d20Trial!=='auto'?candidates.find(c=>c.name===opts.d20Trial):candidates.find(c=>c.area>.045&&c.area<.86&&c.protectedLoss<(opts.fusionProtectedLoss??.13));
 if(!best||(!opts.d20Trial&&best.rank>=oldScore.energy))return done('baseline retained: no sufficient evidence gain');
 // D20 topology: close small enclosed dropouts in the recovered silhouette.
 const holes=new Uint8Array(N);seen.fill(0);let filled=0;for(let i=0;i<N;i++)if(!best.m[i]&&!seen[i]){let h0=0,t0=1,border=false,forbidden=false,oldSupport=0;q[0]=i;seen[i]=1;while(h0<t0){let j=q[h0++],x=j%W,y=j/W|0;border||=x===0||x===W-1||y===0||y===H-1;forbidden||=seed[j]<0;oldSupport+=old[j];nb(j,k=>{if(!best.m[k]&&!seen[k]){seen[k]=1;q[t0++]=k;}});}if(!border&&!forbidden&&t0<N*.018&&(t0<N*.003||oldSupport/t0>.12)){for(let j=0;j<t0;j++){best.m[q[j]]=1;holes[q[j]]=1;}filled+=t0;}}
 const bridge=best.m.slice();for(let y=Math.max(0,Math.ceil(a.y+a.h*.7));y<H;y++)for(let x=0;x<W;){if(best.m[y*W+x]){x++;continue;}let l=x;while(x<W&&!best.m[y*W+x])x++;if(l===0||x===W||x-l>Math.max(3,Math.round(a.w*.9)))continue;let valid=true;for(let j=l;j<x;j++)if(seed[y*W+j]<0)valid=false;if(valid)for(let j=l;j<x;j++){bridge[y*W+j]=1;holes[y*W+j]=1;filled++;}}best.m.set(bridge);
 detail.filledCells=filled;
 // D19.4: native Bayesian alpha MAP on an uncertain band, with local Gaussian
 // appearance samples and spatial prior. Hard interiors are never softened.
 const nearest=(kind)=>{let ids=new Int32Array(N).fill(-1),dd=new Uint16Array(N).fill(65535),s=0,t=0;for(let i=0;i<N;i++)if(best.m[i]===kind){let solid=true;nb(i,j=>{if(best.m[j]!==kind)solid=false;});if(solid){ids[i]=i;dd[i]=0;q[t++]=i;}}while(s<t){let i=q[s++];nb(i,j=>{if(ids[j]<0){ids[j]=ids[i];dd[j]=dd[i]+1;q[t++]=j;}});}return {ids,dd};};
 const F=nearest(1),B=nearest(0),out=base.slice(),map=new Map(),interiorRepair=new Uint8Array(N);
 for(let i=0;i<N;i++)if(best.m[i]&&B.dd[i]>=2){let X=i%W,Y=i/W|0;for(let dy=-2;dy<=2&&!interiorRepair[i];dy++)for(let dx=-2;dx<=2;dx++){let x=X+dx,y=Y+dy;if(x<0||x>=W||y<0||y>=H)continue;let j=y*W+x;if(best.m[j]&&!old[j]){interiorRepair[i]=1;break;}}}let changed=0,added=0,removed=0,soft=0;
 const gauss=(i,kind)=>{let key=i*2+kind,got=map.get(key);if(got)return got;let x=i%W,y=(i/W)|0,mu=[0,0,0],v=[0,0,0],n=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let X=x+dx,Y=y+dy;if(X<0||X>=W||Y<0||Y>=H)continue;let j=Y*W+X;if(best.m[j]!==kind)continue;let wt=Math.exp(-(dx*dx+dy*dy)/5);n+=wt;for(let c=0;c<3;c++){let a=R[j*3+c]/255;mu[c]+=wt*a;v[c]+=wt*a*a;}}if(!n)return null;for(let c=0;c<3;c++){mu[c]/=n;v[c]=Math.max(.0005,v[c]/n-mu[c]*mu[c]);}got={mu,v};map.set(key,got);return got;};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=Math.min(H-1,Math.floor((y+.5)*H/h))*W+Math.min(W-1,Math.floor((x+.5)*W/w)),j=(y*w+x)*4,v=best.m[i],fi=F.ids[i],bi=B.ids[i];
  if(Math.floor(i/W)<a.y0-a.h*.72){v=0;let alpha=0;if(base[j+3]){changed++;removed++;}out[j+3]=alpha;continue;}
  if(old[i]===best.m[i]&&interiorRepair[i]&&base[j+3]<src[j+3]){out[j+3]=src[j+3];changed++;added++;continue;}
  if(old[i]===best.m[i]&&(Math.max(F.dd[i],B.dd[i])>2||base[j+3]===0||base[j+3]===255)){out[j+3]=base[j+3];soft+=+(base[j+3]>0&&base[j+3]<255);continue;}
  if(!holes[i]&&opts.hair!==false&&fi>=0&&bi>=0&&Math.max(F.dd[i],B.dd[i])<=2){let f=gauss(fi,1),b=gauss(bi,0);if(f&&b){let e=Infinity,aa=v,priorA=clamp(.5+(B.dd[i]-F.dd[i])*.21);for(let k=0;k<=16;k++){let t=k/16,s=(t-priorA)**2*2;for(let c=0;c<3;c++){let variance=t*t*f.v[c]+(1-t)**2*b.v[c]+.001,delta=src[j+c]/255-t*f.mu[c]-(1-t)*b.mu[c];s+=delta*delta/variance+Math.log(variance);}if(s<e){e=s;aa=t;}}v=aa;}}
  if(old[i]===best.m[i])v=.7*base[j+3]/255+.3*v;if(old[i]!==best.m[i]&&!holes[i]&&(v===0||v===1)){let u=clamp((x+.5)*W/w-.5,0,W-1),t=clamp((y+.5)*H/h-.5,0,H-1),X=Math.floor(u),Y=Math.floor(t),xx=Math.ceil(u),yy=Math.ceil(t),dx=u-X,dy=t-Y;v=(best.m[Y*W+X]*(1-dx)+best.m[Y*W+xx]*dx)*(1-dy)+(best.m[yy*W+X]*(1-dx)+best.m[yy*W+xx]*dx)*dy;}let alpha=Math.round(v*src[j+3]);if(alpha!==base[j+3]){changed++;added+=+(alpha>base[j+3]);removed+=+(alpha<base[j+3]);}soft+=+(alpha>0&&alpha<255);out[j+3]=alpha;
 }
 detail.selected=best.name;detail.changed=changed;detail.added=added;detail.removed=removed;detail.soft=soft;return done('candidate selected',out);
}

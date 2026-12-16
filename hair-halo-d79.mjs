// D7.9: local background plane, robust mixture estimate, connected strand veto.
// Alpha-only relative to D7.2; previous engines remain untouched.
import {LAB_PRESETS,normalizeLabSettings} from "./hair-lab.mjs";
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const offsets=[];
for(let dy=-28;dy<=28;dy+=2)for(let dx=-28;dx<=28;dx+=2)if(dx||dy)offsets.push([dx,dy,dx*dx+dy*dy]);
offsets.sort((a,b)=>a[2]-b[2]);
const dirs=[[1,0],[0,1],[1,1],[1,-1]];
const dist=(a,b)=>a.reduce((s,v,c)=>s+(v-b[c])**2,0);
function solve(m,v){
 const a=m.map((r,i)=>[...r,v[i]]);
 for(let j=0;j<3;j++){let p=j;for(let i=j+1;i<3;i++)if(Math.abs(a[i][j])>Math.abs(a[p][j]))p=i;
 if(Math.abs(a[p][j])<1e-8)return null;[a[p],a[j]]=[a[j],a[p]];const q=a[j][j];for(let k=j;k<4;k++)a[j][k]/=q;for(let i=0;i<3;i++)if(i!==j){const t=a[i][j];for(let k=j;k<4;k++)a[i][k]-=t*a[j][k];}}
 return a.map(r=>r[3]);
}
function fitBackground(samples){
 const m=Array.from({length:3},()=>[0,0,0]),v=Array.from({length:3},()=>[0,0,0]);let total=0,mean=[0,0,0];
 for(const p of samples){const z=[1,p.dx/16,p.dy/16],w=1/(4+p.d);total+=w;for(let c=0;c<3;c++){mean[c]+=w*p.rgb[c];for(let j=0;j<3;j++)v[c][j]+=w*z[j]*p.rgb[c];}for(let j=0;j<3;j++)for(let k=0;k<3;k++)m[j][k]+=w*z[j]*z[k];}
 mean=mean.map(x=>x/total);m[1][1]+=.05*total;m[2][2]+=.05*total;
 const coeff=v.map(q=>solve(m,q));const predict=(dx,dy)=>coeff.every(Boolean)?coeff.map(r=>clamp(r[0]+r[1]*dx/16+r[2]*dy/16,0,255)):mean;
 let error=0;for(const p of samples)error+=dist(p.rgb,predict(p.dx,p.dy))/(4+p.d);
 return {rgb:predict(0,0),predict,error:Math.sqrt(error/(3*total))};
}
export function prepareResidualLab(base,source,g,l,w,h,roi){
 const n=w*h,{x,y,width,height}=roi;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||n<1||n>20000000||base.length!==4*n||source.length!==4*n||g.length!==6||l.length!==6||x<0||y<0||width<1||height<1||x+width>w||y+height>h||g.some(m=>m.length!==n)||l.some(m=>m.length!==width*height))throw RangeError("D7.9 dimensions");
 const candidates=[];let protectedSemantic=0,protectedOpaque=0,protectedStrands=0,uncertain=0;const rgb=i=>[source[4*i],source[4*i+1],source[4*i+2]];
 for(let Y=y;Y<y+height;Y++)for(let X=x;X<x+width;X++){
 const i=Y*w+X,k=4*i,j=(Y-y)*width+X-x,a=base[k+3];
 if(a<=8||a>=250){protectedOpaque++;continue;}
 if(Math.max(g[2][i],g[3][i],g[4][i],g[5][i],l[2][j],l[3][j],l[4][j],l[5][j])>38){protectedSemantic++;continue;}
 const hair=g[1][i]/255,back=l[0][j]/255,lh=l[1][j]/255;
 if(back<.54||lh>.42||Math.max(hair,lh)<.045||hair>.88&&a>150)continue;
 const bg=[],fg=[];
 for(const [dx,dy,d] of offsets){const xx=X+dx,yy=Y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;const q=yy*w+xx,alpha=base[4*q+3];
 if(bg.length<12&&alpha<=8&&g[0][q]>200)bg.push({dx,dy,d,rgb:rgb(q)});
 if(fg.length<5&&alpha>=250&&g[1][q]>185)fg.push(rgb(q));
 if(bg.length>=12&&fg.length>=5)break;}
 if(bg.length<6||fg.length<2){uncertain++;continue;}
 const model=fitBackground(bg);if(model.error>16){uncertain++;continue;}
 const b=model.rgb,s=rgb(i),est=[];
 for(const f of fg){const axis=f.map((v,c)=>v-b[c]),den=axis.reduce((sum,v)=>sum+v*v,0);if(den<1200)continue;const t=clamp(s.reduce((sum,v,c)=>sum+(v-b[c])*axis[c],0)/den);const err=dist(s,b.map((v,c)=>v+t*axis[c]));if(err<=Math.max(300,den*.07))est.push(t);}
 if(est.length<2){uncertain++;continue;}est.sort((a,b)=>a-b);
 const upper=est[Math.floor(est.length*.75)],lower=est[0];if(upper-lower>.20){uncertain++;continue;}
 // Conservative upper estimate plus uncertainty allowance. No automatic hard zero.
 const target=Math.min(a,Math.max(9,Math.ceil(255*(upper+.025+model.error/200))));
 if(a-target<7)continue;
 const contrast=(xx,yy)=>{if(xx<0||yy<0||xx>=w||yy>=h)return null;return Math.sqrt(dist(rgb(yy*w+xx),model.predict(xx-X,yy-Y)));};
 const center=contrast(X,Y);let ridge=0,connected=0;
 for(const [dx,dy] of dirs){const left=contrast(X-dy,Y+dx),right=contrast(X+dy,Y-dx);if(left===null||right===null)continue;
 const prominence=clamp((center-Math.max(left,right))/24);if(prominence<.2)continue;
 let count=0;for(const sign of [-1,1])for(let t=1;t<=5;t++){const xx=X+sign*t*dx,yy=Y+sign*t*dy,cv=contrast(xx,yy);if(cv===null||cv<Math.max(10,center*.48)||base[4*(yy*w+xx)+3]<9)break;count++;}
 ridge=Math.max(ridge,prominence);connected=Math.max(connected,prominence*clamp(count/3));}
 const strand=Math.max(connected,ridge*.6,lh,hair*.28);
 if(connected>.48||strand>.65){protectedStrands++;continue;}
 const conf=back*(1-lh)*clamp(1-model.error/22)*clamp(1-(upper-lower)*2);
 candidates.push({k,a,target,conf,strand,back,excess:a-target});
 }
 return {base:new Uint8ClampedArray(base),candidates,w,h,protectedSemantic,protectedOpaque,protectedStrands,uncertain};
}
function evaluate(p,input,materialize){
 const t=performance.now(),s=normalizeLabSettings(input,false),pixels=materialize?new Uint8ClampedArray(p.base):null;
 let alphaChanged=0,alphaRemoved=0,haloResidual=0,benefit=0,risk=0;
 for(const c of p.candidates){let removed=0;if(c.conf>=.65-.3*s.sensitivity/100){
 const strength=clamp(s.cleanup/100*(.65+.35*s.alpha/100)*(1+.4*s.dehalo/100)*c.conf*(1+.1*s.spatial/100)*clamp(1-c.strand*(1+1.6*s.strandProtection/100)));
 removed=Math.min(c.excess,Math.round(c.excess*strength));}
 if(removed){alphaChanged++;alphaRemoved+=removed;if(pixels)pixels[c.k+3]=c.a-removed;}
 haloResidual+=(c.excess-removed)*c.conf;benefit+=removed*c.conf;risk+=removed*c.strand;
 }
 return {pixels,metrics:{engine:"D7.9",alphaChanged,rgbChanged:0,alphaRemoved,haloResidual:Math.round(haloResidual),strandLossProxy:Math.round(risk),proxyScore:Math.round(benefit-2.8*risk-.04*alphaChanged),protectedSemantic:p.protectedSemantic,protectedOpaque:p.protectedOpaque,protectedStrands:p.protectedStrands,uncertain:p.uncertain,candidates:p.candidates.length,ms:performance.now()-t}};
}
export function renderResidualLab(p,s=LAB_PRESETS.balanced){return evaluate(p,s,true);}
export async function optimizeResidualLab(p,{onProgress,signal}={}){
 const b=LAB_PRESETS.balanced,scored=[];
 const run=async(settings,i)=>{if(signal?.aborted)throw Error("Cancelled");const s=normalizeLabSettings(settings,false),r=evaluate(p,s,false);scored.push({settings:s,score:r.metrics.proxyScore,metrics:r.metrics});onProgress?.(i+1,40);if((i+1)%4===0)await new Promise(r=>typeof requestAnimationFrame==="function"?requestAnimationFrame(r):r());};
 for(let i=0;i<32;i++)await run({...b,cleanup:30+(i%4)*22,alpha:25+(Math.floor(i/4)%4)*22,strandProtection:85+Math.floor(i/16)*15,sensitivity:60+((i^(i>>2))&1)*25,dehalo:65+((i>>1)&1)*30},i);
 scored.sort((a,b)=>b.score-a.score);const best=scored[0].settings;
 for(let i=0;i<8;i++)await run({...best,cleanup:clamp(best.cleanup+(i%4-1.5)*7,0,100),alpha:clamp(best.alpha+(i<4?-11:11),0,100)},32+i);
 scored.sort((a,b)=>b.score-a.score);const seen=new Set();return scored.filter(x=>{const key=JSON.stringify(x.settings);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,4);
}

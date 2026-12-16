// Experimental regional fusion. C+ remains the immutable reference.
export function regionalMatte(base,original,global,local,w,h,roi){
 const out=new Uint8ClampedArray(base),n=w*h,region=new Uint8Array(n);
 const metrics={protected:0,candidates:0,alphaChanged:0,rgbChanged:0};
 if(global.length!==6||local.length!==6)throw Error('Six semantic maps required');
 const {x,y,width,height}=roi;
 const dist=(a,b)=>[0,1,2].reduce((v,c)=>v+(original[a+c]-original[b+c])**2,0);
 for(let yy=y;yy<y+height;yy++)for(let xx=x;xx<x+width;xx++){
 const i=yy*w+xx,k=i*4,j=(yy-y)*width+xx-x;
 const g=global.map(m=>m[i]/255),l=local.map(m=>m[j]/255);
 if(Math.max(...g.slice(2),...l.slice(2))>.15){region[i]=2;metrics.protected++;continue;}
 if(g[1]<.2||l[0]<.65||l[1]>.3||base[k+3]<8)continue;
 region[i]=1;metrics.candidates++;
 let f=-1,b=-1,fd=Infinity,bd=Infinity;
 for(let dy=-24;dy<=24;dy+=3)for(let dx=-24;dx<=24;dx+=3){
 const X=xx+dx,Y=yy+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
 const q=Y*w+X,z=q*4,d=dx*dx+dy*dy;
 if(base[z+3]>=250&&global[1][q]>200&&d<fd){f=z;fd=d;}
 if(base[z+3]<=5&&global[0][q]>200&&d<bd){b=z;bd=d;}
 }
 if(f<0||b<0||dist(f,b)<1600||dist(k,b)>=dist(k,f)*.45)continue;
 let dot=0,den=0;for(let c=0;c<3;c++){const v=original[f+c]-original[b+c];dot+=(original[k+c]-original[b+c])*v;den+=v*v;}
 const a=Math.max(0,Math.min(1,dot/den));
 const next=Math.max(0,Math.min(base[k+3],Math.round(a*255)));
 if(next>=base[k+3])continue;
 out[k+3]=next;metrics.alphaChanged++;
 // Preserve natural RGB; only recover mixed pixels with a bounded correction.
 if(next>=32&&next<230){let changed=false;for(let c=0;c<3;c++){const v=(original[k+c]-(1-a)*original[b+c])/Math.max(a,.125);const p=Math.round(Math.max(0,Math.min(255,Math.max(base[k+c]-24,Math.min(base[k+c]+24,v)))));changed||=p!==out[k+c];out[k+c]=p;}if(changed)metrics.rgbChanged++;}
 }
 return {pixels:out,region,metrics};
}

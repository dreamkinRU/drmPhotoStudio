// D7.23 only: localize small heads from independent multiclass evidence.
// Returns a crop proposal, never a permission to modify a pixel.
export function findNeuralRoi(global,reference,w,h){
 if(global?.length!==6||global.some(p=>p.length!==w*h)||reference.length!==4*w*h)throw Error('ROI dimensions');
 let fx0=w,fy0=h,fx1=-1,fy1=-1,hx0=w,hy0=h,hx1=-1,hy1=-1,faceCount=0,hairCount=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(reference[4*i+3]<100)continue;
  if(global[3][i]>=100){faceCount++;fx0=Math.min(fx0,x);fx1=Math.max(fx1,x);fy0=Math.min(fy0,y);fy1=Math.max(fy1,y)}
  if(global[1][i]>=80){hairCount++;hx0=Math.min(hx0,x);hx1=Math.max(hx1,x);hy0=Math.min(hy0,y);hy1=Math.max(hy1,y)}
 }
 let x0=w,y0=h,x1=-1,y1=-1;
 if(faceCount>=4){const fw=fx1-fx0+1,fh=fy1-fy0+1;x0=fx0-Math.ceil(.8*fw);x1=fx1+Math.ceil(.8*fw);y0=fy0-Math.ceil(1.3*fh);y1=fy1+Math.ceil(.25*fh)}
 if(hairCount>=4){const pad=Math.max(8,Math.ceil(.35*Math.max(hx1-hx0+1,hy1-hy0+1)));x0=Math.min(x0,hx0-pad);x1=Math.max(x1,hx1+pad);y0=Math.min(y0,hy0-pad);y1=Math.max(y1,hy1+pad)}
 if(x1<0)return null;
 // Give a tiny detection context without stretching the image.
 const px=Math.max(0,Math.ceil((64-(x1-x0+1))/2)),py=Math.max(0,Math.ceil((64-(y1-y0+1))/2));
 x0=Math.max(0,x0-px);x1=Math.min(w-1,x1+px);y0=Math.max(0,y0-py);y1=Math.min(h-1,y1+py);
 const width=x1-x0+1,height=y1-y0+1;
 if(width<8||height<8||width*height>4000000)return null;
 return {x:x0,y:y0,width,height};
}

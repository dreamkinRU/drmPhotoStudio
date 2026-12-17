import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const engine=html.split('<script>\n')[1].split('\nconst $=id=>')[0];
const d9=vm.runInThisContext('('+engine+')');
function synthetic(){
 const w=256,h=192,data=new Uint8ClampedArray(w*h*4),truth=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let p=y*w+x,a=Math.max(0,Math.min(1,(1-Math.hypot((x-129)/68,(y-98)/75))*44));truth[p]=a;let bg=[34+Math.round(y/20),146+Math.round(x/40),185],fg=[188,62,47];for(let c=0;c<3;c++)data[p*4+c]=a*fg[c]+(1-a)*bg[c];data[p*4+3]=255;}
 const {pixels,metrics}=d9(data,w,h);let inter=0,union=0,rgbDiff=0,mae=0;for(let i=0;i<w*h;i++){let p=pixels[4*i+3]/255;inter+=p>=.5&&truth[i]>=.5?1:0;union+=p>=.5||truth[i]>=.5?1:0;mae+=Math.abs(p-truth[i]);for(let c=0;c<3;c++)if(pixels[4*i+c]!==data[4*i+c])rgbDiff++;}
 const iou=inter/union;let rejected=false;try{d9(new Uint8ClampedArray(w*h*4).fill(127),w,h);}catch(e){rejected=true;}return {iou,alphaMAE:mae/(w*h),rgbDiff,uniformRejected:rejected,metrics};
}
const r=synthetic();console.log(JSON.stringify(r,null,2));if(r.iou<.92||r.rgbDiff||!r.metrics.soft||!r.uniformRejected)process.exitCode=1;

function strands(){
 const w=768,h=512,data=new Uint8ClampedArray(w*h*4),truth=new Float32Array(w*h),hair=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let p=y*w+x,rad=Math.hypot((x-w*.504)/(w*.266),(y-h*.510)/(h*.39)),a=Math.max(0,Math.min(1,(1-rad)*44));if(y>h*.17&&y<h*.38&&rad>=.98&&rad<1.12){hair[p]=1;let angle=Math.atan2((y-h*.51)/(h*.39),(x-w*.504)/(w*.266)),wave=Math.abs(Math.sin(angle*95+4*rad));a=Math.max(a,Math.max(0,1-wave*4)*Math.max(0,Math.min(1,(1.12-rad)*12)));}truth[p]=a;let bg=[34+Math.round(y/20),146+Math.round(x/40),185],fg=[188,62,47];for(let c=0;c<3;c++)data[p*4+c]=a*fg[c]+(1-a)*bg[c];data[p*4+3]=255;}
 const {pixels,metrics}=d9(data,w,h);let hm=0,hc=0,rgbDiff=0,mae=0,inter=0,union=0;
 for(let i=0;i<w*h;i++){let p=pixels[4*i+3]/255;mae+=Math.abs(p-truth[i]);inter+=p>=.5&&truth[i]>=.5?1:0;union+=p>=.5||truth[i]>=.5?1:0;if(hair[i]){hm+=Math.abs(p-truth[i]);hc++;}for(let c=0;c<3;c++)if(pixels[i*4+c]!==data[i*4+c])rgbDiff++;}
 const result={fixture:'synthetic radial strands',hairMAE:hm/hc,alphaMAE:mae/(w*h),iou:inter/union,rgbDiff,metrics};console.log(JSON.stringify(result,null,2));if(result.hairMAE>.12||result.iou<.95||result.rgbDiff)process.exitCode=1;
}
strands();

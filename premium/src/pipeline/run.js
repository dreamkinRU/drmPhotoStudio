// Shared numerical parameter definitions: default values preserve the exact previous pipeline.
function chainParameterSchema(){
 return {
  cf:{label:'Радиус маттинга (px)',min:1,max:12,step:1,default:4},
  foreground:{label:'Минимальная альфа для коррекции RGB',min:1,max:64,step:1,default:1},
  floor:{label:'Косинус сходства пола',min:.99,max:1,step:.01,default:.99},
  chroma:{label:'Косинус сходства фона',min:.79,max:.95,step:.01,default:.79},
  texture:{label:'Преимущество фонового признака',min:2,max:10,step:1,default:2},
  region:{label:'Минимум вероятности фона',min:.60,max:.85,step:.01,default:.60},
  fusion:{label:'Максимум потери защищённой области',min:.01,max:.13,step:.01,default:.13},
  anatomy:{label:'Минимальная доля потери лица',min:.10,max:.30,step:.01,default:.10},
  head:{label:'Минимальная RGB-оценка волос',min:-14,max:0,step:1,default:-14},
  shoulder:{label:'Преимущество RGB фона',min:10,max:30,step:1,default:10}
 };
}
function validateChainParameters(values={},strengths={}){
 const schema=chainParameterSchema(),parameters={},mix={};
 for(const [table,type] of [[values,'parameter'],[strengths,'strength']]){
  if(!table||typeof table!=='object'||Array.isArray(table))throw Error('Invalid chain '+type+' map');
  for(const [id,value] of Object.entries(table)){
   if(!Object.hasOwn(schema,id)||!Number.isFinite(value))throw Error('Invalid '+type+' for '+id);
   const {min,max,step}=type==='parameter'?schema[id]:{min:0,max:100,step:1};
   if(value<min||value>max||Math.abs((value-min)/step-Math.round((value-min)/step))>1e-7)throw Error('Out of range '+type+' for '+id);
  }
 }
 for(const [id,cfg] of Object.entries(schema)){parameters[id]=values[id]??cfg.default;mix[id]=strengths[id]??100;}
 return {parameters,mix};
}
function floorCleanup(src,w,h,out,minCosine=.99){
let floorRemoved=0;{const n=w*h,ys=Math.floor(h*.67),samples=[];for(let y=Math.floor(h*.92);y<h;y+=2)for(let x=0;x<w;x+=2)if(x<w*.035||x>w*.965){let j=(y*w+x)*4,r=src[j],g=src[j+1],b=src[j+2];samples.push([r-g,b-g,(r+g+b)/3]);}const median=a=>a.sort((a,b)=>a-b)[a.length>>1]||0,[u,v,l]=[0,1,2].map(c=>median(samples.map(a=>a[c]))),m=Math.hypot(u,v),sat=m/Math.max(1,l);if(m>35&&sat>1){const candidate=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;for(let i=ys*w;i<n;i++){let j=i*4,r=src[j],g=src[j+1],b=src[j+2],x=r-g,y=b-g,z=Math.hypot(x,y),lum=(r+g+b)/3,cos=(u*x+v*y)/Math.max(1,m*z);if(z>12&&cos>minCosine&&z/Math.max(1,lum)>sat*.78&&lum<l*1.7)candidate[i]=1;}
 const nb=(i,fn)=>{let x=i%w,y=(i/w)|0;if(x)fn(i-1);if(x<w-1)fn(i+1);if(y>ys)fn(i-w);if(y<h-1)fn(i+w);};for(let i=ys*w;i<n;i++)if(candidate[i]&&out[i*4+3]<8){candidate[i]=2;queue[tail++]=i;}while(head<tail){let i=queue[head++];nb(i,j=>{if(candidate[j]===1){candidate[j]=2;queue[tail++]=j;}});}for(let k=0;k<tail;k++){let j=queue[k]*4+3;if(out[j]){out[j]=0;floorRemoved++;}}}}
 return floorRemoved;
}
function runD13(src,w,h,opts={}){
 const t=Date.now();if(opts.chain!==undefined){const ids=['cf','foreground','floor','chroma','texture','region','fusion','anatomy','head','shoulder'];if(!Array.isArray(opts.chain)||new Set(opts.chain).size!==opts.chain.length||opts.chain.some(k=>!ids.includes(k)))throw Error('Invalid algorithm chain');if(opts.chain.includes('head')&&opts.chain.includes('anatomy'))throw Error('Head and Human Geometry are mutually exclusive');}if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>12000000||src.length!==w*h*4)throw Error('Размер вне диапазона 2 px – 12 MP');
 const {parameters,mix}=validateChainParameters(opts.chainParameters,opts.chainStrengths);
 const requestedChain=opts.chain; if(requestedChain!==undefined)opts={...opts,closedForm:false,rgbLock:true};
 const manual=Array.isArray(opts.points)&&opts.points.length>=3;let result,route='automatic-classic',fallback='',groupContours=[];
 if(manual){result=d12(src,w,h,opts);route='manual-contour';}
 else if(opts.scheme==='classic'){result=d9(src,w,h,{...opts,portraitRefine:opts.portraitRefine!==false,strandRefine:opts.hair!==false&&opts.strandRefine!==false});}
 else if(opts.scheme==='uniform'){result=flatBackdrop(src,w,h,opts);if(result)route=result.metrics.route;else{fallback='uniform route not applicable';result=d9(src,w,h,{...opts,portraitRefine:opts.portraitRefine!==false,strandRefine:opts.hair!==false&&opts.strandRefine!==false});}}
 else if(opts.scheme==='portrait'){result=d9(src,w,h,{...opts,portraitRefine:opts.portraitRefine!==false,strandRefine:opts.hair!==false&&opts.strandRefine!==false});}
 else if(opts.scheme==='group'){groupContours=autoContours(src,w,h);if(groupContours.length===2){try{result=d12(src,w,h,{...opts,points:groupContours[0],contours:groupContours.slice(1),band:.055,autoGroup:true,stage:5,hair:false,closedForm:opts.closedForm!==false});route='automatic-group';}catch(e){fallback=String(e.message||e);}}if(!result){fallback=fallback||'group contours unavailable';result=d9(src,w,h,{...opts,portraitRefine:opts.portraitRefine!==false,strandRefine:opts.hair!==false&&opts.strandRefine!==false});}}
 else {result=flatBackdrop(src,w,h,opts);if(result)route=result.metrics.route;const contours=result?[]:autoContours(src,w,h);if(contours.length===2){groupContours=contours;try{result=d12(src,w,h,{...opts,points:contours[0],contours:contours.slice(1),band:.055,autoGroup:true,stage:5,hair:false,closedForm:opts.closedForm!==false});route='automatic-group';}catch(e){fallback=String(e.message||e);}}
  if(!result){result=d9(src,w,h,{...opts,portraitRefine:opts.portraitRefine!==false,strandRefine:opts.hair!==false&&opts.strandRefine!==false});}
}
 // Refine only the connected chromatic floor fringe after graph cut; never re-optimize the object.
 const registry={
 cf:()=>{result.metrics.cf=algorithmicClosedForm(src,w,h,result.pixels,Math.max(1,Math.min(12,opts.cfRadius??parameters.cf)));return result.metrics.cf.applied;},
 foreground:()=>{const before=result.pixels.slice();result.metrics.ml=algorithmicForegroundRecovery(src,w,h,result.pixels,parameters.foreground);const strength=Math.max(0,Math.min(1,opts.rgbStrength??1));for(let i=0;i<before.length;i++)if(i%4!==3)result.pixels[i]=Math.round(before[i]+strength*(result.pixels[i]-before[i]));return result.metrics.ml.applied;},
 floor:()=>{if(route!=='automatic-group'||opts.strokes?.length)return false;result.metrics.floorRemoved=floorCleanup(src,w,h,result.pixels,parameters.floor);return true;},
 chroma:()=>{if(route!=='automatic-classic')return false;result.metrics.chromaRemoved=chromaticCleanup(src,w,h,result.pixels,result.metrics.headRegion,parameters.chroma);return true;},
 texture:()=>{if(route!=='automatic-group'||opts.strokes?.length)return false;result.metrics.texture=textureCleanup(src,w,h,result.pixels,groupContours,opts.textureStrength??(opts.d20===false?3:4),parameters.texture);return true;},
 region:()=>{if(route!=='automatic-group'||opts.strokes?.length)return false;result.metrics.region=regionRefine(src,w,h,result.pixels,groupContours,0,parameters.region);return true;},
 fusion:()=>{if(route!=='automatic-classic')return false;const d=d20Fusion(src,w,h,result.pixels,{...opts,fusionProtectedLoss:parameters.fusion});result.pixels=d.pixels;result.metrics.d20=d.metrics;return true;},
 anatomy:()=>{if(route!=='automatic-classic'||opts.scheme==='portrait')return false;result.metrics.d22=humanGeometry22(src,w,h,result.pixels,parameters.anatomy);return true;},
 head:()=>{if(route!=='automatic-classic')return false;result.metrics.rgbHead=independentRGBHead(src,w,h,result.pixels,parameters.head);return true;},
 shoulder:()=>{result.metrics.shoulderClean=shoulderBackdropCleanup(src,w,h,result.pixels,result.metrics.rgbHead?.geometry,parameters.shoulder);return true;}
 };
 const defaults=['floor','chroma','texture',...(opts.region===true?['region']:[]),...(opts.d20!==false?['fusion',...(!['smart','portrait',undefined].includes(opts.scheme)?['anatomy']:[])]:[]),...(['smart','portrait',undefined].includes(opts.scheme)?['head']:[]),...(opts.shoulderClean===true?['shoulder']:[])];
 const chain=opts.chain??defaults;
 if(!Array.isArray(chain)||new Set(chain).size!==chain.length||chain.some(k=>!Object.hasOwn(registry,k)))throw Error('Invalid algorithm chain');
 if(opts.textureStrength!==undefined&&![3,4].includes(opts.textureStrength))throw Error('Invalid texture strength');
 result.metrics.chain=[];result.snapshots=[];
 if(opts.inspect&&w*h<=2000000)result.snapshots.push({id:'base',pixels:result.pixels.slice()});
 for(const id of chain){const started=Date.now();let state='skipped',reason='';try{const strength=mix[id]/100;if(strength===0){reason='Strength 0%';}else{const before=strength<1?result.pixels.slice():null;state=registry[id]()?'executed':'skipped';if(before&&state==='executed'){for(let i=0;i<before.length;i++)result.pixels[i]=Math.round(before[i]+strength*(result.pixels[i]-before[i]));}if(state==='skipped')reason='Incompatible route or protected manual strokes';}}catch(e){throw Error('Algorithm '+id+': '+String(e.message||e));}
 result.metrics.chain.push({id,state,reason,parameter:parameters[id],strength:mix[id],ms:Date.now()-started});
 if(opts.inspect&&state==='executed'&&w*h<=2000000)result.snapshots.push({id,pixels:result.pixels.slice()});
 }
 // D34: owner contour marks are applied LAST, after every automatic stage,
 // on every route. Automatic recovery still runs everywhere else; the marks
 // always win. kind=1 keeps native alpha+RGB, kind=-1 clears.
 {const out=result.pixels;let corrected=0;for(const st of opts.strokes??[]){if(![1,-1].includes(st.kind))continue;const rr=Math.max(.75,st.radius*Math.min(w,h)),ps=st.points??[];for(let k=0;k<ps.length;k++){const a=ps[k-1]??ps[k],b=ps[k],ax=a[0]*w-.5,ay=a[1]*h-.5,bx=b[0]*w-.5,by=b[1]*h-.5,dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy;for(let y=Math.max(0,Math.floor(Math.min(ay,by)-rr));y<=Math.min(h-1,Math.ceil(Math.max(ay,by)+rr));y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx)-rr));x<=Math.min(w-1,Math.ceil(Math.max(ax,bx)+rr));x++){const u=d?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/d)):0;if((x-ax-u*dx)**2+(y-ay-u*dy)**2<=rr*rr){const i=(y*w+x)*4,v=st.kind===1?src[i+3]:0;if(out[i+3]!==v)corrected++;out[i+3]=v;if(st.kind===1)for(let c=0;c<3;c++)out[i+c]=src[i+c];}}}}
  result.metrics.corrected=corrected;}
 result.metrics.floorRemoved=result.metrics.floorRemoved??0;
 result.metrics.chromaRemoved=result.metrics.chromaRemoved??0;
 let opaque=0,soft=0,transparent=0;for(let i=3;i<result.pixels.length;i+=4){if(result.pixels[i]===0)transparent++;else if(result.pixels[i]===255)opaque++;else soft++;}
 Object.assign(result.metrics,{opaque,soft,transparent,engine:'Algorithmic v2',scheme:opts.scheme||'smart',route,fallback,ms:Date.now()-t,userContours:manual?1+(opts.contours?.length||0):0,userStrokes:opts.strokes?.length||0});return result;
}

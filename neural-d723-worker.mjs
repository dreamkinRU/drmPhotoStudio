import {writableRegion,officialTrimap,mergeAlpha,reconstruct,verifyFreeze} from './neural-d723.mjs';
const HASH='d232841ac9d9657df3e62f6c92ed425ee25df18d337245cd8b903fc1ba183631',SIZE=1024,CDN='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
let engine=null,active=false,requestId=null;
const tell=status=>postMessage({requestId,status});
async function release(){if(engine){try{await engine.session.release()}finally{engine=null}}}
async function load(file,mode){
 const key=mode+':'+file.name+':'+file.size+':'+file.lastModified;
 if(engine?.key===key)return {cacheHit:true,sessionMs:0};
 await release();tell('D7.23: проверка SHA-256 модели…');const bytes=await file.arrayBuffer();const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hex!==HASH)throw Error('D7.23: неверная контрольная сумма ONNX');
 tell('D7.23: загрузка '+mode+'…');const t=performance.now();
 const ort=await import(mode==='webgpu'?CDN+'ort.webgpu.min.mjs':CDN+'ort.min.mjs');ort.env.wasm.wasmPaths=CDN;ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
 const session=await ort.InferenceSession.create(bytes,{executionProviders:[mode],graphOptimizationLevel:mode==='webgpu'?'all':'basic'});
 if(session.inputNames.length!==1||session.inputNames[0]!=='pixel_values'||session.outputNames.length!==1){await session.release();throw Error('D7.23: несовместимый интерфейс ONNX')}
 engine={ort,session,key,mode,threads:ort.env.wasm.numThreads};return {cacheHit:false,sessionMs:performance.now()-t};
}
function inputTensor(source,trimap,w,h){const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d');ctx.putImageData(new ImageData(new Uint8ClampedArray(source),w,h),0,0);const s=new OffscreenCanvas(SIZE,SIZE),sc=s.getContext('2d',{willReadFrequently:true});sc.imageSmoothingEnabled=true;sc.imageSmoothingQuality='low';sc.drawImage(c,0,0,SIZE,SIZE);const rgb=sc.getImageData(0,0,SIZE,SIZE).data,P=SIZE*SIZE,arr=new Float32Array(4*P);c.width=c.height=1;
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const i=y*SIZE+x,j=Math.min(h-1,Math.floor((y+.5)*h/SIZE))*w+Math.min(w-1,Math.floor((x+.5)*w/SIZE));for(let k=0;k<3;k++)arr[k*P+i]=rgb[4*i+k]/255;arr[3*P+i]=trimap[j]/255}return arr}
function resizeAlpha(data,w,h){const src=new Uint8Array(data.length);for(let i=0;i<data.length;i++){if(!Number.isFinite(data[i]))throw Error('Nonfinite neural alpha');src[i]=Math.floor(Math.max(0,Math.min(1,data[i]))*255)}const out=new Uint8Array(w*h);
 for(let y=0;y<h;y++){const yy=Math.max(0,Math.min(SIZE-1,(y+.5)*SIZE/h-.5)),y0=Math.floor(yy),y1=Math.min(SIZE-1,y0+1),fy=yy-y0;for(let x=0;x<w;x++){const xx=Math.max(0,Math.min(SIZE-1,(x+.5)*SIZE/w-.5)),x0=Math.floor(xx),x1=Math.min(SIZE-1,x0+1),fx=xx-x0;out[y*w+x]=Math.round((1-fy)*((1-fx)*src[y0*SIZE+x0]+fx*src[y0*SIZE+x1])+fy*((1-fx)*src[y1*SIZE+x0]+fx*src[y1*SIZE+x1]))}}return out}
self.onmessage=async({data})=>{if(active){postMessage({requestId:data.requestId,error:'D7.23 worker is busy'});return}active=true;requestId=data.requestId;try{
 const {source,ref,raw,masks,w,h,file,mode}=data;if(!file||file.size!==114423212)throw Error('Выберите оригинальную модель ViTMatte 114,4 МБ');
 const start=performance.now();tell('D7.23: семантическая область волос…');const ids=writableRegion(source,ref,raw,masks,w,h);
 if(!ids.length)throw Error('D7.23: не найдена достоверная область волос; выберите D7.4');
 const tensor=inputTensor(source,officialTrimap(ref,w,h),w,h);
 let timing,outputs,inferenceMs,actual=mode,fallback=null;
 async function infer(ep){timing=await load(file,ep);tell('D7.23: нейросетевой маттинг '+ep+'…');const t=performance.now();const input=new engine.ort.Tensor('float32',tensor,[1,4,SIZE,SIZE]);try{outputs=await engine.session.run({pixel_values:input});inferenceMs=performance.now()-t}finally{input.dispose?.()}}
 try{await infer(mode)}catch(e){if(mode!=='webgpu')throw e;fallback=String(e.message||e).slice(0,300);actual='wasm';tell('WebGPU недоступен, переход на WASM…');await release();await infer('wasm')}
 const alpha=outputs[engine.session.outputNames[0]];if(!alpha||alpha.dims.join(',')!=='1,1,1024,1024')throw Error('Unexpected ViTMatte output shape');
 let merged;try{merged=mergeAlpha(ref,resizeAlpha(alpha.data,w,h),ids)}finally{for(const t of Object.values(outputs))t.dispose?.()}
 tell('D7.23: реконструкция RGB…');const t=performance.now(),r=reconstruct(source,merged,ids,w,h),checks=verifyFreeze(ref,r.pixels,ids);
 const metrics={engine:'D7.23',writable:ids.length,...r.metrics,...checks,requestedProvider:mode,provider:actual,wasmThreads:engine.threads,fallback,sessionMs:timing.sessionMs,cacheHit:timing.cacheHit,inferenceMs,foregroundMs:performance.now()-t,ms:performance.now()-start,visualAccepted:false};
 postMessage({requestId,pixels:r.pixels,metrics},[r.pixels.buffer]);
 }catch(e){postMessage({requestId,error:String(e.message||e)})}finally{active=false;requestId=null}};

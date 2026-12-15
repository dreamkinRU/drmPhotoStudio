let engine;
let storageWarning='';
const warn=e=>{storageWarning='Модель не сохранена: браузер ограничивает хранилище';console.warn('Model storage:',String(e));postMessage({storageWarning})};
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('drmPhotoStudio-models',1);r.onupgradeneeded=()=>r.result.createObjectStore('weights');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Storage blocked'))})}
async function stored(url,blob){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('weights',blob?'readwrite':'readonly'),s=t.objectStore('weights'),r=blob?s.put(blob,url):s.get(url);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}finally{d.close()}}
const send=(status,percent=null)=>postMessage({status,percent});
async function weights(url,timing){
  const started=performance.now();
  let cache,response;try{cache=await caches.open('drmPhotoStudio-model-v1');response=await cache.match(url);if(response){const bytes=await response.arrayBuffer();timing.cacheReadMs=performance.now()-started;timing.source='cache';send('Загрузка модели из кэша…');return bytes}}catch(e){console.warn('Cache read failed',String(e))}
  try{const blob=await stored(url);if(blob){const bytes=await blob.arrayBuffer();timing.cacheReadMs=performance.now()-started;timing.source='cache';send('Загрузка модели из кэша…');return bytes}}catch(e){console.warn('IndexedDB read failed',String(e))}
  send('Скачивание модели…');
  timing.cacheLookupMs=performance.now()-started;const networkStart=performance.now();
  response=await fetch(url);timing.headersMs=performance.now()-networkStart;if(!response.ok)throw Error('Model HTTP '+response.status);
  const total=Number(response.headers.get('content-length'))||0;
  const reader=response.body.getReader(),chunks=[];let loaded=0,lastProgress=0;
  for(;;){const {done,value}=await reader.read();if(done)break;chunks.push(value);loaded+=value.byteLength;if(performance.now()-lastProgress>=100){lastProgress=performance.now();send('Скачивание модели…',total?Math.min(100,Math.floor(loaded/total*100)):null)}}
  timing.networkMs=performance.now()-networkStart;timing.bytes=loaded;timing.source='network';send('Сохранение модели в кэш…');const cacheStart=performance.now();
  const blob=new Blob(chunks);try{if(!cache)throw Error('Cache unavailable');await cache.put(url,new Response(blob));if(!(await cache.match(url)))throw Error('Cache verification failed')}catch(e){try{await stored(url,blob);if(!(await stored(url)))throw Error('IndexedDB verification failed')}catch(f){warn(f)}}
  timing.cacheWriteMs=performance.now()-cacheStart;const copyStart=performance.now();const bytes=await blob.arrayBuffer();timing.copyMs=performance.now()-copyStart;return bytes;
}
self.onmessage=async({data:{mode,size,pixels,graphOptimizationLevel=mode==='wasm'?'basic':'all'}})=>{
 try{
  storageWarning='';const timing={source:'memory',graphOptimizationLevel};
  if(!engine||engine.mode!==mode||engine.size!==size||engine.graphOptimizationLevel!==graphOptimizationLevel){
   if(engine)await engine.session.release();engine=null;
   const runtimeStart=performance.now();const ort=await import(mode==='webgpu'?'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.webgpu.min.mjs':'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.min.mjs');
   timing.runtimeImportMs=performance.now()-runtimeStart;ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';ort.env.wasm.numThreads=1;
   const bytes=await weights('https://huggingface.co/clevr-tools/birefnet-lite-web/resolve/main/birefnet_lite_'+size+'_fp16w.onnx',timing);
   send('Загрузка модели в память…');
   const sessionStart=performance.now();const session=await ort.InferenceSession.create(bytes,{executionProviders:mode==='webgpu'?['webgpu','wasm']:['wasm'],graphOptimizationLevel,enableCpuMemArena:false,enableMemPattern:false});
   timing.sessionMs=performance.now()-sessionStart;engine={ort,session,mode,size,graphOptimizationLevel};
  }else{send('Модель уже в памяти…')}
  send('Подготовка фотографии…');
  const plane=size*size,input=new Float32Array(plane*3),mean=[.485,.456,.406],std=[.229,.224,.225];
  for(let i=0;i<plane;i++)for(let c=0;c<3;c++)input[c*plane+i]=(pixels[i*4+c]/255-mean[c])/std[c];
  send('Работа нейросети…');const start=performance.now();
  const outputs=await engine.session.run({input_image:new engine.ort.Tensor('float32',input,[1,3,size,size])});
  const logits=outputs.output_image;if(!logits||logits.dims.join(',')!==[1,1,size,size].join(','))throw Error('Unexpected output shape');
  const values=new Float32Array(logits.data);postMessage({values,size,mode,inferenceMs:performance.now()-start,timing},[values.buffer]);
 }catch(e){postMessage({error:String(e)})}
};

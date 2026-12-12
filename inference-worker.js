let engine;
const send=(status,percent=null)=>postMessage({status,percent});
async function weights(url){
  let cache;try{cache=await caches.open('drmPhotoStudio-model-v1')}catch{}
  let response=await cache?.match(url);
  if(response){send('Загрузка модели из кэша…');return response.arrayBuffer()}
  send('Скачивание модели…');
  response=await fetch(url);if(!response.ok)throw Error('Model HTTP '+response.status);
  const total=Number(response.headers.get('content-length'))||0;
  const reader=response.body.getReader(),chunks=[];let loaded=0;
  for(;;){const {done,value}=await reader.read();if(done)break;chunks.push(value);loaded+=value.byteLength;send('Скачивание модели…',total?Math.min(100,Math.floor(loaded/total*100)):null)}
  const blob=new Blob(chunks);try{await cache?.put(url,new Response(blob))}catch(e){console.warn('Cache write failed',String(e))}
  return blob.arrayBuffer();
}
self.onmessage=async({data:{mode,size,pixels}})=>{
 try{
  if(!engine||engine.mode!==mode||engine.size!==size){
   if(engine)await engine.session.release();engine=null;
   const ort=await import(mode==='webgpu'?'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.webgpu.min.mjs':'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.min.mjs');
   ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';ort.env.wasm.numThreads=1;
   const bytes=await weights('https://huggingface.co/clevr-tools/birefnet-lite-web/resolve/main/birefnet_lite_'+size+'_fp16w.onnx');
   send('Загрузка модели в память…');
   const session=await ort.InferenceSession.create(bytes,{executionProviders:mode==='webgpu'?['webgpu','wasm']:['wasm'],enableCpuMemArena:false,enableMemPattern:false});
   engine={ort,session,mode,size};
  }
  send('Подготовка фотографии…');
  const plane=size*size,input=new Float32Array(plane*3),mean=[.485,.456,.406],std=[.229,.224,.225];
  for(let i=0;i<plane;i++)for(let c=0;c<3;c++)input[c*plane+i]=(pixels[i*4+c]/255-mean[c])/std[c];
  send('Работа нейросети…');const start=performance.now();
  const outputs=await engine.session.run({input_image:new engine.ort.Tensor('float32',input,[1,3,size,size])});
  const logits=outputs.output_image;if(!logits||logits.dims.join(',')!==[1,1,size,size].join(','))throw Error('Unexpected output shape');
  const values=new Float32Array(logits.data);postMessage({values,size,mode,inferenceMs:performance.now()-start},[values.buffer]);
 }catch(e){postMessage({error:String(e)})}
};

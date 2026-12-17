export const DEADLINES={webgpu:60000,wasm:240000};
export class NeuralCancelled extends Error{constructor(){super('Остановлено пользователем');this.name='NeuralCancelled'}}
export function boundedWorker(worker,payload,{mode,signal,onStatus=()=>{},onTick=()=>{},timeout=DEADLINES[mode]}){
 return new Promise((resolve,reject)=>{
  let done=false,timer,tick;const start=Date.now();
  function finish(error,value){if(done)return;done=true;clearTimeout(timer);clearTimeout(tick);signal?.removeEventListener('abort',cancel);worker.onmessage=worker.onerror=worker.onmessageerror=null;if(error){worker.terminate();reject(error)}else resolve(value)}
  function cancel(){finish(new NeuralCancelled())}
  function pulse(){if(done)return;onTick(Math.floor((Date.now()-start)/1000),timeout/1000,mode);tick=setTimeout(pulse,1000)}
  if(signal?.aborted){cancel();return}signal?.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>finish(Error(mode+' timeout after '+timeout/1000+'s')),timeout);pulse();
  worker.onmessage=({data})=>{if(data.requestId!==payload.requestId)return;if(data.status){onStatus(data.status);return}if(data.error){finish(Error(data.error));return}if(data.skipped===true&&data.reason==='no-writable-hair'){finish(null,data);return}if(data.pixels&&data.metrics?.engine==='D7.23'&&data.metrics.provider===mode&&data.metrics.inferenceMs>0){finish(null,data);return}finish(Error('Invalid neural worker result'))};
  worker.onerror=e=>finish(Error(e.message||'Neural worker failed'));worker.onmessageerror=()=>finish(Error('Neural worker message decode failed'));
  try{worker.postMessage(payload,[payload.source.buffer])}catch(e){finish(e)}
 });
}
export async function inferWithFallback(requested,attempt,{signal,onFallback=()=>{}}={}){
 try{return await attempt(requested)}catch(e){if(e instanceof NeuralCancelled||signal?.aborted||requested!=='webgpu')throw e;const reason=String(e.message||e);onFallback(reason);const result=await attempt('wasm');if(result.metrics)result.metrics={...result.metrics,requestedProvider:requested,fallback:reason};return result}
}

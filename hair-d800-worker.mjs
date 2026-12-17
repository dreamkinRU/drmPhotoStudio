import {d800} from './hair-d800.mjs';
self.onmessage=({data})=>{try{const {source,ref,raw,masks,w,h}=data;const r=d800(source,ref,raw,masks,w,h);postMessage(r,[r.pixels.buffer])}catch(e){postMessage({error:String(e.message||e)})}};

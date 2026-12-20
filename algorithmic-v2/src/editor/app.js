const $=id=>document.getElementById(id),source=$('source'),overlay=$('overlay'),target=$('result'),status=$('status');let points=[],contours=[],strokes=[],history=[],mode='automatic',active=null,worker=null,ready=false,rev=0,fileName='photo',finalPixels=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function modeTo(m){mode=m;for(const k of ['automatic','outline','add','keep','remove'])$(k).setAttribute('aria-pressed',String(m===k));}for(const k of ['automatic','outline','add','keep','remove'])$(k).onclick=()=>{if(k==='automatic'){snapshot();points=[];contours=[];strokes=[];modeTo(k);dirty();draw();if(ready&&!worker)$('run').click();}else modeTo(k);};
function snapshot(){history.push({points:points.map(p=>p.slice()),contours:contours.map(c=>c.map(p=>p.slice())),band:$('band').value,strokes:strokes.map(s=>({kind:s.kind,radius:s.radius,points:s.points.map(p=>p.slice())}))});if(history.length>30)history.shift();}
function state(){ $('run').disabled=!ready||!!worker;$('undo').disabled=!!worker||!history.length;$('clear').disabled=!!worker||!ready;$('save').disabled=!finalPixels||!!worker;$('resolution').disabled=!!worker;$('scheme').disabled=!!worker;$('reset').disabled=!!worker;for(const k of ['automatic','outline','add','keep','remove','band','brush','cf','lock','group','hair','region','d20','shoulder-clean','auto'])$(k).disabled=!!worker;}
function dirty(){finalPixels=null;state();}
function draw(){const g=overlay.getContext('2d'),w=overlay.width,h=overlay.height;g.clearRect(0,0,w,h);function path(ps,color,width,close){if(!ps.length)return;g.beginPath();g.moveTo(ps[0][0]*w,ps[0][1]*h);for(let p of ps.slice(1))g.lineTo(p[0]*w,p[1]*h);if(close&&ps.length>2)g.closePath();g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke();if(ps.length===1){g.beginPath();g.arc(ps[0][0]*w,ps[0][1]*h,width/2,0,Math.PI*2);g.fillStyle=color;g.fill();}}
 for(const c of contours)path(c,'#43ee88',Math.max(3,Math.min(w,h)*.006),c!==active);path(points,'#43ee88',Math.max(3,Math.min(w,h)*.006),!active||mode!=='outline');for(const s of strokes)path(s.points,s.kind===1?'#43ee88aa':'#ff5555aa',2*s.radius*Math.min(w,h),false);}
function pxy(e){const r=overlay.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];}
overlay.onpointerdown=e=>{if(!ready||worker||active||e.button!==0||mode==='automatic'||!$('advanced').open)return;if(mode==='add'&&points.length<3){status.textContent='Для дополнительного контура сначала создайте основной.';return;}e.preventDefault();snapshot();const p=pxy(e);if(mode==='outline'){points=[p];contours=[];strokes=[];active=points;}else if(mode==='add'){if(contours.length>=15){history.pop();return;}active=[p];contours.push(active);}else{const s={kind:mode==='keep'?1:-1,radius:Number($('brush').value)/100,points:[p]};strokes.push(s);active=s.points;}overlay.setPointerCapture(e.pointerId);dirty();draw();};
overlay.onpointermove=e=>{if(!active||!overlay.hasPointerCapture(e.pointerId))return;const p=pxy(e),last=active[active.length-1];if(active.length<10000&&Math.hypot(p[0]-last[0],p[1]-last[1])>.0015){active.push(p);draw();}};
function end(e){if(!active)return;if(mode==='add'){if(active.length<3)contours.pop();else if(contours.length===1&&Number($('band').value)>3.5){$('band').value='3.5';$('band').oninput();}}active=null;draw();state();status.textContent=mode==='outline'&&points.length<3?'Обведите объект одной линией.':'Разметка готова.';if((mode!=='outline'||points.length>=3)&&$('auto').checked&&e.type==='pointerup')$('run').click();}
overlay.onpointerup=end;overlay.onpointercancel=end;overlay.onlostpointercapture=end;
$('undo').onclick=()=>{if(!history.length||worker)return;const s=history.pop();points=s.points;contours=s.contours;strokes=s.strokes;$('band').value=s.band;$('band').oninput();dirty();draw();state();if(ready&&$('auto').checked)$('run').click();};$('clear').onclick=()=>{if(worker)return;snapshot();points=[];contours=[];strokes=[];modeTo('automatic');dirty();draw();state();if(ready&&$('auto').checked)$('run').click();};
$('band').oninput=()=>{$('bandval').value=Number($('band').value).toFixed(1).replace('.',',')+'%';dirty();};$('brush').oninput=()=>{$('brushval').value=Number($('brush').value).toFixed(2).replace('.',',')+'%';};$('d20').onchange=$('shoulder-clean').onchange=$('region').onchange=$('cf').onchange=$('lock').onchange=$('group').onchange=$('hair').onchange=()=>{dirty();if($('auto').checked&&ready)$('run').click();};
let g3CurrentFile=null,g3SourceWidth=0,g3SourceHeight=0;
async function g3Metadata(file){
 const url=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{
   const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Не удалось открыть изображение'));img.src=url;
  });
  return {width:image.naturalWidth,height:image.naturalHeight};
 }finally{URL.revokeObjectURL(url);}
}
async function g3Decode(file,size){
 if(size.width===g3SourceWidth&&size.height===g3SourceHeight)return createImageBitmap(file);
 try{return await createImageBitmap(file,{resizeWidth:size.width,resizeHeight:size.height,resizeQuality:'high',imageOrientation:'from-image'});}catch{
  let image;try{image=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{image=await createImageBitmap(file);}
  const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;canvas.getContext('2d').drawImage(image,0,0,size.width,size.height);image.close();return canvas;
 }
}
async function g3Load(file){
 const token=++rev;worker?.terminate();worker=null;ready=false;active=null;points=[];contours=[];strokes=[];history=[];finalPixels=null;
 source.width=overlay.width=target.width=1;source.height=overlay.height=target.height=1;modeTo('automatic');state();$('stop').disabled=true;g3CurrentFile=file||null;
 if(!file){g3SourceWidth=g3SourceHeight=0;$('image-meta').textContent='Нет фотографии';status.dataset.state='idle';status.textContent='Выберите фото (0,5–8 МП).';return;}
 status.dataset.state='loading';status.textContent='Чтение размеров и проверка бюджета…';
 try{
  const meta=await g3Metadata(file);if(token!==rev)return;
  if(meta.width<2||meta.height<2||meta.width*meta.height>12000000)throw Error('Размер вне диапазона 2 px – 12 МП');
  g3SourceWidth=meta.width;g3SourceHeight=meta.height;
  const mp=Number($('resolution').value),size=workingSize(g3SourceWidth,g3SourceHeight,mp),plan=preflight(g3SourceWidth,g3SourceHeight,mp);
  if(!plan.fits)throw Error(`Расчётный пик ${Math.ceil(plan.peakBytes/1e6)} МБ превышает 500 МБ. Выберите меньшее разрешение.`);
  const bitmap=await g3Decode(file,size);
  try{if(token!==rev)return;source.width=overlay.width=size.width;source.height=overlay.height=size.height;source.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0,size.width,size.height);}finally{if(bitmap.close)bitmap.close();}
  ready=true;fileName=file.name.replace(/\.[^.]+$/,'');$('image-meta').textContent=`${fileName} · ${meta.width} × ${meta.height} · рабочий ${size.width} × ${size.height}`;status.dataset.state='idle';status.textContent=`${size.width} × ${size.height} · ${mp} МП · расчётный пик ${Math.ceil(plan.peakBytes/1e6)} МБ. Автоматическая обработка…`;state();draw();$('run').click();
 }catch(e){if(token===rev){ready=false;status.dataset.state='error';status.textContent='Ошибка: '+e.message;state();}}
}
$('photo').onchange=()=>g3Load($('photo').files[0]);
$('resolution').onchange=()=>{if(g3CurrentFile)g3Load(g3CurrentFile);};
const workerScript=[d9,autoContours,d12,flatBackdrop,chromaticCleanup,textureCleanup,regionRefine,d20Fusion,humanGeometry22,recoverPortraitCrown,shoulderBackdropCleanup,runD13].map(fn=>fn.toString()).join("\n")+"\nself.onmessage=({data})=>{try{const r=runD13(new Uint8ClampedArray(data.buffer),data.w,data.h,data.opts);self.postMessage(r,[r.pixels.buffer]);}catch(e){self.postMessage({error:e.message});}}";
$('run').onclick=()=>{if(!ready||worker)return;const token=++rev,w=source.width,h=source.height,input=source.getContext('2d').getImageData(0,0,w,h).data;finalPixels=null;status.dataset.state='running';status.textContent='Уточнение формы и прозрачности…';const url=URL.createObjectURL(new Blob([workerScript],{type:'text/javascript'}));function finish(error,data){if(token!==rev)return;worker?.terminate();worker=null;$('stop').disabled=true;if(error){status.dataset.state='error';status.textContent='Ошибка: '+error;state();return;}target.width=w;target.height=h;finalPixels=data.pixels;target.getContext('2d').putImageData(new ImageData(finalPixels,w,h),0,0);window.algorithmicV2Metrics=data.metrics;status.dataset.state='done';status.textContent=`Готово · ${data.metrics.route==='manual-contour'?'ручной режим':data.metrics.route==='automatic-group'?'авто: группа':data.metrics.route==='automatic-uniform'?'авто: однородный фон':data.metrics.route==='existing-alpha'?'исходная прозрачность':'авто'} · ${data.metrics.ms} мс · ${data.metrics.cf.applied?'CF применён':('CF: '+data.metrics.cf.reason)} · ${data.metrics.ml.applied?'цвет уточнён':'RGB Lock'}${data.metrics.d20?(data.metrics.d20.selected==='D18'?' · исходная маска сохранена':' · уточнено '+data.metrics.d20.changed+' px'):''}`;if(data.metrics.d22?.changed)status.textContent+=' · анатомия: '+data.metrics.d22.changed+' px';if(data.metrics.crown)status.textContent+=data.metrics.crown.added?' · макушка +'+data.metrics.crown.added+' px':' · макушка: '+data.metrics.crown.reason;if(data.metrics.shoulderClean)status.textContent+=data.metrics.shoulderClean.removed?' · фон плеча −'+data.metrics.shoulderClean.removed+' px':' · плечи: '+data.metrics.shoulderClean.reason;if(data.metrics.fallback)status.textContent+=' · резервная схема Classic';state();}try{worker=new Worker(url);state();$('stop').disabled=false;worker.onmessage=({data})=>finish(data.error,data);worker.onerror=e=>finish(e.message||'Ошибка Worker');worker.postMessage({buffer:input.buffer,w,h,opts:{scheme:$('scheme').value,points,contours,strokes,band:Number($('band').value)/100,rgbLock:$('lock').checked,closedForm:$('cf').checked,group:$('group').checked,region:$('region').checked,shoulderClean:$('shoulder-clean').checked,d20:$('d20').checked,hair:$('hair').checked}},[input.buffer]);}catch(e){finish(e.message);}finally{URL.revokeObjectURL(url);}};
$('stop').onclick=()=>{++rev;worker?.terminate();worker=null;$('stop').disabled=true;status.dataset.state='stopped';status.textContent='Остановлено';state();};
$('save').onclick=()=>{if(!finalPixels)return;target.toBlob(blob=>{if(!blob)return;const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=fileName+'-algorithmic-v2.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');};state();

$('scheme').onchange=()=>{dirty();if(ready&&!worker)$('run').click();};
$('reset').onclick=()=>{if(worker)return;$('scheme').value='smart';$('resolution').value='4';$('d20').checked=$('cf').checked=$('lock').checked=$('hair').checked=$('auto').checked=true;$('region').checked=$('group').checked=$('shoulder-clean').checked=false;$('band').value='6.5';$('brush').value='1';$('band').oninput();$('brush').oninput();if(g3CurrentFile)g3Load(g3CurrentFile);else{points=[];contours=[];strokes=[];history=[];modeTo('automatic');dirty();draw();state();}};

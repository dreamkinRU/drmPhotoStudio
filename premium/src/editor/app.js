const $=id=>document.getElementById(id),source=$('source'),overlay=$('overlay'),target=$('result'),status=$('status');let points=[],contours=[],strokes=[],history=[],mode='automatic',active=null,worker=null,ready=false,rev=0,fileName='photo',finalPixels=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function modeTo(m){mode=m;for(const k of ['automatic','rectangle','outline','add','keep','remove'])$(k).setAttribute('aria-pressed',String(m===k));}for(const k of ['automatic','rectangle','outline','add','keep','remove'])$(k).onclick=()=>{if(k==='automatic'){snapshot();points=[];contours=[];strokes=[];modeTo(k);dirty();draw();if(ready&&!worker)$('run').click();}else modeTo(k);};
function snapshot(){history.push({points:points.map(p=>p.slice()),contours:contours.map(c=>c.map(p=>p.slice())),band:$('band').value,strokes:strokes.map(s=>({kind:s.kind,radius:s.radius,points:s.points.map(p=>p.slice())}))});if(history.length>30)history.shift();}
function state(){ $('run').disabled=!ready||!!worker;$('run-secondary').disabled=$('run').disabled;$('undo').disabled=!!worker||!history.length;$('clear').disabled=!!worker||!ready;$('save').disabled=!finalPixels||!!worker;$('resolution').disabled=!!worker;$('scheme').disabled=!!worker;$('reset').disabled=!!worker;for(const k of ['automatic','rectangle','outline','add','keep','remove','band','brush','cf','lock','group','hair','region','d20','shoulder-clean','auto'])$(k).disabled=!!worker;}
function dirty(){finalPixels=null;clearChainReview();if(ready&&!worker){status.dataset.state='dirty';status.textContent='Параметры изменены. Запустите обработку.';}state();}
function draw(){const g=overlay.getContext('2d'),w=overlay.width,h=overlay.height;g.clearRect(0,0,w,h);function path(ps,color,width,close){if(!ps.length)return;g.beginPath();g.moveTo(ps[0][0]*w,ps[0][1]*h);for(let p of ps.slice(1))g.lineTo(p[0]*w,p[1]*h);if(close&&ps.length>2)g.closePath();g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke();if(ps.length===1){g.beginPath();g.arc(ps[0][0]*w,ps[0][1]*h,width/2,0,Math.PI*2);g.fillStyle=color;g.fill();}}
 for(const c of contours)path(c,'#43ee88',Math.max(3,Math.min(w,h)*.006),c!==active);path(points,'#43ee88',Math.max(3,Math.min(w,h)*.006),!active||mode!=='outline');for(const s of strokes)path(s.points,s.kind===1?'#43ee88aa':'#ff5555aa',2*s.radius*Math.min(w,h),false);}
function pxy(e){const r=overlay.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];}
overlay.onpointerdown=e=>{if(!ready||worker||active||e.button!==0||mode==='automatic'||!$('advanced').open)return;if(mode==='add'&&points.length<3){status.textContent='Для дополнительного контура сначала создайте основной.';return;}e.preventDefault();snapshot();const p=pxy(e);if((mode==='outline'||mode==='rectangle')){points=[p];contours=[];strokes=[];active=points;}else if(mode==='add'){if(contours.length>=15){history.pop();return;}active=[p];contours.push(active);}else{const s={kind:mode==='keep'?1:-1,radius:Number($('brush').value)/100,points:[p]};strokes.push(s);active=s.points;}overlay.setPointerCapture(e.pointerId);dirty();draw();};
overlay.onpointermove=e=>{if(!active||!overlay.hasPointerCapture(e.pointerId))return;const p=pxy(e),last=active[active.length-1];if(mode==='rectangle'){const a=active[0];active.splice(1,active.length-1,[p[0],a[1]],p,[a[0],p[1]]);draw();return;}if(active.length<10000&&Math.hypot(p[0]-last[0],p[1]-last[1])>.0015){active.push(p);draw();}};
function end(e){if(!active)return;if(mode==='add'){if(active.length<3)contours.pop();else if(contours.length===1&&Number($('band').value)>3.5){$('band').value='3.5';$('band').oninput();}}active=null;draw();state();status.textContent=mode==='outline'&&points.length<3?'Обведите объект одной линией.':'Разметка готова.';if((!['outline','rectangle'].includes(mode)||points.length>=3)&&$('auto').checked&&e.type==='pointerup')$('run').click();}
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
 const token=++rev;worker?.terminate();worker=null;ready=false;active=null;points=[];contours=[];strokes=[];history=[];finalPixels=null;clearChainReview();renderChain();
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
const chainNames={cf:'Closed Form Matting',foreground:'Foreground Recovery',floor:'Connected Floor Cleanup',chroma:'Chromatic Cleanup',texture:'Group Texture',region:'Region Refine',fusion:'D20 Fusion',anatomy:'Human Geometry',head:'Independent RGB Head',shoulder:'Shoulder Cleanup'};
let chainOrder=Object.keys(chainNames),chainCustom=false,chainImages=[];
function chainDefaults(){return [...($('cf').checked?['cf']:[]),...(!$('lock').checked?['foreground']:[]),'floor','chroma','texture',...($('region').checked?['region']:[]),...($('d20').checked?['fusion',...(!['smart','portrait'].includes($('scheme').value)?['anatomy']:[])]:[]),...(['smart','portrait'].includes($('scheme').value)?['head']:[]),...($('shoulder-clean').checked?['shoulder']:[])];}
let chainEnabled=new Set(chainDefaults());
const parameterSchema=chainParameterSchema();let chainParameters={},chainStrengths={},draggedChain=null,expandedChain=null;
const chainIds=()=>chainOrder.filter(id=>chainEnabled.has(id));
function resetChain(){
 chainCustom=false;chainOrder=Object.keys(chainNames);chainEnabled=new Set(chainDefaults());
 chainParameters={};chainStrengths={};expandedChain=null;
 $('chain-strength').value='4';$('chain-cf-radius').value='4';$('chain-rgb-strength').value='100';
 $('base-portrait').checked=$('base-strand').checked=true;$('base-sensitivity').value='50';
 renderChain();dirty();
}
function moveChain(from,to){
 if(worker||from===to||from<0||to<0||to>=chainOrder.length)return;
 const [id]=chainOrder.splice(from,1);chainOrder.splice(to,0,id);chainCustom=true;renderChain();dirty();
}
function renderChain(){
 const root=$('chain-list');root.replaceChildren();const stageIcons={"cf":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5\"/></svg>","foreground":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z\"/></svg>","floor":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 3h18v18H3zM3 12h18M12 3v18\"/></svg>","chroma":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3v18M4 8l16 8\"/></svg>","texture":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z\"/></svg>","region":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"7\"/><path d=\"M12 1v6m0 10v6M1 12h6m10 0h6\"/></svg>","fusion":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"9\" cy=\"10\" r=\"6\"/><circle cx=\"15\" cy=\"14\" r=\"6\"/></svg>","anatomy":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"5\" r=\"3\"/><path d=\"M5 22v-6a7 7 0 0 1 14 0v6\"/></svg>","head":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M7 21v-4C0 10 5 3 12 3s11 7 6 13l-2 2v3z\"/></svg>","shoulder":"<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m8 3-6 4 3 6 3-2v10h8V11l3 2 3-6-6-4a4 4 0 0 1-8 0z\"/></svg>"};
 const button=(label,cls,action,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.disabled=disabled;b.onclick=action;return b;};
 chainOrder.forEach((id,i)=>{
  const row=document.createElement('div');row.className='chain-item';row.dataset.algorithm=id;
  const bar=document.createElement('div');bar.className='chain-bar';
  const handle=button('⠿','chain-handle',()=>{},!!worker);handle.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 4h.01M15 4h.01M9 12h.01M15 12h.01M9 20h.01M15 20h.01\"/></svg>";handle.draggable=!worker;
  handle.title='Перетащить '+chainNames[id];handle.setAttribute('aria-label',handle.title);
  handle.ondragstart=e=>{draggedChain=id;e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';};
  handle.onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();moveChain(i,i+(e.key==='ArrowUp'?-1:1));root.querySelector('[data-algorithm="'+id+'"] .chain-handle')?.focus();}};
  handle.ondragend=()=>{draggedChain=null;root.querySelectorAll('.drop-target').forEach(x=>x.classList.remove('drop-target'));};
  const name=button((i+1)+'. '+chainNames[id],'chain-name',()=>{
   chainCustom=true;if(chainEnabled.has(id))chainEnabled.delete(id);else{chainEnabled.add(id);if(id==='head')chainEnabled.delete('anatomy');if(id==='anatomy')chainEnabled.delete('head');}renderChain();dirty();
  },!!worker);name.insertAdjacentHTML('afterbegin',stageIcons[id]);name.setAttribute('aria-pressed',String(chainEnabled.has(id)));
  const toggle=button(expandedChain===id?'⌃':'⌄','chain-expand',()=>{expandedChain=expandedChain===id?null:id;renderChain();});
  toggle.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m6 9 6 6 6-6\"/></svg>";toggle.setAttribute('aria-label','Параметры '+chainNames[id]);toggle.setAttribute('aria-expanded',String(expandedChain===id));
  bar.append(handle,name,toggle);row.append(bar);
  if(expandedChain===id){
   const panel=document.createElement('div');panel.className='chain-params';
   function slider(label,min,max,step,value,change,key){
    const l=document.createElement('label'),o=document.createElement('output'),input=document.createElement('input');
    l.textContent=label+' · ';o.textContent=value;input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;
    input.dataset.parameter=key;input.disabled=!!worker;input.setAttribute('aria-label',label);
    input.oninput=()=>{const v=Number(input.value);o.textContent=v;change(v);dirty();};l.append(o,input);panel.append(l);
   }
   const cfg=parameterSchema[id];slider(cfg.label,cfg.min,cfg.max,cfg.step,chainParameters[id]??cfg.default,v=>chainParameters[id]=v,id);
   slider('Сила изменения (%)',0,100,1,chainStrengths[id]??100,v=>chainStrengths[id]=v,'strength');
   if(id==='texture'){
    const l=document.createElement('label');l.textContent='Режим текстуры';
    const sel=document.createElement('select');sel.append(new Option('3 · мягко','3'),new Option('4 · активно','4'));sel.value=$('chain-strength').value;sel.disabled=!!worker;
    sel.onchange=()=>{$('chain-strength').value=sel.value;dirty();};l.append(sel);panel.append(l);
   }
   panel.append(button('Сбросить параметры этапа','chain-param-reset',()=>{delete chainParameters[id];delete chainStrengths[id];if(id==='texture')$('chain-strength').value='4';renderChain();dirty();},!!worker));
   row.append(panel);
  }
  row.ondragover=e=>{if(!worker&&draggedChain){e.preventDefault();e.dataTransfer.dropEffect='move';row.classList.add('drop-target');}};
  row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('drop-target');};
  row.ondrop=e=>{e.preventDefault();const from=chainOrder.indexOf(draggedChain),to=chainOrder.indexOf(id);draggedChain=null;root.querySelectorAll('.drop-target').forEach(x=>x.classList.remove('drop-target'));moveChain(from,to);};
  root.append(row);
 });
 $('chain-reset').disabled=$('chain-import').disabled=$('chain-inspect').disabled=!!worker;
 for(const id of ['base-portrait','base-strand','base-sensitivity'])$(id).disabled=!!worker;
 $('chain-count').textContent=chainIds().length+' / '+chainOrder.length+' активны';
}
$('chain-reset').onclick=resetChain;
for(const id of ['base-portrait','base-strand','base-sensitivity','chain-inspect'])$(id).addEventListener('input',dirty);
$('chain-preview').onchange=()=>{
 const snap=chainImages[Number($('chain-preview').value)];const c=$('chain-canvas');$('chain-png').disabled=!snap;
 if(!snap){c.width=c.height=1;return;}c.width=source.width;c.height=source.height;c.getContext('2d').putImageData(new ImageData(snap.pixels,c.width,c.height),0,0);$('chain-zoom').onchange();
};
function clearChainReview(){
 chainImages=[];$('chain-canvas').width=$('chain-canvas').height=1;$('chain-png').disabled=true;
 $('chain-log').textContent='';$('chain-preview').replaceChildren(new Option('Выберите этап','-1'));
}
function showChain(data){
 clearChainReview();chainImages=data.snapshots||[];
 $('chain-log').textContent=(data.metrics.chain||[]).map((s,i)=>(i+1)+'. '+chainNames[s.id]+': '+(s.state==='executed'?'выполнен':'пропущен')+' · '+s.ms+' ms · порог '+s.parameter+' · '+s.strength+'% '+s.reason).join('\n');
 $('chain-preview').replaceChildren(new Option('Выберите этап','-1'),...chainImages.map((s,i)=>new Option((chainNames[s.id]||'Base segmentation'),String(i))));
}
function syncChain(){if(!chainCustom){chainEnabled=new Set(chainDefaults());renderChain();}}
for(const id of ['d20','region','shoulder-clean','cf','lock'])$(id).addEventListener('change',syncChain);
$('chain-export').onclick=()=>{
 const blob=new Blob([JSON.stringify({version:3,scheme:$('scheme').value,order:chainOrder,enabled:chainIds(),textureStrength:Number($('chain-strength').value),chainStrengths,chainParameters,base:{portrait:$('base-portrait').checked,strand:$('base-strand').checked,sensitivity:Number($('base-sensitivity').value)}},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='drm-chain.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('chain-import').onchange=async()=>{
 if(worker)return;try{
 const f=$('chain-import').files[0];if(!f||f.size>16000)throw Error('Invalid preset file');
 const p=JSON.parse(await f.text()),keys=Object.keys(chainNames);if(worker)return;
 if(![2,3].includes(p.version)||!Array.isArray(p.order)||p.order.length!==keys.length||new Set(p.order).size!==keys.length||p.order.some(k=>!keys.includes(k))||!Array.isArray(p.enabled)||new Set(p.enabled).size!==p.enabled.length||p.enabled.some(k=>!keys.includes(k))||(p.enabled.includes('head')&&p.enabled.includes('anatomy'))||!['smart','classic','uniform','group','portrait'].includes(p.scheme)||![3,4].includes(p.textureStrength))throw Error('Invalid preset');
 const legacy=p.cfRadius!==undefined?{cf:p.cfRadius}:{};
 const legacyMix={...(p.chainStrengths??{})};
 if(p.version===2&&p.rgbStrength!==undefined){if(!Number.isFinite(p.rgbStrength)||p.rgbStrength<0||p.rgbStrength>100)throw Error('Invalid RGB strength');legacyMix.foreground=Math.round((legacyMix.foreground??100)*p.rgbStrength/100);}
 const {parameters,mix}=validateChainParameters(p.version===2?legacy:p.chainParameters,p.version===2?legacyMix:p.chainStrengths);
 const base=p.base??{portrait:true,strand:true,sensitivity:50};
 if(typeof base.portrait!=='boolean'||typeof base.strand!=='boolean'||!Number.isFinite(base.sensitivity)||base.sensitivity<0||base.sensitivity>100)throw Error('Invalid base settings');
 chainParameters=parameters;chainStrengths=mix;chainOrder=p.order;chainEnabled=new Set(p.enabled);chainCustom=true;
 $('scheme').value=p.scheme;$('chain-strength').value=String(p.textureStrength);
 $('base-portrait').checked=base.portrait;$('base-strand').checked=base.strand;$('base-sensitivity').value=String(base.sensitivity);
 expandedChain=null;renderChain();dirty();status.textContent='Схема загружена. Запустите обработку.';
 }catch(e){status.textContent='Ошибка схемы: '+e.message;}finally{$('chain-import').value='';}
};
$('chain-png').onclick=()=>{const snap=chainImages[Number($('chain-preview').value)];if(!snap)return;$('chain-canvas').toBlob(b=>{if(!b)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=snap.id+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});};
$('chain-zoom').onchange=()=>{$('chain-canvas').style.width=(Number($('chain-zoom').value)*$('chain-canvas').width/100)+'px';};
renderChain();
const workerScript=[algorithmicClosedForm,algorithmicForegroundRecovery,d9,autoContours,d12,flatBackdrop,chromaticCleanup,textureCleanup,regionRefine,d20Fusion,humanGeometry22,independentRGBHead,shoulderBackdropCleanup,chainParameterSchema,validateChainParameters,floorCleanup,runD13].map(fn=>fn.toString()).join("\n")+"\nself.onmessage=({data})=>{try{const r=runD13(new Uint8ClampedArray(data.buffer),data.w,data.h,data.opts);self.postMessage(r,[r.pixels.buffer]);}catch(e){self.postMessage({error:e.message});}}";
$('run-secondary').onclick=()=>$('run').click();
$('run').onclick=()=>{if(!ready||worker)return;const selected=chainIds();if(chainCustom&&selected.includes('head')&&(selected.includes('anatomy'))){status.textContent='Несовместимая цепочка: Head исключает Human Geometry';return;}const token=++rev,w=source.width,h=source.height,input=source.getContext('2d').getImageData(0,0,w,h).data;finalPixels=null;clearChainReview();status.dataset.state='running';status.textContent='Уточнение формы и прозрачности…';const url=URL.createObjectURL(new Blob([workerScript],{type:'text/javascript'}));function finish(error,data){if(token!==rev)return;worker?.terminate();worker=null;$('stop').disabled=true;if(!error&&JSON.stringify(data.metrics.chain.map(s=>s.id))!==JSON.stringify(selected))error='Порядок Worker не совпадает с выбранной цепочкой';if(error){renderChain();status.dataset.state='error';status.textContent='Ошибка: '+error;state();return;}target.width=w;target.height=h;finalPixels=data.pixels;target.getContext('2d').putImageData(new ImageData(finalPixels,w,h),0,0);window.algorithmicV2Metrics=data.metrics;showChain(data);renderChain();status.dataset.state='done';status.textContent=`Готово · ${data.metrics.route==='manual-contour'?'ручной режим':data.metrics.route==='automatic-group'?'авто: группа':data.metrics.route==='automatic-uniform'?'авто: однородный фон':data.metrics.route==='existing-alpha'?'исходная прозрачность':'авто'} · ${data.metrics.ms} мс · ${data.metrics.cf.applied?'CF применён':('CF: '+data.metrics.cf.reason)} · ${data.metrics.ml.applied?'цвет уточнён':'RGB Lock'}${data.metrics.d20?(data.metrics.d20.selected==='D18'?' · исходная маска сохранена':' · уточнено '+data.metrics.d20.changed+' px'):''}`;if(data.metrics.d22?.changed)status.textContent+=' · анатомия: '+data.metrics.d22.changed+' px';if(data.metrics.rgbHead)status.textContent+=data.metrics.rgbHead.added||data.metrics.rgbHead.removed?' · RGB Head: +'+data.metrics.rgbHead.added+' / −'+data.metrics.rgbHead.removed+' px':' · RGB Head: '+data.metrics.rgbHead.reason;if(data.metrics.shoulderClean)status.textContent+=data.metrics.shoulderClean.removed?' · фон плеча −'+data.metrics.shoulderClean.removed+' px':' · плечи: '+data.metrics.shoulderClean.reason;if(data.metrics.fallback)status.textContent+=' · резервная схема Classic';state();}try{worker=new Worker(url);state();renderChain();$('stop').disabled=false;worker.onmessage=({data})=>finish(data.error,data);worker.onerror=e=>finish(e.message||'Ошибка Worker');worker.postMessage({buffer:input.buffer,w,h,opts:{chainStrengths:{...chainStrengths},chainParameters:{...chainParameters},portraitRefine:$('base-portrait').checked,strandRefine:$('base-strand').checked,sensitivity:Number($('base-sensitivity').value),chain:selected,inspect:$('chain-inspect').checked,textureStrength:Number($('chain-strength').value),scheme:$('scheme').value,points,contours,strokes,band:Number($('band').value)/100,rgbLock:$('lock').checked,closedForm:$('cf').checked,group:$('group').checked,region:$('region').checked,shoulderClean:$('shoulder-clean').checked,d20:$('d20').checked,hair:$('hair').checked}},[input.buffer]);}catch(e){finish(e.message);}finally{URL.revokeObjectURL(url);}};
$('stop').onclick=()=>{++rev;worker?.terminate();worker=null;$('stop').disabled=true;clearChainReview();status.dataset.state='stopped';status.textContent='Остановлено';state();renderChain();};
$('save').onclick=()=>{if(!finalPixels)return;target.toBlob(blob=>{if(!blob)return;const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=fileName+'-algorithmic-v2.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');};state();

$('scheme').onchange=()=>{if(!chainCustom){chainEnabled=new Set(chainDefaults());renderChain();}dirty();if(ready&&!worker)$('run').click();};
$('reset').onclick=()=>{if(worker)return;$('scheme').value='smart';$('resolution').value='4';$('d20').checked=$('cf').checked=$('lock').checked=$('hair').checked=$('auto').checked=true;$('region').checked=$('group').checked=$('shoulder-clean').checked=false;$('band').value='6.5';$('brush').value='1';$('band').oninput();$('brush').oninput();resetChain();if(g3CurrentFile)g3Load(g3CurrentFile);else{points=[];contours=[];strokes=[];history=[];modeTo('automatic');dirty();draw();state();}};

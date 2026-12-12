import io,json,time,resource,urllib.request
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
import onnxruntime as ort
from pathlib import Path
out=Path('quality-evidence');out.mkdir(exist_ok=True)
def fixtures():
 for name in ['hair','thin','soft','lowcontrast']:
  a=Image.new('L',(640,480));d=ImageDraw.Draw(a)
  d.ellipse((190,45,450,360),fill=255);d.rounded_rectangle((140,270,500,465),40,fill=255)
  if name=='hair':
   for i in range(45): d.line((210+i*5,110,110+i*9,15+(i%7)*8),fill=180+i%76,width=2)
  if name=='thin':
   for i in range(12):d.line((320,250,40+i*48,20),fill=255,width=3)
  if name=='soft':a=a.filter(ImageFilter.GaussianBlur(5))
  alpha=np.asarray(a,dtype=np.float32)/255
  y,x=np.indices(alpha.shape);bg=np.stack([100+35*np.sin(x/11),120+35*np.cos(y/17),145+30*np.sin((x+y)/19)],-1)
  fg=np.array([125,135,150] if name=='lowcontrast' else [65,40,25])
  rgb=np.uint8(np.clip(alpha[...,None]*fg+(1-alpha[...,None])*bg,0,255))
  Image.fromarray(rgb).save(out/(name+'-input.png'));a.save(out/(name+'-truth.png'))
  yield name,rgb,alpha
def metrics(p,a):
 edge=(a>0)&(a<1);u=(p>=.5)|(a>=.5)
 return dict(mae=float(np.abs(p-a).mean()),iou=float(((p>=.5)&(a>=.5)).sum()/max(1,u.sum())),soft_mae=float(np.abs(p-a)[edge].mean()) if edge.any() else None)
import sys
size=int(sys.argv[1])
url=('https://huggingface.co/clevr-tools/birefnet-lite-web/resolve/main/birefnet_lite_%d_fp16w.onnx'%size if size!=1024 else 'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/model.onnx')
model=out/'model.onnx';urllib.request.urlretrieve(url,model)
opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.enable_cpu_mem_arena=False;opts.enable_mem_pattern=False
s=ort.InferenceSession(str(model),sess_options=opts,providers=['CPUExecutionProvider'])
rows=[]
for name,rgb,a in fixtures():
 x=np.asarray(Image.fromarray(rgb).resize((size,size),Image.Resampling.BILINEAR),dtype=np.float32)/255
 x=((x-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)).transpose(2,0,1)[None]
 t=time.perf_counter();z=s.run(['output_image'],{'input_image':x})[0];elapsed=time.perf_counter()-t
 p=1/(1+np.exp(-np.clip(z[0,0],-80,80)));p=np.asarray(Image.fromarray(p).resize((640,480),Image.Resampling.BILINEAR))
 Image.fromarray(np.uint8(np.clip(p,0,1)*255)).save(out/(name+'-prediction.png'))
 rows.append(dict(name=name,seconds=elapsed,**metrics(p,a)))
result=dict(size=size,backend='native CPU',model_url=url,model_bytes=model.stat().st_size,process_peak_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,fixtures='synthetic diagnostic only',rows=rows)
(out/'metrics.json').write_text(json.dumps(result,indent=2));print(json.dumps(result));model.unlink()

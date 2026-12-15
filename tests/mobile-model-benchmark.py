import argparse, json, time, resource
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
p=argparse.ArgumentParser()
p.add_argument('model',choices=['hair','modnet'])
p.add_argument('weights')
a=p.parse_args()
out=Path('evidence/mobile');out.mkdir(parents=True,exist_ok=True)
t=time.perf_counter()
if a.model=='hair':
 import mediapipe as mp
 from mediapipe.tasks.python import vision
 engine=vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(base_options=mp.tasks.BaseOptions(model_asset_path=a.weights),output_confidence_masks=True,output_category_mask=False))
else:
 import onnxruntime as ort
 opts=ort.SessionOptions();opts.intra_op_num_threads=2
 engine=ort.InferenceSession(a.weights,sess_options=opts,providers=['CPUExecutionProvider'])
init=time.perf_counter()-t
records=[]
for name in ['portrait','hair-portrait']:
 im=Image.open('evidence/'+name+'.jpg').convert('RGB')
 baseline=Image.open('evidence/'+name+'-A.png').convert('RGBA')
 im=im.resize(baseline.size)
 t=time.perf_counter()
 if a.model=='hair':
  result=engine.segment(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.array(im)))
  labels=list(engine.labels)
  if len(result.confidence_masks)!=2: raise RuntimeError('Unexpected hair mask count')
  idx=labels.index('hair') if 'hair' in labels else 1
  mask=result.confidence_masks[idx].numpy_view().copy()
 else:
  x=np.asarray(im.resize((512,512)),dtype=np.float32)/127.5-1
  mask=np.squeeze(engine.run(None,{engine.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0])
 elapsed=time.perf_counter()-t
 if mask.ndim!=2 or not np.isfinite(mask).all() or mask.min() < -0.01 or mask.max()>1.01: raise RuntimeError('Invalid probability mask')
 alpha=Image.fromarray(np.uint8(np.clip(mask,0,1)*255)).resize(im.size,Image.Resampling.BILINEAR)
 alpha.save(out/f'{name}-{a.model}-mask.png')
 rgba=im.convert('RGBA');rgba.putalpha(alpha);rgba.save(out/f'{name}-{a.model}.png')
 black=Image.new('RGBA',im.size,(0,0,0,255));black.alpha_composite(rgba);black.convert('RGB').save(out/f'{name}-{a.model}-black.png')
 base=np.asarray(baseline.getchannel('A'));pred=np.asarray(alpha)
 records.append(dict(name=name,seconds=elapsed,peak_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,opaque_baseline_low_candidate=int(((base>=250)&(pred<64)).sum()),mask_min=float(mask.min()),mask_max=float(mask.max())))
 if a.model=='hair':
  # Hair-only output is diagnostic, not a whole-person matte.
  print('Hair labels',labels)
(out/f'{a.model}-metrics.json').write_text(json.dumps(dict(model=a.model,weights_bytes=Path(a.weights).stat().st_size,init_seconds=init,platform='Linux CPU Python, not mobile browser',records=records),indent=2))

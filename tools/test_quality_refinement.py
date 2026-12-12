import json
from pathlib import Path
import numpy as np
from PIL import Image
from quality_refinement import refine,dehalo
out=Path('quality-evidence')
rows=[]
for f in sorted(out.glob('*-truth.png')):
 name=f.name.removesuffix('-truth.png')
 a=np.asarray(Image.open(f),dtype=np.float32)/255
 rgb=np.asarray(Image.open(out/(name+'-input.png')).convert('RGB'))
 p=np.asarray(Image.open(out/(name+'-prediction.png')),dtype=np.float32)/255
 q=refine(rgb,p)
 c=dehalo(rgb,q)
 edge=(a>0)&(a<1)
 fg=np.array([125,135,150] if name=='lowcontrast' else [65,40,25])/255
 err=lambda x:float(np.abs(x-a).mean())
 color=lambda x:float(np.abs(x[edge]-fg).mean()) if edge.any() else None
 assert np.array_equal(c[q>=.99],(rgb.astype(np.float32)/255)[q>=.99])
 rows.append(dict(name=name,baseline_mae=err(p),refined_mae=err(q),baseline_color_mae=color(rgb/255),dehalo_color_mae=color(c)))
 Image.fromarray(np.uint8(q*255)).save(out/(name+'-refined.png'))
 Image.fromarray(np.uint8(np.clip(c,0,1)*255)).save(out/(name+'-dehalo.png'))
(out/'refinement.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows))

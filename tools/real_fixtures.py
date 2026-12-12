from datasets import load_dataset
from pathlib import Path
import hashlib,json
from PIL import Image
out=Path('real-fixtures');out.mkdir(exist_ok=True)
ds=load_dataset('nobg/P3M-10K',split='P3M_500_P',streaming=True)
rows=[]
for i,row in enumerate(ds.take(8)):
 im=row['image'].convert('RGB');a=row['mask'].convert('L')
 assert im.size==a.size
 im.thumbnail((1000,1500));a=a.resize(im.size,Image.Resampling.BILINEAR)
 name=f'p3m-{i:02d}'
 im.save(out/(name+'.png'));a.save(out/(name+'-truth.png'))
 rows.append(dict(name=name,sha256=hashlib.sha256((out/(name+'.png')).read_bytes()).hexdigest(),alpha_sha256=hashlib.sha256((out/(name+'-truth.png')).read_bytes()).hexdigest()))
assert len(rows)==8
(out/'manifest.json').write_text(json.dumps(rows,indent=2))

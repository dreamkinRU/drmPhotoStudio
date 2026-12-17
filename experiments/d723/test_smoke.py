"""Public synthetic end-to-end smoke test. Never uses private photographs."""
import io,json,sys,tempfile,zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from d723 import run,load,official_trimap,official_tensor,LABELS

def png(a):
    b=io.BytesIO();Image.fromarray(a).save(b,format='PNG');return b.getvalue()
with tempfile.TemporaryDirectory() as td:
    d=Path(td);w=h=96;y,x=np.mgrid[:h,:w];r=np.hypot(x-48,y-40)
    a=np.rint(np.clip((34-r)/12,0,1)*255).astype(np.uint8)
    rgb=np.rint(a[...,None]/255*np.array([65,42,24])+(1-a[...,None]/255)*np.array([240,235,219])).astype(np.uint8)
    source=np.dstack((rgb,np.full_like(a,255)));ref=np.dstack((rgb,a))
    hair=np.where(r<38,220,0).astype(np.uint8);g=np.zeros((6,h,w),np.uint8)
    g[1]=hair;g[0]=255-hair;g[2,60:75,44:54]=255
    orig=png(rgb);p=d/'fixture.zip'
    m=dict(schema='drmPhotoStudio.diagnostic.v1',width=w,height=h,engine='D7.9',original=dict(entry='original.png',bytes=len(orig),exactBytes=True),semantic=dict(complete=True,labels=LABELS,roi=dict(x=0,y=0,width=w,height=h)))
    with zipfile.ZipFile(p,'w') as z:
        z.writestr('manifest.json',json.dumps(m));z.writestr('original.png',orig)
        z.writestr('source-processing.png',png(source));z.writestr('reference-d74.png',png(ref))
        z.writestr('masks/input-alpha.png',png(a));z.writestr('masks/hair-segmenter.png',png(hair))
        for i,k in enumerate(LABELS):
            z.writestr('masks/global-'+k+'.png',png(g[i]));z.writestr('masks/roi-'+k+'.png',png(g[i]))
    R,base,u,protect=load(p)
    assert set(np.unique(official_trimap(a)))=={0,128,255}
    assert official_tensor(R,official_trimap(a)).shape==(1,4,1024,1024)
    stats=run(p,Path(sys.argv[1]),d/'out',threads=2)
    candidate=np.array(Image.open(d/'out/d723-candidate.png').convert('RGBA'))
    assert candidate.shape==ref.shape and stats['writable']>0
    assert np.array_equal(candidate[~u],base[~u]) and np.array_equal(candidate[protect],base[protect])
    assert stats['outside_allowed']==stats['protected_changed']==0
    print('Real ONNX inference on public synthetic fixture + Object Freeze: PASS (not visual acceptance)')

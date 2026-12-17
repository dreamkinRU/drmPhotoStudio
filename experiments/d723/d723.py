"""D7.23 experimental offline ViTMatte + F/B reconstruction.

Adapted from the local D7.23 experiment: standalone input/output, no hardcoded
portrait crops, no network requests and no writes outside the output directory.
Visual quality NOT accepted. Do not replace the stable pipeline.
"""
import argparse, hashlib, io, json, time, zipfile
from pathlib import Path
import numpy as np
from scipy import ndimage as ndi, sparse
from scipy.sparse.linalg import spsolve
from PIL import Image, ImageOps

MODEL_SHA='d232841ac9d9657df3e62f6c92ed425ee25df18d337245cd8b903fc1ba183631'
LABELS=['background','hair','body-skin','face-skin','clothes','others']

def require(condition,message):
    if not condition: raise ValueError(message)

def linear(rgb):
    s=np.asarray(rgb,dtype=np.float32)/255
    return np.where(s<=.04045,s/12.92,((s+.055)/1.055)**2.4)

def srgb(rgb):
    v=np.clip(rgb,0,1)
    return np.rint(255*np.where(v<=.0031308,12.92*v,1.055*v**(1/2.4)-.055)).astype(np.uint8)

def load(path):
    with zipfile.ZipFile(path) as z:
        require(z.testzip() is None,'ZIP CRC failure')
        require(len(set(z.namelist()))==len(z.namelist()),'Duplicate ZIP entries')
        m=json.loads(z.read('manifest.json')); w,h=m['width'],m['height']; sem=m['semantic']
        require(m['schema']=='drmPhotoStudio.diagnostic.v1' and sem['complete'],'Complete D7.13 diagnostic archive required')
        require(0<w*h<=12_000_000 and w>0 and h>0,'Invalid dimensions')
        r=sem['roi'];x,y,rw,rh=(r[k] for k in ('x','y','width','height'))
        require(0<=x<x+rw<=w and 0<=y<y+rh<=h,'Invalid ROI')
        require(sem['labels']==LABELS,'Unexpected semantic labels')
        orig=z.read(m['original']['entry'])
        require(len(orig)==m['original']['bytes'] and m['original']['exactBytes'],'Original bytes mismatch')
        def read(n,W=w,H=h,mask=False):
            with Image.open(io.BytesIO(z.read(n))) as im:
                require(im.size==(W,H),'Bad dimensions: '+n)
                a=np.array(im.convert('RGBA'))
            if mask:
                require(np.array_equal(a[:,:,0],a[:,:,1]) and np.array_equal(a[:,:,0],a[:,:,2]) and (a[:,:,3]==255).all(),'Invalid grayscale mask: '+n)
                return a[:,:,0]
            return a
        source=read('source-processing.png')
        # The evaluated D7.23 baseline is D7.4 Balanced, not D7.4 Auto.
        ref=read('reference-d74.png' if m.get('engine')!='D7.4' else 'result-current.png')
        hair=read('masks/hair-segmenter.png',mask=True)
        g=np.stack([read('masks/global-'+k+'.png',mask=True) for k in LABELS])
        l=np.stack([read('masks/roi-'+k+'.png',rw,rh,True) for k in LABELS])
        raw=read('masks/input-alpha.png',mask=True)
        rgb=np.array(ImageOps.exif_transpose(Image.open(io.BytesIO(orig))).convert('RGB'))
    require(np.array_equal(rgb,source[:,:,:3]),'Original RGB differs from processing RGB; use matching-resolution diagnostic export')
    region=np.zeros((h,w),bool); box=np.s_[y:y+rh,x:x+rw]; region[box]=True
    lh=np.zeros_like(raw); lb=np.zeros_like(raw);lh[box]=l[1];lb[box]=l[0]
    protect=np.max(g[2:],axis=0)>38;protect[box]|=np.max(l[2:],axis=0)>38
    valid=region&~protect&(source[:,:,3]==255);a=ref[:,:,3]
    fg0=valid&(raw>=250)&(g[1]>=185)&(hair>=180)&(lh>=140)&(a>=250)
    bg0=valid&(raw<=5)&(g[0]>=185)&(hair<=35)&(lb>=150)&(a<=5)
    fg=ndi.binary_erosion(fg0,iterations=2);bg=ndi.binary_erosion(bg0,iterations=2)
    require(fg.any() and bg.any(),'Missing consensus seeds')
    df=ndi.distance_transform_edt(~fg);db=ndi.distance_transform_edt(~bg)
    support=(hair>=14)|(g[1]>=18)|(lh>=24)
    u=valid&~fg&~bg&support&(df<=55)&(db<=55)&(a<250)
    require(u.any(),'Empty writable hair region')
    return rgb,ref,u,protect

def official_trimap(mask):
    s=np.ones((10,10),bool);t=np.full(mask.shape,128,np.uint8)
    t[ndi.binary_erosion(mask>240,structure=s)]=255
    t[ndi.binary_erosion(mask<10,structure=s,border_value=1)]=0
    return t

def official_tensor(rgb,t):
    c=np.asarray(Image.fromarray(rgb).resize((1024,1024),Image.Resampling.BILINEAR),np.float32)/255
    m=np.asarray(Image.fromarray(t).resize((1024,1024),Image.Resampling.NEAREST),np.float32)/255
    return np.concatenate([c.transpose(2,0,1),m[None]])[None].astype(np.float32)

def foreground(rgb,candidate,u,protect):
    # Same fixed-alpha, coupled F/B linear system as the local D7.23 experiment.
    C=linear(rgb).astype(np.float64);a=candidate[:,:,3]/255.;h,w=a.shape
    n=int(u.sum());idx=np.full(a.shape,-1,np.int32);idx[u]=np.arange(n)
    ys,xs=np.where(u);p=a[u];q=1-p
    rows=[];cols=[];vals=[];rhs=np.vstack([p[:,None]*C[u],q[:,None]*C[u]])
    diag=np.r_[p*p,q*q];ids=np.arange(n)
    rows.extend([ids,ids+n]);cols.extend([ids+n,ids]);vals.extend([p*q,p*q])
    for dy,dx in ((-1,0),(1,0),(0,-1),(0,1)):
        Y=ys+dy;X=xs+dx;ok=(Y>=0)&(Y<h)&(X>=0)&(X<w)
        i=ids[ok];Y=Y[ok];X=X[ok];j=idx[Y,X];aj=a[Y,X];ai=p[i]
        v=.03+np.abs(ai-aj);inside=j>=0
        for off,isfg in ((0,True),(n,False)):
            k=i[inside];l=j[inside];wt=v[inside]
            np.add.at(diag,k+off,wt);rows.append(k+off);cols.append(l+off);vals.append(-wt)
            known=(~inside)&((aj>=.97) if isfg else (aj<=.03))
            k=i[known];wt=v[known]*2
            np.add.at(diag,k+off,wt);np.add.at(rhs,k+off,wt[:,None]*C[Y[known],X[known]])
    reg=.002;diag+=reg;rhs+=reg*np.vstack([C[u],C[u]])
    rows.append(np.arange(2*n));cols.append(np.arange(2*n));vals.append(diag)
    M=sparse.coo_matrix((np.concatenate(vals),(np.concatenate(rows),np.concatenate(cols))),shape=(2*n,2*n)).tocsc()
    v=spsolve(M,rhs);rel=float(np.linalg.norm(M@v-rhs)/max(np.linalg.norm(rhs),1e-12))
    require(np.isfinite(v).all() and rel<1e-8,'F/B solve failed')
    F=np.clip(v[:n],0,1)
    out=candidate.copy();edit=u&(a>0)&(a<.98)
    out[edit,:3]=srgb(F[(p>0)&(p<.98)])
    changed=np.any(out[:,:,:3]!=candidate[:,:,:3],axis=2)
    require(not np.any(changed&(~u|protect)) and np.array_equal(out[:,:,3],candidate[:,:,3]),'F/B freeze violation')
    return out,dict(matrix_nnz=int(M.nnz),residual=rel,rgb_changed=int(changed.sum()))

def run(path,model,output,threads=4):
    import onnxruntime as ort
    require(hashlib.sha256(model.read_bytes()).hexdigest()==MODEL_SHA,'Model SHA-256 mismatch')
    rgb,ref,u,protect=load(path)
    t=official_trimap(ref[:,:,3]);tensor=official_tensor(rgb,t)
    opt=ort.SessionOptions();opt.intra_op_num_threads=threads;opt.inter_op_num_threads=1
    start=time.perf_counter()
    session=ort.InferenceSession(str(model),sess_options=opt,providers=['CPUExecutionProvider'])
    load_ms=(time.perf_counter()-start)*1000
    ins=session.get_inputs()
    require(len(ins)==1 and ins[0].name=='pixel_values' and list(ins[0].shape)==[1,4,1024,1024] and ins[0].type=='tensor(float)','Unexpected model interface')
    start=time.perf_counter()
    alpha=session.run(None,{'pixel_values':tensor})[0]
    inference_ms=(time.perf_counter()-start)*1000
    require(alpha.shape==(1,1,1024,1024) and np.isfinite(alpha).all(),'Unexpected Alpha tensor')
    b=np.asarray(Image.fromarray((np.clip(alpha[0,0],0,1)*255).astype(np.uint8)).resize((ref.shape[1],ref.shape[0]),Image.Resampling.BILINEAR))
    official=ref.copy();official[u,3]=b[u]
    start=time.perf_counter();out,stats=foreground(rgb,official,u,protect)
    changed=np.any(out!=ref,axis=2)
    require(not np.any(changed&(~u|protect|(ref[:,:,3]>=250))),'Object Freeze violation')
    stats.update(writable=int(u.sum()),alpha_changed=int((official[:,:,3]!=ref[:,:,3]).sum()),outside_allowed=int((changed&~u).sum()),protected_changed=int((changed&protect).sum()),load_ms=round(load_ms,2),inference_ms=round(inference_ms,2),foreground_ms=round((time.perf_counter()-start)*1000,1),model_sha256=MODEL_SHA,visual_status='NOT_ACCEPTED',experimental=True)
    output.mkdir(parents=True,exist_ok=True)
    Image.fromarray(official).save(output/'d723-rembg-alpha.png')
    Image.fromarray(out).save(output/'d723-candidate.png')
    Image.fromarray(t).save(output/'rembg-trimap.png')
    (output/'metrics.json').write_text(json.dumps(stats,indent=2))
    print(json.dumps(stats,indent=2))
    return stats

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('diagnostic',type=Path);p.add_argument('model',type=Path);p.add_argument('output',type=Path);p.add_argument('--threads',type=int,default=4);a=p.parse_args()
    require(1<=a.threads<=32,'threads must be 1..32')
    run(a.diagnostic,a.model,a.output,a.threads)

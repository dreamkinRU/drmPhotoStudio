import numpy as np
from scipy.ndimage import uniform_filter, distance_transform_edt
def refine(rgb,alpha,r=4,eps=.0025):
    # Local luminance guided filter, restricted to uncertain pixels.
    g=np.asarray(rgb,dtype=np.float32)@np.array([.299,.587,.114],np.float32)/255
    p=np.asarray(alpha,dtype=np.float32)
    mean=lambda x:uniform_filter(x,size=2*r+1,mode='reflect')
    mg,mp=mean(g),mean(p)
    a=(mean(g*p)-mg*mp)/(np.maximum(mean(g*g)-mg*mg,0)+eps)
    q=np.clip(mean(a)*g+mean(mp-a*mg),0,1)
    return np.where((p>.01)&(p<.99),q,p)
def dehalo(rgb,alpha):
    # Estimate background from nearest confident background pixel.
    p=np.asarray(alpha,dtype=np.float32)
    c=np.asarray(rgb,dtype=np.float32)/255
    if not np.any(p<=.01):return c
    idx=distance_transform_edt(p>.01,return_distances=False,return_indices=True)
    bg=c[tuple(idx)]
    recovered=np.clip((c-(1-p[...,None])*bg)/np.maximum(p[...,None],.1),0,1)
    return np.where(((p>.1)&(p<.99))[...,None],recovered,c)

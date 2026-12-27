"""Pack physical sky radiance, not a tone-mapped sky screenshot.
After sky_capture.py: python source/hd/pack_sky.py sky.npy
"""
from pathlib import Path
from PIL import Image
from scipy.ndimage import gaussian_filter
import sys, numpy as np, json, hashlib
root=Path(__file__).resolve().parents[2]
name='kloofendal_48d_partly_cloudy_puresky'
raw=root/'source'/'hd'/(name+'_4k.hdr')
def stat(f):
    return dict(path=f.relative_to(root).as_posix(),size=f.stat().st_size,sha256=hashlib.sha256(f.read_bytes()).hexdigest())
meta=dict(asset='Kloofendal 48d Partly Cloudy (Pure Sky)',authors={'Greg Zaal':'Original','Jarod Guest':'Sky Edits'},
    license='CC0 1.0',url='https://polyhaven.com/a/'+name,download='https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/'+raw.name,
    files=[stat(raw)])
assert meta['files'][0]['sha256']=='3061c00a16ecae748e84fd6c44c04804f539c118bb66325db858bad87b11bf88'
a=np.load(sys.argv[1]).astype(np.float32)
j,i=np.where(a[:,:,1]>22000)
u,v=(i.mean()+.5)/4096,(j.mean()+.5)/1024
meta['sun']=[round(float(u),6),round(float(v),6)]
print(meta['sun'])
assert abs(u-.595)<.002 and abs(v-.533)<.005
# Remove the hard disc and its high-energy, partially aliased aureole.
# Preserve the backlit cloud rim. The sun is drawn at full angular resolution
# by the sky shader and also drives the shadow projection.
y,x=np.ogrid[:1024,:4096]
d=np.hypot((x-u*4096)*.668,y-v*1024)
theta=np.clip((d-12.)/143.,0,1)
k=(theta*theta*(3-2*theta)).astype(np.float32)
soft=1.28+2.03*k
a=a/np.maximum(1,a.max(axis=2)/soft)[:,:,None]
a=a*k[:,:,None]+gaussian_filter(a,(28,28,0),mode='reflect')*(1-k[:,:,None])
def export(name,a):
    p=root/name
    p.parent.mkdir(exist_ok=True,parents=True)
    # RGB each channel stores log2(1+8L), scaled by five stops.
    enc=np.rint(np.clip(np.log2(1+8*a)*51,0.,255.)).astype(np.uint8)
    Image.fromarray(enc[::-1]).save(p,quality=95,subsampling=0,optimize=True)
    meta['files'].append(stat(p))
    assert np.sqrt(np.square((2.**(np.asarray(Image.open(p),dtype=np.float32)[::-1]/51)-1)/8-a).mean())<.022
    print(p.name,p.stat().st_size)
export('source/hd/sky_chroma_4k.jpg',a)
export('assets/sky_chroma_2k.jpg',a.reshape(512,2,2048,2,3).mean(axis=(1,3)))
(root/'source/hd/sky.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8',newline='\n')

"""Pack CC0 terrestrial and drone rock surveys. Source JPEGs stay intact.
The web build substitutes 4K albedo and 2K surface data in high detail.
Heights are periodic, little enough for CPU use while building road cuts.
"""
from pathlib import Path
import numpy as np
from PIL import Image
import hashlib,json
import scipy.ndimage as nd

src=Path(__file__).resolve().parent
root=src.parents[1]
out=root/'assets'/'strata'
out.mkdir(exist_ok=True)
metadata=json.loads((src/'stone.json').read_text(encoding='utf8'))
manifest=[]
def record(path):
    manifest.append(dict(path=path.relative_to(root).as_posix(),size=path.stat().st_size,
             sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
for material in metadata:
    for f in material['files']:
        assert hashlib.sha256((root/f['path']).read_bytes()).hexdigest()==f['sha256']
    name=material['url'].split('/')[-1]
    def fetch(channel,size):
        path=src/f'{name}_{channel}_4k.jpg'
        with Image.open(path) as im:
            return im.resize((size,size),Image.Resampling.LANCZOS)
    def raw(channel,size):
        return np.array(fetch(channel,size),dtype=np.float32)/255
    base=out/f'{name}_diff_1k.jpg'
    fetch('diff',1024).save(base,quality=93,subsampling=0,optimize=True)
    record(base)
    for n,dir in [(1024,out),(2048,src)]:
        normal=raw('nor_gl',n)*2-1
        normal/=np.maximum(.005,np.linalg.norm(normal,axis=2,keepdims=True))
        data=np.dstack([.5+.5*normal[:,:,:2],raw('ao',n),raw('rough',n)])
        packed=dir/f'{name}_surface.png'
        Image.fromarray(np.uint8(np.clip(data,0.,1.)*255+.5)).save(packed,compress_level=7)
        record(packed)
        print(name,n,packed.stat().st_size,flush=True)
    h=raw('disp',192)
    h=nd.gaussian_filter(h,sigma=1.64 if name=='marble_cliff_06' else 1.22,mode='wrap')
    # Row 0 at the foot of the texture, as for WebGL flipY=true.
    table=out/f'{name}_relief.bin'
    table.write_bytes(np.uint8(h[::-1,:]*255+.5).tobytes())
    record(table)
(out/'maps.json').write_bytes((json.dumps(manifest,indent=2)+'\n').encode())

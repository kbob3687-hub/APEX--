"""Pack CC0 Forest Leaves 02 into the runtime PBR layout. Preserve all 4K originals.
Normals are tangent-space OpenGL. AO and roughness are linear, not sRGB.
"""
import hashlib,json
from pathlib import Path
from PIL import Image
base=Path(__file__).resolve().parent
pack=base.parents[1]/'assets'/'forest'
pack.mkdir(exist_ok=True)
def stat(path):
    return dict(path=path.relative_to(base.parents[1]).as_posix(),bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
def path(name):return base/f'forest_leaves_02_{name}_4k.jpg'
def output(tile):
    return pack if tile==1024 else base
files=[]
for kind in ['diffuse','nor_gl','rough','ao','disp']:
    f=path(kind)
    image=Image.open(f)
    assert image.size==(4096,4096)
    info=stat(f)
    info['source']='https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/forest_leaves_02/'+f.name
    files.append(info)
def down(img,n):
    return img.resize((n,n),Image.Resampling.LANCZOS)
col=pack/'forest_leaves_02_diffuse_1k.jpg'
im=Image.open(path('diffuse')).convert('RGB')
down(im,1024).save(col,quality=94,subsampling=0,optimize=True)
files.append(stat(col))
im.close()
for tile in [1024,2048]:
    # Resample bands independently. Roughness must not premultiply normal XY.
    rg=down(Image.open(path('nor_gl')).convert('RGB'),tile).split()[:2]
    ao,rough=[down(Image.open(path(k)).convert('L'),tile) for k in ('ao','rough')]
    packed=output(tile)/'humus.png'
    Image.merge('RGBA',(*rg,ao,rough)).save(packed,compress_level=6)
    files.append(stat(packed))
    height=output(tile)/'litter_height.png'
    down(Image.open(path('disp')).convert('L'),tile//2).save(height,compress_level=7)
    files.append(stat(height))
meta=dict(asset='Forest Leaves 02',authors={'Rob Tuytel':'All'},license='CC0 1.0',
    url='https://polyhaven.com/a/forest_leaves_02',width_m=3,files=files)
(base/'forest.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
print([(d['path'],d['bytes']) for d in files[-5:]])

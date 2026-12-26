"""Cycles projection of scan relief in 3 m patches. Small tiles bound peak RAM.
A 24-pixel overlap is wider than the AO ray length. The outer edge wraps the scan.
No camera, sky, lights, water, paint, traffic or vehicle enter this bake.
"""
import sys, gc, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=setup('aggregate')
dim=4096
tile=512
count=1 if draft else dim//tile
N=count*tile
halo=24
step=3./dim
amplitude=.014
hd=ROOT/'source/hd'
cache=ROOT.parent.parent/'work/iv'
tmp=tempfile.TemporaryDirectory(prefix='APEX-material-',dir=str(cache) if cache.exists() else None)
folder=Path(tmp.name)
def storage(name,depth=1):
    return np.memmap(str(folder/name),dtype='f4',mode='w+',shape=(dim,dim,depth) if depth>1 else (dim,dim))
def ingest(path,name,n=1,decode=False):
    m=bpy.data.images.load(str(path),check_existing=False)
    assert tuple(m.size)==(dim,dim)
    m.colorspace_settings.name='Non-Color'
    data=np.empty((dim,dim,4),dtype='f4')
    m.pixels.foreach_get(data.ravel())
    bpy.data.images.remove(m)
    dst=storage(name,n)
    for y in range(0,dim,96):
        src=data[y:y+96,:,:n] if n>1 else data[y:y+96,:,0]
        if decode:
            src=np.where(src<=.04045,src/12.92,((src+.055)/1.055)**2.4)
        dst[y:y+96]=src
    dst.flush()
    info(name,float(dst.min()),float(dst.max()))
    return dst

height=ingest(HERE/'asphalt_02_disp_4k.png','relief')
color=ingest(hd/'asphalt_02_diff_4k.jpg','albedo',3,True)
rough=ingest(hd/'asphalt_02_rough_4k.jpg','rough')
reference=ingest(hd/'asphalt_02_nor_gl_4k.jpg','reference',3)
low=plate('One mapped piece of flat roadway',step*tile,step*tile)
report.update(metres=3.,relief_metres=amplitude,tile=tile,halo=halo,tile_count=count**2,
              grid_triangles_excluding_halo=2*N*N,displacement='asphalt_02_disp_4k.png')
# Store each LOD in linear RGB until the final transfer. Assemble in strips.
dest={}
for k in [1,4]:
    for ch,d in [('base',3),('nra',4)]:
        dest[k,ch]=np.memmap(str(folder/(ch+str(k))),mode='w+',dtype='f4',shape=(N//k,N//k,d))
a=np.arange(-halo,tile+halo,dtype='i4')
X,Y=np.meshgrid((a.astype('f4')+.5)*step,(a.astype('f4')+.5)*step)
checks=[]
def project(x,y):
    ix=np.ix_((a+y)%dim,(a+x)%dim)
    h=height[ix]
    rgb=color[ix]
    r=rough[ix]
    mesh=height_grid('Aggregate | %d %d'%(x,y),X,Y,(h-.62)*amplitude)
    # Worn stone vs bitumen: subdued near-white fragments and raised roughness
    # for the aggregate. No occlusion is multiplied into base colour.
    exposed=ease((h-.63)*5.)
    rgb*=.95+.095*exposed[:,:,None]
    rgb=rgb/(1+.21*rgb)
    rgb=np.dstack([rgb,np.ones_like(h)])
    roughness=np.clip(r*.92+.029+.052*exposed,.28,.975)
    mat=material('Asphalt and mineral chips')
    bind_fields(mesh,mat,rgb,roughness)
    def run(kind,n=1):
        return bake(low,[mesh],kind,(tile,tile),n,extrusion=.009,distance=.023,margin=0,radius=.015)
    normal=run('NORMAL')
    assert normal[:,:,3].min()>.99
    base=run('BASE')
    surface=run('ROUGHNESS')
    ao=run('AO_LOCAL',1 if draft else 2)
    baked=normalize(normal[:,:,:3]*2.-1.)
    ref=normalize(reference[y:y+tile,x:x+tile,:]*2.-1.)
    metrics={'x':x,'y':y,'mean_dot':float(np.sum(baked*ref,axis=-1).mean()),
        'corr_u':float(np.corrcoef(baked[:,:,0].ravel(),ref[:,:,0].ravel())[0,1]),
        'corr_v':float(np.corrcoef(baked[:,:,1].ravel(),ref[:,:,1].ravel())[0,1])}
    checks.append(metrics)
    info('scan orientation',metrics)
    assert min(metrics['corr_u'],metrics['corr_v'])>.65
    # Preserve the scan's highest frequencies without adding the gradient
    # twice. Both vectors are in the same OpenGL tangent frame.
    normal=normalize(.76*baked+.24*ref)
    for k in (1,4):
        v=down(normal,k)
        loss=np.clip(1.-np.linalg.norm(v,axis=-1,keepdims=True),0,1)
        res=normalize(v)
        filtered=np.sqrt(np.clip(down(surface[:,:,:1]**2,k)+loss*.56,0,1))
        region=np.s_[y//k:(y+tile)//k,x//k:(x+tile)//k]
        dest[k,'base'][region]=down(base[:,:,:3],k)
        dest[k,'nra'][region]=np.concatenate([res[:,:,:2]*.5+.5,filtered,down(ao[:,:,:1],k)],axis=2)
    data=mesh.data
    bpy.data.objects.remove(mesh,do_unlink=True)
    bpy.data.meshes.remove(data)
    bpy.data.materials.remove(mat)

for y in range(0,N,tile):
    for x in range(0,N,tile):
        info('tile',x,y,'of',N)
        project(x,y)
        gc.collect()
report['normal_agreement']=checks
for k,where in [(4,OUT),(1,HI)]:
    for ch in ['base','nra']:
        buf=dest[k,ch]
        buf.flush()
        png(where/('aggregate_'+ch+'.png'),buf,srgb=ch=='base')
        del buf
dest.clear()
del height,color,rough,reference
gc.collect()
tmp.cleanup()
info('aggregate packed')


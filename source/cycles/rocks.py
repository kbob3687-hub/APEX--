"""Project the original Poly Haven scans directly onto the shipped mesh UVs.
Usage: blender -b --factory-startup -P source/cycles/rocks.py -- --id 1
Run once per specimen so the process can return all of its scan memory.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *

i=int(args[args.index('--id')+1]) if '--id' in args else 1
label='stone'+str(i)
sc=setup(label)
key=['rock_09','coast_land_rocks_03','coastal_cliff_02'][i]
folder=ROOT/'source'/'coast'/key
bpy.ops.import_scene.gltf(filepath=str(next(folder.glob('*.gltf'))),merge_vertices=True)
hi=max((o for o in sc.objects if o.type=='MESH'),key=lambda o:len(o.data.polygons))
active(hi)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
hi.location=(0,0,0)
bpy.context.view_layer.update()
dims=np.array(hi.dimensions,dtype='f4')
span=float(max(dims))
info('scan',key,'meters',dims)
assert np.allclose(dims,json.loads((folder.parent/'bake.json').read_text())[i]['dimensions'],rtol=.0002)
level='near' if i==0 else 'hero'
path=ROOT/'assets'/'cliffs'/(key+'_'+level+'.bin')
data=path.read_bytes()
n,k=struct.unpack_from('<II',data)
vtx=np.frombuffer(data,'<f4',n*8,8).reshape(-1,8)
faces=np.frombuffer(data,'<u2',k,8+32*n).reshape(-1,3)
# Undo the permutation and nonuniform unit-box scale from coast/bake.py.
# Normals require the inverse transpose. Never use position scaling for them.
xyz=vtx[:,[0,2,1]]*[1,-1,1]*dims*.5
normal=normalize(vtx[:,[3,5,4]]*[1,-1,1]/dims)
uv=vtx[:,6:8].copy()
low=obj('Runtime '+key,xyz.tolist(),faces.tolist(),uv,smooth=True)
low.data.normals_split_custom_set_from_vertices(normal.tolist())
m=material('Unshadowed scan')
hi.data.materials.clear()
hi.data.materials.append(m)
p=m.node_tree.nodes.get('Principled BSDF')
def field(name):
    return next(folder.glob('textures/*_'+name+'_*.jpg'))
c=texture(m,field('diff'))
r=texture(m,field('arm'),True)
ng=texture(m,field('nor_gl'),True)
put(m,p.inputs['Base Color'],c)
put(m,p.inputs['Roughness'],node(m,'SeparateXYZ',r).outputs[1])
put(m,p.inputs['Normal'],node(m,'NormalMap',.72,ng).outputs[0])
sc.view_settings.view_transform='Standard'
report.update(source=key,projection=level,extent_m=dims.tolist(),low_sha256=hashlib.sha256(data).hexdigest(),
    ambient='Cycles local proximity only; ARM red channel intentionally unused')
side=384 if draft else (1024 if i==0 else 2048)
def run(kind,spp=1):
    return bake(low,[hi],kind,(side,side),spp,extrusion=span*[.013,.0065,.0045][i],
                distance=span*[.044,.019,.014][i],margin=3 if draft else 9,radius=span*.045)
norm=run('NORMAL')
base=run('BASE')
rough=run('ROUGHNESS')
ao=run('AO_LOCAL',1 if draft else 2)
# Empty texels include UV gutters, overhangs and a few cage misses. Provide
# a colour-continuous fallback from the original scan (never multiply in AO).
valid=(base[:,:,3]>.5)&(norm[:,:,2]>.50)&(norm[:,:,3]>.5)&(ao[:,:,3]>.5)&(rough[:,:,0]>.05)&(base[:,:,0]>.001)
report['mapped_texels_ratio_including_empty_gutters']=float(valid.mean())
report['unoccupied_or_missed']=int((ao[:,:,3]<.5).sum())
report['back_facing_texels']=int(((norm[:,:,2]<.485)&(norm[:,:,3]>.5)).sum())
info('mapped',valid.mean(),'backfaces',report['back_facing_texels'])
assert valid.mean()>.41
def fallback(key,channels):
    im=bpy.data.images.load(str(field(key)),check_existing=False)
    im.colorspace_settings.name='Non-Color'
    if im.size[0]!=side:im.scale(side,side)
    tmp=np.empty((side,side,4),dtype='f4')
    im.pixels.foreach_get(tmp.ravel())
    bpy.data.images.remove(im)
    return tmp[~valid,:channels]
fb=fallback('diff',3)
base[~valid,:3]=np.where(fb<=.04045,fb/12.92,((fb+.055)/1.055)**2.4)
norm[~valid,:3]=fallback('nor_gl',3)
rough[~valid,0]=fallback('arm',2)[:,1]
ao[~valid,0]=1.
rough[:,:,0]=np.clip(rough[:,:,0],.46,.99)
info('mean projected base',np.mean(base[valid,:3],axis=0))
package(label,base,norm,rough,ao,2)


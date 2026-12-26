"""Run in Blender 4.3: blender -b -t 3 --factory-startup --python-exit-code 1 -P source/coast/bake.py"""
from pathlib import Path
from mathutils import Vector
import bpy, numpy as np,struct,json
base=Path(__file__).resolve().parent
out=base.parent.parent/'assets'/'cliffs'
out.mkdir(exist_ok=True)
def load(path,data=False):
 t=bpy.data.images.load(str(path),check_existing=False)
 if data:t.colorspace_settings.name='Non-Color'
 buf=np.empty(t.size[0]*t.size[1]*4,dtype=np.float32)
 t.pixels.foreach_get(buf)
 return buf.reshape(t.size[1],t.size[0],4)
def save(src,name,size):
 tex=bpy.data.images.new(name,width=len(src),height=len(src),float_buffer=True)
 tex.colorspace_settings.name='Linear Rec.709'
 tex.pixels.foreach_set(src.ravel())
 tex.update()
 tex.scale(size,size)
 sc=bpy.context.scene
 sc.view_settings.view_transform='Standard'
 sc.render.image_settings.file_format='JPEG'
 sc.render.image_settings.quality=92
 tex.save_render(str(out/(name+'.jpg')),scene=sc)
 bpy.data.images.remove(tex)
def meshdata(obj):
 mesh=obj.data
 uv=mesh.uv_layers.active.data
 verts=[];ids={};indices=[]
 for tri in mesh.loop_triangles:
  for l,i in zip(tri.loops,tri.vertices):
   u,v=uv[l].uv
   sig=(i,round(u*65535),round(v*65535))
   if sig not in ids:
    ids[sig]=len(verts)
    p=mesh.vertices[i].co
    n=mesh.vertices[i].normal
    verts.append([p.x,p.z,-p.y,n.x,n.z,-n.y,u,v])
   indices.append(ids[sig])
 assert len(verts)<65536
 return struct.pack('<II',len(verts),len(indices))+np.array(verts,dtype='<f4').tobytes()+np.array(indices,dtype='<u2').tobytes()
manifest=[]
for ident,key in enumerate(['rock_09','coast_land_rocks_03','coastal_cliff_02']):
 folder=base/key
 if not (folder/'source.json').exists():continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(next(folder.glob('*.gltf'))),merge_vertices=True)
 obj=max((m for m in bpy.context.scene.objects if m.type=='MESH'),key=lambda o:len(o.data.polygons))
 bpy.context.view_layer.objects.active=obj
 bpy.ops.object.select_all(action='DESELECT')
 obj.select_set(True)
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 print('Object',key,len(obj.data.polygons),list(obj.dimensions),flush=True)
 bpy.ops.object.mode_set(mode='EDIT')
 bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.mesh.remove_doubles(threshold=.000015)
 bpy.ops.object.mode_set(mode='OBJECT')
 bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
 obj.location=(0,0,0)
 a,b,c=obj.dimensions
 obj.scale=(2/a,2/b,2/c)
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 rgb=load(next(folder.glob('textures/*_diff_*.jpg')))
 arm=load(next(folder.glob('textures/*_arm_*.jpg')),True)
 rgb[:,:,:3]*=.27+.78*arm[:,:,0:1]
 rgb[:,:,3]=1
 save(rgb,key,1024)
 save(rgb,key+'_hd',2048)
 del rgb,arm
 log={'name':key,'dimensions':[a,b,c],'original':len(obj.data.polygons),'triangles':[]}
 for name,limit in [('hero',14500),('near',2300),('edge',460),('far',110)]:
  if len(obj.data.polygons)>limit:
   mod=obj.modifiers.new('Quadric simplification','DECIMATE')
   mod.ratio=limit/len(obj.data.polygons)
   mod.use_collapse_triangulate=True
   bpy.ops.object.modifier_apply(modifier=mod.name)
  obj.data.calc_loop_triangles()
  (out/(key+'_'+name+'.bin')).write_bytes(meshdata(obj))
  log['triangles'].append(len(obj.data.loop_triangles))
 print(log,flush=True)
 manifest.append(log)
 (base/'bake.json').write_text(json.dumps(manifest,indent=2))

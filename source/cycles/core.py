"""APEX portable Cycles baker. Blender 4.3.2, NumPy from Blender, no add-ons."""
from pathlib import Path
from time import perf_counter
import zlib, struct, hashlib, json, sys, os, math
import bpy, numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
OUT=ROOT/'assets'/'cycles'
HI=HERE/'master'
HI.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
draft='--draft' in args
if draft:
    OUT=ROOT.parent.parent/'work'/'iv'/'draft'
    HI=OUT/'master'
    HI.mkdir(parents=True,exist_ok=True)

def info(*args):
    print('APEX',*args,flush=True)

report={}

def setup(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.render.engine='CYCLES'
    sc.cycles.device='CPU'
    sc.cycles.samples=4
    sc.cycles.use_denoising=False
    sc.cycles.max_bounces=3
    sc.cycles.diffuse_bounces=2
    sc.cycles.glossy_bounces=0
    sc.cycles.seed=921
    sc.cycles.use_adaptive_sampling=False
    sc.render.bake.margin_type='EXTEND'
    sc.world=bpy.data.worlds.new('Dark stage')
    sc.world.color=(0,0,0)
    sc.render.threads_mode='FIXED'
    sc.render.threads=5
    sc.view_settings.view_transform='Standard'
    sc.render.image_settings.file_format='PNG'
    report.clear()
    report.update({'asset':name,'engine':'Cycles','version':bpy.app.version_string,
            'device':'CPU','threads':5,'draft':draft,'passes':[],'files':[]})
    return sc

def save_report():
    (HI/(report['asset']+'.json')).write_text(json.dumps(report,indent=2),encoding='utf8')

def obj(name,verts,faces,uv=None,mat=None,smooth=False):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    if uv is not None:
        uv=np.asarray(uv,dtype='f4')
        inds=np.empty(len(data.loops),dtype=np.int32)
        data.loops.foreach_get('vertex_index',inds)
        layer=data.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv',np.ascontiguousarray(uv[inds]).ravel())
    if mat:data.materials.append(mat)
    if smooth:
        data.polygons.foreach_set('use_smooth',np.ones(len(data.polygons),dtype=np.bool_))
    return o

def active(o,src=()):
    bpy.ops.object.select_all(action='DESELECT')
    for s in src:s.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    bpy.context.view_layer.update()

def apply(o,mod):
    active(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)

def material(name,col=(.18,.18,.18),rough=.63,metal=0.):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*col,1.)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    return m

def node(m,key,*inputs):
    n=m.node_tree.nodes.new('ShaderNode'+key)
    for j,value in enumerate(inputs):
        if value is not None:put(m,n.inputs[j],value)
    return n

def put(m,socket,value):
    if isinstance(value,bpy.types.NodeSocket):
        m.node_tree.links.new(value,socket)
    else:socket.default_value=value

def mathop(m,op,*args):
    n=node(m,'Math',*args);n.operation=op
    return n.outputs[0]

def mix(m,t,x,y):
    return node(m,'MixRGB',t,x,y).outputs[0]

def texture(m,path,linear=False,coord=None):
    n=node(m,'TexImage')
    n.image=bpy.data.images.load(str(path),check_existing=False)
    n.image.colorspace_settings.name='Non-Color' if linear else 'sRGB'
    if coord is not None:put(m,n.inputs[0],coord)
    return n.outputs[0]

def store_stage(name):
    if draft:return
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/(name+'.blend')),compress=True,relative_remap=True,copy=True)

def switch_materials(mats,kind,radius):
    save=[]
    for m in mats:
        out=next(n for n in m.node_tree.nodes if n.type=='OUTPUT_MATERIAL' and n.is_active_output)
        surface=out.inputs['Surface']
        source=surface.links[0].from_socket
        p=source.node
        vals=[]
        if kind=='AO_LOCAL':
            ao=node(m,'AmbientOcclusion')
            ao.samples=8 if draft else 20
            ao.inputs['Distance'].default_value=radius
            ao.only_local=True
            vals.append(ao)
            value=ao.outputs['AO']
        elif kind=='BASE':
            inp=p.inputs['Base Color']
            value=inp.links[0].from_socket if inp.links else inp.default_value[:]
        elif kind=='MASK':
            inp=p.inputs['Metallic']
            value=inp.links[0].from_socket if inp.links else (inp.default_value,)*3+(1.,)
        else:raise ValueError(kind)
        emit=node(m,'Emission',value,1.)
        vals.append(emit)
        put(m,surface,emit.outputs[0])
        save.append((m,surface,source,vals))
    return save

def bake(target,source,kind,size,samples=1,extrusion=.025,distance=.07,margin=8,radius=.05,passes=None):
    w,h=size
    sc=bpy.context.scene
    sc.cycles.samples=samples
    sc.render.bake.use_clear=True
    sc.render.bake.use_selected_to_active=bool(source)
    sc.render.bake.use_cage=False
    sc.render.bake.max_ray_distance=distance
    sc.render.bake.cage_extrusion=extrusion
    # Using a float data buffer prevents a view transform on colour and non-colour passes.
    image=bpy.data.images.new('Work '+kind,width=w,height=h,alpha=True,float_buffer=True,is_data=True)
    image.colorspace_settings.name='Non-Color'
    if not target.data.materials:target.data.materials.append(material('Destination'))
    destinations=[]
    for m in set(target.data.materials):
        im=node(m,'TexImage');im.image=image
        m.node_tree.nodes.active=im
        im.select=True
        destinations.append((m,im))
    remap=kind in ['BASE','AO_LOCAL','MASK']
    switched=switch_materials({m for s in (source or [target]) for m in s.data.materials},kind,radius) if remap else []
    active(target,source)
    opts=dict(type='EMIT' if remap else kind,save_mode='INTERNAL',margin=margin,margin_type='EXTEND',
        target='IMAGE_TEXTURES',use_clear=True,use_selected_to_active=bool(source),use_cage=False,
        max_ray_distance=distance,cage_extrusion=extrusion,normal_space='TANGENT',
        normal_r='POS_X',normal_g='POS_Y',normal_b='POS_Z')
    if passes is not None:opts['pass_filter']=set(passes)
    info(kind,w,h,'spp',samples,'sources',len(source))
    t=perf_counter()
    result=bpy.ops.object.bake(**opts)
    if 'FINISHED' not in result:raise RuntimeError(result)
    secs=round(perf_counter()-t,3)
    px=np.empty(w*h*4,dtype='f4')
    image.pixels.foreach_get(px)
    px=px.reshape(h,w,4)
    for m,surface,old,nodes in switched:
        for n in nodes:m.node_tree.nodes.remove(n)
        put(m,surface,old)
    for m,im in destinations:m.node_tree.nodes.remove(im)
    bpy.data.images.remove(image)
    assert np.isfinite(px).all()
    stats={'name':kind,'type':opts['type'],'size':[w,h],'samples':samples,'seconds':secs,
           'selected_to_active':bool(source),'high':sum(sum(len(p.vertices)-2 for p in o.data.polygons) if len(o.data.polygons)<10000 else len(o.data.loop_triangles) for o in source),
           'low':len(target.data.loop_triangles),'margin':margin,'min':float(px[:,:,:3].min()),'peak':float(px[:,:,:3].max()),
           'mean':px.mean(axis=(0,1),dtype='f8').round(5).tolist(),'std':px.std(axis=(0,1),dtype='f8').round(5).tolist()}
    if source:stats.update(extrusion=extrusion,distance=distance)
    if passes:stats['filter']=sorted(passes)
    if kind=='AO_LOCAL':stats.update(distance_ao=radius,ao_samples=8 if draft else 20)
    report['passes'].append(stats)
    info('result',stats)
    save_report()
    return px

def png(dest,pixels,bits=8,srgb=False):
    # PNG row zero is the top. Blender stores the bottom row first.
    # Keep data maps untagged. PNG transfer functions must never touch packed UV data.
    h,w,c=pixels.shape
    assert c in (1,3,4)
    maxval=2**bits-1
    def chunk(tag,raw):
        return struct.pack('!I',len(raw))+tag+raw+struct.pack('!I',zlib.crc32(tag+raw)&0xffffffff)
    enc=zlib.compressobj(level=6)
    out=[]
    for y in range(h,0,-64):
        p=np.clip(pixels[max(y-64,0):y][::-1],0,1)
        if srgb:
            p=np.where(p<=.0031308,p*12.92,1.055*p**(1/2.4)-.055)
        rows=np.rint(p*maxval).astype('u1' if bits==8 else '>u2').view('u1').reshape(len(p),-1)
        stride=c*bits//8
        rows[:,stride:]=rows[:,stride:]-rows[:,:-stride]
        out.append(enc.compress(b''.join(b'\x01'+x.tobytes() for x in rows)))
    out.append(enc.flush())
    data=(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!IIBBBBB',w,h,bits,{1:0,3:2,4:6}[c],0,0,0))+
          (chunk(b'sRGB',b'\x00') if srgb else b'')+chunk(b'IDAT',b''.join(out))+chunk(b'IEND',b''))
    dest.write_bytes(data)
    report['files'].append({'name':str(dest.relative_to(ROOT) if not draft else dest.name).replace(chr(92),'/'),
       'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'size':[w,h],'bits':bits,'srgb':srgb})
    save_report()

def down(a,k):
    if k==1:return a
    h,w=a.shape[:2]
    return a.reshape(h//k,k,w//k,k,-1).mean((1,3))

def normalize(n):
    return n/np.maximum(1e-7,np.linalg.norm(n,axis=-1,keepdims=True))

def package(key,base,normal,rough,ao,ratio=2,master16=False):
    # Channel B is perceptual roughness. A stores hemispherical visibility, not transparency.
    n=normalize(normal[:,:,:3]*2.-1.)
    for k,folder in [(1,HI),(ratio,OUT)]:
        c=down(base[:,:,:3],k)
        v=down(n,k)
        variance=np.clip(1-np.linalg.norm(v,axis=-1,keepdims=True),0,1)
        norm=normalize(v)
        r=np.sqrt(np.clip(down(rough[:,:,:1]**2,k)+.47*variance,.015,1.))
        data=np.concatenate([.5+.5*norm[:,:,:2],r,down(ao[:,:,:1],k)],axis=2)
        png(folder/(key+'_base.png'),c,16 if master16 and k==1 else 8,True)
        png(folder/(key+'_nra.png'),data,16 if master16 and k==1 else 8)
    info(key,'packed')


def grid(name,X,Y,H,mask):
    h,w=X.shape
    p=np.arange(w*h,dtype=np.int32).reshape(h,w)[:-1,:-1][mask]
    faces=np.stack([p,p+1,p+1+w,p+w],axis=1)
    coords=np.stack([X.ravel(),Y.ravel(),H.ravel()],axis=1)
    data=bpy.data.meshes.new(name)
    data.vertices.add(len(coords))
    data.vertices.foreach_set('co',coords.astype('f4').ravel())
    data.loops.add(faces.size)
    data.loops.foreach_set('vertex_index',faces.ravel())
    data.polygons.add(len(faces))
    data.polygons.foreach_set('loop_start',np.arange(0,faces.size,4,dtype=np.int32))
    data.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=np.bool_))
    data.update()
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    return o

def ease(x):
    k=np.clip(x,0,1)
    return k*k*(3.-2.*k)

def bind_fields(o,m,rgb,rough):
    o.data.materials.append(m)
    p=m.node_tree.nodes.get('Principled BSDF')
    for field,buf,channel in [('Finish',rgb,'Base Color'),('Surface',rough,'Roughness')]:
        col=buf.ndim==3
        attr=o.data.attributes.new(field,'FLOAT_COLOR' if col else 'FLOAT','POINT')
        attr.data.foreach_set('color' if col else 'value',np.ascontiguousarray(buf,dtype='f4').ravel())
        read=node(m,'Attribute')
        read.attribute_name=field
        put(m,p.inputs[channel],read.outputs['Color' if col else 'Fac'])

def height_grid(name,x,y,z):
    return grid(name,x,y,z,np.ones((len(x)-1,x.shape[1]-1),dtype=bool))

def plate(name,length,width):
    return obj(name,[(0,0,0),(length,0,0),(length,width,0),(0,width,0)],[(0,1,2,3)],
               [(0,0),(1,0),(1,1),(0,1)])

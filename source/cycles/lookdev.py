"""Neutral rig. Compare reference geometry with the delivered low-resolution texture set."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=str(HERE/'Ceramic.blend'),load_ui=False)
sc=bpy.context.scene
sc.render.threads_mode='FIXED'
sc.render.threads=5
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.render.resolution_percentage=100
sc.render.resolution_x,sc.render.resolution_y=(512,288) if draft else (1120,630)
sc.render.image_settings.color_mode='RGB'
sc.render.image_settings.file_format='PNG'
# No local file paths in shared preview metadata.
sc.render.use_stamp_filename=False
sc.eevee.taa_render_samples=4 if draft else 32
sc.cycles.samples=4 if draft else 36
sc.cycles.use_denoising=True
sc.cycles.denoiser='OPENIMAGEDENOISE'
sc.world.color=(.155,.169,.2)
def aim(ob,dest):
    ob.rotation_euler=(Vector(dest)-ob.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,p,w,h,watts,color):
    bpy.ops.object.light_add(type='AREA',location=p)
    o=bpy.context.object
    o.name=name
    o.data.energy=watts
    o.data.shape='RECTANGLE'
    o.data.size=w;o.data.size_y=h
    o.data.color=color
    aim(o,(0,0,0))
lamp('Window',(-.24,.35,.15),.23,.055,5.5,(1,.91,.76))
lamp('Reflection card',(.35,.25,.31),.11,.35,2.6,(.91,.97,1.))
lamp('Edge',(-.42,-.12,.14),.42,.17,5,(.63,.77,1.))
bpy.ops.object.camera_add(location=(.14,-.4,.41))
cam=sc.camera=bpy.context.object
cam.data.lens=66
cam.data.clip_start=.01
aim(cam,(.04,-.088,.0))
master=bpy.data.objects['Cross-drilled ceramic master']
bpy.data.objects['Rotor projection plane'].hide_render=True
m=material('Vela | delivered 512 set',metal=.58)
p=m.node_tree.nodes.get('Principled BSDF')
col=texture(m,ROOT/'assets/cycles/rotor_base.png')
packed=texture(m,ROOT/'assets/cycles/rotor_nra.png',True)
packed.node.image.alpha_mode='CHANNEL_PACKED'
put(m,p.inputs['Base Color'],col)
channels=node(m,'SeparateXYZ',packed)
put(m,p.inputs['Roughness'],channels.outputs[2])
def scale(s):
    return mathop(m,'SUBTRACT',mathop(m,'MULTIPLY',s,2),1)
x,y=[scale(channels.outputs[i]) for i in range(2)]
z=mathop(m,'SQRT',mathop(m,'MAXIMUM',.001,mathop(m,'SUBTRACT',1,mathop(m,'ADD',mathop(m,'MULTIPLY',x,x),mathop(m,'MULTIPLY',y,y)))))
vec=node(m,'CombineXYZ',channels.outputs[0],channels.outputs[1],mathop(m,'MULTIPLY_ADD',z,.5,.5))
put(m,p.inputs['Normal'],node(m,'NormalMap',1.,vec.outputs[0]).outputs[0])
ring=42
xyz=[(r*math.cos(math.tau*k/ring),r*math.sin(math.tau*k/ring),0) for k in range(ring) for r in [.073,.21785]]
mesh=obj('42 radial segments | low',xyz,[(i,i+1,(i+3)%(ring*2),(i+2)%(ring*2)) for i in range(0,ring*2,2)],
            [(.5+x/.436,.5+y/.436) for x,y,_ in xyz],m)
# AO is deliberately not included in this two-engine BSDF test: the exact same
# shader receives studio lights, and the high specimen self-shadows physically.
out=OUT.parent/'lookdev' if draft else ROOT/'验收'/'Blender'
out.mkdir(parents=True,exist_ok=True)
log=[]
for engine in ['BLENDER_EEVEE_NEXT','CYCLES']:
    if '--cycles' in args and engine!='CYCLES':continue
    if '--eevee' in args and engine=='CYCLES':continue
    sc.render.engine=engine
    for mode in ['low','master','low-warm']:
        if draft and mode=='low-warm':continue
        master.hide_render=mode!='master'
        mesh.hide_render=mode=='master'
        dest=out/(engine+'_'+mode+'.png')
        sc.render.filepath=str(dest)
        t=perf_counter()
        s=bpy.ops.render.render(write_still=True)
        secs=perf_counter()-t
        assert 'FINISHED' in s and dest.exists()
        item=dict(engine=engine,model=mode,samples=sc.cycles.samples if engine=='CYCLES' else sc.eevee.taa_render_samples,
                  width=sc.render.resolution_x,height=sc.render.resolution_y,seconds=round(secs,3),
                  sha256=hashlib.sha256(dest.read_bytes()).hexdigest(),file=dest.name)
        info(item)
        log.append(item)
        (out/'lookdev.json').write_text(json.dumps(log,indent=2),encoding='utf8')


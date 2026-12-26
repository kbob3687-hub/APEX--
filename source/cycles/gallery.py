"""Diffuse response of the permanent lighting only. No sky, no sun, no car.
The atlas describes three consecutive portals, with three unbaked bays either
side to capture bounce from neighbouring fixtures and suppress boundary errors.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
from mathutils import Vector
sc=setup('gallery')
sc.render.threads=3
report['threads']=sc.render.threads
A,B=5307.182303027645,5739.220108770183
bays=math.ceil((B-A)/6)
L=(B-A)/bays
N=3
width=5.95
rooftop=[(6.56*math.cos(i*math.pi/18),3.12+5.23*math.sin(i*math.pi/18)) for i in range(19)]
sections=[
    ('road',[(-width,0),(width,0)],(.067,.068,.069)),
    ('footR',[(width,0),(width,.67)],(.134,.138,.146)),
    ('capR',[(width,.67),(6.54,.67)],(.178,.172,.158)),
    ('wallR',[(6.54,.67),rooftop[0]],(.368,.35,.318)),
    ('vault',rooftop,(.243,.229,.212)),
    ('wallL',[rooftop[-1],(-6.54,.67)],(.368,.35,.318)),
    ('capL',[(-6.54,.67),(-width,.67)],(.178,.172,.158)),
    ('footL',[(-width,.67),(-width,0)],(.134,.138,.146))
]
chart={}
width_sum=0
gap=.33
for name,points,albedo in sections:
    start=width_sum+gap
    u=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(points),axis=0),axis=1))]+start
    width_sum=u[-1]+gap
    chart[name]=u
for name in chart:chart[name]=[float(v/width_sum) for v in chart[name]]
layout=dict(start=A,end=B,spacing=L,period=N,sections=[dict(name=name,xz=p,u=chart[name]) for name,p,_ in sections])
(OUT/'gallery.json').write_text(json.dumps(layout,indent=1),encoding='ascii')
black=material('Anodised steel',(.057,.056,.062),.65)
amber=material('Ochre service duct',(.47,.21,.038),.46)
mats=[material(name,col,.96) for name,pts,col in sections]
def shell(name,start,end,bake_target):
    pos=[];faces=[];uv=[];materials=[]
    for j,(key,points,albedo) in enumerate(sections):
        i=len(pos)
        for (x,z),u in zip(points,chart[key]):
            pos.extend([(x,start*L,z),(x,end*L,z)])
            uv.extend([(u,0.),(u,1.)])
        for k in range(i,len(pos)-2,2):
            faces.append([k,k+2,k+3,k+1])
            materials.append(j)
    ob=obj(name,pos,faces,uv if bake_target else None,smooth=True)
    for mat in mats:ob.data.materials.append(mat)
    for f,index in zip(ob.data.polygons,materials):f.material_index=index
    return ob
target=shell('Three bays | UV1',0,N,True)
shell('Approach bleed',-3,0,False)
shell('Exit bleed',N,N+3,False)
def box(name,xyz,dims,mat,orientation=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz,rotation=(0,orientation,0))
    ob=bpy.context.object
    ob.name=name;ob.scale=dims
    ob.data.materials.append(mat)
def lamp(name,pos,axis,power,size,depth,colour,spread):
    light=bpy.data.lights.new(name,type='AREA')
    light.energy=power
    light.shape='RECTANGLE'
    light.size=size;light.size_y=depth
    light.color=colour
    light.spread=math.radians(spread)
    ob=bpy.data.objects.new(name,light)
    bpy.context.collection.objects.link(ob)
    ob.location=pos
    ob.rotation_euler=Vector((0,0,-1)).rotation_difference(Vector(axis)).to_euler()

for k in range(-3,N+3):
    y=k*L
    for d in (-1,1):
        x=d*3.63
        box('Recessed channel',(x,y+.5*L,7.35),(.47,L,.23),black)
        box('Diffuser',(x,y+1.3,7.2),(.36,2.6,.079),black)
        box('Services',(d*6.46,y+.5*L,1.72),(.12,L,.33),amber)
        lamp('Downlight',(x,y+1.30,7.14),(.05*d,0,-1),123.,.35,2.59,(1.,.764,.536),116)
        # Spill through the sides of the same frosted strip.
        lamp('Lens return',(x-d*.248,y+1.3,7.206),(-d,0,.24),3.,.072,2.47,(1.,.772,.58),142)
        lamp('Lens shoulder',(x+d*.238,y+1.3,7.19),(d,0,-.43),6.7,.072,2.47,(1.,.772,.58),134)
    if k%3==0:
        for j,((x,z),(X,Z)) in enumerate(zip(rooftop,rooftop[1:])):
            a=math.atan2(Z-z,X-x)
            box('Retaining arch',((x+X)*.5-math.sin(a)*.05,y,(z+Z)*.5+math.cos(a)*.05),
                (math.hypot(X-x,Z-z),.15,.18),black,-a)
sc.cycles.max_bounces=4
sc.cycles.diffuse_bounces=3
report.update(bays=bays,spacing=L,static_only=True,black_world=True,fixtures_per_bay=2,diffuse_bounces=3)
active(target)
store_stage('Gallery')
w,h=(384,160) if draft else (1024,448)
data=bake(target,[],'DIFFUSE',(w,h),10 if draft else 128,margin=1,passes=['DIRECT','INDIRECT'])
# Denoise only along the chart, preserving crease boundaries. The Y axis is
# periodic by design. No bleeding between the floor, wall and vaulted roof.
def denoise(x):
    # Filter within a physical footprint of a few centimetres. The area
    # sources are much larger. Edge-aware weights only suppress large jumps.
    a=x.copy()
    for scale in [1,1,2]:
        for axis in (0,1):
            num=a*6.
            den=np.full_like(a[:,:,:1],6.)
            for step,wgt in [(-scale,4),(scale,4),(-2*scale,1),(2*scale,1)]:
                b=np.roll(a,step,axis=axis)
                f=wgt/(1.+np.square((b[:,:,:1]-a[:,:,:1])/(.096+.77*(a[:,:,:1]+b[:,:,:1]))))
                num+=b*f
                den+=f
            a=num/den
    return a
clean=np.zeros_like(data[:,:,:3])
for key,uv in chart.items():
    a,b=round(uv[0]*w),round(uv[-1]*w)
    if (data[:,a,3]>.0).mean()<.95:a+=1
    if (data[:,b-1,3]>.0).mean()<.95:b-=1
    piece=data[:,a:b,:3].copy()
    assert (piece[:,:,0]>0).mean()>.60
    # Avoid isolated Monte Carlo spikes. Ordinary pixels survive this test.
    ring=np.stack([np.roll(piece,j,axis=t) for t in (0,1) for j in [-1,1]],axis=-1)
    piece=np.minimum(piece,.028+4.*np.median(ring,axis=-1))
    # Prevent horizontal wrap when the two sides of a chart differ.
    smooth=denoise(np.pad(piece,((0,0),(10,10),(0,0)),mode='edge'))[:,10:-10,:]
    clean[:,a:b]=smooth
    clean[:,max(0,a-round(gap*w/width_sum)-1):a]=smooth[:,:1]
    clean[:,b:min(w,b+round(gap*w/width_sum)+1)]=smooth[:,-1:]
    stats=np.percentile(smooth[:,:,0],[.5,5,50,95,99.5,100])
    info('chart',key,a,b,stats)
    report.setdefault('response_r',{})[key]=stats.round(5).tolist()
# RGB stores square-root encoded linear diffuse response to white (albedo
# excluded). The inverse transfer is applied before multiplying by the BRDF.
peak=np.round(np.percentile(clean[:,:,0],99.998)*1.12,4)
assert peak>0
layout['range']=float(peak)
report['range']=float(peak)
(OUT/'gallery.json').write_text(json.dumps(layout,indent=1),encoding='ascii')
for k,where in [(1,HI),(2,OUT)]:
    png(where/'gallery.png',np.sqrt(np.maximum(down(clean,k),0.)/peak))
info('gallery packed',peak)


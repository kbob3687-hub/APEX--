"""Shared metric mesh builders for Vela S and its interior. For Blender 4.3."""
from pathlib import Path
from math import sin,cos,pi,sqrt,copysign,exp
import bpy
from mathutils import Vector
from collections import defaultdict

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
V=Vector
TAU=2*pi
def sat(x): return min(max(x,0),1)
def lerp(a,b,f): return a*(1-f)+b*f
def smooth(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3-2*t)
def seq(a,b,n): return [lerp(a,b,i/n) for i in range(n+1)]
def gauss(z,c,w): return exp(-((z-c)/w)**2)
def spline(A,z):
    # Nonuniform cardinal cubic with natural end tangents.
    i=0
    while i<len(A)-2 and z>A[i+1][0]: i+=1
    p,a,b,q=A[max(0,i-1)],A[i],A[i+1],A[min(i+2,len(A)-1)]
    d=b[0]-a[0]; s=sat((z-a[0])/d)
    return tuple(lerp(k,l,s*s*(3-2*s))+d*((l-j)*(1-s)/(b[0]-p[0])-(m-k)*s/(q[0]-a[0]))*s*(1-s)
                 for j,k,l,m in list(zip(p,a,b,q))[1:])
def path(knots,n=3):
    A=[(i,*e) for i,e in enumerate(knots)]
    return [spline(A,s) for s in seq(0,len(A)-1,(len(A)-1)*n)]
def vec(x,z,h): return V((x,-z,h))
def cylinder(r,a,z,h=0): return vec(r*cos(a),z,h+r*sin(a))

materials={}
def mat(name,color,metal,rough,glow=0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    n=m.node_tree.nodes.get("Principled BSDF").inputs
    rgb=tuple((int(color[k:k+2],16)/255)**2.2 for k in (0,2,4))+(1.0,)
    m.diffuse_color=rgb; n["Base Color"].default_value=rgb
    n["Metallic"].default_value=metal; n["Roughness"].default_value=rough
    if glow:
        n["Emission Color"].default_value=rgb
        n["Emission Strength"].default_value=glow
    materials[name]=m
mat("Paint","ff4e13",.59,.198)
mat("Glass","112034",.66,.107)
mat("Carbon","17191e",.18,.401)
mat("Piano","0e1015",.51,.196)
mat("Mesh","363743",.33,.41)
mat("Shadow","050609",.06,.81)
mat("Seal","121418",.09,.58)
mat("Alloy","777e8a",.89,.25)
mat("Steel","bcbcc0",.82,.21)
mat("Badge","eff4fa",.45,.215)
mat("Ceramic","585a5c",.7,.43)
mat("Tire","25262a",.03,.62)
mat("Caliper","ef9822",.31,.32)
mat("Brake","f80108",.22,.19,.14)
mat("Tail","ff0306",.24,.18,2.7)
mat("Lens","540107",.32,.217,.14)
mat("Amber","ff7906",.25,.2,1.1)
mat("Head","ecfaff",.14,.11,2.5)
mat("Blue","133a92",.21,.33)

group="Vela"
def set_group(name):
    global group
    group=name
batches=defaultdict(lambda:[[],[],[]])
centers={"Vela":V((0,0,0))}
def mesh(m,pts,faces,flip=False,soft=True):
    X,F,S=batches[(group,m)]
    idx=len(X)
    X.extend(pts)
    for face in faces:
        f=tuple(i+idx for i in (reversed(face) if flip else face))
        F.append(f); S.append(soft)

def grid(m,rows,flip=False,soft=True,ring=False,loop=False):
    n=len(rows[0]); d=len(rows)
    F=[]
    for i in range(d if loop else d-1):
        a=i*n;b=((i+1)%d)*n
        for j in range(n if ring else n-1):
            k=(j+1)%n
            F.append((a+j,b+j,b+k,a+k))
    mesh(m,[v for row in rows for v in row],F,flip,soft)
def patch(m,fn,A,B,flip=False,soft=True,ring=False,loop=False):
    grid(m,[[fn(a,b) for b in B] for a in A],flip,soft,ring,loop)

def pipe(m,P,r,n=6,cap=True):
    if r<.0004:return
    rings=[]
    ax=None
    for i,p in enumerate(P):
        t=(P[min(len(P)-1,i+1)]-P[max(i-1,0)]).normalized()
        if ax is None: ax=t.orthogonal().normalized()
        ay=t.cross(ax).normalized(); ax=ay.cross(t).normalized()
        rings.append([p+r*(ax*cos(TAU*j/n)+ay*sin(TAU*j/n)) for j in range(n)])
    grid(m,rings,True,True,True)
    if cap:
        mesh(m,rings[0],[tuple(range(n))],True)
        mesh(m,rings[-1],[tuple(range(n))])
def orb(m,c,d,N=12,L=7):
    patch(m,lambda a,b:c+vec(d[0]*cos(a)*cos(b),d[1]*sin(a)*cos(b),d[2]*sin(b)),seq(0,TAU,N)[:-1],seq(-pi/2,pi/2,L),True,loop=True)

def prism(m,A,B,soft=False):
    N=len(A)
    grid(m,[A,B],False,soft,True)
    mesh(m,A,[tuple(range(N))])
    mesh(m,B,[tuple(range(N))],True)
def fin(m,A,d): prism(m,A,[p+d for p in A])


def write_asset(asset,blend):
    source=Path(__file__).resolve().parent
    OUT=source.parents[1]/"assets"/asset
    OUT.parent.mkdir(exist_ok=True,parents=True)
    # Group by material for deterministic low draw counts. Preserve local wheel pivots.
    objects={}
    for name,loc in centers.items():
        o=bpy.data.objects.new(name,None)
        o.location=loc
        bpy.context.collection.objects.link(o)
        objects[name]=o
    def emit(key,data):
        (grp,m)=key; X,F,S=data
        T=bpy.data.meshes.new(grp+"_"+m)
        T.from_pydata(X,[],F)
        T.materials.append(materials[m])
        T.polygons.foreach_set('use_smooth',S)
        T.update()
        if m in {"Paint","Glass","Piano","Carbon","Tire"}:
            # Weld lip seams and duplicate station points for continuous reflection.
            import bmesh
            bm=bmesh.new();bm.from_mesh(T)
            bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000045)
            bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.000012)
            bm.to_mesh(T);bm.free();T.update()
        o=bpy.data.objects.new(T.name,T)
        bpy.context.collection.objects.link(o)
        o.parent=objects[grp]
    for k,data in batches.items(): emit(k,data)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.ops.wm.save_as_mainfile(filepath=str(source/blend),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,export_extras=False,export_cameras=False,export_lights=False,export_tangents=False)
    print(OUT.name,OUT.stat().st_size,"bytes")


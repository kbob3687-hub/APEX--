"""Monobloc caliper. Developed arc of the outer wall in metres.
Rear shells are part of Vela; the front shells follow the steering knuckles.
The existing hydraulic pipe and wheel centre emblems retain their own materials.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=setup('caliper')
L=.224
W=.14
n=384 if draft else 958
a=np.linspace(-.0006,L+.0006,n+1,dtype='f4')
b=np.linspace(-.0006,W+.0006,int(n*W/L)+1,dtype='f4')
U,V=np.meshgrid(a,b)
x,y=U-L/2,V+.111
rng=np.random.default_rng(810)
def disk(x,y,r,w):
    return 1.-ease((np.hypot(x,y)-r)/w)
def bell(d,c,w):
    return np.exp(-((d-c)/w)**2)
def slot(x,y,w,h,r):
    qx=np.abs(x)-w+r
    qy=np.abs(y)-h+r
    return np.hypot(np.maximum(0,qx),np.maximum(0,qy))+np.minimum(np.maximum(qx,qy),0)-r
def hexagon(x,y):
    return np.maximum(abs(y),abs(x)*.8660254+abs(y)*.5)
# Paired cast bridges and milled end pockets
noise=rng.standard_normal(x.shape).astype('f4')
shape=slot(x,y-.191,.075,.034,.014)
recess=slot(x,y-.177,.045,.012,.005)
pistonX=abs(x)-.037
piston=np.hypot(pistonX,y-.192)
land=1.-ease((shape+.004)/.009)
boss=1.-ease((piston-.029)/.012)
slot0=slot(x,y-.198,.058,.005,.003)
channel=1.-ease((slot0+.0014)/.0027)
sx=abs(x)-.061
sy=abs(y-.192)-.0185
screw=np.hypot(sx,sy)
seat=1.-ease((screw-.006)/.0018)
cap=1.-ease((screw-.00455)/.00092)
socket=1.-ease((hexagon(sx,sy)-.00179)/.00063)
pin=1.-ease((np.hypot(abs(x)-.026,y-.212)-.00202)/.00087)
stamp=1.-ease((recess+.0008)/.002)
# Cast surface, fastener heads, bleeder holes, chamfered lettering pad.
z=.0032*land+.00206*boss-.00086*bell(piston,.031,.0016)
z+=.00039*stamp-.0007*bell(recess,0,.00077)
z-=.0021*seat+.00054*bell(screw,.00719,.00081)
z+=.00279*cap-.0029*socket-.00287*pin-.0017*channel
z=z*(1.-stamp)+.00546*stamp
z+=.000029*noise
z-=.0018*ease((abs(x)-.072)/.008)
# No exposure or shadow multiplication. Coated aluminium, clear laser mark,
# oxide at the machined boundaries and unpainted cap screws.
value=(.965+.036*noise-.037*boss-.175*(1-land)-.42*channel-.47*seat-.45*pin)
value*=1.-.069*bell(recess,0,.00089)
coat=np.stack([.89*value,.365*np.maximum(value,.001)**1.18,.018*np.clip(value,0,1)],axis=-1)
steel=np.array([.211,.21,.198],dtype='f4')*(.982+.088*noise[:,:,None])
rgb=coat*(1-cap[:,:,None])+steel*cap[:,:,None]
rgb*=1.-.925*np.maximum(pin,socket)[:,:,None]
rough=np.clip(.401+.034*noise+.135*channel+.1*seat-.21*cap+.34*socket+.25*pin,.18,.88)
housing=height_grid('Cast bridge | 4 sockets, 2 pins',U,V,z)
bind_fields(housing,material('Saffron enamel',metal=.28),np.dstack([rgb,np.ones_like(x)]),rough)
bpy.ops.object.text_add(location=(L/2,.177-.111,.00547))
letter=bpy.context.object
cv=letter.data
cv.body='V E L A'
cv.align_x='CENTER'
cv.align_y='CENTER'
cv.size=.0156
cv.extrude=.0003
cv.bevel_depth=.00011
cv.bevel_resolution=2
cv.resolution_u=6
cv.materials.append(material('Black enamel',(.013,.015,.016),.52))
bpy.context.view_layer.update()
letter.scale.x=.056/letter.dimensions.x
bpy.ops.object.convert(target='MESH')
active(housing,[bpy.context.object])
bpy.ops.object.join()
low=plate('Caliper radial unwrap',L,W)
active(low,[housing])
store_stage('Caliper')
size=(512,320) if draft else (1024,640)
def run(kind,n=1):
    return bake(low,[housing],kind,size,n,extrusion=.011,distance=.020,radius=.011,margin=1)
normal=run('NORMAL')
base=run('BASE')
rough=run('ROUGHNESS')
ao=run('AO_LOCAL',1 if draft else 3)
report.update(arc_metres=L,height_metres=W,inner_radius=.111,reference_radius=.193)
assert np.min(base[:,:,3])>.9
package('caliper',base,normal,rough,ao,2)


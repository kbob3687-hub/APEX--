"""Unrolled half-width Vela tyre. The inboard/outboard halves share a mould.
In the game the whole strip rotates with the real glTF mesh and axle.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=setup('sidewall')
L=2.
W=.242
size=(1024,128) if draft else (4096,512)
w,h=(854,108) if draft else (2936,355)
u=np.linspace(-.003,L+.003,w+1,dtype='f4')
v=np.linspace(-.002,W+.002,h+1,dtype='f4')
x,y=np.meshgrid(u,v)
rng=np.random.default_rng(361)
grain=rng.standard_normal(x.shape).astype('f4')
def pitch(period,offset):
    u=(x+.0007*np.sin(19*np.pi*x)+offset)*period/L
    return np.abs(u-np.floor(u+.5))*L/period
def band(a,b,d=.002):
    return ease((y-a)/d)*ease((b-y)/d)
def ring(a,d):
    return np.exp(-((y-a)/d)**2)
# Shoulder sipes and tread blocks. The four longitudinal grooves and the
# carcass silhouette remain actual wheel geometry.
contact=ease((y-.087)/.018)
sipe=1.-ease((pitch(61,-.4*(y-.065)+.003*np.sin(58*y))-.0015)/.0018)
sipe*=band(.064,.14,.008)
secondary=(1.-ease((pitch(61,-.012-y*.14)-.00025)/.00121))*band(.072,.12,.003)
drain=1.-ease((pitch(57,y*.46)-.00114)/.0028)
drain*=band(.126,.189,.008)
zig=(1.-ease((pitch(80,.013*np.cos(y*22.))-.00021)/.0011))*band(.184,.236,.006)
void=np.minimum(1.,sipe+secondary*.64+drain+zig*.57)
stamp=(ring(.012,.001)+ring(.058,.00115)+.75*ring(.056,.00069)+.58*ring(.010,.0006))
bead=band(.004,.013,.001)
lines=(.5+.5*np.cos(x*math.tau*466/L+57*y))
ribs=lines*(band(.014,.023,.0015)+band(.048,.054,.0015))
vent=1.-ease((np.hypot(pitch(61,-.016),y-.071)-.00086)/.0012)
texture=.52*np.cos(147*x-90*y)+.47*np.cos(166*y+345*x)+.29*np.sin(36*x+103*y)
height=grain*.000035+texture*.000022
height+=.00042*stamp+.00042*vent+.00017*ribs-.00036*bead
height-=void*(.0014+.0022*contact)
height-=.00039*ring(.028,.00072)*ease((pitch(6,.0)-.139)/.01)
height-=.00024*ring(.043,.00054)*ease((pitch(6,.0)-.139)/.01)
# Cleaned carbon rubber and a chalkier shoulder. Keep dark diffuse energy
# distinct from the sheen of the raised lettering.
dirt=.66+.32*np.sin(14*np.pi*x+.9*np.sin(55*y))
value=.0192+.0019*grain+.0017*texture+.0035*ribs-.0042*stamp-.004*bead
value+=.010*ring(.083,.019)*dirt+.0102*contact
value*=1.-.59*void
value=np.clip(value,.004,.061)
rgb=np.stack([value*(.985+.098*contact),value*(1.+.038*contact),value*1.035,np.ones_like(value)],axis=-1)
roughness=np.clip(.672+.023*texture+.039*grain-.113*stamp+.062*void+.09*contact-.091*ribs,.43,.88)
rubber=height_grid('Sport carcass with lateral sipes',x,y,height)
bind_fields(rubber,material('Carbon rubber'),rgb,roughness)

letters=material('Raised rubber lettering',(.043,.044,.045),.49)
def relief(x,y,text,size,kern,width):
    bpy.ops.object.text_add(location=(x,y,-.00014))
    o=bpy.context.object
    curve=o.data
    curve.body=text
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.size=size
    curve.space_character=kern
    curve.extrude=.00092
    curve.bevel_depth=.00027
    curve.bevel_resolution=2
    curve.resolution_u=7
    curve.materials.append(letters)
    bpy.context.view_layer.update()
    o.scale.x=width/o.dimensions.x
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object
marks=[]
for start in [0,1.]:
    marks.append(relief(start+.25,.035,'V E L A',.034,1.15,.213))
    marks.append(relief(start+.75,.035,'A P E X    S',.030,1.01,.192))
    marks.append(relief(start+.084,.035,'RADIAL',.012,1.04,.059))
    marks.append(relief(start+.425,.035,'TUBELESS',.012,1.05,.075))
    marks.append(relief(start+.584,.035,'OUTSIDE',.012,1.09,.064))
    marks.append(relief(start+.918,.035,'R22   XL',.013,1.03,.068))
# Join before AO so the lettering can occlude its own surrounding shoulder.
active(rubber,marks)
bpy.ops.object.join()
low=plate('Tyre UV strip',L,W)
active(low,[rubber])
del height,grain,rgb,roughness,contact,void,stamp,drain,zig,secondary,texture,vent,bead,lines,x,y,dirt,ribs
report.update(shoulder_length=L,half_profile=W,imprint_height=.00105)
store_stage('Mould')
def run(kind,n=1):
    return bake(low,[rubber],kind,size,n,extrusion=.003,distance=.010,radius=.008,margin=2)
normal=run('NORMAL')
base=run('BASE')
rough=run('ROUGHNESS')
ao=run('AO_LOCAL',1 if draft else 2)
assert float(np.mean(base[:,:,0]<.001))<.0005
package('sidewall',base,normal,rough,ao,2)


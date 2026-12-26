"""Vela carbon-ceramic brake face. Rebuild with Blender in background."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=setup('rotor')

u=.218
resolution=336 if draft else 1024
a=np.linspace(-u,u,resolution+1,dtype='f4')
x,y=np.meshgrid(a,a)
r=np.hypot(x,y)
phase=np.arctan2(y,x)
def repeat_at(count,radius,shift,skew=0):
    phi=math.tau/count
    dx=r-radius
    dy=((phase+shift+phi*.5)%phi-phi*.5)*r
    return np.hypot(dx,dy+dx*skew)

# Five staggered arcs. A recessed bed at the end of each vent keeps the
# projection well defined right down to the inside of the countersink.
hole=np.minimum.reduce([repeat_at(24,.121+.0189*j,.067*j-.008*(j-2)**2) for j in range(5)])
h=-(1.-ease((hole-.00285)/.00172))*.0056
h-=.00048*(1.-ease((hole-.00425)/.00127))
# Radial fasteners, machined mounting flange and an expansion gap.
bolt=repeat_at(12,.0985,.102)
h+=.0009*(1.-ease((bolt-.004)/.001))
h-=.0018*(1.-ease((bolt-.00155)/.00065))
h-=.0014*(1.-ease((abs(r-.108)-.00037)/.001))
h-=.0029*ease((r-.204)/.005)
h-=.0016*ease((.090-r)/.0035)
h+=.00058*(1.-ease((r-.105)/.002))
flange=1.-ease((r-.108)/.0017)
rng=np.random.default_rng(606)
grain=rng.standard_normal(r.shape).astype('f4')
sweep=np.sin(r*3360+np.sin(r*2037))*.35+np.sin(r*1772)*.38+np.sin(r*5345)*.21
h+=sweep*.000027+grain*.000014
heat=.5+.5*np.cos(298.*r+np.sin(phase*3)*.13)
tarnish=.5+.5*np.cos(65*r-3*phase)
v=(.275+sweep*.067-.045*heat+.027*grain+.018*tarnish)
v*=1.-.74*flange
v*=.036+.964*ease((hole-.00338)/.00135)
v+=.36*(1.-ease((bolt-.004)/.001))*ease((bolt-.0015)/.00097)
v*=.55+.45*ease((abs(r-.108)-.0003)/.00116)
v*=.64+.36*ease((.215-r)/.01)
v=np.maximum(v,.0038)
rgb=np.stack([v*(1.+.07*tarnish),v*(.995+.025*heat),v*(.989+.041*heat),np.ones_like(x)],axis=-1)
rough=np.clip(.444+.061*grain+.045*heat-.029*sweep-.13*flange+.31*(1.-ease(hole/.0037)),.19,.92)
source=grid('Cross-drilled ceramic master',x,y,h, (r[:-1,:-1]<.21785)&(r[:-1,:-1]>.073))
m=material('Sintered ceramic',(0.2,)*3,.45,.58)
source.data.materials.append(m)
for field,buf in [('cutColor',rgb),('cutRough',rough)]:
    attr=source.data.attributes.new(field,'FLOAT_COLOR' if buf.ndim==3 else 'FLOAT','POINT')
    attr.data.foreach_set('color' if buf.ndim==3 else 'value',buf.astype('f4').ravel())
    read=node(m,'Attribute')
    read.attribute_name=field
    put(m,m.node_tree.nodes.get('Principled BSDF').inputs['Base Color' if buf.ndim==3 else 'Roughness'],read.outputs['Color' if buf.ndim==3 else 'Fac'])
# UV plane has the same footprint as the front faces of all four existing discs.
low=obj('Rotor projection plane',[(-u,-u,0),(u,-u,0),(u,u,0),(-u,u,0)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)])
low.hide_render=False
store_stage('Ceramic')
size=(256,256) if draft else (1024,1024)
def run(kind,n=1):
    return bake(low,[source],kind,size,n,extrusion=.003,distance=.015,margin=4)
normal=run('NORMAL')
base=run('BASE')
roughness=run('ROUGHNESS')
ao=run('AO',5 if draft else 32)
U=np.linspace(-u+u/size[0],u-u/size[0],size[0])
mask=np.hypot(*np.meshgrid(U,U))
outside=(mask>.216)|(mask<.075)
normal[outside]=[.5,.5,1,1]
base[outside]=[.052,.051,.052,1]
roughness[outside]=[.55]*4
ao[outside]=[1.]*4
report['disc_diameter']=.436
report['geometry']={'pitch_count':24,'rows':5,'flange_pins':12}
package('rotor',base,normal,roughness,ao,2)


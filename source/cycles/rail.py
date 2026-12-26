"""4 m of rolled zinc steel. Same formed cross-section for Blender and Three.js."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=setup('rail')
L=4.
base=np.array([[.397,.097],[.413,.066],[.481,.202],[.519,.216],[.534,.213],[.600,.132],[.618,.132],[.684,.213],[.704,.216],[.740,.202],[.794,.064],[.810,.098]],dtype='f8')
# The pressed sheet is rounded before the two LODs are made. V measures distance
# along the rolled strip, rather than vertical height. This keeps bolts circular.
def curve(steps):
    pts=[base[0]]
    for a,b,c in zip(base,base[1:],base[2:]):
        da,db=np.linalg.norm(a-b),np.linalg.norm(c-b)
        start=b+(a-b)*min(.019/da,.45)
        end=b+(c-b)*min(.019/db,.45)
        for t in np.linspace(0,1,steps+1):
            pts.append((1-t)**2*start+2*t*(1-t)*b+t*t*end)
    pts.append(base[-1])
    pts=np.array(pts)
    return pts,np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
path,D=curve(24)
lowPath,ld=curve(2)
H=D[-1]
# Use the same arc-length parametrization as the smooth path.
idx=[0]+[1+i*25+j for i in range(10) for j in (0,12,24)]+[-1]
V=D[idx]/H
export=np.stack([lowPath[:,0],lowPath[:,1],V],axis=1)
(OUT/'rail.json').write_text(json.dumps(export.round(7).tolist()),encoding='ascii')
lv=[(u,h,z) for h,z in lowPath for u in [0,L]]
ff=[(i,i+1,i+3,i+2) for i in range(0,len(lv)-2,2)]
low=obj('Runtime W beam',lv,ff,[(u,v) for v in V for u in (0.,1.)],smooth=True)
w,h=(768,160) if draft else (2208,448)
u=np.linspace(-.005,L+.005,w+1,dtype='f4')
v=np.linspace(-.002,H+.002,h+1,dtype='f4')
X,Y=np.meshgrid(u,v)
p=np.interp(v,D,path[:,0]).astype('f4')
q=np.interp(v,D,path[:,1]).astype('f4')
np0,nq0=np.gradient(p),np.gradient(q)
np0,nq0=-nq0/np.maximum(1e-6,np.hypot(np0,nq0)),np0/np.maximum(1e-6,np.hypot(np0,nq0))
rng=np.random.default_rng(282)
def noise(a,b):
    # Periodic at the cut ends of the stock.
    z=rng.standard_normal((b+1,a+1)).astype('f4')
    z[:,-1]=z[:,0]
    x=(X/L%1)*a;y=np.clip(Y/H,0,.99999)*b
    i=x.astype('i4');j=y.astype('i4')
    x=ease(x-i).astype('f4');y=ease(y-j).astype('f4')
    return (z[j,i]*(1-x)+z[j,i+1]*x)*(1-y)+(z[j+1,i]*(1-x)+z[j+1,i+1]*x)*y
# A lapped joint with an offset fastening group, washers, dished heads and
# shallow press marks at the post halfway along each span.
rowA=D[np.argmin(np.abs(path[:,0]-.510))]
rowB=D[np.argmin(np.abs(path[:,0]-.709))]
rowC=D[np.argmin(np.abs(path[:,0]-.609))]
join=.189
dist=np.full_like(X,100.)
drip=np.zeros_like(X)
for x,rows in [(.046,[rowA,rowB]),(.123,[rowA,rowB]),(.085,[rowC]),(2.085,[rowC])]:
    for y in rows:
        d=np.hypot(X-x,Y-y)
        dist=np.minimum(dist,d)
        drip+=np.exp(-((X-x-.0013*np.sin(Y*104))/.009)**2)*ease((y-Y)/.009)*np.exp(-np.maximum(y-Y,0)/.061)
flange=ease((.0248-dist)/.0024)
button=ease((.0179-dist)/.002)
pad=.0024*flange-.0017*np.exp(-((dist-.0196)/.00135)**2)
cap=(.004+.006*np.sqrt(np.maximum(.0,1.-(dist/.0178)**2)))*button
lap=.0035*(ease((join+.0004-X)/.0026)-ease((.015-X)/.082))
crease=np.exp(-((X-join)/.0028)**2)
grain=rng.standard_normal(X.shape).astype('f4')
spots=noise(560,97)
cloud=noise(11,4)
streak=noise(156,5)
scuff=noise(28,43)
patina=noise(56,13)
nick= ease((spots-.94)*.84)*ease((patina+.38)*.95)
cut= ease((.007-np.minimum(Y,H-Y))/.007)
oxide=np.clip(.3*drip+.26*crease+.052*streak+.21*nick+.16*cut+.078*patina,0,.68)
height=.00028*cloud+.00012*streak+.00005*scuff+.000046*grain+.000071*spots-.00014*nick
height+=lap+pad+cap-.00084*crease-.0016*cut
high=height_grid('Cold rolled sheet | lap and 6 buttons',X,p[:,None]+height*np0[:,None],q[:,None]+height*nq0[:,None])
# Linear reflectance, before sun, sky, cavity or any lighting.
density=.305+.033*cloud+.019*streak+.018*spots+.012*grain+.014*scuff+.012*patina
density=np.clip(density*(1.-.21*flange)+button*.145,.071,.62)
color=np.stack([density*.966,density*.994,density*1.034],axis=-1)
color=color*(1-oxide[:,:,None])+np.array([.177,.061,.019],dtype='f4')*oxide[:,:,None]
color=np.concatenate([color,np.ones_like(X)[:,:,None]],axis=2)
rough=np.clip(.484+.032*patina+.034*cloud+.047*spots+.016*grain+.22*oxide-.14*button,.22,.86)
bind_fields(high,material('Hot dip zinc',metal=.66),color,rough)
report.update(section_length=L,developed_width=H,rows=[rowA/H,rowB/H,rowC/H])
del X,Y,color,density,height,grain,spots,nick,cloud,streak,scuff,patina,rough,oxide,crease,cut,pad,cap,dist,drip,button,flange
store_stage('W-beam')
size=(768,144) if draft else (3072,576)
def run(kind,n=1):
    return bake(low,[high],kind,size,n,extrusion=.0145,distance=.038,margin=0,radius=.088)
normal=run('NORMAL')
base=run('BASE')
rough=run('ROUGHNESS')
ao=run('AO_LOCAL',1 if draft else 3)
invalid=(base[:,:,3]<.5)|(base[:,:,0]<.003)
info('misses',invalid.sum(),float(invalid.mean()))
report.update(missed=int(invalid.sum()))
if invalid.any():
    # Remaining holes along a rolled edge are filled from the nearest
    # neighbour across the sheet. Reject large gaps, never emit black data.
    assert invalid.mean()<.04
    for k in range(12):
        for shift in (1,-1):
            patch=invalid & ~np.roll(invalid,shift,axis=0)
            for a in [normal,base,rough,ao]:
                a[patch]=np.roll(a,shift,axis=0)[patch]
            invalid[patch]=False
        if not invalid.any():break
    assert not invalid.any()
package('rail',base,normal,rough,ao,2)


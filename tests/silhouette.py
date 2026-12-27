"""Compare the visible outline of the original and the Blender shadow casters
under sun directions from both sides, including low grazing light. No game
screenshots are touched. These are orthographic binary depth silhouettes.
"""
import struct,json,sys
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

assets=Path(__file__).resolve().parents[1]/'assets'
data=(assets/'drive_shadows.bin').read_bytes()
i=0
def components():
    for path in ['vela.glb','touring.glb']:
        buf=(assets/path).read_bytes()
        size=struct.unpack_from('<I',buf,12)[0]
        doc=json.loads(buf[20:20+size])
        def read(id):
            a=doc['accessors'][id]
            b=doc['bufferViews'][a['bufferView']]
            assert not b.get('byteStride')
            off=28+size+b.get('byteOffset',0)+a.get('byteOffset',0)
            return np.frombuffer(buf,{5126:'<f',5125:'<I',5123:'<H'}[a['componentType']],
                    a['count']*(3 if a['type']=='VEC3' else 1),off).reshape((-1,3))
        for node in doc['nodes']:
            if 'mesh' in node:
                for p in doc['meshes'][node['mesh']]['primitives']:
                    yield node['name'],read(p['attributes']['POSITION']),read(p['indices']).astype(np.int32)
source=list(components())
def planar(mesh,orient,k):
    img=Image.new('1',(512,512))
    pen=ImageDraw.Draw(img)
    points=((mesh[0]@orient)*k+256).round().astype(np.int32)
    flat=points[mesh[1]].reshape((-1,6))
    for tri in flat.tolist():pen.polygon(tri,1)
    return np.asarray(img)
for car in ['Vela','Car0','Car1','Car2','WheelFL','WheelRL']:
    v,n=struct.unpack_from('<II',data,i)
    proxy=(np.frombuffer(data,'<i2',v*3,i+8).reshape((-1,3))*.001,
           np.frombuffer(data,'<u2',n*3,i+8+v*6).reshape((-1,3)))
    i=(i+8+(v+n)*6+3)&~3
    options=('Tire',) if car.startswith('Wheel') else ('Paint','Glass','Piano','Carbon')
    pos=[];ix=[];base=0
    for key,p,t in source:
        if key.startswith(car+'_') and key.split('_')[-1] in options:
            ix.extend(t+base)
            pos.extend(p)
            base+=len(p)
    orig=(np.array(pos),np.array(ix))
    assert np.isfinite(proxy[0]).all() and proxy[1].max()<v
    k=597 if car.startswith('Wheel') else 84
    coverage=[]
    for a,e in [(0,20),(53,10),(97,40),(135,30),(183,71),(240,54),(276,15),(312,32)]:
        yaw,pitch=np.deg2rad([a,e])
        right=np.array((np.cos(yaw),0,-np.sin(yaw)))
        sun=np.array((np.sin(yaw)*np.cos(pitch),np.sin(pitch),np.cos(yaw)*np.cos(pitch)))
        basis=np.stack((right,np.cross(right,sun))).T
        ref=planar(orig,basis,k)
        low=planar(proxy,basis,k)
        coverage.append(int((low&ref).sum())/int((low|ref).sum()))
    print(car,len(ix),n,'IoU %.5f .. %.5f'%(min(coverage),max(coverage)))
    if min(coverage)<.965:sys.exit(1)
assert i==len(data)

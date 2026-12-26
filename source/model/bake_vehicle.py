"""Bake short-range, cosine-weighted ambient occlusion onto Vela glTF vertices.
Run Blender in background with --factory-startup --python-exit-code 1 -P source/model/bake_vehicle.py.
Original triangulation, split normals, wheel pivots and source files remain unchanged.
"""
from math import sqrt, cos, sin
import json, struct, time
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

base = Path(__file__).resolve().parents[2] / 'assets'
source = base / 'vela.glb'
dest = base / 'vela_ao.glb'
blob = source.read_bytes()
n = struct.unpack_from('<I', blob, 12)[0]
doc = json.loads(blob[20:20+n])
data = bytearray(blob[28+n:])

def unpack(i):
    a = doc['accessors'][i]
    b = doc['bufferViews'][a['bufferView']]
    k = b.get('byteOffset',0)+a.get('byteOffset',0)
    fmt = '<'+{5126:'3f',5125:'I',5123:'H',5121:'B'}[a['componentType']]
    assert 'byteStride' not in b
    return list(struct.iter_unpack(fmt,data[k:k+struct.calcsize(fmt)*a['count']]))

nodes = doc['nodes']
parents = {k:i for i,node in enumerate(nodes) for k in node.get('children',())}
verts,faces,parts = [],[],[]
for i,node in enumerate(nodes):
    if 'mesh' not in node:continue
    offset=Vector((0,0,0))
    owner=node
    while True:
        assert 'rotation' not in owner and 'scale' not in owner
        offset+=Vector(owner.get('translation',(0,0,0)))
        if i not in parents:break
        i=parents[i]
        owner=nodes[i]
    for p in doc['meshes'][node['mesh']]['primitives']:
        a=p['attributes']
        v=[Vector(x)+offset for x in unpack(a['POSITION'])]
        normals=[Vector(x).normalized() for x in unpack(a['NORMAL'])]
        start=len(verts)
        ids=[start+x[0] for x in unpack(p['indices'])]
        faces.extend(zip(ids[::3],ids[1::3],ids[2::3]))
        verts.extend(v)
        parts.append((node['name'],p,v,normals))
surface=BVHTree.FromPolygons(verts,faces,all_triangles=True)

def kernel(count):
    for j in range(count):
        t=(j+.5)/count
        yield (sqrt(t)*cos(j*2.399963),sqrt(t)*sin(j*2.399963),sqrt(1-t))

samples=list(kernel(32))
def visibility(p,n,dist):
    u=n.orthogonal().normalized()
    v=n.cross(u)
    a=p+n*.0018
    loss=0.
    for x,y,z in samples:
        hit=surface.ray_cast(a,u*x+v*y+n*z,dist)[3]
        if hit is not None:loss+=(1-hit/dist)**2
    return 1-loss/len(samples)

t0=time.time()
for name,prim,v,no in parts:
    vals=bytearray()
    # Wheel attributes rotate during play, so limit their support to hub detail.
    radius=.041 if name.startswith('Wheel') else .218
    for p,n in zip(v,no):
        vis=visibility(p,n,radius)
        if vis<.81:
            # Some trim is modelled as double sided sheet metal.
            vis=max(vis,visibility(p,-n,radius))
        vals.append(round(255*vis))
    data.extend(bytes((-len(data))%4))
    vi=len(doc['bufferViews'])
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(vals),target=34962))
    prim['attributes']['_VISIBILITY']=len(doc['accessors'])
    doc['accessors'].append(dict(bufferView=vi,componentType=5121,count=len(vals),type='SCALAR',normalized=True))
    data.extend(vals)
    if name=='Vela_Paint':
        print('Paint visibility range',min(vals),max(vals),'avg',round(sum(vals)/len(vals),2),flush=True)

data.extend(bytes((-len(data))%4))
doc['buffers'][0]['byteLength']=len(data)
js=json.dumps(doc,separators=(',',':')).encode()
js+=b' '*((-len(js))%4)
out=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js+struct.pack('<II',len(data),0x004e4942)+data
dest.write_bytes(out)
print(dest.name,len(verts),'vertices',len(faces),'triangles',round(time.time()-t0,2),'s')

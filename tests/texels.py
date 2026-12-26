"""Read the actual sRGB-decoded WebGL pixels back. No approximation by metadata."""
from pathlib import Path
import json, argparse
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parent.parent
def validate(path,hi=False):
    source=root/('source/cycles/master' if hi else 'assets/cycles')
    data=json.loads((path/'bindings.json').read_text())
    results=[]
    for t in data['texels']:
        suffix={'packed':'_nra','base':'_base','light':''}[t['kind']]
        name=t['key']+suffix+'.png' if suffix else 'gallery.png'
        a=np.array(Image.open(source/name).convert('RGBA'))
        w,h=t['width'],t['height']
        assert (w,h)==(a.shape[1],a.shape[0])
        # The WebGL texture origin is at bottom left. The source PNG starts
        # at top left. Compare exactly the same 48 discrete texel centres.
        ref=a[[h-1-(i*227+5)%h for i in range(48)],[(i*379+31)%w for i in range(48)]].astype(float)
        sample=np.array(t['samples']).reshape(-1,4)
        if t['kind']=='base':
            x=ref[:,:3]/255.
            ref[:,:3]=np.round(np.where(x>.04045,((x+.055)/1.055)**2.4,x/12.92)*255.)
        d=np.abs(ref-sample)
        maximum=d.max(0).astype('i4').tolist()
        print(name,w,h,maximum)
        assert max(maximum)<=(1 if t['kind']=='base' else 0)
        results.append(dict(name=name,material=t['key'],size=[w,h],n=48,peak=maximum,mean=d.mean(0).round(4).tolist()))
    assert len(results)>10
    for row in data['maps']:
        assert row['programs']>=1 and row['draws']>0
        for u in ['base','packed','light']:
            desc=row[u]
            if not desc:continue
            assert desc['space']==('srgb' if u=='base' else 'data') and desc['flipY'] and not desc['premultiply']
    for axle in ['FL','FR','RL','RR']:
        tire=[m for m in data['meshes'] if m[0]=='Wheel'+axle+'_Tire'][0]
        rotor=[m for m in data['meshes'] if m[0]=='Wheel'+axle+'_Ceramic'][0]
        carbon=[m for m in data['meshes'] if m[0]=='Wheel'+axle+'_Carbon'][0]
        assert rotor[2:5]==[336,210,'Wheel'+axle]
        assert carbon[2]==340
        if any(x['key']=='sidewall' for x in data['maps']):assert tire[3]>0
    (path/'verified.json').write_text(json.dumps(results,indent=1),encoding='utf8')
    return results
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('path',type=Path)
    p.add_argument('--hd',action='store_true')
    a=p.parse_args()
    validate(a.path,a.hd)


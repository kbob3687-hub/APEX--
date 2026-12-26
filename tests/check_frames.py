"""Compare two captures of the same release with and without inspection uniforms.
Usage: python tests/check_frames.py [regular_directory] [diagnostic_directory] [output_json]
"""
import json,hashlib,sys
from pathlib import Path
import numpy as np
from PIL import Image
qa=Path(__file__).resolve().parents[1]/'验收'
game=Path(sys.argv[1]) if len(sys.argv)>1 else qa/'720/v4'
audit=Path(sys.argv[2]) if len(sys.argv)>2 else game/'inspected'
target=Path(sys.argv[3]) if len(sys.argv)>3 else None
def read(folder):return json.loads((folder/'shots.json').read_text(encoding='utf8'))
a=read(audit)
b=read(game)
for k in ['gpu','browser','size','sha256','q']:assert a[k]==b[k]
assert not a['errors'] and not b['errors'] and list(a['shots'])==list(b['shots'])
record={k:a[k] for k in ('gpu','browser','size','sha256','q')}
record['comparisons']={}
def delta(a,b):
    x=np.asarray(Image.open(a).convert('RGB'),dtype=np.int16)
    y=np.asarray(Image.open(b).convert('RGB'),dtype=np.int16)
    diff=np.abs(x-y)
    return {'changed':int((diff.max(-1)>0).sum()),'delta3':int((diff.max(-1)>=3).sum()),
            'mae':round(float(diff.mean()),6),'peak':int(diff.max())}
for key,img in a['shots'].items():
    ref=b['shots'][key]
    assert img['args']==ref['args'] and img['pose']==ref['pose']
    assert 'audit' not in ref and 'audit' in img
    old=audit/(key+'.png')
    new=game/(key+'.png')
    if not old.exists() and img['sha256']==ref['sha256']:old=new
    for x,path in ((img,old),(ref,new)):
        assert x['sha256']==hashlib.sha256(path.read_bytes()).hexdigest()
    data=delta(old,new)
    record['comparisons'][key]={'audited':img['sha256'],'regular':ref['sha256'],**data}
    print(key,data)
if {'headlamp','nosun'}<=b['shots'].keys():
    on,off=b['shots']['headlamp'],b['shots']['nosun']
    assert on['args']==off['args'] and on['pose'][:3]==off['pose'][:3]
    record['headlights']=delta(game/'headlamp.png',game/'nosun.png')
    assert record['headlights']['delta3']>10000
if target:
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(record,indent=1),encoding='utf8')

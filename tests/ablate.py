"""Prove each baked channel contributes pixels on a frozen live Three.js frame."""
import base64,io,json
from pathlib import Path
from PIL import Image
import numpy as np
channels=['base','normal','roughness','ao','lamp']
work={
  **{k:[('stone1',channels[:4])] for k in ('shoal','ledge','bank','bluff','stone-bed')},
  'hardware':[('rail',channels[:4])],
  'rock':[('stone1',channels[:4]),('stone2',channels[:4])],
  'flank':[('stone1',channels[:4]),('stone0',channels[:4])],
  'quarry':[('stone1',channels[:4]),('stone0',channels[:4])],
  'beam':[('rail',channels[:4])],
  'cut':[('stone1',channels[:4]),('stone2',channels[:4]),('stone0',channels[:4])],
  'road':[('aggregate',channels[:4])],
  'rain':[('aggregate',channels[1:4])],
  'brake':[('caliper',channels[:4]),('rotor',channels[:4]),('sidewall',channels[:4])],
  'rim':[('sidewall',channels[:4])],
  'lamp':[('gallery',['lamp']),('aggregate',['lamp'])],
  'bay':[('gallery',['lamp']),('aggregate',['lamp'])],
  'woods':[('rail',channels[:4]),('stone0',channels[:4])],
}
def check(page,out,label):
    if label not in work:return
    dest=out/'channels.json'
    all_rows=json.loads(dest.read_text()) if dest.exists() else {}
    data={}
    def frame():
        uri=page.evaluate('apex.resample()')
        im=Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGBA')
        assert im.getextrema()[3]==(255,255), (label,'Non-opaque photo',im.getextrema()[3])
        return np.array(im.convert('RGB'),dtype='i2')
    ref=frame()
    same=frame()
    drift=int(np.max(np.abs(same-ref)))
    if drift:raise RuntimeError(('Frame is not stationary',label,drift))
    data['control_delta']=drift
    for item,tests in work[label]:
        data[item]={}
        for key in tests:
            layers=[1,1,1,1,1]
            layers[channels.index(key)]=0
            page.evaluate('([key,v])=>apex.channels(key,v.slice(0,4),v[4])',[item,layers])
            img=frame()
            delta=np.abs(img-ref).max(-1)
            data[item][key]=dict(changed=int((delta>0).sum()),delta3=int((delta>=3).sum()),
                maximum=int(delta.max()),absolute=int(delta.sum()))
            page.evaluate('key=>apex.channels(key)',item)
    assert np.array_equal(ref,frame()),(label,'Restoring uniforms did not restore the same frame')
    all_rows[label]=data
    dest.write_text(json.dumps(all_rows,indent=1),encoding='utf8')
    print('contribution',label,{item:{key:t['changed'] for key,t in values.items()} for item,values in data.items() if isinstance(values,dict)},flush=True)


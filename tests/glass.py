"""Compare only in-game glass optics. Keep the eye, steering, focal length and sky fixed."""
from coast_run import Run
import numpy as np
from PIL import Image

def opts(p):
    p.add_argument('--time',action='store_true')

with Run('Laminated glass',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(720)
    for name,s,h,road in [('dusk',27,17.82,0),('pass',1440,15.4,0),
                ('coast',295,17.35,0),('gallery',5560,16.7,0),
                ('evening',320,20.37,3),('turn',526,14.86,4)]:
        r.pose(road,s,5,2.2,h,0,settle=1540)
        if name=='turn':
            r.k.down('[')
            r.wait(985)
        for on in [False,True]:
            r.js('on=>apex.glass(on)',on)
            r.shot(name+str(int(on)),340)
            if r.a.time and name in ('dusk','coast'):r.time(name+str(int(on)),5050)
        if name=='turn':r.k.up('[')
        before,after=[np.array(Image.open(r.out/(name+str(k)+'.png')).convert('RGB'),float) for k in [0,1]]
        diff=np.abs(before-after)[:int(.642*r.a.height)]
        p=[round(float(v),3) for v in [np.mean(diff),*np.percentile(diff,[95,99,99.9])]]
        r.results.setdefault('deltas',{})[name]=p
        print(name,p)
    assert r.results['deltas']['dusk'][0]>.2 or r.a.quality==0

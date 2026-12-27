"""Read the real steering and head-up display power through two short handbrake entries."""
from coast_run import Run
import math

with Run('侧滑角与反打',None) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(500)
    checks=[]
    for name,key,counter in [('right','D','A'),('left','A','D')]:
        r.js("()=>{apex.model(1);apex.nav(0,1370,5,0);apex.climate(16.7,0)}")
        r.wait(560)
        slip=[]
        for tag,controls in [
            ('run',[[300,'W']]),
            ('slip',[[20,'W'+key+'!'],[41,'W'+key],[36,'W']]),
            ('correct',[[62,'W'+counter]]),
            ('settle',[[38,'W'+counter],[23,'']])]:
            rows=r.js("a=>apex.replay(a,6)",controls)
            r.wait(285)
            d=r.js("apex.inspect().drive")
            sys=r.js("apex.vehicle()")
            x=math.degrees(d['slipAngle'])
            slip.append(x)
            checks.append(dict(side=name,tag=tag,speed=d['speed']*3.6,angle=x,head=sys.get('projectedSlip'),
                               steer=d['steer'],wall=max(v[-1] for v in rows)))
            if tag in ['slip','correct']:
                r.shot(tag+name)
            r.save('controls.json',checks)
            if tag=='slip':
                assert sys.get('projectedSlip')==round(x)
        print(name,slip)
        assert abs(slip[1])>12 and abs(slip[3])<abs(slip[1])*.57
    assert not max(row['wall'] for row in checks),checks
    r.save('controls.json',checks)

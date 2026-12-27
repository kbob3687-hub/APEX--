"""Curve approach in both directions and low / high beam retroreflection."""
from coast_run import Run
with Run('反光轮廓标') as r:
    r.k.press('Enter')
    r.js("apex.density(0)")
    for label,s,v,h,d,l in [
        ('east',1540,5,14.84,1,0),('west',1568,5,14.84,-1,0),
        ('left',1881,0,16.42,1,0),('reverse',1908,5,10.83,-1,0),
        ('off',1534,2,22.4,1,2),('on',1534,2,22.4,1,1),('exit',1894,2,21,1,1)]:
        r.pose(0,s,v,2.2,h,0,d,l,settle=1330)
        r.shot(label)
        if label=='on':
            r.k.press('o')
            r.shot('high',600)
            r.k.press('o')
    if r.js("!!apex.depth"):assert not r.js("apex.depth().error")

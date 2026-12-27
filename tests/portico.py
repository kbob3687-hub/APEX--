"""Dry passages, two independent canopies, and spatially local weather."""
from coast_run import Run
import math

def opts(p):
    p.add_argument('--time',action='store_true')
with Run('城市雨棚',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(560)
    rows={}
    for n,s,x,yaw,view,h,rain,expected in [
        ('hall',430,-205,90,0,16,0,0),
        ('exit',428.41,-206,90,5,15,0,0),
        ('glow',428.42,-206,90,5,17.71,1,0),
        ('outside',428.42,-190,90,5,17.71,1,1),
        ('ramp',331.5,-187,-90,5,14,1,1),
        ('below',330,-205,-90,5,14,1,0),
        ('front',484,-68,90,5,18.0,0,0),
        ('inlet',462,-61,0,0,20,1,1),
        ('island',472,-61.38,0,5,20,1,0),
        ('open',484,-61.38,0,5,20,1,1),
        ('second',496,-61.38,0,5,20,1,0),
        ('edge',507,-61.38,0,5,20,1,1),
        ('apron',484,-52.51,0,0,15,1,1),
        ('pump',484,-68,90,5,20,1,1)]:
        r.js("a=>{apex.climate(a[4],a[5]);apex.street(a[0],a[1],a[2],a[3])}",[s,x,math.radians(yaw),view,h,rain])
        r.shot(n,920)
        w=r.js('apex.vehicle().rain')
        rows[n]=dict(s=s,x=x,w=w,weather=rain,expected=expected)
        r.save('rain.json',rows)
        if r.a.time and n in ('exit','glow','inlet','pump'):r.time(n,4600)
    assert not r.js('apex.depth().error')
    assert all(abs(row['w']-row['expected'])<.002 for row in rows.values()),rows

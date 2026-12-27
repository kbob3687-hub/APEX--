"""Uncut window and following-light checks. Same camera in all weather pairs."""
from coast_run import Run
import math
from collections import Counter
def options(p):
    p.add_argument('--meters',action='store_true')
    p.add_argument('--short',action='store_true')
with Run('夜间街区',options) as r:
    r.k.press('Enter')
    r.wait(570)
    def street(s,x,h,yaw=math.pi/2,view=5,rain=0):
        r.js("([s,x,h,y,v,d])=>{apex.climate(h,d);apex.street(s,x,y,v)}",[s,x,h,yaw,view,rain])
    def census(tag):
        counts=[]
        for i in range(10):
            calls=r.js("apex.census()")
            counts.append(calls)
        r.save(tag+'_census.json',counts)
        m=max(counts,key=lambda c:sum(k for v,n,k,j in c if v=='aux'))
        r.save(tag+'_max.json',m)
        c=Counter()
        for v,n,k,j in m:c[v]+=k
        print(tag,dict(c))
    street(428.18,-206,20.37)
    r.shot('behind',1200)
    street(428.18,-170.4,15)
    r.shot('exit',860)
    street(428.18,-170.4,20.37,rain=1)
    r.shot('exitwet',1100)
    if r.a.meters:
        for name,settings in [('rain',{}),('rear_off',{'mirror':False}),('all_off',{'wetMirror':False}),
                                ('reflection_off',{'mirror':True}),('rain_repeat',{'wetMirror':True})]:
            r.js('(o)=>apex.meters(o)',settings)
            r.wait(650)
            r.time(name,5000)
            census(name)
    if not r.a.short:
        street(428.18,-119.4,18.22,rain=.38)
        r.shot('evening',860)
        street(428.18,-89,21.32,yaw=1.96,view=0)
        r.shot('midnight',870)
        street(365,-78.22,18.05,-1.148,0)
        r.shot('market',960)
        street(413,-77.85,17.55,.56)
        r.shot('apartments',900)
        street(413,-77.85,21,.56)
        r.shot('apartments_night',900)
    r.pose(0,19,5,2.52,20.37,1)
    r.shot('coastNight',780)
    r.pose(0,394,5,2.52,20.37,1)
    r.shot('spanNight',780)
    r.pose(3,320,5,2.52,20.37,1)
    r.shot('viaduct',790)
    assert not r.errors

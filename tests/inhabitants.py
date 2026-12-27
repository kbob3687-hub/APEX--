"""Inspect animated pedestrians, harbour launches and flocks from real driving cameras."""
from coast_run import Run
with Run('街区与海岸') as r:
    r.k.press('Enter')
    r.wait(620)
    def capture(name,wait=810):
        r.shot(name,wait)
        z=r.js('apex.life()')
        r.results['shots'][name]['inhabitants']=z
        print(name,z,flush=True)
        return z
    r.js("apex.climate(15,0);apex.street(352,-73.52,0,5)")
    assert capture('market')['people']>0
    capture('walk',730)
    r.time('downtown',4100)
    r.js("apex.street(372,-151.8,0,0)")
    capture('residential')
    r.js("apex.street(428.18,-170.4,Math.PI/2,5)")
    capture('junction')
    r.time('city',4100)
    r.js("apex.street(572,-154,-.8,5)")
    capture('pier')
    r.pose(0,100,5,2.2,17)
    r.k.down('[')
    sea=capture('gulf',1120)
    r.k.up('[')
    assert sea['boats']>0 and sea['gulls']>0 and not sea['people']
    r.pose(0,472,0,2.5,16)
    capture('bridge')
    r.pose(3,360,5,2.5,17)
    r.k.down(']')
    capture('cove',950)
    r.k.up(']')
    r.pose(4,372,5,-73.52,21.5,1)
    capture('afterdark')
    r.time('weather',4100)

"""Compare fixed in-car renders. Use the same traffic and sky settings across builds."""
from coast_run import Run
def opts(p):
    p.add_argument('--time',action='store_true')
with Run('驾驶舱照明',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(500)
    for name,road,s,hour,rain in [('cabin',0,27,17.82,0),('shade',0,1540,14.84,0),
        ('sodium',0,5510,16.7,0),('metro',4,165,17.78,0),
        ('rain',4,360,22,1),('lantern',3,440,19.68,0)]:
        r.pose(road,s,5,2.2,hour,rain,settle=1570)
        r.shot(name)
        if r.a.time and name in ('cabin','shade','rain'):
            r.time(name,4430)
    assert not r.errors

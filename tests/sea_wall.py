"""Approaches to the wharf. Inspect shore transitions from both sides of the split."""
from coast_run import Run
with Run('星湾临水侧墙') as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(750)
    for name,road,s,x,h,orientation,v,off in [
        ('west',1,350,2.25,16.1,1,0,0), ('westSeat',1,414,2.21,15.27,1,5,0),
        ('launch',4,55,2.2,14.25,1,0,0), ('rise',4,138,2.21,16,1,5,0),
        ('embankment',4,223,2.2,16.1,1,5,-1), ('slip',4,251,2.21,18,1,0,0),
        ('east',1,1140,2.21,16.1,-1,0,0), ('eastSeat',1,1073,2.21,16.1,-1,5,0),
        ('drop',4,685,2.21,16.1,-1,0,0), ('jetty',4,578,2.25,16.1,-1,5,1),
        ('lanterns',4,170,2.2,20.5,1,0,0), ('view',1,475,2.21,17.5,1,5,1)]:
        r.pose(road,s,v,x,h,0,dir=orientation,settle=840)
        if off:
            key=']' if off>0 else '['
            r.k.down(key)
            r.shot(name,975)
            r.k.up(key)
        else:r.shot(name)
    assert not r.errors

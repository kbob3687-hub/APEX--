"""Same camera, steering pose and climate in all cabins; --drive uses the real pedals."""
from coast_run import Run
def opts(p):
    p.add_argument('--drive',action='store_true')
    p.add_argument('--time',action='store_true')

with Run('四套方向盘与仪表',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(580)
    if r.a.drive:
        for i in [1,2,3,0]:
            r.js('i=>apex.model(i)',i)
            r.pose(0,115,5,2.36,15.68,0,settle=560)
            r.k.down('w')
            r.wait(3360)
            r.shot('accelerate'+str(i))
            v=r.js('apex.info().kmh')
            assert v>28,v
            r.k.up('w')
            r.k.down('s')
            r.p.wait_for_function('apex.info().kmh<2')
            r.k.up('s')
            r.shot('stopped'+str(i))
            assert abs(r.js('apex.inspect().drive.speed'))<1
    else:
        for i in range(4):
            def setpose(road,s,lights,steer=0):
                r.js("a=>{apex.model(a[0]);apex.nav(a[1],a[2],5,2.24);apex.climate(a[3],0);apex.wheelLock(a[4])}",[i,road,s,lights,steer])
            setpose(4,177,14.3)
            r.shot('day'+str(i),995)
            if r.a.time:r.time('day'+str(i),4460)
            setpose(0,5510,16.7,.097)
            r.shot('lock'+str(i),769)
            r.k.press('k')
            setpose(2,404,17.31)
            r.shot('bare'+str(i),835)
            assert not r.js('apex.vehicle().gloves')
            r.k.press('k')
            setpose(4,378,21.4)
            r.shot('night'+str(i),785)
            assert r.js('apex.vehicle().model')==i
    assert not r.js('apex.depth().error')

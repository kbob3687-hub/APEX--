"""Locked viewpoints expose changes in sunlight, independently of the traffic."""
from coast_run import Run

def opts(p):
    p.add_argument('--time',action='store_true')
    p.add_argument('--short',action='store_true')
    p.add_argument('--still',action='store_true')
    p.add_argument('--local',action='store_true')
with Run('长距离日照',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(600)
    if r.a.local:r.js('apex.meters({horizon:false})')
    for name,n,s,v,h,d in [
        ('exit',0,5760,5,17.98,1),('coast',0,21,0,17.96,1),
        ('valley',0,1586,0,17.91,1),('slope',0,1540,5,14.84,1),
        ('day',2,370,0,15.7,1),('low',2,370,0,17.85,1),
        ('metro',4,177,5,16.87,1),('midtown',4,425,0,17.96,1),
        ('east',1,714,5,17.52,-1),('forest',0,1331,5,7.34,1),
        ('curve',2,882,0,17.53,-1),('port',4,272,0,11.4,1),
        ('dawn',0,254,0,7.22,1),('noon',0,2398,0,12,1),
        ('beacon',0,164,5,17.89,1),('timber',0,1504,0,14.24,1),
        ('reverse',2,717,0,8.14,-1),('sign',0,2046,0,17.25,-1),
        ('morning',0,1512,5,6.7,1),('practice',1,924,0,8.28,1)]:
        r.pose(n,s,v,2.21,h,0,d,settle=910)
        r.shot(name)
        if r.a.time and name in ('metro','coast','valley','day'):r.time(name,4600)
        if r.a.short and name=='forest':break
    if r.a.still:
        for name,n,s,x,h,a,y,radius,f in [
            ('structure',2,466,-13.22,13.26,.83,7.62,17.9,60),
            ('crests',2,454,-14.61,15.45,1.38,2.53,7.11,47),
            ('cove',0,145,2.2,15.8,.754,1.25,7.41,47),
            ('sunset',0,145,2.2,17.91,.754,1.25,7.41,47),
            ('rise',0,314,2.19,7.7,1.23,.78,9.66,54),
            ('trunk',0,1588,2.2,16.6,-1.2,2.88,5,48),
            ('door',0,1504,2.2,14.84,.72,1.17,6.5,52)]:
            r.js("""p=>{apex.climate(p[3],0);apex.nav(p[0],p[1],4,p[2],1,p[4],p[5],p[6],p[7])}""",
                     [n,s,x,h,a,y,radius,f])
            r.wait(420)
            r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
            r.shot(name,410)
    r.pose(0,1635,5,2.2,16.5,1)
    r.shot('rain')
    r.pose(0,1635,5,2.2,22.56,0)
    r.shot('dark')
    info=r.js('apex.depth()')
    print('Check',info)
    assert not info['error']

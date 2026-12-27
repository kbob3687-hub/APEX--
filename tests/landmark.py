"""Fixed lens pairs around the North Bank lighthouse and R2 lookout."""
from coast_run import Run
def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('北岸灯塔与天际观景台',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(370)
    sites=[
        ('open',2,394,0,2.21,17.69,0),('towards',2,431,5,-9.61,17.69,0),
        ('arrive',2,454,5,-14.61,17.69,0),('park',2,464,0,-12.37,16.18,0),
        ('lit',2,454,5,-14.61,20.58,0),('rain',2,456,0,-15.63,19.21,1),
        ('downhill',2,521,0,2.2,16.1,0),('pass',0,26,5,2.2,17.92,0),('island',0,144,0,2.1,17.95,0)]
    for name,n,s,v,x,h,wet in sites:
        if r.a.short and name in ('open','towards','park','island'):continue
        r.pose(n,s,v,x,h,wet,-1 if name=='downhill' else 1,settle=1216)
        r.shot(name)
        if r.a.time and name in ('arrive','rain','pass'):r.time(name,4600)
        if name=='arrive':
            r.k.down('[');r.shot('side',886);r.k.up('[')
    photos=[
        ('lot',2,454,-14.61,17.94,.917,2.69,9.67,59),
        ('view',2,464,-15.31,16.62,1.07,1.97,10.21,59),
        ('timber',2,472,-15.6,16.2,1.25,1.53,7.48,61),
        ('porch',2,472,-15.6,19.94,1.25,1.53,7.48,61),
        ('structure',2,466,-13.22,13.26,.83,7.62,17.9,60),
        ('cape',0,145,2.2,17.86,.754,1.25,7.41,47),
        ('night',0,145,2.2,19.46,.754,1.25,7.41,47),
        ('channel',0,314,2.19,13.83,1.23,.78,9.66,54),
        ('fresnel',0,314,2.19,21.1,1.23,.78,9.66,54)]
    for name,n,s,x,h,a,y,radius,f in photos:
        if r.a.short and name in ('lot','view','night','channel'):continue
        r.js("""p=>{apex.climate(p[3],0);apex.nav(p[0],p[1],4,p[2],1,p[4],p[5],p[6],p[7])}""",
                 [n,s,x,h,a,y,radius,f])
        r.wait(400)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(name,390)
    assert not r.js('apex.depth().error')

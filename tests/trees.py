"""Same lenses, times, weather and positions across canopy bakes."""
from coast_run import Run
def options(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('杉岭与森林的方向光',options) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(600)
    for tag,n,s,v,h,rain,sign in [
            ('coast',0,21,5,17.92,0,1),('pines',0,1540,5,14.84,0,1),
            ('gorge',0,1881,0,16.42,0,1),('descent',2,525,0,17.55,0,1),
            ('wash',2,525,0,8.12,.6,1),('rain',0,1540,5,14.84,1,1),
            ('return',0,1582,0,9.11,0,-1),('edge',2,139,0,16.3,0,1),
            ('sunrise',0,1331,5,7.34,0,1),('sign',0,2046,0,11.1,0,-1),
            ('end',2,1711,0,17.15,0,-1),('high',2,1160,5,14.44,0,1)]:
        r.pose(n,s,v,2.2,h,rain,sign,settle=1010)
        r.shot(tag)
        if r.a.time and tag in ('coast','pines','gorge','descent','rain'):
            r.time(tag,4700)
        if r.a.short and tag=='return':break
    for tag,n,s,h,a,y,d,f in [('shelf',2,139,16.3,-.752,7.78,17,65),
            ('trunk',0,1588,16.6,-1.2,2.88,5,48),('crown',2,525,17.55,3.09,.67,8.8,54),
            ('door',0,1504,14.84,.72,1.17,6.5,52),('growth',0,1775,8.4,-1.3,1.73,5,47)]:
        r.js("""p=>{apex.climate(p[2],0);apex.nav(p[0],p[1],4,2.2,1,p[3],p[4],p[5],p[6])}""",[n,s,h,a,y,d,f])
        r.wait(395)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(tag,435)
        if r.a.short and tag=='crown':break
    if r.js("!!apex.depth"):assert r.js('apex.depth().error')==0

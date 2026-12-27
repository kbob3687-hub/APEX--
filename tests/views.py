"""Gradual urban detail and shadow cutoffs seen from mountain, town and branch."""
from coast_run import Run
def options(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('沿海城区分级检查',options) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(510)
    for label,road,s,h,angle in [
            ('heights',0,1540,16.1,1.38),('cut',0,1881,15.37,1.57),
            ('houses',0,2045,18.21,.96),('harbor',1,396,17.96,1.13),
            ('upper',1,732,18.15,1.15),('night',1,815,21.36,1.47),
            ('distant',4,118,14.75,.64),('fin',4,627,15.92,2.12)]:
        r.js("""p=>{apex.climate(p[2],0);apex.nav(p[0],p[1],4,2.1,1,p[3],6.72,12.3,57)}""",[road,s,h,angle])
        r.wait(400)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(label,320)
    for tag,road,s,h,view in [('forest',0,1540,14.84,5),('gorge',0,1881,16.42,0),
        ('coast',0,27,17.82,5),('highway',1,518,14.83,0),('lights',4,287,15.12,5)]:
        r.pose(road,s,view,2.2,h,0,settle=1680)
        r.shot(tag)
        if r.a.time:r.time(tag,4800)
        rows=[r.js('apex.census()') for _ in range(9)]
        r.save(tag+'-census.json',rows)
        print(tag,'maxima',*[max(sum(c for l,n,c,i in row if l==layer) for row in rows) for layer in ('main','shadow','aux')],flush=True)

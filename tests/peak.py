"""Inspect side-wall closures and the natural arrival at the summit turnout."""
from coast_run import Run
def options(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('杉岭与天际观景台',options) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(480)
    for tag,s,v,h,dir,x in [('mouth',121,0,16.3,1,2.2),('inbound',375,5,17.55,1,2.4),
        ('approach',415,2,14.21,1,2.2),('lot',437,0,17.94,1,-7.2),
        ('rail',454,5,17.37,1,-14.61),('return',498,5,17.27,-1,2.22),
        ('evening',434,5,20.4,1,-10.23)]:
        r.pose(2,s,v,x,h,0,dir)
        r.shot(tag)
        if tag=='mouth':
            probes=[[709,148],[722,135],[756,168],[1125,185],[831,213]]
            hit=r.js('p=>apex.geology(p)',[(x/1280,y/720) for x,y in probes])
            r.save('triangles.json',hit)
            for p,o in zip(probes,hit):
                if o:print(p,o['name'],round(o['distance'],2),round(o['y'],2))
        if r.a.time and tag in ('mouth','lot'):r.time(tag,4450)
        if tag=='rail':
            r.k.down('[');r.shot('bay',1260);r.k.up('[')
    for tag,s,x,h,a,y,radius,f in [('panorama',454,-14.61,17.83,1.17,2.51,8.5,61),
        ('photo',454,-14.61,17.94,2.35,1.55,8.3,47),
        ('deck',432,-14.12,16,.02,6.8,18,57),
        ('shelf',139,2.2,16.3,-.752,7.78,17,65)]:
        r.js("""p=>{apex.climate(p[0]);apex.nav(2,p[1],4,p[2],1,p[3],p[4],p[5],p[6])}""",
                 [h,s,x,a,y,radius,f])
        r.wait(330)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(tag,410)
        if tag=='shelf':
            grid=[(x,y) for y in (147,153,160,170,178,187,195,203,211,219,225,231,247) for x in (602,811,856,959,1009,1054)]
            survey=r.js('p=>apex.geology(p)',[(x/1280,y/720) for x,y in grid])
            r.save('shelf.json',[list(p)+[q] for p,q in zip(grid,survey)])
            for p,q in zip(grid,survey):
                if q and p[0]==959:print(p,q['name'],q['m'],q['s'],round(q['x'],1),[round(i,2) for i in q['point']],[t[0] for t in q['triangle']])
    if not r.a.short:
        for j,s in enumerate([47,89,161,184,211,277,525,596,1123,1429,1581,1662,1711,1750]):
            r.pose(2,s,0,2.2,15.41,0,-1 if s>1510 else 1,settle=427)
            r.shot('rise'+str(j))

"""Read the visible triangles, changed silhouette and pass costs along the ridge."""
from coast_run import Run

def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
    p.add_argument('--probe',action='store_true')
with Run('天际线与山脊遮蔽',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(500)
    hits={}
    def examine(name,spots):
        if not r.a.probe:return
        hit=r.js('p=>apex.geology(p)',[[x/1280,y/720] for x,y in spots])
        hits[name]=list(zip(spots,hit))
        print(name,[(x['name'],[round(y) for y in x['point']]) for x in hit if x][:4])
    for name,n,s,v,x,h,d,spots in [
        ('pines',0,1540,5,2.2,14.84,1,[(811,180),(905,132),(1060,171),(1011,200),(847,152)]),
        ('gorge',0,1881,0,2.2,16.42,1,[(673,216),(438,170),(440,231),(844,184)]),
        ('summit',2,370,0,2.22,15.7,1,[(555,154),(675,180),(808,231)]),
        ('bench',0,147,0,2.21,16.37,1,[]),
        ('canal',3,326,5,2.21,15.38,1,[]),
        ('cut',0,2010,0,2.2,11.82,-1,[]),
        ('ebb',2,960,5,2.2,16.9,-1,[]),
        ('out',0,5090,5,2.2,15.4,1,[]),
        ('east',1,761,0,2.22,7.41,1,[])]:
        r.pose(n,s,v,x,h,0,d,settle=875)
        r.shot(name)
        if not r.a.probe or not spots:pass
        else:examine(name,spots)
        if r.a.time and name in ('gorge','canal','pines','summit'):r.time(name,4180)
        if r.a.short and name=='canal':break
    for name,n,s,x,h,a,y,radius,f,pts in [
        ('structure',2,466,-13.22,13.26,.83,7.62,17.9,60,[(266,27),(352,40),(445,57),(584,120),(642,204),(717,167),(915,199)]),
        ('crests',2,454,-14.61,15.45,1.38,2.53,7.11,47,[]),
        ('cove',0,145,2.2,15.8,.754,1.25,7.41,47,[]),
        ('channel',0,314,2.19,13.83,1.23,.78,9.66,54,[]),
        ('mouth',2,139,2.2,16.3,-.752,7.78,17,65,[]),
        ('west',0,2532,2.24,16.4,-1.58,1.93,7.16,56,[]),
        ('sky',2,1004,2.22,16.67,1.49,2.81,9.18,50,[])]:
        r.js("""p=>{apex.climate(p[3],0);apex.nav(p[0],p[1],4,p[2],1,p[4],p[5],p[6],p[7])}""",
                 [n,s,x,h,a,y,radius,f])
        r.wait(445)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(name,390)
        if pts:examine(name,pts)
        if r.a.short and name=='channel':break
    r.save('rocks.json',hits)
    assert not r.js('apex.depth().error')

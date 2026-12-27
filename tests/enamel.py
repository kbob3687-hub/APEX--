"""Check dynamic body and canopy response at matched positions and hours."""
from coast_run import Run
def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('车漆与森林',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(520)
    def frame(name,s,a,h,radius=5.76,height=1.42,fov=42,hour=16.62,rain=0,car=0,color=0,way=0,x=2.21):
        r.js("""([s,a,r,h,f,time,d,c,k,n,x])=>{
          apex.model(c,k)
          apex.climate(time,d)
          apex.nav(n,s,4,x,1,a,h,r,f)
        }""",[s,a,radius,height,fov,hour,rain,car,color,way,x])
        r.p.wait_for_function("apex.vehicle().capture.faces===6 && apex.vehicle().capture.weight>=.99")
        if r.a.quality:
            r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(name,h)
        diag=r.js('apex.vehicle().capture')
        if rain>0 and r.a.quality:assert diag['water']>.15,diag
        if r.a.time and name in ['pines','bay','velvet']:
            # A completed shutter only needs a display pass. For the continuous
            # rendering timer switch off accumulation and issue real new draws.
            r.js('apex.meters({multiSample:false})')
            r.wait(560)
            r.time(name,4410)
            r.js('apex.meters({multiSample:true})')
    frame('pines',1570,-.462,1400,radius=5.856,height=1.28,fov=51,hour=14.87,x=2.2)
    frame('canopy',1448,.68,1480,radius=5.96,height=1.048,fov=41,hour=16.95,x=3.1)
    frame('bay',23,.628,1310,radius=6.06,height=1.17,hour=18)
    frame('velvet',1368,-2.441,1350,hour=15.4,rain=1,car=1,color=4)
    frame('crest',1947,-.711,1420,hour=15.61,car=2,color=2)
    frame('vine',1551,.596,1390,radius=5.42,hour=17.44,car=3,color=1)
    frame('sun',398,.55,1450,radius=6.3,hour=17.91)
    if not r.a.short:
        frame('copper',1550,-2.619,1670,radius=5.894,height=.87,hour=16.7)
        frame('vault',5540,.855,1540,radius=5.953,height=.98,hour=18.01)
        frame('foam',48,.713,1600,hour=16.3,rain=.38)
        frame('showcase',362,.672,1570,radius=6.5,hour=19.87,car=2,color=4,way=4)
        frame('lime',1300,.693,1620,hour=16.06,car=1,color=3)
        frame('clay',1350,-.62,1530,radius=5.04,height=1.42,hour=13.08,rain=.38)
    assert not r.errors

"""Matched, traffic-free in-game coastal cameras. No screenshot post-processing."""
from coast_run import Run
def options(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
with Run('白帆大桥与群岛',options) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(700)
    def frame(tag,way,s,h,v=4,rain=0,angle=.43,elev=1.37,radius=6.3,fov=38,x=2.2):
        r.js("""([id,s,h,v,rain,t,y,r,f,x])=>{
          apex.climate(h,rain)
          apex.nav(id,s,v,x,1,t,y,r,f)
        }""",[way,s,h,v,rain,angle,elev,radius,fov,x])
        if v==4 and r.a.quality:
            r.wait(240)
            r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(tag,1350 if v==4 else 800)
        if r.a.time and tag in ['stays','cross','sun','inlet']:
            if v==4:r.js('apex.meters({multiSample:false})');r.wait(510)
            r.time(tag,4400)
            if v==4:r.js('apex.meters({multiSample:true})')
    frame('stays',0,394,20.37,5,1,x=2.52)
    frame('cross',3,320,20.37,5,1,x=2.52)
    frame('sun',0,393,17.96,angle=.361,elev=1.461,fov=44)
    frame('inlet',3,247,16.14,0)
    frame('span',0,505,18.79,angle=-.512,elev=1.137,fov=46)
    frame('cable',3,356,18.87,angle=-.31,elev=1.26,fov=49)
    frame('gulf',3,704,14,angle=2.1,elev=3.57,radius=9.6,fov=56)
    frame('haze',0,418,16,angle=.871,elev=2.86,radius=7.8,fov=58)
    if not r.a.short:
        frame('headland',0,158,18,angle=.59,elev=1.65,radius=6.39,fov=48)
        frame('above',2,445,17.5,angle=1.18,elev=4.4,radius=9.6,fov=60,x=-16.)
        frame('road',0,49,17.06,0)
        frame('evening',3,183,17.91,5)
        frame('forest',0,1570,14.87,angle=-.462,elev=1.28,radius=5.856,fov=51)
        frame('jetty',3,655,17.99,angle=1.29,elev=2.2,radius=5.25,fov=51)
    assert not r.errors

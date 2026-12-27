"""Capture optional title stills from the running offline WebGL build.
No external artwork, colour correction, compositing or post-processing.
"""
from coast_run import Run
with Run("封面摄影") as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(650)
    for tag,road,s,azimuth,y,dist,fov,hour,x in [
        ('afterglow',0,158,.59,1.65,6.39,48,18,2.2),
        ('sunbeam',0,393,.361,1.461,6.3,44,17.96,2.2),
        ('afternoon',0,1560,-.477,1.31,6.51,48,15.29,2.13),
        ('tide',0,172,.63,1.23,7.65,44,17.815,2.35),
        ('breakwater',3,379,-.435,1.25,6.35,47,18.11,2.13),
        ('peach',0,339,.627,1.28,7.42,42,17.735,2.31),
        ('white',0,415,.586,1.24,7.64,42,17.72,2.28)]:
        r.js("([road,s,a,y,d,f,h,x])=>{apex.climate(h,0);apex.nav(road,s,4,x,1,a,y,d,f)}",
            [road,s,azimuth,y,dist,fov,hour,x])
        r.wait(520)
        r.p.wait_for_function('()=>apex.vehicle().shutter?.samples===9',timeout=32000)
        r.shot(tag)
        r.p.screenshot(path=r.out/(tag+'.jpg'),type='jpeg',quality=94)
    assert not r.errors

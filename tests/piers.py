"""Real viewpoints at both altitudes, at ground level and from the quay."""
from coast_run import Run
with Run('东岸与天际') as r:
    r.k.press('Enter')
    r.wait(590)
    def street(name,s,x,a,v=5,h=17,rain=0):
        r.js('([s,x,a,v,h,r])=>{apex.climate(h,r);apex.street(s,x,a,v)}',[s,x,a,v,h,rain])
        r.shot(name,935)
    street('street',354,-73.54,.39,0)
    street('plaza',371,-73.52,.81)
    street('seat',345,-153.43,.24,5)
    street('shelter',371,-158.63,-2.69,5)
    street('arrive',541,-153.7,0,0)
    street('staging',569,-153.24,-1.58)
    street('ferry',577,-157,-1.34,0,17.9)
    street('departure',584,-163.45,-1.66,5,15.2)
    street('jetty',589,-166.76,-1.33,0,20.61,.38)
    r.time('pier',3500)
    r.pose(2,454,0,-14.61,18)
    r.shot('summit',680)
    r.pose(2,454,5,-14.61,18)
    r.k.down('[')
    r.shot('summit_left',1360)
    r.k.up('[')

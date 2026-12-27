"""Street level storefront parallax, overcast reflections, bridge abutments and coast."""
from coast_run import Run
with Run("街景与岩岸") as r:
    r.k.press('Enter')
    r.wait(460)
    def street(s,x,h,yaw,view=5,rain=0):
        r.js("([s,x,h,yaw,v,rain])=>{apex.climate(h,rain);apex.street(s,x,yaw,v)}",[s,x,h,yaw,view,rain])
    street(350,-73.53,17,.93)
    r.shot('shop',1120)
    street(353,-73.52,17,.93)
    r.shot('shopBeyond',910)
    street(356,-73.52,20.37,.91,rain=.38)
    r.shot('nightshop',920)
    street(366,-78.22,18.03,-1.19,0)
    r.shot('dinner',880)
    street(428.18,-170.4,15,1.571)
    r.shot('exit',800)
    r.pose(3,362,5,2.33,17)
    r.k.down(']')
    r.shot('cove',1150)
    r.k.up(']')
    for s,a,h in [(468,2.28,18),(704,2.1,14)]:
        r.js("([s,a,h])=>{apex.climate(h,0);apex.nav(3,s,4,2.2,1,a,3.57,9.6,56)}",[s,a,h])
        r.shot('causeway'+str(s),1100)
    for s,a,h in [(158,1.07,18),(418,1.06,16),(782,-1.23,16.64)]:
        r.js("([s,a,h])=>{apex.climate(h,0);apex.nav(0,s,4,2.3,1,a,2.64,7.6,61)}",[s,a,h])
        r.shot('coast'+str(s),950)
    r.pose(2,454,0,-14.61,18.14)
    r.shot('tip',860)

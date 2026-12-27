"""Compare the shopfronts, upper rooms, wet glass and apartment street."""
import math
from coast_run import Run
def opts(p):
    p.add_argument('--time',action='store_true')
    p.add_argument('--short',action='store_true')
with Run('幕墙和临街橱窗',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(480)
    def take(tag):
        r.shot(tag,835)
        if r.a.time and tag in ('shore','row','square','signal','promo'):r.time(tag,4570)
    for n,s,x,h,v,t,w in [
       ('signal',428.18,-170.4,90,5,15,0),
       ('avenue',428.01,-134,90,5,15,0),
       ('row',373,-74,0,5,16.4,0),
       ('plaza',432,-31,58,5,16.85,0),
       ('arcade',428.11,-20,90,5,15,0),
       ('tower',340,-3,0,0,17.88,0),
       ('square',431,-110,-90,0,22,1),
       ('market',408,-73,0,0,18.3,.38),
       ('shade',452,-76,34,5,15,1),
       ('kiosk',392.5,-74.7,-62,5,14,0),
       ('home',379,-151.5,42,5,17.6,0)]:
        r.js("a=>{apex.climate(a[4],a[5]);apex.street(a[0],a[1],a[2],a[3])}",[s,x,math.radians(h),v,t,w])
        take(n)
    for n,i,s,h,v,w in [('shore',4,177,14.3,5,0),('promo',4,425,17.96,0,0),
        ('eves',4,390,20,0,.92),('harbour',1,544,16.91,5,0),('bay',1,1042,17.99,0,0)]:
        r.pose(i,s,v,2.21,h,w,settle=159)
        take(n)
    if not r.a.short:
        for n,i,s,x,t,w,a,h,d,f in [
             ('hotel',4,377,-74,16.4,0,-1.18,.67,6.7,44.6),
             ('bookshop',4,401,-73.7,19.16,.7,1.459,1.12,7.08,37.9),
             ('blue',4,421,2.38,15.61,0,-1.053,.471,6.28,51),
             ('lastlight',1,938,2.3,17.904,0,-1.981,1.78,6.671,34)]:
            r.js("a=>{apex.climate(a[3],a[4]);apex.nav(a[0],a[1],4,a[2],1,...a.slice(5))}",[i,s,x,t,w,a,h,d,f])
            r.wait(405)
            r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
            take(n)
    assert not r.js('apex.depth().error')

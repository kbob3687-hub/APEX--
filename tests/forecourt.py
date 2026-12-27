"""Forecourt framing, cold climate inside a canopy, car orbits and fitting distances."""
import math
from coast_run import Run
def opts(p):
    p.add_argument('--time',action='store_true')
with Run('海风补给',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(680)
    def eye(tag,s,x,yaw,v=5,h=15,rain=0):
        r.js('a=>{apex.climate(a[4],a[5],2);apex.street(a[0],a[1],a[2],a[3])}',[s,x,math.radians(yaw),v,h,rain])
        r.shot(tag,870)
        if r.a.time and tag in ('shop','queue','kerb','dark'): r.time(tag,4200)
    eye('shop',484,-62.71,90,h=17.97)
    eye('cashier',486.87,-51.9,98,h=15)
    eye('open',484,-57,96,h=20.2)
    eye('kerb',477.761,-51,47,h=15.6)
    eye('queue',467.68,-57.87,0,h=15.8)
    eye('hoop',468.071,-60.75,16,h=18.01)
    eye('dark',467.1,-61.68,0,0,20,.85)
    eye('side',479.21,-64.37,142,v=0,h=13)
    eye('far',446,-74,16,h=15.4)
    for tag,s,x,yaw,h,rain,a,y,rad,f in [
        ('night',484,-54.71,32,19.13,.821,-1.71,1.29,7.13,41),
        ('blush',473.932,-61.36,1,17.98,0,-1.737,1.66,6.971,38.2),
        ('wet',472,-51,145,18.29,.71,-.009,1.42,6.02,43),
        ('detail',482.21,-50.71,-13,15.6,0,-1.303,1.451,6.71,35.41),
        ('lights',499.152,-56,6,20.42,1,2.536,1.32,6.21,38),
        ('under',496,-61.61,180,19.55,0,1.204,1.221,6.04,47)]:
        r.js("""a=>{apex.climate(a[3],a[4],2);apex.nav(4,a[0],4,a[1],1,a[5],a[6],a[7],a[8]);apex.heading(a[2])}""",
             [s,x,math.radians(yaw),h,rain,a,y,rad,f])
        r.wait(384)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(tag,311)
    assert r.js('!apex.depth().error')

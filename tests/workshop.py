"""Actual dealership and parking garage views and a pedal-driven exit."""
from coast_run import Run
import math,collections
def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--time',action='store_true')
    p.add_argument('--traffic',type=int,default=0)
    p.add_argument('--audit',action='store_true')
with Run('私人车库与地下车场',opts) as r:
    def measure(name):
        if r.a.time:r.time(name,4400)
        if not r.a.audit:return
        samples=[r.js('apex.census()') for _ in range(9)]
        rows=max(samples,key=lambda a:sum(k for p,o,k,i in a))
        r.save(name+'_all.json',rows)
        for layer in ['main','aux','shadow']:
            counts=collections.Counter()
            for p,o,k,i in rows:
                if layer==p:counts[o]+=k
            print(layer,sum(counts.values()),counts.most_common(4),flush=True)
    r.k.press('g')
    r.shot('front',1790)
    measure('studio')
    for i in (1,2,3,0):
        r.k.press(str(i+1))
        r.shot('hero'+str(i),682)
        assert r.js('apex.info().model')==i
    if not r.a.short:
        for name,start,end in [('back',888,1225),('broadside',708,1070),('nose',624,919),('side',720,925)]:
            m=r.p.mouse
            m.move(start,365)
            m.down();m.move(end,372,steps=13);m.up()
            r.shot(name,530)
    r.k.press('Enter')
    r.js('(d)=>apex.density(d)',r.a.traffic)
    r.shot('cold',890)
    r.k.press('i')
    r.wait(1470)
    r.k.down('w')
    r.wait(1370)
    r.k.up('w')
    r.shot('gate')
    state=r.js('apex.inspect().drive')
    print('Drive',state['s'],state['x'],state['speed'],state['hit'],flush=True)
    assert state['x']> -202 and not state['hit']
    for name,s,x,yaw,v,h,rain in [('exit',428.41,-206,90,5,15,0),('entry',432,-185,-90,0,15,0),
          ('hall',430,-205,90,0,16,0),('left',429,-208,16,5,17.8,0),('right',429,-208,148,5,17.8,0),
          ('coldrain',428.41,-206,90,5,20.65,1),('frontage',432,-171,-90,0,21.1,1),
          ('ramp',331.65,-172,-90,5,15,0),('below',330,-205,-90,0,15,0),
          ('park',340,-212,0,5,15,0),('up',328,-205,90,5,15,0),
          ('city',428.18,-170.4,90,5,15,0),('rain',428.18,-170.4,90,5,20.37,1)]:
        if r.a.short and name in ('up','park','coldrain','frontage','right','left'):continue
        r.js("([s,x,y,v,h,w])=>{apex.climate(h,w);apex.street(s,x,y,v)}",[s,x,math.radians(yaw),v,h,rain])
        r.shot(name,1070)
        if name in ('exit','entry','city','rain','below','hall'):measure(name)
    for name,s,x,yaw,h,a,y,radius,f in [
        ('service',430,-205,90,14.42,.84,1.4,6.3,53),
        ('atelier',430,-205,90,17.36,2.31,1.43,7.06,38.5),
        ('stack',430,-205,90,17.36,-1.39,1.31,7.34,59),
        ('wide',430,-205,90,16.9,-2.56,3.15,8.31,67),
        ('floor',430,-205,90,20.4,1.97,.64,6.04,45),
        ('shaft',330,-210,-90,16.81,.861,1.17,6.41,59)]:
        if r.a.short and name in ('service','stack','shaft'):continue
        r.js("""p=>{apex.climate(p[3],0);apex.nav(4,p[0],4,p[1],1,p[4],p[5],p[6],p[7]);apex.heading?.(p[2])}""",
                [s,x,math.radians(yaw),h,a,y,radius,f])
        r.wait(400)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(name,440)
    assert not r.js('apex.depth().error')

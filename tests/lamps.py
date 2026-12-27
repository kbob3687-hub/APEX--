"""Fixed-seed traffic, reflected lenses and mixed road grades."""
from coast_run import Run
import math
def opts(p):
    p.add_argument('--time',action='store_true')
    p.add_argument('--short',action='store_true')

with Run('车灯与雨夜',opts) as r:
    r.k.press('Enter')
    r.wait(460)
    def take(name):
        r.shot(name,1220)
        light=r.js("apex.traffic().lights")
        r.results['shots'][name]['light']=light
        if light is not None:
            print('Lights',name,light)
        if r.a.time and name in ('cross','rain','brake','head','dusk'):r.time(name,4520)
    for name,i,s,v,t,rain,light in [
           ('cross',4,428.18,5,22,.94,0),
           ('rain',1,823,5,21.83,1,0),('curb',4,311,0,21.5,1,0),
           ('studio',4,428.75,0,20,.8,0),
           ('noCar',4,407,5,21.5,1,2),('dusk',4,403,5,18.39,1,0),
           ('sun',4,403,5,14.25,0,0),('dry',4,403,5,21.2,0,0)]:
        r.js("""([i,s,v,t,w,l,n])=>{
           apex.climate(t,w,l);apex.density(0)
           if(n==='cross'||n==='studio')apex.street(s,n==='cross'?-174:-168,Math.PI/2,v)
           else apex.nav(i,s,v,2.46)
           apex.wheelLock(0)
        }""",[i,s,v,t,rain,light,name])
        take(name)
        if r.a.short and name=='curb':break
    for name,road,s,t,rain,v,side,gap in [
            ('brake',0,179,21.5,1,5,1,15.32),('head',0,244,21.5,1,5,-1,27.51),
            ('van',1,283,22,1,0,1,20.63),('incoming',1,375,21.5,1,5,-1,19.81),
            ('sunlight',1,365,14,0,5,-1,18.26),('morning',1,365,7.12,1,5,-1,18.26),
            ('tunnel',0,5507,20.7,1,5,1,14.43),('overpass',3,449,18.75,1,5,1,22.68)]:
        near=r.js("""([i,s,t,w,v,side,gap])=>{
          apex.climate(t,w);apex.density(3);apex.nav(i,s,v,2.51)
          const list=apex.traffic().cars.filter(c=>c.road===i&&c.s>60&&c.x*side>0&&c.v>1)
          const best=list.sort((a,b)=>Math.abs(a.s-s)-Math.abs(b.s-s))[0]
          if(best)apex.nav(i,best.s-gap,v,2.51)
          apex.wheelLock(0)
          return best
        }""",[road,s,t,rain,v,side,gap])
        take(name)
        r.results['shots'][name]['target']=near
        if r.a.short and name=='incoming':break
    assert not r.js('apex.depth().error')

"""Follow an actual lane vehicle, then check wet effects disappear under cover."""
from coast_run import Run
def options(p):p.add_argument('--original',action='store_true')
with Run('车流与水雾',options) as r:
    r.k.press('Enter')
    r.js('apex.density(3)')
    r.pose(0,122,5,2.48,21.8,1)
    def cars():return r.js('apex.traffic()')
    def shot(name,delay=270):
        r.shot(name,delay)
        state=cars()
        r.results['shots'][name]['mist']=state.get('spray')
        print(name,state['hi'],'near',state.get('spray'),'spray',flush=True)
        return state.get('spray',0)
    active=0
    for name,road,s,hour,eye in [('drizzle',0,367,16,5),('tail',0,190,21.5,5),('van',1,197,21.5,5),
                               ('daylight',3,428,15,5),('curb',4,175,20,0)]:
        r.js("""([road,s,eye,h])=>{
          apex.climate(h,1)
          apex.nav(road,s,eye,2.48)
          const options=apex.traffic().cars.filter(c=>c.road===road&&c.s>50&&c.x>0&&c.v>5.3)
          const best=options.sort((a,b)=>Math.abs(a.s-s)-Math.abs(b.s-s))[0]
          if(best)apex.nav(road,best.s-10.97,eye,best.x)
        }""",[road,s,eye,hour])
        active=max(active,shot(name,270))
    r.pose(0,5520,5,2.36,21.5,1)
    assert not shot('shelter')
    r.pose(0,295,5,2.48,15,0)
    assert not shot('dry')
    r.js('apex.density(0)')
    r.pose(3,310,0,3.7,16,1)
    assert not shot('alone')
    if not r.a.original and r.a.quality:assert active
    assert not r.errors

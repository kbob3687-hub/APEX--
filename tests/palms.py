"""Palm silhouette, leaf shading, wet road crossings and loaded street tests."""
from coast_run import Run

def opts(p):
    p.add_argument('--time',action='store_true')

with Run('滨海行道树',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(600)
    for name,i,s,h,v,w in [
            ('quay',4,177,14.3,5,0),('tower',4,287,17.4,0,0),
            ('shore',4,160,13.75,2,0),('market',4,474,13.09,2,0),
            ('lane',4,330,17.47,5,.38),('light',4,388,15.27,1,1),
            ('parade',1,390,14.54,2,0),('gold',1,754,17.78,0,0),
            ('walk',1,820,16.91,0,0),('rain',1,826,21.91,5,1)]:
        r.pose(i,s,v,2.21,h,w,settle=810)
        r.shot(name)
        if r.a.time and name in ('quay','tower','walk','rain'):r.time(name,4450)
    for name,i,s,x,t,w,a,h,d,f in [
            ('north',4,168,2.21,15.38,0,-1.271,.293,6.24,63),
            ('blue',4,421,2.38,15.61,0,-1.053,.471,6.28,51),
            ('dusk',1,497,2.21,17.98,0,.984,.462,6.41,57.46),
            ('yellow',4,326,2.32,17.67,.38,-.562,.73,6.32,45.81)]:
        r.js("a=>{apex.climate(a[3],a[4]);apex.nav(a[0],a[1],4,a[2],1,...a.slice(5))}",[i,s,x,t,w,a,h,d,f])
        r.wait(480)
        r.p.wait_for_function("()=>{const a=apex.vehicle().shutter;return !a||a.samples===a.required}")
        r.shot(name,360)
    assert not r.js('apex.depth().error')

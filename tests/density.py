"""Compare traffic options at the same two stationary cockpit locations.
Alternate forward and reverse density order to partially balance warm-up and drift.
"""
from coast_run import Run

def configure(p):
    p.add_argument('--ms',type=int,default=5400)

with Run('社会交通开销',configure) as r:
    r.k.press('Enter')
    r.wait(710)
    r.results['stops']={}
    for place,pose in [('city',(4,360,5,2.51,22,1)),('pines',(0,1588,5,2.51,18,0))]:
        r.js('apex.density(3)')
        r.pose(*pose,settle=2450)
        order=[0,2,3,1]
        def sample():
            return r.js("""()=>{
                const {total,drawn,hi,tri,density,stats}=apex.traffic()
                return {total,drawn,hi,tri,density,contacts:stats.contacts,info:apex.info()}
            }""")
        for i,mode in enumerate(order+order[::-1]):
            r.js('n=>apex.density(n)',mode)
            r.pose(*pose,settle=1300)
            key=place+'-'+str(mode)+'-'+str(int(i>=4))
            pre=sample()
            stats=r.time(key,r.a.ms)
            post=sample()
            assert pre['density']==post['density']==mode
            assert pre['total']==post['total'] and bool(pre['total'])==bool(mode)
            assert abs(stats['start']-stats['end'])<.1 and post['info']['kmh']==0
            assert post['info']['road']==pose[0] and post['info']['view']==5
            assert not post['contacts'] and not pre['contacts']
            r.results['stops'][key]=[pre,post]
            if i<4:r.shot(key)
            r.report()
    assert not r.js('apex.depth().error')

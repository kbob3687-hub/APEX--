"""Check sky map cadence and conservative view reuse while really driving.
Readbacks deliberately synchronize the GPU. This is not a performance test.
"""
from coast_run import Run
with Run('移动视角和动态阴影') as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(540)
    rows=[]
    def inspect(test):
        data=r.js("""()=>({g:apex.sight(),state:apex.info(),clock:apex.sunUpdates(),cam:apex.vehicle().mirrors})""")
        rows.append(dict(test=test,**data))
        return data
    for i,(road,s,v,h,d) in enumerate([(0,1401,5,17.6,1),(0,1577,5,15.2,-1),(2,406,5,15.91,1),
                                (3,207,0,14.2,1),(4,191,5,15.32,1),(1,651,5,15,1)]):
        r.pose(road,s,v,2.18,h,0,d,settle=510)
        start=inspect(i)
        r.k.down('w')
        r.wait(405)
        for j in range(18):
            if j==5:r.k.down('[')
            if j==8:r.k.up('[')
            if j==12:r.k.down('b')
            if j==14:r.k.up('b')
            inspect(i)
            r.wait(34)
        r.k.up('w')
        final=inspect(i)
        print(i,final['state']['s'],final['state']['kmh'],final['clock'],flush=True)
        assert final['state']['s']!=start['state']['s']
        if v==5:
            assert final['cam']>start['cam']
            assert final['clock']['updates']>start['clock']['updates']
        r.save('moving.json',rows)
    print('pairs',len(rows),'peak',max(v['g']['peak'] for v in rows),'channels',sum(v['g']['count'] for v in rows))
    assert all(v['g']['peak']<=1 for v in rows)
    assert rows[-1]['clock']['motion']<=.85
    assert not r.js('apex.depth().error')

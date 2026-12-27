"""Drive a timed lap in the running game, then inspect score isolation and normal inputs."""
from coast_run import Run

with Run('计时模式和个人纪录') as r:
    key=r.k.press
    def prefs():
        return r.js("JSON.parse(localStorage.getItem('apex.vela.5'))")
    # The built-in QA driver supplies throttle and steering. No accelerated
    # simulation, teleport, forced finish or direct writes to storage.
    r.js('()=>{apex.benchmark(360000,0,true).then(d=>window.complete=d)}')
    r.wait(450)
    assert r.js('apex.inspect().remaining>0 && apex.info().mode==="race" && apex.traffic().total===0')
    r.shot('count')
    r.p.wait_for_function('window.complete!==undefined',timeout=382000)
    result=r.js('window.complete')
    print('race',result['s'],result['fps'],result['hits'],result['simSeconds'],result['peakKmh'],flush=True)
    rows=result.pop('samples')
    r.save('lap.json',{'columns':['frame_ms','S','speed_m_s','region','triangles'],'frames':rows})
    r.results['lap']=result
    r.shot('finish',250)
    assert result['state']=='finish' and result['mode']=='race' and result['s']>=5884
    assert result['frames']==len(rows) and abs(sum(t[0] for t in rows)-result['ms'])<.01
    original=prefs()
    best,ref=original['best'],original['reference']
    assert best==result['simSeconds'] and len(ref)==58 and ref[-1]<best
    assert all(0<a<b for a,b in zip(ref,ref[1:]))
    assert r.p.locator('#again').is_visible()
    key('Enter')
    assert r.js("apex.info().mode==='race' && apex.inspect().remaining>0")
    key('Escape')
    r.p.click('#home')
    key('g')
    key('2')
    alt=prefs()
    assert alt['car']==1 and alt['best']==0 and not alt['reference']
    assert alt['scores']['0']==[best,ref]
    key('1')
    assert prefs()['best']==best and prefs()['reference']==ref
    key('Escape')
    r.p.reload(wait_until='domcontentloaded',timeout=170000)
    r.p.wait_for_function("window.apex?.ready",timeout=135000)
    stored=prefs()
    assert stored['best']==best and stored['reference']==ref and stored['car']==0
    key('v')
    r.wait(2950)
    assert r.js('apex.info().mode==="tour" && apex.traffic().total===0 && apex.info().kmh>5')
    r.k.down('s')
    r.wait(825)
    r.k.up('s')
    assert r.js('apex.info().mode==="free"')
    r.shot('takeover')
    r.results['scores']=dict(best=best,splits=ref,second=alt['best'],after_reload=stored['best'])
    print('Score split count',len(ref),'and tour takeover OK',flush=True)

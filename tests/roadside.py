"""Observe the game audio graph during real lane traffic and verify the mixer."""
from coast_run import Run
with Run('行车声场') as r:
    K=r.k.press
    K('Enter')
    r.wait(680)
    r.pose(0,100,5,2.32,15)
    r.wait(3160)
    coast=r.js('apex.sound()')
    r.results['coast']=coast
    print('Coast',coast['waves'],coast['calls'],flush=True)
    assert coast['waves']>.85 and coast['calls']>0
    r.js('apex.density(3);apex.street(428.15,-170.46,Math.PI/2,5)')
    r.wait(820)
    rows=r.js("""async ()=> {
      const rows=[]
      for(let i=0;i<187;i++){
        await new Promise(r=>setTimeout(r,58))
        const s=apex.sound()
        rows.push([performance.now(),s.waves,s.air,s.voices])
      }
      return rows
    }""")
    r.save('stereo.json',rows)
    voices=[a for row in rows for a in row[3]]
    assert voices and all(.5<a['rate']<1.43 and abs(a['pan'])<=1 and a['level']>=0 for a in voices)
    for measure in ['pan','rate','gain','tyres']:
        pair=[min(a[measure] for a in voices),max(a[measure] for a in voices)]
        r.results[measure]=pair
        print(measure,pair,flush=True)
    assert r.results['pan'][1]-r.results['pan'][0]>.35
    assert r.results['rate'][1]>1.005 and r.results['rate'][0]<.995
    assert r.results['gain'][1]>.00025 and r.results['tyres'][1]>.00025
    assert len({v['id'] for v in voices})>1
    K('Escape')
    r.p.locator('#tune').click()
    r.p.locator('#roadside').press('Home')
    r.wait(540)
    assert float(r.js("document.querySelector('#engine').value"))==100
    assert r.js('apex.sound().volume')<.01
    r.shot('mixer',270)
    r.p.locator('#roadside').press('End')
    r.p.locator('#traffic').select_option(index=0)
    r.p.locator('#apply').click()
    K('Escape')
    r.wait(700)
    sound=r.js('apex.sound()')
    print('Cleared',sound,flush=True)
    assert sound['active']==0 and sound['air']==0 and sound['volume']>.95

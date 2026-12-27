"""Continuous native-clock journey via menu input. No cuts, warps or time scale.
Only read-only telemetry is used during the trip. Screenshots are kept in the trace.
"""
from coast_run import Run
from time import monotonic
import statistics,math,json
def options(p):
    p.add_argument('--car',type=int,choices=range(4),default=0)
    p.add_argument('--rain',action='store_true')
    p.add_argument('--night',action='store_true')
    p.add_argument('--max-seconds',type=int,default=1000)
with Run('完整行程',options) as r:
    key=r.k.press
    key('g')
    key(str(r.a.car+1))
    r.shot('01-garage',970)
    key('Enter')
    if r.a.night:key('t')
    if r.a.rain:key('v');key('v')
    r.shot('02-start',970)
    assert r.js("apex.info().view===5 && !apex.vehicle().running")
    key('i')
    r.wait(1100)
    assert r.js('apex.vehicle().running')
    key('j')
    r.wait(198)
    assert r.js('apex.journey().assisted')
    # One row per rendered frame, independent of an on-screen FPS counter.
    r.js("""()=>{
      window.ride={frames:[],maxHit:0,maxOff:0,stopped:0,roads:[],worst:0}
      let last,first
      function sample(t){
        const v=apex.info(),trip=apex.journey(),a=window.ride
        if(!a||!a.frames)return
        if(!first)first=t
        if(last!==undefined){
          a.frames.push([+(t-last).toFixed(2),v.road,v.s,v.x,v.kmh,v.draws,v.tris,Math.round(trip.distance)])
          if(trip.wait==='等待信号' && v.kmh===0)a.stopped+=(t-last)*.001
          a.worst=Math.max(a.worst,t-last)
        }
        if(a.roads.at(-1)!==v.road)a.roads.push(v.road)
        a.maxHit=Math.max(a.maxHit,trip.hit)
        a.maxOff=Math.max(a.maxOff,trip.off)
        last=t
        if(trip.assisted)requestAnimationFrame(sample)
        else a.elapsed=(t-first)*.001
      }
      requestAnimationFrame(sample)
    }""")
    start=monotonic()
    checkpoints=[
      ('03-signal',4,0,lambda a,j:j['wait']=='等待信号' and a['kmh']==0 and j['distance']<190),
      ('04-avenue',4,0,lambda a,j:84<j['distance']<177),
      ('05-turn',4,0,lambda a,j:205<j['distance']<243),
      ('06-city',4,540,lambda a,j:True),
      ('07-merge',1,1140,lambda a,j:True),
      ('08-inland',0,2730,lambda a,j:a['s']<3100),
      ('09-ridge',0,3970,lambda a,j:True),
      ('10-viaduct',3,156,lambda a,j:True),
      ('11-islands',3,539,lambda a,j:True),
      ('12-mouth',0,5227,lambda a,j:True),
      ('13-tunnel',0,5407,lambda a,j:True),
      ('14-light',0,5698,lambda a,j:True),
      ('15-coast',0,12,lambda a,j:j['stage']>=2 and a['s']<178),
      ('16-bridge',0,389,lambda a,j:j['stage']>=2 and a['s']<790),
      ('17-headland',0,976,lambda a,j:j['stage']>=3),
      ('18-forest',0,1580,lambda a,j:j['stage']>=3),
      ('19-mountain',2,84,lambda a,j:True),
      ('20-summit',2,330,lambda a,j:True),
      ('21-pullout',2,423,lambda a,j:True)]
    captured=[];progress=-1;last=0;hold=monotonic()
    while monotonic()-start<r.a.max_seconds:
        a,j,n=r.js('[apex.info(),apex.journey(),ride.frames.length]')
        if j.get('arrived')==14 or not j['assisted']:break
        if j['distance']>progress+1:progress=j['distance'];hold=monotonic()
        if monotonic()-hold>46:break
        if monotonic()-last>25:
            last=monotonic()
            print('Trip',round(j['time'],1),a['road'],round(a['s']),a['kmh'],'km/h',round(j['left']),'m left',j['wait'],n,'frames',j['hits'],'hits',flush=True)
            r.save('latest.json',{'drive':a,'trip':j})
        # The loop road accumulates laps. Use its physical station for coast markers.
        a['s']=a['station']
        for name,road,s,fn in checkpoints:
            if name in captured or a['road']!=road or a['s']<s or not fn(a,j):continue
            captured.append(name)
            r.shot(name)
            break
        r.wait(257)
    r.shot('22-arrival',590)
    j=r.js('apex.journey()')
    r.results['journey']=j
    r.save('arrival.json',j)
    log=r.js('ride')
    frames=log.pop('frames')
    log['rawColumns']=['frame_ms','road','native_S','X','kmh','draw_calls','triangles','route_m']
    r.save('frames.json',frames)
    def stats(rows):
        values=sorted(q[0] for q in rows)
        if not values:return None
        return dict(n=len(values),fps=round(1000*len(values)/sum(values),2),p50=round(statistics.median(values),2),
            p95=values[int(.95*len(values))],p99=values[int(.99*len(values))],
            slower50ms=sum(x>50.1 for x in values),kmh=max(q[4] for q in rows))
    log['all']=stats(frames)
    log['roadsData']={n:stats([v for v in frames if v[1]==n]) for n in [4,1,0,3,2]}
    r.results['coverage']=log
    r.save('trip.json',log)
    print('Finish',j,log,flush=True)
    r.report()
    assert j.get('arrived')==14 and not j['assisted']
    assert j['hits']==0 and log['maxHit']==0
    assert log['roads']==[4,1,0,3,0,2] and j['stage']==3
    assert j['trip']>8060 and log['stopped']>1
    assert {'13-tunnel','15-coast','16-bridge','19-mountain'}.issubset(captured)
    key('1')
    r.shot('23-arrival-exterior',700)

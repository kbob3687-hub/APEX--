"""Recompute drive statistics and segment breakdown from travel.py's original frames.
No browser or screenshots needed. Frame intervals include red lights and readbacks.
"""
from pathlib import Path
from itertools import groupby
import argparse, statistics
from album_v import load, seconds, put

# Measured along createRoute(): Catmull-Rom length and breakpoints in metres.
# Match area() rather than timing across stop lines or deciding by trip time.
loop=5884.085332846606
def section(row):
    _,road,s,*rest=row
    if road:return ('','H1','R2','C3','D4')[road]
    s%=loop
    if 5307.182303027636<=s<5739.220108770158:return 'tunnel'
    if 336.59669538660637<=s<801.651408785122:return 'bridge'
    if 1012.6689071871872<=s<2085.3558383079862:return 'forest'
    if s<1012.6689071871872 or s>=5739.220108770158:return 'coast'
    return 'ridge'

def summarize(rows):
    span=sorted(row[0] for row in rows)
    n=len(rows)
    elapsed=sum(span)
    return dict(frames=n,seconds=round(elapsed/1000,3),
        fps=round(1000*n/elapsed,2),p50=round(statistics.median(span),2),
        p95=span[int(n*.95)],p99=span[int(n*.99)],max_ms=span[-1],
        slow_frames=sum(t>50.1 for t in span),
        calls=round(statistics.mean(row[5] for row in rows)),
        triangles=round(statistics.mean(row[6] for row in rows)))

def report(src):
    result=load(src/'result.json')
    frame=load(src/'frames.json')
    trip=load(src/'trip.json')
    dest=load(src/'arrival.json')
    assert dest['arrived']==14 and dest['hits']==trip['maxHit']==0
    assert result['coverage']==trip and result['journey']==dest
    assert not result.get('failure') and not result['errors']
    all_stats=summarize(frame)
    assert trip['all']['fps']==all_stats['fps'] and trip['all']['n']==len(frame)
    secs=seconds(frame)[1]
    first=[]
    t=0
    for k,it in groupby(frame,section):
        rows=list(it)
        stats=summarize(rows)
        first.append(dict(name=k,start=round(t,3),at_m=rows[0][7],end_m=rows[-1][7],**stats))
        t+=sum(r[0] for r in rows)/1000
    segments={k:summarize([r for r in frame if section(r)==k]) for k in dict.fromkeys(section(r) for r in frame)}
    return dict(sha256=result['sha256'],size=result['buffer'],quality=result['quality'],distance=dest['trip'],
        car=result['shots']['02-start']['state']['model'],hits=dest['hits'],off=trip['maxOff'],red_seconds=trip['stopped'],
        full_seconds=len(secs),seconds_below_30=sum(x<30 for x in secs),minimum_fps=min(secs),
        all=all_stats,segments=segments,parts=first)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('runs',nargs='*',type=Path)
    p.add_argument('--out',type=Path)
    a=p.parse_args()
    src=Path(__file__).resolve().parents[1]/'验收/V'
    folders=a.runs or [src/'day',src/'wet']
    results={}
    for f in folders:
        assert f.name not in results
        v=results[f.name]=report(f)
        print(f.name,v['sha256'][:12],round(v['distance'],2),'metres',round(v['red_seconds'],1),'s stopped',
              v['seconds_below_30'],'of',v['full_seconds'],'seconds below 30 fps')
        print('section   frames   seconds    fps    p95    p99    max  calls  triangles')
        for key,s in [('all',v['all']),*v['segments'].items()]:
            print(f"{key:8s}{s['frames']:8d}{s['seconds']:10.1f}{s['fps']:7.2f}{s['p95']:7.1f}{s['p99']:7.1f}"
                  f"{s['max_ms']:7.1f}{s['calls']:7d}{s['triangles']:11d}")
    if a.out:put(a.out,results)

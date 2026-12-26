"""Generate the offline frame viewer from unmodified benchmark files."""
from pathlib import Path
import csv,json,math,statistics
here=Path(__file__).resolve().parent
qa=here.parent/'验收'
def read(file):return json.loads(file.read_text(encoding='utf8'))
def metrics(dt):
    v=sorted(dt)
    def q(p):return round(v[math.ceil(p*len(v))-1],2)
    return dict(n=len(v),avg=round(1000*len(v)/sum(v),2),p50=round(statistics.median(v),2),p95=q(.95),
                p99=q(.99),worst=round(v[-1],2),rare=sum(x>50.1 for x in v),s=round(sum(v)/1000,3))
def trace(path):
    with path.open(encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    return [[float(r['frame_ms']),round(float(r['s_m']),1),round(float(r['speed_mps'])*3.6),r['zone'],int(r['triangles'])] for r in rows]
def gather():
    result={}
    for height in (720,1080):
        folder=qa/f'perf{height}'
        log=read(folder/'pair.json')
        assert len(log['runs'])==len(log['sequence'])*3
        groups={}
        for record in log['runs']:
            section=groups.setdefault(record['case'],{'A':[],'B':[]})
            series=trace(folder/record['file'])
            report=metrics([s[0] for s in series])
            assert abs(report['avg']-record['stats']['fps'])<.02
            section[record['build']].append(dict(file=folder.name+'/'+record['file'],run=record['run'],data=series,stats=report))
        summary={k:{v:metrics([frame[0] for entry in entries for frame in entry['data']]) for v,entries in runs.items()} for k,runs in groups.items()}
        result[str(height)]={'scenes':groups,'summary':summary,'seq':log['sequence'],'warm':log['warm_up'],'seconds':log['seconds'],'browser':log['browser'],'gpu':log['gpu']}
    from check_seconds import summary as per_second
    counts=per_second(qa)
    for key in ('lap','lapRelease','lapPatched','lapFlow','lapPrime','lapEconomy','lapQuiet'):
        lap=trace(qa/key/'frames.csv')
        result[key]=dict(stats=metrics([s[0] for s in lap]),data=lap,file=key+'/frames.csv',window=counts[key])
    return result
if __name__=='__main__':
    source=(here/'timing.html.in').read_text(encoding='utf8')
    blob=json.dumps(gather(),ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
    (qa/'帧率.html').write_text(source.replace('/*LOGS*/',blob),encoding='utf8')

"""Copy the serial regression evidence. Only aggregate tests with a matching build stamp.
See album_v.py for the two drives and the exact same-pose picture pairs.
"""
from pathlib import Path
from album_v import load, put, digest, keep
from verify_v import groups
from trip_report import report
import argparse, re

root=Path(__file__).resolve().parents[1]
captures={
    'paintHD':['bay','canopy','velvet','sun'],
    'dashHD':['day1','night3'],
    'hd1080':['forest','port'],
    'player_v':['garage','route'],
    'blocks':['residential','ramp','parking','pier'],
    'lights':['nightshop'],
    'squall':['tail'],
    'portico':['island','open'],
    'time_trial':['finish'],
    'maps':['carpark','streets'],
    'fleet':['bay0','bay1','bay2','bay3'],
}

def main(a):
    out=a.out
    hashes={f:digest(root/f) for f in ['APEX.html','APEX-4K.html']}
    routes={}
    for folder,source in [('day',a.day_routes),('storm',a.storm_routes)]:
        rows=load(source)
        assert len(rows)==17*16 and all(r['status']=='OK' for r in rows)
        put(out/'routes'/(folder+'.json'),[{k:r[k] for k in ['from','to','args','line','status']} for r in rows])
    records={}
    for group,scripts in groups.items():
        for script in scripts:
            name=script.split()[0].split(':')[-1]
            path=a.review/name
            meta=load(path/'run.json')
            assert meta['group']==group and meta['exit']==0 and meta['sha256']==hashes[meta['file']],name
            info=load(path/('play.json' if name=='play' else 'result.json'))
            assert info['sha256']==meta['sha256'] and not info.get('failure') and not info.get('errors')
            if group=='drive':
                assert digest(out/name/'result.json')==digest(path/'result.json')
                routes[name]=report(out/name)
                keep(path/'run.json',out/name/'run.json')
                continue
            for p in sorted(path.glob('*.json')):
                s=p.read_text(encoding='utf8')
                assert not re.search(r'file:///|[A-Za-z]:[\\/]+Users[\\/]',s,re.I),p
                keep(p,out/'checks'/name/p.name)
            for shot in captures.get(name,[]):
                file=path/(shot+'.png')
                assert digest(file)==info['shots'][shot]['sha256'],file
                keep(file,out/'checks'/name/file.name)
            records[name]=len(info.get('shots',{}))
    for name,h in hashes.items():
        f=Path(name).stem+'.json'
        v=load(a.launch/f)
        assert not v['issues'] and v['sha256']==h
        keep(a.launch/f,out/'launch'/f)
    put(out/'routes'/'performance.json',routes)
    print('Verified',len(records),'reports and',len(routes),'drives. Included',
          sum(map(len,captures.values())),'additional original captures.')

if __name__=='__main__':
    if not __debug__:raise SystemExit('Run without -O')
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('review',type=Path)
    p.add_argument('launch',type=Path)
    p.add_argument('day_routes',type=Path)
    p.add_argument('storm_routes',type=Path)
    p.add_argument('--out',type=Path,default=root/'验收/V')
    main(p.parse_args())

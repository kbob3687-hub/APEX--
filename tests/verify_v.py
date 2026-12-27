"""Reproduce the APEX V browser checks serially on one GPU.

Run e.g. python tests/verify_v.py check/public --groups player drive.
Each test gets a disposable offline Chrome profile. Retain raw JSON and PNGs.
"""
import argparse, hashlib, json, os, subprocess, sys, time
from pathlib import Path
from contextlib import nullcontext
from observe import Observe

ROOT = Path(__file__).resolve().parents[1]
groups = {
    'player': ['play', 'player_v --plain'],
    'circuit': ['time_trial'],
    'drive': ['travel:day','travel:wet --rain --night --car 3'],
    'profiles': [f'coast_run:q{i} -q {i}' for i in range(4)],
    'controls': ['cockpit','helm:steer --drive','gloves','drift_glass','shutter','fleet','maps','commute'],
    'city': ['blocks','inhabitants','roadside','piers','lights','squall','portico',
             'camera_clearance --sweep 181','portal --count 75','field_view --sweep 85','moving_view','field_view:fieldLow --sweep 48 -q 0 --quick','density'],
    'art': ['strait --time','trees --time','pilot --time','enamel --time','clouds',
            'helm','lamps --time','palms','workshop','facades','landmark','peak --short','forecourt',
            'ridgeline --short','solar --short --still','guideposts'],
    'hd': ['coast_run:hd1080','shutter:exportHD','helm:dashHD','enamel:paintHD --short','solar:sunHD --short --still'],
}


def run(args):
    a=args.out.resolve()
    a.mkdir(parents=True,exist_ok=True)
    if not __debug__:raise SystemExit('Run Python without -O')
    queue=[]
    for group in dict.fromkeys(args.groups):
        for item in groups[group]:
            test,*flags=item.split()
            script,_,label=test.partition(':')
            label=label or script
            if args.only and label not in args.only:continue
            hd=group=='hd'
            build=args.hd if hd else args.build
            if not build.is_file():raise SystemExit(f'Missing {build}')
            if hd:flags+=['-q','3','--width','1920','--height','1080']
            queue.append((label,group,script,build.resolve(),flags))
    if not queue:raise SystemExit('No such test in selected groups')
    if args.only and (missing:=set(args.only)-{c[0] for c in queue}):
        raise SystemExit(f'Unknown test(s) {missing}')
    failed=[]
    for label,group,script,build,flags in queue:
        folder=a/label
        folder.mkdir(exist_ok=True)
        log=folder/'run.log'
        meta=folder/'run.json'
        with build.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
        source=(ROOT/'tests'/(script+'.py')).read_bytes()+(ROOT/'tests/coast_run.py').read_bytes()
        record=dict(test=script,group=group,file=build.name,sha256=digest,browser=args.browser,
                    script_sha256=hashlib.sha256(source).hexdigest(),args=flags)
        if args.observe:record['observe']=True
        if args.resume and meta.exists():
            saved=json.loads(meta.read_bytes())
            if all(saved.get(k)==v for k,v in record.items()) and saved.get('exit')==0:
                print(label,'previous pass',flush=True)
                continue
        cmd=[sys.executable,'-u','-B',str(ROOT/'tests'/(script+'.py')),str(folder),'--build',str(build),
             '--browser',args.browser,*flags]
        print(label,'running',*flags,flush=True)
        start=time.perf_counter()
        meter=Observe(folder/'device.json') if args.observe else nullcontext()
        with log.open('wb') as stream,meter:
            try:
                proc=subprocess.run(cmd,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,
                                    env=dict(os.environ,PYTHONUTF8='1'),timeout=1320 if script=='travel' else 570)
                code=proc.returncode
            except subprocess.TimeoutExpired:
                code=124
        record.update(exit=code,elapsed=round(time.perf_counter()-start,3))
        meta.write_text(json.dumps(record,indent=1,ensure_ascii=False)+'\n',encoding='utf8')
        if code:
            failed.append(label)
            print(label,'failed',log.read_text(encoding='utf8',errors='replace')[-780:],flush=True)
        else:print(label,'passed in',record['elapsed'],'s',flush=True)
    if failed:raise SystemExit('Failed checks: '+', '.join(failed))
    print('All selected checks passed.',flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('--groups',choices=groups,nargs='+',default=['player','profiles','controls','city'])
    p.add_argument('--only',nargs='+',help='Run selected labels within groups')
    p.add_argument('--resume',action='store_true',help='Skip successful tests with identical arguments and build')
    p.add_argument('--browser',default='chrome')
    p.add_argument('--observe',action='store_true',help='Windows system CPU and free memory readings in device.json')
    p.add_argument('--build',type=Path,default=ROOT/'APEX.html')
    p.add_argument('--hd',type=Path,default=ROOT/'APEX-4K.html')
    run(p.parse_args())

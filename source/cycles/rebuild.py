"""Regenerate one or more Cycles masters, keeping the projector and UVs together."""
import argparse, hashlib, json, shutil, subprocess, sys
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
steps={
 'rail':['rail'], 'rotor':['rotor'], 'caliper':['caliper'], 'sidewall':['tyre'],
 **{'stone'+str(i):['rocks','--id',str(i)] for i in range(3)},
 'aggregate':['aggregate'],'gallery':['gallery'],'lookdev':['lookdev']}
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('stages',nargs='*',metavar='NAME',help='all or '+', '.join(steps))
parser.add_argument('--blender',default='blender',help='Path or executable name for Blender 4.3.2')
parser.add_argument('--list',action='store_true')
parser.add_argument('--verify',action='store_true',help='Only check existing output hashes')
args=parser.parse_args()
def verify(name):
    if name=='lookdev':
        folder=root/'验收/Blender'
        files=[(folder/item['file'],item['sha256']) for item in json.loads((folder/'lookdev.json').read_text(encoding='utf8'))]
        if len(files)!=6:raise ValueError('Incomplete engine comparison')
    else:
        report=json.loads((here/'master'/(name+'.json')).read_text(encoding='utf8'))
        if report['draft'] or report['asset']!=name:raise ValueError('Wrong bake report')
        files=[(root/item['name'],item['sha256']) for item in report['files']]
        if len(files)!=(2 if name=='gallery' else 4):raise ValueError('Incomplete output for '+name)
    for path,sha in files:
        if hashlib.sha256(path.read_bytes()).hexdigest()!=sha:raise RuntimeError('Hash mismatch '+str(path))
    print('Verified',name,len(files),flush=True)
if args.list or (not args.stages and not args.verify):
    parser.print_help()
    print('Regeneration replaces the corresponding saved masters. Run on a working copy.')
    sys.exit()
stages=list(steps) if not args.stages or args.stages==['all'] else args.stages
for name in stages:
    if name not in steps:parser.error('Unknown stage '+name)
if not args.verify:
    exe=shutil.which(args.blender)
    if not exe:parser.error('Specify Blender with --blender')
    exe=str(Path(exe).resolve())
for name in stages:
    if not args.verify:
        script,*params=steps[name]
        command=[exe,'-b','-t','5','--factory-startup','--python-exit-code','1','-P',str(here/(script+'.py')),'--',*params]
        print('Starting',name,flush=True)
        subprocess.run(command,cwd=root,check=True)
    verify(name)

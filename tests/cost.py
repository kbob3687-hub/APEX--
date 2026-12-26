"""Isolate the runtime cost of sampling the baked layers on one 720p build.
Remove only specific GLSL sample sites in a temporary copy. The texture files,
startup path, road logic, material types, cameras and geometry stay the same.
"""
import sys,hashlib,json,subprocess,tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
substitutions={
    'const vec4 apexLayers=vec4(1.);':'const vec4 apexLayers=vec4(0.);',
    'const float apexFixture=1.;':'const float apexFixture=0.;',
    'texture2D(map,vMapUv).rgb,apexLayers.x':'vec3(.20),apexLayers.x',
    'texture2D(normalMap,vNormalMapUv)':'vec4(.5,.5,.6,1.)',
    'texture2D(map,st)':'vec4(.108)',
    'texture2D(map,st2)':'vec4(.108)',
    'texture2D(normalMap,st)':'vec4(.5,.5,.78,1.)',
    'texture2D(normalMap,st2)':'vec4(.5,.5,.78,1.)',
    'texture2D(fixedIrradiance,bayUV)':'vec4(0.)',
    'texture2D(lightMap,vLightMapUv)':'vec4(0.)'
}
def reduced(src):
    data=src.read_bytes()
    full=hashlib.sha256(data).hexdigest()
    for old,new in substitutions.items():
        assert data.count(old.encode())==1,old
        data=data.replace(old.encode(),new.encode())
    return data,dict(A=hashlib.sha256(data).hexdigest(),B=full)
def compare(dest,game):
    import chart
    tests=json.loads((dest/'pair.json').read_text(encoding='utf8'))
    assert tests['sha256']==reduced(game)[1]
    assert tests['sequence']=='ABBA' and tests['q']==1 and tests['size']==[1280,720]
    assert tests['warm_up']==2.5 and tests['seconds']==12 and len(tests['runs'])==12
    result={}
    for name in ['coast','forest','tunnel']:
        summary={}
        logs=[r for r in tests['runs'] if r['case']==name]
        assert ''.join(r['build'] for r in logs)=='ABBA'
        assert all(r['start']==logs[0]['start'] for r in logs)
        for key in ['A','B']:
            frames=[];avgs=[]
            for r in logs:
                if r['build']!=key:continue
                assert r['audio']=='running' and r['end']['resolution']==[1280,720] and not r['end']['hits']
                assert r['end']['gpu']==tests['gpu']
                dt=[row[0] for row in chart.trace(dest/r['file'])]
                report=chart.metrics(dt)
                assert abs(report['avg']-r['stats']['fps'])<.02
                frames.extend(dt);avgs.append(report['avg'])
            summary[key]=dict(**chart.metrics(frames),runs=avgs)
        result[name]=summary
    return result
def main():
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument('folder',type=Path)
    args=p.parse_args()
    target=args.folder.resolve()
    target.mkdir(parents=True,exist_ok=True)
    if any(target.iterdir()):p.error('Please choose a new output folder')
    full=root/'APEX.html'
    data,hashes=reduced(full)
    with tempfile.TemporaryDirectory(dir=target) as temp:
        base=Path(temp)/'neutral.html'
        base.write_bytes(data)
        del data
        subprocess.run([sys.executable,'-u','-B',str(root/'tests/pair.py'),str(target),
          '--a',str(base),'--b',str(full),'--order','ABBA','--seconds','12'],check=True)
    result=compare(target,full)
    (target/'summary.json').write_text(json.dumps(result,indent=1),encoding='utf8')
    for k,r in result.items(): print(k,r['A']['avg'],r['B']['avg'])
if __name__=='__main__':main()

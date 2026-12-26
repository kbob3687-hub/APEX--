"""After transferring a clean APEX IV release, run with Python 3.9+."""
import csv, json, hashlib, struct, math
from pathlib import Path
from urllib.parse import unquote
import re
root=Path(__file__).resolve().parents[1]
qa=root/'验收'

def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()
def load(p):
    return json.loads(p.read_text(encoding='utf8'))
def size(p):
    with p.open('rb') as f: b=f.read(24)
    assert b[:8]==b'\x89PNG\r\n\x1a\n',p
    return list(struct.unpack('>II',b[16:]))
def verify(path,sha):
    assert root in path.resolve().parents and digest(path)==sha,path

def check_bakes():
    masters=sorted((root/'source/cycles/master').glob('*.json'))
    assert len(masters)==9
    for p in masters:
        m=load(p)
        assert m['engine']=='Cycles' and not m['draft'] and m['passes']
        if p.stem=='gallery':
            assert m['passes'][0]['filter']==['DIRECT','INDIRECT']
        else:
            kinds={x['name'] for x in m['passes']}
            assert kinds>={'BASE','NORMAL','ROUGHNESS'} and kinds&{'AO','AO_LOCAL'}
            assert all(x['selected_to_active'] for x in m['passes'])
        for f in m['files']:
            verify(root/f['name'],f['sha256'])
            assert size(root/f['name'])==f['size'],p
    for rec in load(qa/'Blender/lookdev.json'):
        verify(qa/'Blender'/rec['file'],rec['sha256'])
        assert size(qa/'Blender'/rec['file'])==[rec['width'],rec['height']]
    m=load(root/'source/cycles/asphalt.json')
    verify(root/'source/cycles'/m['file'],m['sha256'])
    surface=load(root/'source/coast/fit.json')
    verify(root/surface['input'],surface['sha256'])
    lift=load(root/'assets/cycles/slope.json')
    assert len(lift)==surface['candidates'] and sum(h is not None for h in lift.values())==surface['kept']
    assert surface['belowAfter']==surface['unanchoredAfter']==0
    assert min(row['edgeCover'] for row in surface['stations'])>=.06
    print('Bakes, scan placement and preview images OK')
def compare_frames(file,stats):
    with file.open(encoding='utf8') as stream:
        frames=sorted(float(x['frame_ms']) for x in csv.DictReader(stream))
    assert len(frames)==stats['frames'] and frames[0]>0,file
    assert abs(1e3*len(frames)/sum(frames)-stats['fps'])<.012,file
    assert abs(frames[math.ceil(.95*len(frames))-1]-stats['p95'])<.101,file
    assert abs(frames[-1]-stats['worst'])<.101,file

def check_runs(height,tier,n,html):
    path=qa/str(height)
    base,now=[load(path/v/'shots.json') for v in ('v3','v4')]
    assert digest(root/html)==now['sha256']
    assert now['size']==base['size']==[round(height*16/9),height]
    assert now['q']==base['q']==tier
    assert not now['errors'] and not base['errors']
    assert len(base['shots'])==n and list(base['shots'])==list(now['shots'])
    assert now['browser']==base['browser'] and now['gpu']==base['gpu']
    for k,a in base['shots'].items():
        b=now['shots'][k]
        assert a['pose']==b['pose'] and a['args']==b['args'],k
        for param in ('s','x','road','view','hour','dir','wet','kmh'):
            assert a['state'][param]==b['state'][param],(k,param)
        for v,row in [('v3',a),('v4',b)]:
            f=path/v/(k+'.png')
            verify(f,row['sha256'])
            assert size(f)==now['size']
    maps=load(path/'v4/verified.json')
    diagnostics=load(path/'v4/inspected/shots.json')
    report=load(qa/'regression'/('inspection.json' if height==720 else 'inspectionHD.json'))
    assert report['sha256']==now['sha256']==diagnostics['sha256']
    assert set(diagnostics['shots'])==set(report['comparisons'])==set(now['shots'])
    for k,sample in diagnostics['shots'].items():
        player=now['shots'][k]
        assert player['args']==sample['args'] and player['pose']==sample['pose']
        assert 'audit' in sample and 'audit' not in player
        assert sample['sha256']==report['comparisons'][k]['audited']
        assert player['sha256']==report['comparisons'][k]['regular']
        if sample['sha256']!=player['sha256']:
            verify(path/'v4/inspected'/(k+'.png'),sample['sha256'])
    assert len(maps)==18 and len({x['name'] for x in maps})==17
    for tex in maps:
        assert tex['n']==48 and max(tex['peak'])<=(1 if '_base' in tex['name'] else 0)
    perf=qa/('perf'+str(height))
    pair=load(perf/'pair.json')
    assert pair['sha256']=={'A':base['sha256'],'B':now['sha256']}
    assert pair['q']==tier and pair['size']==now['size']
    expected=[(i+1,letter,scenario) for i,letter in enumerate(pair['sequence']) for scenario in ('coast','forest','tunnel')]
    assert set(pair['sequence'])==set('AB')
    assert [(r['run'],r['build'],r['case']) for r in pair['runs']]==expected
    for r in pair['runs']:
        assert r['end']['resolution']==now['size'] and r['audio']=='running'
        assert r['end']['quality']==tier and r['end']['gpu']==pair['gpu']
        compare_frames(perf/r['file'],r['stats'])
    print(height,'p',n,'pairs,',len(maps),'textures and',len(expected),'runs OK')
def check_release():
    assert __debug__, 'Run without -O'
    if not (root/'APEX-4K.html').is_file():
        raise SystemExit('Full audit requires APEX-4K.html. Run npm ci and npm run build:hd first.')
    lines=(root/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines()
    names=set()
    for entry in lines:
        sha,name=entry.split('  ',1)
        assert name not in names
        names.add(name)
        file=root/name
        verify(file,sha)
        if name.endswith('.md'):
            for link in re.findall(r'\]\(([^)]+)\)',file.read_text(encoding='utf8')):
                if link.startswith(('http://','https://','#')):continue
                assert (file.parent/unquote(link.split('#')[0])).exists(),(name,link)
    assert {'APEX.html','APEX-4K.html','启动 APEX.cmd','验收/对比.html','验收/帧率.html','QA.md','source/model/VelaS.blend'}<=names
    print('Release manifest OK',len(names))
    check_bakes()
    check_runs(720,1,18,'APEX.html')
    check_runs(1080,3,8,'APEX-4K.html')
    main=load(qa/'720/v4/shots.json')['sha256']
    effects=load(qa/'720/v4/channels.json')
    if (qa/'slope/channels.json').is_file():
        add=load(qa/'slope/shots.json')
        assert add['sha256']==main and not add['errors']
        for name,row in add['shots'].items():
            verify(qa/'slope'/(name+'.png'),row['sha256'])
        effects.update(load(qa/'slope/channels.json'))
    layers={}
    for test in effects.values():
        assert test['control_delta']==0
        for obj,changes in test.items():
            if isinstance(changes,dict):
                for ch,v in changes.items():
                    if v['changed']:layers.setdefault(obj,set()).add(ch)
    for key in ['caliper','rotor','sidewall','aggregate','rail','stone0','stone1','stone2']:
        assert layers.get(key,set())>={'base','normal','ao','roughness'},key
    for key in ['gallery','aggregate']:assert 'lamp' in layers[key]
    a,b=load(qa/'sound/parity.json')
    assert len(a)==len(b)==2
    for x,y in zip(a,b):assert len(x['sig'])==10 and x['sig']==y['sig'] and x['sr']==y['sr']
    r=load(qa/'lap/result.json')
    caption=load(qa/'regression/caption.json')['APEX.html']
    curve=load(qa/'首弯/summary.json')
    from check_prime import preload_check
    preload_check(root)
    earlier=load(qa/'预热/changes.json')['APEX.html']['original']
    assert curve['hashes']['C']==earlier and curve['hashes']['A']==caption['released']
    assert r['sha256']==caption['measured'] and r['state']=='finish' and not r['errors']
    compare_frames(qa/'lap/frames.csv',r['stats'])
    play=load(qa/'实玩/play.json')
    assert play['sha256']==digest(root/'APEX.html') and not play['debug'] and not play['errors'] and not play['requests']
    lap=load(qa/'lapRelease/result.json')
    assert lap['sha256']==curve['hashes']['A'] and lap['state']=='finish' and not lap['errors']
    compare_frames(qa/'lapRelease/frames.csv',lap['stats'])
    actual=load(qa/'lapPatched/result.json')
    assert actual['sha256']==earlier and not actual['errors'] and actual['state']=='finish'
    assert not actual['hits'] and actual['resolution']==[1280,720]
    compare_frames(qa/'lapPatched/frames.csv',actual['stats'])
    flow=load(qa/'lapFlow/result.json')
    assert flow['sha256']==earlier and not flow['errors'] and flow['state']=='finish'
    assert flow['quality']==0 and not flow['hits'] and flow['resolution']==[1067,600]
    compare_frames(qa/'lapFlow/frames.csv',flow['stats'])
    for label,quality,resolution in [('lapPrime',1,[1280,720]),('lapQuiet',1,[1280,720]),('lapEconomy',0,[1067,600])]:
        final=load(qa/label/'result.json')
        assert final['sha256']==main==play['sha256'] and not final['errors'] and final['state']=='finish'
        assert final['quality']==quality and not final['hits'] and final['resolution']==resolution
        compare_frames(qa/label/'frames.csv',final['stats'])
    from check_seconds import summary as per_second
    assert load(qa/'regression/seconds.json')==per_second(qa)
    for h in (720,1080):
        match=load(qa/'regression'/('prior'+str(h)+'.json'))
        assert not any(r['changed'] for r in match['matched'].values())
        now=load(qa/str(h)/'v4/shots.json')
        assert match['released']==now['sha256'] and set(now['shots'])==set(match['matched'])
        for key,item in match['matched'].items():assert now['shots'][key]['sha256']==item['after']
    import turn_chart
    assert (qa/'首弯.html').read_text(encoding='utf8')==turn_chart.render()
    assert load(qa/'首弯/logic.json')['samples']==41679
    print('First bend records and updated lap OK')
    for folder,build in [('实玩','APEX.html'),('实玩高清','APEX-4K.html')]:
        session=load(qa/folder/'play.json')
        assert session['sha256']==digest(root/build)
        assert not session['debug'] and not session['errors'] and not session['requests']
        for name in ('menu','settings','coast','forest','night','photo'):
            source=qa/folder/(name+'.png')
            verify(source,session[name])
            assert size(source)==[1280,720]
    keys=load(qa/'regression/keyboard.json')
    assert not keys['errors'] and not keys['hit'] and keys['peak']>=12
    assert abs(keys['beforeCounter'][3])>abs(keys['afterCounter'][3])
    controls=load(qa/'regression/cpu.json')
    for name in ('src/drive.js','src/network.js','src/route.js'):verify(root/name,controls[name])
    import chart
    body=(qa/'帧率.html').read_text(encoding='utf8')
    data=json.loads(body.split('const records=',1)[1].split(';\nconst $=',1)[0])
    assert data==chart.gather(),'Frame viewer does not match CSV'
    import plates,cost
    plates.verify(root)
    assert cost.compare(qa/'材质开销',root/'APEX.html')==load(qa/'材质开销/summary.json')
    print('Live layers, ablation timings, audio parity and lap OK')
if __name__=='__main__':
    if not __debug__:raise RuntimeError('Run this checker without -O')
    check_release()

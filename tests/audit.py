"""Validate an unedited V release, offline, using only the Python 3.12 standard library."""
from pathlib import Path
from urllib.parse import unquote
from audit_iv import digest, load, size, check_bakes
from album_v import html, seconds, fields, same_lens, original, version_fields
from trip_report import report as drive_report
from collect_v import captures
from verify_v import groups
import hashlib, math, re, statistics, struct

root=Path(__file__).resolve().parents[1]
qa=root/'验收'/'V'
def check_files():
    entries={}
    for line in (root/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines():
        key,file=line.split('  ',1)
        path=(root/file).resolve()
        assert root in path.parents and file not in entries and re.fullmatch('[0-9a-f]{64}',key),file
        entries[file]=key
        if file=='APEX-4K.html' and not path.exists():
            print('Optional HD player absent. The HD sources and evidence remain checked.')
            continue
        assert digest(path)==key,file
        if file.endswith('.md'):
            for link in re.findall(r'\]\(([^)]+)\)',path.read_text(encoding='utf8')):
                if link.startswith(('http://','https://','#')):continue
                dest=(path.parent/unquote(link.split('#')[0])).resolve()
                assert dest.exists(),(file,link)
    assert {'素材来源.txt','APEX.html','APEX-4K.html','启动 APEX.cmd','启动 APEX 4K.cmd','上路指南.txt',
            'README.md','QA-V.md','DEVELOPMENT-V.md','source/model/VelaS.blend',
            'source/model/Helms.blend','source/model/Workshop.blend','source/grove/Canopy_HD.blend',
            '验收/V/海岸手记.html','验收/V/record.json','LICENSE','source/three-LICENSE.txt'}<=entries.keys()
    assert (root/'APEX.html').stat().st_size<100*1024**2
    for src in ['assets','source','src','tests','验收/V']:
        for f in (root/src).rglob('*'):
            if f.is_file() and not ('__pycache__' in f.parts or f.suffix in ('.log','.tmp','.blend1','.pyc')):
                assert f.relative_to(root).as_posix() in entries,f
    print(len(entries),'SHA-256 entries and local documentation links OK')
    return entries

def check_materials(entries):
    for group in [load(root/'source/hd/sky.json'),load(root/'source/hd/forest.json'),
                  *load(root/'source/hd/stone.json')]:
        assert group['license'].startswith('CC0')
        for f in group['files']:assert f['sha256']==entries[f['path']],f
    for rec in load(root/'source/grove/manifest.json')['sources']:
        assert rec['sha256']==entries['source/grove/'+rec['file']]
    for glb in (root/'assets').glob('*_ao.glb'):
        with glb.open('rb') as f:magic,v,n=struct.unpack('<4sII',f.read(12))
        assert magic==b'glTF' and v==2 and n==glb.stat().st_size,glb
    for item in ['helm','cockpit_v','touring','neighbours_close','gloves_lod','quayside','headlands']:
        assert f'assets/{item}_ao.glb' in entries,item
    print('High-resolution originals, vegetation and runtime AO geometry OK')

def verify_report(path,hashes):
    registry={}
    for group,scripts in groups.items():
        for item in scripts:
            pair,*flags=item.split()
            source,_,label=pair.partition(':')
            if group=='hd':
                flags.extend(['-q','3','--width','1920','--height','1080'])
            registry[label or source]=(group,source,flags)
    recorded=[]
    for stamp in path.glob('*/run.json'):
        test=stamp.parent.name
        entry=load(stamp)
        assert entry['exit']==0 and entry['sha256']==hashes[entry['file']],test
        recorded.append(test)
        group,src,flags=registry[test]
        assert (entry['group'],entry['test'],entry['args'])==(group,src,flags),test
        a,b=root/'tests'/(src+'.py'),root/'tests/coast_run.py'
        assert hashlib.sha256(a.read_bytes()+b.read_bytes()).hexdigest()==entry['script_sha256'],test
        result=load(stamp.with_name('play.json' if test=='play' else 'result.json'))
        assert not result.get('errors') and not result.get('failure') and result['sha256']==entry['sha256'],test
        if group=='hd':
            assert result['quality']==3 and result['buffer']==[1920,1080]
        for shot in captures.get(test,[]):
            pic=stamp.with_name(shot+'.png')
            assert size(pic)==result['size'] and digest(pic)==result['shots'][shot]['sha256'],pic
        if test in ['shutter','exportHD']:
            assert result['first']['hash']!=result['again']['hash']==result['second']['hash']
        if test=='play':
            assert not result['debug'] and not result['requests'] and len(result['volume_controls'])==7
        if test=='density':
            assert len(result['stops'])==16
            for key,(pre,post) in result['stops'].items():
                assert pre['total']==post['total'] and post['info']['kmh']==0
                data=load(stamp.with_name(key+'.json'))
                assert data['summary']==result['timings'][key]
                dt=[s[0] for s in data['samples']]
                assert abs(1000*len(dt)/sum(dt)-data['summary']['fps'])<.006
        if test=='time_trial':
            saved,lap=result['scores'],result['lap']
            assert saved['best']==saved['after_reload']==lap['simSeconds'] and not saved['second']
            assert len(saved['splits'])==58 and lap['state']=='finish'
            rows=load(stamp.with_name('lap.json'))['frames']
            assert len(rows)==lap['frames'] and abs(sum(row[0] for row in rows)-lap['ms'])<.01
        if test=='player_v':
            assert result['plain'] and result['traffic']==2 and 8 in result['found']
        if test.startswith('q') or test=='hd1080':
            for label in ['coast','forest','port']:
                run=load(stamp.with_name(label+'.json'))
                dt=sorted(s[0] for s in run['samples'])
                stats=result['timings'][label]
                assert stats==run['summary'] and len(dt)==stats['frames']
                assert abs(stats['fps']-1000*len(dt)/sum(dt))<.006
                assert stats['p95']==dt[math.ceil(.95*len(dt))-1]
                assert stats['end']!=stats['start']
    required={k for k,v in registry.items() if v[0]!='drive'}
    assert set(recorded)==required,set(recorded)^required
    moves=load(path/'moving_view/moving.json')
    assert len(moves)==120 and all(r['g']['peak']<=1 and r['clock']['motion']<=.85 for r in moves)
    for name,file in [('portal','visibility'),('field_view','view'),('fieldLow','view')]:
        rows=load(path/name/(file+'.json'))
        assert len(rows)>=50 and all(r['peak']<=1 for r in rows)
        assert sum(r['gross'][1]-r['net'][1] for r in rows)>0
    shots=load(path/'camera_clearance/survey.json')
    assert len(shots)>=180 and all(row.get('hit',0)<=.001 for row in shots)
    print(len(recorded),'player, rendering and feature checks OK')

def verify_routes():
    total=0
    for name in ['day','storm']:
        legs=load(qa/'routes'/(name+'.json'))
        expected={(x,y) for x in range(17) for y in range(17) if x!=y}
        for row in legs:
            expected.remove((row['from'],row['to']))
            assert row['status']=='OK'
            line=row['line']
            assert 'hits 0 ' in line and ' tr 0 ' in line and ' red 0 ' in line and line.endswith(' true')
            total+=int(re.search(r'travel (\d+)',line).group(1))
        assert not expected
    for direction in ['right','left']:
        hold=[r for r in load(qa/'drift/controls.json') if r['side']==direction]
        assert len(hold)==4 and not any(r['wall'] for r in hold)
        assert abs(hold[1]['angle'])>12 and abs(hold[-1]['angle'])<5
        assert hold[1]['head']==round(hold[1]['angle'])
    print('544 routes,',total,'rounded metres and both handbrake recoveries OK')

def verify_drives(data,expected):
    def stats(rows,report):
        times=sorted(v[0] for v in rows)
        assert times[0]>0 and len(times)==report['n']
        assert abs(1000*len(rows)/sum(times)-report['fps'])<.006
        assert times[int(.95*len(times))]==report['p95'] and times[int(.99*len(times))]==report['p99']
        assert statistics.median(times)==report['p50']
        assert report['slower50ms']==sum(x>50.1 for x in times)
    for label in ['day','wet']:
        p=qa/label
        stamp=load(p/'run.json')
        assert stamp['exit']==0 and stamp['sha256']==expected and stamp['group']=='drive'
        assert hashlib.sha256(b''.join((root/'tests'/fn).read_bytes() for fn in ('travel.py','coast_run.py'))).hexdigest()==stamp['script_sha256']
        assert drive_report(p)==load(qa/'routes'/'performance.json')[label]
        scenes=load(p/'result.json')
        route=load(p/'arrival.json')
        trip=load(p/'trip.json')
        frames=load(p/'frames.json')
        assert scenes['sha256']==expected and not scenes['errors'] and 'failure' not in scenes
        assert scenes['buffer']==scenes['size']==[1280,720] and scenes['quality']==1
        assert route==scenes['journey'] and trip==scenes['coverage']
        assert route['arrived']==14 and not route['assisted'] and route['trip']>8060
        assert route['stage']==3 and route['hits']==trip['maxHit']==0 and trip['stopped']>1
        assert trip['roads']==[4,1,0,3,0,2]
        assert abs(sum(f[0] for f in frames)/1000-trip['elapsed'])<.01
        stats(frames,trip['all'])
        for idx,v in trip['roadsData'].items():
            stats([f for f in frames if f[1]==int(idx)],v)
        assert data[label]['fps']==seconds(frames)[1]
        assert data[label]['mean']==trip['all']['fps']
        assert len(data[label]['shots'])==len(scenes['shots'])
        assert len(scenes['shots'])==23
        for a in data[label]['shots']:
            file=qa/a['path']
            assert a['build']==expected and size(file)==scenes['size']
            assert digest(file)==a['sha256']==scenes['shots'][file.stem]['sha256']
        print(label,trip['all']['n'],'frames,',trip['all']['fps'],'fps, p95',trip['all']['p95'],'ms')

def verify_gallery(hashes):
    data=load(qa/'record.json')
    assert html(data)==(qa/'海岸手记.html').read_text(encoding='utf8')
    assert len(data['compare'])>=15
    for pair in data['compare']:
        a,b=pair['a'],pair['b']
        for field in fields:assert a['state'].get(field)==b['state'].get(field),pair['pose']
        for asset in [a,b]:
            path=qa/asset['path']
            assert size(path)==[1280,720] and digest(path)==asset['sha256'],path
        assert a['build']!=b['build']==hashes['APEX.html']
    assert len(data['versions'])>=6
    iv,v=load(qa/'IV/result.json'),load(qa/'V/result.json')
    assert iv['sha256']==original and v['sha256']==hashes['APEX.html']
    for field in ['gpu','browser','size','quality','buffer']:assert iv[field]==v[field]
    for pair in data['versions']:
        tag=pair['pose']
        i,j=iv['shots'][tag],v['shots'][tag]
        assert i['command']==j['command']==pair['command'] and same_lens(i['camera'],j['camera']),tag
        for field in version_fields:assert i['state'][field]==j['state'][field],tag
        for asset,shot,run in [(pair['a'],i,iv),(pair['b'],j,v)]:
            path=qa/asset['path']
            assert asset['state']==shot['state'] and asset['build']==run['sha256']
            assert size(path)==[1280,720] and digest(path)==asset['sha256']==shot['sha256']
    verify_drives(data,hashes['APEX.html'])
    print('Comparison originals and viewer OK')

def verify_extra(hashes):
    console=load(qa/'checks/logic.json')
    assert all(digest(root/name)==v for name,v in console['sources'].items())
    commands=console['commands']
    for fn in load(root/'package.json')['scripts']['test'].split(' && '):
        call=fn.split()
        assert commands[Path(call[1]).stem]['argv']==call
    assert all(c['exit']==0 for c in commands.values())
    for tier in range(4):
        assert commands['quarter'+str(tier)]['argv']==['node','source/model/quarter.mjs','--verify',str(tier)]
        assert commands['clearance'+str(tier)]['argv']==['node','tests/clearance.mjs',str(tier)]
    assert commands['traffic']['argv'][-1]=='500' and commands['traffic_clearance']['argv'][-1]=='2100'
    assert hashes['tests/fixtures/v8_iv.js']=='45d933f251b2ecf096ce32467ab229cb8a4785cd2b9fd02e7fb58a2f0b26e03f'
    a,b=load(qa/'sound/parity.json')
    assert {row['sr'] for row in a}=={44100,48000}
    for x,y in zip(a,b,strict=True):
        assert len(x['sig'])==10 and x['sig']==y['sig'] and x['sr']==y['sr']
    mix=load(qa/'sound/mix.json')
    assert mix['delta']<.00002 and min(mix['deltaV8'])>.001 and mix['mute']==mix['rainDry']==0
    for key in ['APEX','APEX-4K']:
        assert digest(qa/'launch'/(key+'.png'))==load(qa/'launch'/(key+'.json'))['png']
    print(len(commands),'Node checks, audio parity and both launch images OK')

def verify_repeats(hashes):
    perf=qa/'performance'
    expected=hashes['APEX.html']
    for label in ['earlier','observed']:
        runs=perf/label
        summary=load(runs/'performance.json')
        for k in ['day','wet']:
            report=drive_report(runs/k)
            assert report==summary[k]
            assert (report['sha256']==expected)==(label=='observed')
    for label in ['replica','observed']:
        for parent in (perf/label).iterdir():
            if not parent.is_dir():continue
            stamp=load(parent/'run.json')
            result=load(parent/'result.json')
            assert stamp['exit']==0 and stamp['sha256']==result['sha256']==expected
            assert not result.get('errors') and not result.get('failure')
            if label=='observed':
                host=load(parent/'device.json')
                assert not host['error'] and len(host['samples'])>2
                assert all(0<=r[1]<=100 and r[2]>0 for r in host['samples'])
            if parent.name.startswith('q'):
                assert result['quality']==int(parent.name[1:])
                for scene in ['coast','forest','port']:
                    bench=load(parent/(scene+'.json'))
                    dt=[s[0] for s in bench['samples']]
                    assert bench['summary']==result['timings'][scene]
                    assert abs(1000*len(dt)/sum(dt)-bench['summary']['fps'])<.006
    for experiment in ('duoCells','duoSun'):
        parent=perf/experiment
        meta=load(parent/'result.json')
        for scene,report in meta['paired'].items():
            rows=load(parent/(scene+'.json'))['rows']
            assert len(rows)%16==0 and len(rows)>=224
            blocks=[rows[i:i+16] for i in range(0,len(rows),16)]
            def cost(b,state):return sum(row[1] for row in b if row[0]==state)
            diff=[100*(cost(b,1)/cost(b,0)-1) for b in blocks]
            assert round(statistics.median(diff),2)==report['gpu'][2]
    print('Repeated runs, earlier builds and paired GPU timings OK')

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Run without -O')
    hashes=check_files()
    check_bakes()
    check_materials(hashes)
    verify_gallery(hashes)
    verify_routes()
    verify_report(qa/'checks',hashes)
    for name in ['APEX','APEX-4K']:
        item=load(qa/'launch'/(name+'.json'))
        assert item['sha256']==hashes[name+'.html'] and not item['issues'] and item['digits'][0]!=item['digits'][1]
    verify_extra(hashes)
    verify_repeats(hashes)
    print('APEX V release verified')

"""Generate the self-contained trace data for the first turn preview from the browser logs."""
from pathlib import Path
import hashlib,json
from turn_compare import stats
tests=Path(__file__).resolve().parent
root=tests.parent
qa=root/'验收'
turn=qa/'首弯'
def read(file):
    return json.loads((turn/file).read_text(encoding='utf8'))
def digest(file):
    h=hashlib.sha256()
    with file.open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''):h.update(chunk)
    return h.hexdigest()
def records():
    report=read('summary.json')
    assert report['sequence']=='ABCCBA'
    assert [x['id'] for x in report['runs']]==list(report['sequence'])
    preload=json.loads((qa/'预热/changes.json').read_text(encoding='utf8'))['APEX.html']
    assert report['hashes']['C']==preload['original']
    assert digest(root/'APEX.html')==preload['release']
    data={}
    for k,name in zip('ABC',['original','bendtext','bendcanvas']):
        image=read(name+'.json')
        assert image['build']==report['hashes'][k] and image['visible'] and not image['errors']
        assert image['image']==digest(turn/(name+'.png'))
        assert image['s']==224.2 and image['kmh']==183 and image['view']==0 and image['mode']=='race'
        assert '155' in image['text'] and '70' in image['text'] and ('左弯' in image['text'] or '↰' in image['text'])
        data[k]=dict(file=name+'.png',s=image['s'],kmh=image['kmh'],browser=image['browser'],runs=[])
        for record in report['runs']:
            if record['id']!=k:continue
            r=read(record['file'])
            assert r['sha256']==image['build'] and r['browser']==image['browser'] and r['audio']=='running'
            assert r['quality']==1 and r['resolution']==[1280,720] and not r['errors'] and not r['hits']
            assert r['hour']==18 and r['wet']==0 and r['mode']=='race'
            frames=[v for v in r['samples'] if 180<=v[1]<=265]
            assert stats(frames)==record['turn'] and stats(r['samples'])==record['full']
            data[k]['gpu']=r['gpu']
            data[k]['runs'].append(dict(file=record['file'],stats=record['turn'],frames=[[round(v[1],4),round(v[0],3)] for v in frames]))
    assert len({d['gpu'] for d in data.values()})==1
    return data
def render():
    s=(tests/'turn.html.in').read_text(encoding='utf8')
    return s.replace('/*MEASUREMENTS*/',json.dumps(records(),ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
if __name__=='__main__':
    (qa/'首弯.html').write_text(render(),encoding='utf8')

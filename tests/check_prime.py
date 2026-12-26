"""Reconstruct the pre-warmup digests in memory and verify the gallery diagnostic samples."""
from pathlib import Path
import hashlib,json,mmap
def preload_check(root):
    folder=root/'验收/预热'
    def read(name):return json.loads((folder/name).read_text(encoding='utf8'))
    change=read('changes.json')
    assert set(change)=={'APEX.html','APEX-4K.html'}
    for filename,rec in change.items():
        fragment=rec['insert'].encode('ascii')
        assert len(fragment)==116 and b'.frustumCulled=!1' in fragment and b'.frustumCulled=!0' in fragment
        assert b'delete this.onAfterRender' in fragment
        p=rec['offset']
        with (root/filename).open('rb') as f,mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as data:
            assert data[p:p+len(fragment)]==fragment and p>0
            assert b'Cape tunnel | bay RGB irradiance' in data[p-50:p]
            assert hashlib.sha256(data).hexdigest()==rec['release']
            h=hashlib.sha256()
            h.update(memoryview(data)[:p])
            h.update(memoryview(data)[p+len(fragment):])
            assert h.hexdigest()==rec['original']
    a,b=[read(k+'.json') for k in ('before','after')]
    for r in [a,b]:
        assert not r['errors'] and r['run']['s']>2380 and not r['run']['hits']
        assert r['run']['resolution']==[1280,720] and r['run']['quality']==1
    def gallery(r,kind):return [e for e in r['events'] if e[1]==kind and 'Cycles gallery' in e[3]]
    assert len(gallery(a,'FIRST')) and gallery(a,'linkProgram') and gallery(a,'compileShader')
    assert not any(gallery(b,k) for k in ('FIRST','linkProgram','compileShader'))
    calls=b['warm']
    assert any(s['boot'] and s['camera'] and not s['visible'] for s in calls)
    assert all(s['visible'] for s in calls if not s['boot'])
    assert all(s['visible'] for s in calls[2:])
    def worst(r):return round(max(row[0] for row in r['run']['samples'] if 2290<=row[1]<=2370),2)
    print('Gallery first use, pre/post drawing and digests OK',gallery(a,'FIRST')[0][:3],worst(a),worst(b))
if __name__=='__main__':preload_check(Path(__file__).resolve().parents[1])

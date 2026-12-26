"""Optional reacquisition of the CC0 source. Existing scan files suffice for rebuilding."""
from pathlib import Path
import json,hashlib,requests
base=Path(__file__).resolve().parent
r=requests.get('https://api.polyhaven.com/files/asphalt_02',timeout=40)
r.raise_for_status()
m=r.json()
print(m.keys())
height=m.get('Displacement', m.get('Height',{}))
for tier in ['4k','2k']:
    options=height.get(tier,{})
    print(tier,options.keys())
    for fmt in ['png','jpg']:
        if fmt not in options:continue
        f=options[fmt]
        url=f['url']
        assert url.startswith('https://dl.polyhaven.org/') and f['size']<42000000
        print(url,flush=True)
        t=requests.get(url,timeout=90)
        t.raise_for_status()
        assert len(t.content)==f['size'] and hashlib.md5(t.content).hexdigest()==f['md5']
        name=url.rsplit('/',1)[1]
        dest=(base/name).resolve()
        assert dest.parent==base and name.endswith(('.png','.jpg'))
        dest.write_bytes(t.content)
        meta={'file':name,'bytes':len(t.content),'sha256':hashlib.sha256(t.content).hexdigest(),
              'url':url,'license':'https://polyhaven.com/license','page':'https://polyhaven.com/a/asphalt_02'}
        (base/'asphalt.json').write_text(json.dumps(meta,indent=2),encoding='utf8')
        print(meta)
        raise SystemExit(0)
raise RuntimeError("no displacement source")


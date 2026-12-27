"""Use real photo buttons. Check camera invalidation, export and return to live driving."""
from coast_run import Run
from PIL import Image
from hashlib import sha256
with Run('静态快门') as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.pose(0,394,0,2.21,17.96)
    r.k.press('p')
    def export(name):
        with r.p.expect_download(timeout=19000) as info:
            r.k.press('Enter')
        path=r.out/(name+'.png')
        info.value.save_as(path)
        image=Image.open(path)
        assert image.size==(r.a.width,r.a.height) or r.a.quality<2
        if 'A' in image.mode:assert image.getchannel('A').getextrema()==(255,255)
        level=image.convert('L').getextrema()
        assert level[0]<86 and level[1]>190
        latest=r.js('apex.vehicle().shutter||null')
        if latest:assert latest['samples']==latest['required']
        code=sha256(path.read_bytes()).hexdigest()
        r.results[name]=dict(shutter=latest,size=image.size,range=level,hash=code)
        print(name,r.results[name],flush=True)
        return code
    front=export('first')
    r.p.mouse.move(553,292);r.p.mouse.down();r.p.mouse.move(768,228,steps=7);r.p.mouse.up()
    r.p.mouse.wheel(0,-190)
    r.wait(70)
    reverse=export('second')
    assert front!=reverse
    assert reverse==export('again')
    r.k.press('Escape')
    r.k.down('w')
    r.wait(1730)
    r.k.up('w')
    r.shot('rolling')
    assert r.js('apex.info().kmh')>10
    assert not r.js('apex.vehicle().shutter?.samples')
    assert not r.errors

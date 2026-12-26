"""Open all layer toggles and the original PNGs offline using Chrome."""
from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1]/'验收'
dest=Path(sys.argv[1]);dest.mkdir(exist_ok=True,parents=True)
shots=json.loads((q/'分层/index.json').read_text(encoding='utf8'))['shots']
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    page=b.new_page(viewport={'width':1366,'height':900},offline=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
    page.on('request',lambda r:errors.append(r.url[:100]) if not r.url.startswith(('file:','data:','blob:')) else None)
    page.set_default_timeout(15000)
    url=(q/'烘焙.html').as_uri()
    page.goto(url+'#hardware/normal')
    def ready(key,label):
        page.wait_for_function("arg=>plate.dataset.busy==='no'&&location.hash===arg",arg='#'+key+'/'+label)
        assert page.evaluate("['a','b'].every(k=>document.getElementById(k).naturalWidth===1280)")
        assert page.locator('#rawA').get_attribute('href').endswith(shots[key]['options'][label]['file'])
        assert page.locator('#rawB').get_attribute('href').endswith(shots[key]['original']['file'])
    ready('hardware','normal')
    count=0
    for key,r in shots.items():
        page.locator('[data-key='+key+']').click()
        for label in r['options']:
            page.select_option('#mode',label)
            ready(key,label)
            count+=1
            if (key,label) in [('hardware','neutral'),('brake','normal'),('lamp','both'),('rain','roughness')]:
                page.screenshot(path=dest/(key+'-'+label+'.png'))
    print(count,'channel states loaded',flush=True)
    plate=page.locator('#plate')
    plate.press('Home')
    plate.press('ArrowRight')
    assert plate.get_attribute('aria-valuenow')=='2'
    bb=plate.bounding_box()
    page.mouse.click(bb['x']+.6*bb['width'],bb['y']+.5*bb['height'])
    assert plate.get_attribute('aria-valuenow')=='60'
    for key in ['full','off','split','diff']:
        page.locator('[data-show='+key+']').click()
        assert plate.get_attribute('data-view')==key
    plate.focus()
    page.keyboard.down('Space')
    assert plate.get_attribute('data-view')=='off'
    page.keyboard.up('Space')
    assert plate.get_attribute('data-view')=='diff'
    page.click('#zoom')
    plate.hover()
    page.screenshot(path=dest/'diff.png')
    page.set_viewport_size({'width':390,'height':844})
    page.goto(url+'#lamp/both')
    ready('lamp','both')
    page.locator('[data-show=split]').click()
    page.screenshot(path=dest/'mobile.png')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    for width in (320,360,390,430,600,820):
        page.set_viewport_size({'width':width,'height':800})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.evaluate("new Set([...document.querySelectorAll('.bar button')].map(b=>b.offsetTop)).size===1")
    assert not errors,errors
    print('Layers, magnification, raw images, phone layout and keyboard OK')
    b.close()

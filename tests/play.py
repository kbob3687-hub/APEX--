"""Use the normal file URL with no query flags, no game hooks and a temporary Chrome profile."""
from pathlib import Path
import argparse,hashlib,json,time
from PIL import Image
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('out',type=Path)
parser.add_argument('--browser',default='chrome')
parser.add_argument('--build',type=Path,default=Path(__file__).resolve().parents[1]/'APEX.html')
args=parser.parse_args()
out=args.out
out.mkdir(parents=True,exist_ok=True)
errors=[]
web=[]
def measure(path):
    with Image.open(path) as img:
        assert img.size==(1280,720)
        alpha=img.convert('RGBA').getextrema()[-1]
        assert alpha==(255,255),alpha
        assert all(hi-lo>90 for lo,hi in img.convert('RGB').getextrema())
    return hashlib.sha256(path.read_bytes()).hexdigest()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding'])
    ctx=browser.new_context(viewport=dict(width=1280,height=720),device_scale_factor=1,accept_downloads=True,offline=True)
    page=ctx.new_page()
    page.on('request',lambda r:web.append(r.url[:150]) if r.url.startswith(('https:','http:')) else None)
    page.on('pageerror',lambda e:errors.append(str(e)[:300]))
    page.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
    page.set_default_timeout(30000)
    start=time.perf_counter()
    page.goto(args.build.resolve().as_uri(),wait_until='domcontentloaded',timeout=100000)
    page.wait_for_selector('#load',state='hidden',timeout=135000)
    page.wait_for_selector('#free',state='visible',timeout=100000)
    stats=dict(browser=browser.version,ready_seconds=round(time.perf_counter()-start,3),sha256=hashlib.sha256(args.build.read_bytes()).hexdigest())
    stats['debug']=page.evaluate("Boolean(window.apex?.benchmark)")
    assert not stats['debug']
    def shot(name):
        page.screenshot(path=out/(name+'.png'))
        stats[name]=measure(out/(name+'.png'))
        print(name,stats[name][:10],flush=True)
    page.wait_for_timeout(1600)
    shot('menu')
    page.locator('#settings').click()
    page.wait_for_timeout(350)
    slider=page.locator('input[type=range]')
    ids=slider.evaluate_all('a=>a.map(el=>el.id)')
    assert ids==['volume','engine','tyres','fx','ambient','rain','roadside']
    stats['volume_controls']=ids
    initial=slider.evaluate_all('a=>a.map(el=>el.value)')
    for index in range(len(ids)):
        slider.nth(index).focus()
        page.keyboard.press('End' if initial[index]!='100' else 'Home')
        updated=slider.evaluate_all('a=>a.map(el=>el.value)')
        assert updated[index]!=initial[index]
        assert all(updated[j]==initial[j] for j in range(len(ids)) if j!=index)
        slider.nth(index).evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",initial[index])
    shot('settings')
    page.click('#apply')
    page.click('#free')
    page.wait_for_timeout(700)
    page.keyboard.down('w')
    page.wait_for_timeout(2250)
    shot('coast')
    page.keyboard.up('w')
    page.keyboard.press('p')
    page.wait_for_selector('#save')
    page.wait_for_timeout(1200)
    with page.expect_download(timeout=30000) as item:
        page.click('#save')
    item.value.save_as(out/'photo.png')
    stats['photo']=measure(out/'photo.png')
    page.keyboard.press('Escape')
    page.keyboard.press('m')
    page.wait_for_timeout(400)
    page.keyboard.press('3')
    page.wait_for_timeout(1500)
    shot('forest')
    page.keyboard.press('t')
    page.keyboard.press('v')
    page.keyboard.press('v')
    page.wait_for_timeout(2700)
    shot('night')
    stats.update(errors=errors,requests=web)
    assert not web and not errors,(web,errors)
    assert len({stats[name] for name in ('menu','settings','coast','photo','forest','night')})==6
    (out/'play.json').write_text(json.dumps(stats,indent=2,ensure_ascii=False),encoding='utf8')
    browser.close()
    print('Offline player path OK',flush=True)

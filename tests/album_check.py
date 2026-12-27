"""Check every original on the static comparison viewer in an offline browser."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('out',type=Path)
parser.add_argument('--album',type=Path,default=Path(__file__).resolve().parents[1]/'验收/V/海岸手记.html')
parser.add_argument('--browser',default='chrome')
a=parser.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=a.browser,headless=True)
    p=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1,offline=True)
    issues=[]
    p.on('pageerror',lambda e:issues.append(str(e)))
    p.on('response',lambda r:issues.append(r.url) if r.status>=400 else None)
    p.on('request',lambda r:issues.append(r.url) if r.url.startswith('http') else None)
    p.goto(a.album.resolve().as_uri())
    def ready():
        p.wait_for_selector('#picture[aria-busy=false]',timeout=12000)
        assert p.evaluate("document.getElementById('after').naturalWidth===1280")
        assert p.evaluate("document.body.scrollWidth<=innerWidth")
    for j in range(4):
        p.locator('nav button').nth(j).click()
        ready()
        items=p.locator('#list button')
        print('Page',j,items.count(),flush=True)
        assert items.count()>=(6 if j==0 else 15)
        for i in range(items.count()):
            if i:p.keyboard.press('ArrowRight')
            ready()
            assert items.nth(i).get_attribute('aria-current')=='true'
            if j<2:assert p.evaluate("document.getElementById('before').naturalWidth===1280")
            if i==2:p.screenshot(path=a.out/f'view-{j}.png')
        if j>=2:
            curve=p.locator('#curve')
            curve.click(position={'x':curve.bounding_box()['width']*.55,'y':25})
            ready()
            assert p.evaluate('index>4&&index<images.length-1')
            assert 'FPS' in p.locator('#rate').text_content()
        else:
            box=p.locator('#drag').bounding_box()
            p.mouse.click(box['x']+box['width']*.75,box['y']+24)
            assert abs(int(p.locator('#drag').input_value())-75)<=1
            p.locator('#drag').dblclick()
            assert p.locator('#drag').input_value()=='50'
            p.locator('#zoom').click()
            p.wait_for_function('!!document.fullscreenElement')
            p.evaluate('document.exitFullscreen()')
    for j in range(4):
        p.set_viewport_size({'width':390,'height':844})
        p.locator('nav button').nth(j).click()
        p.locator('#list button').last.click()
        ready()
        p.screenshot(path=a.out/f'phone-{j}.png',full_page=True)
    browser.close()
    assert not issues,issues

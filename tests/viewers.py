"""Open both offline viewers including the local file URL hash and CSV links."""
import argparse,json
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('folder',type=Path)
opt=p.parse_args()
opt.folder.mkdir(exist_ok=True,parents=True)
qa=Path(__file__).resolve().parents[1]/'验收'
def wait(page):
    page.wait_for_function("document.querySelector('#stage').style.visibility==='visible' && document.querySelector('#status').innerText===''")
    w=page.evaluate("['a','b'].map(k=>[document.getElementById(k).naturalWidth,document.getElementById(k).naturalHeight])")
    assert w[0]==w[1] and w[0][0]>0
    return w[0]
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1366,'height':815})
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:errors.append(e.text[:240]) if e.type=='error' else None)
    page.on('request',lambda r:errors.append(r.url[:88]) if not r.url.startswith(('file:','data:','blob:')) else None)
    page.set_default_timeout(18000)
    dest=(qa/'对比.html').as_uri()
    page.goto(dest)
    assert wait(page)==[1280,720]
    page.screenshot(path=opt.folder/'viewer.png')
    page.locator('#newer').click()
    assert page.locator('#left').is_hidden()
    page.keyboard.down('Space')
    assert page.locator('#right').is_hidden()
    page.keyboard.up('Space')
    assert page.locator('#left').is_hidden()
    page.locator('#split').click()
    r=page.locator('#stage').bounding_box()
    page.mouse.move(r['x']+r['width']*.5,r['y']+100)
    page.mouse.down()
    page.mouse.move(r['x']+r['width']*.333,r['y']+100)
    page.mouse.up()
    assert 32<=int(page.locator('#stage').get_attribute('aria-valuenow'))<=34
    for group,num,width in [('720',18,1280),('1080',8,1920),('lab',2,1120)]:
        page.select_option('#set',group)
        assert page.locator('#tray button').count()==num
        for i in range(num):
            page.locator('#tray button').nth(i).click()
            assert wait(page)[0]==width
            assert page.evaluate("['rawA','rawB'].every(id=>document.getElementById(id).href.endsWith('.png'))")
        print(group,num,'pairs decoded',flush=True)
    page.goto(dest+'#720/woods')
    page.reload()
    assert wait(page)==[1280,720] and page.locator('#name').inner_text()=='松涛林道'
    page.get_by_text('帧时间曲线',exact=False).click()
    page.wait_for_selector('#graph')
    for group in ['720','1080','lap','lapRelease','lapPatched','lapFlow','lapPrime','lapEconomy','lapQuiet']:
        page.select_option('#tier',group)
        assert page.locator('tbody tr').count()==(1 if group.startswith('lap') else 6)
        if group.startswith('lap'):
            assert page.locator('#ticks i').count()>=135
            page.locator('#ticks').press('Home')
            assert page.locator('#ticks').get_attribute('aria-valuenow')=='0'
            page.locator('#ticks').press('ArrowRight')
            assert page.locator('#ticks').get_attribute('aria-valuenow')=='1'
            page.locator('#focusMin').click()
            assert page.locator('#ticks').get_attribute('aria-valuenow')==page.evaluate("String(records[group].window.start_second)")
            assert page.locator('#source a').first.get_attribute('href').endswith(group+'/frames.csv')
        else:
            for key in ['forest','tunnel','coast']:
                page.click('[data-id='+key+']')
                assert key in page.locator('#source a').first.get_attribute('href')
        if group=='720':
            page.select_option('#rounds','1')
            assert '4_A_coast' in page.locator('#source a').first.get_attribute('href')
            page.click('[data-id=forest]')
        page.locator('#zoom').click()
        page.locator('#graph').hover()
        page.wait_for_function("document.querySelector('#hover').innerText.includes('km/h')")
        page.screenshot(path=opt.folder/(group+'.png'))
    page.get_by_text('首弯提示实测',exact=False).click()
    page.wait_for_selector('#trace')
    for num in ('0','1'):
        page.select_option('#round',num)
        assert page.locator('#rows tr').count()==3
        for variant in 'ABC':
            page.locator('[data-build='+variant+']').click()
            page.wait_for_function("document.querySelector('#shot').naturalWidth===1280")
            assert page.locator('[aria-pressed=true]').get_attribute('data-build')==variant
            assert page.locator('#raw').get_attribute('href').endswith('.png')
            assert page.locator('#rows tr.live a').get_attribute('href').endswith('_'+variant+'.json')
        page.locator('#trace').hover()
        page.locator('#trace').focus()
        page.keyboard.press('ArrowRight')
        assert 'ms' in page.locator('#hover').inner_text()
        page.screenshot(path=opt.folder/('turn'+num+'.png'))
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.screenshot(path=opt.folder/'turn-mobile.png')
    page.goto(dest+'#1080/brake')
    assert wait(page)==[1920,1080]
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('Offline viewers OK',browser.version)
    browser.close()

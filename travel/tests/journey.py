"""Black-box player inputs. Query game state for assertions, never move the car via JS."""
from pathlib import Path
from views import browser,save
import argparse,math,time,datetime,json,zipfile,hashlib
import sys

def run(page,report,out,actual):
    p=page
    E=p.evaluate
    wait=p.wait_for_timeout
    key=p.keyboard.press
    click=lambda id:p.click('#'+id,timeout=13500)
    state='fuji.status()'
    root='fuji.app'
    def check(label,js,timeout=22000):
        try:p.wait_for_function('()=>!!('+js+')',timeout=timeout)
        except Exception as ex:
            print('Failed',label,js,E('()=>[fuji.status(),fuji.app.screen,document.getElementById("notice").textContent]'),flush=True)
            raise AssertionError(label) from ex
        report['checks'].append(label)
        print('OK',label,flush=True)
        save(out/'results.json',report)
    def snap(tag):
        wait(340)
        p.screenshot(path=str(out/(tag+'.png')))
        report['views'][tag]=E('()=>fuji.status()')
    def screen(which):
        check(which,'fuji.app.screen==="'+which+'"')
    screen('home')
    snap('home')
    click('start')
    screen('drive')
    check('Left-side spawn','fuji.app.site().id==="panorama"&&fuji.status().side>0')
    check('Audio unlocked','fuji.app.audio.m.ctx.state==="running"&&fuji.app.audio.m._source')
    key('Enter')
    check('Stamp','fuji.app.journal.trip.marks.panorama&&!document.querySelector("#stampPopup").hidden&&document.querySelector("#notice").hidden')
    snap('stamp')
    key('p')
    screen('photo')
    snap('orbit')
    click('landShot')
    check('Scenic camera','fuji.ctx.state.orbit.scenic&&!fuji.ctx.car.root.visible')
    key('g');key('t')
    check('Weather temporarily changed','fuji.ctx.state.weather===1')
    p.mouse.move(710,367);p.mouse.down();p.mouse.move(747,372,steps=5);p.mouse.up()
    p.mouse.wheel(0,-119)
    check('Lens responds to mouse','fuji.ctx.state.orbit.fov<29&&fuji.ctx.state.orbit.yaw<266*Math.PI/180')
    key('r')
    snap('camera')
    key('Enter')
    check('Original indexed','fuji.app.journal.photos.length===1&&fuji.app.journal.db&&!fuji.app.journal.ram.size')
    key('l')
    screen('album')
    snap('album')
    click('passport')
    check('Passport','document.querySelectorAll(".seals .seal").length===15&&document.querySelectorAll(".seal:not(.blank)").length>=1')
    snap('passport')
    click('photos')
    p.locator('#collection .prints button').first.click()
    check('Full photo','fuji.app.albums.viewing&&document.querySelector("#original").naturalWidth>=1280')
    with p.expect_download() as shot:click('download')
    pic=out/'original.jpg'
    shot.value.save_as(pic)
    assert pic.read_bytes()[:2]==b'\xff\xd8' and pic.stat().st_size>28000
    snap('viewer')
    key('Escape')
    with p.expect_download() as photos:click('export')
    photos.value.save_as(out/'album.zip')
    with zipfile.ZipFile(out/'album.zip') as z:
        assert z.testzip()==None
        meta=json.loads(z.read('旅程.json'))
        assert len(meta['photos'])==1 and list(meta['stamps'])==['panorama']
        src=meta['photos'][0]['src']
        assert z.read(src)==pic.read_bytes()
        assert src in z.read('相册.html').decode()
        report['photo']={**meta['photos'][0],'sha256':hashlib.sha256(pic.read_bytes()).hexdigest()}
        report['checks'].append('Album ZIP includes byte-identical original, metadata and offline gallery')
    key('Escape');screen('photo');key('Escape');screen('drive')
    check('Restore after capture','fuji.ctx.state.weather===0&&fuji.status().mode===0&&fuji.status().hold')
    key('i');check('Ignition off','!fuji.status().engine')
    key('i');check('Ignition on','fuji.status().engine')
    key('1');check('Cabin mirror','fuji.status().inside&&fuji.status().mirrors>=2')
    key('y');key('o');key(',')
    check('Wipers, lamps, indicators','fuji.ctx.car.sys.wiper===1&&fuji.ctx.car.sys.high&&fuji.ctx.car.sys.indicator===-1')
    snap('cockpit')
    key(',');key('2')
    key('m');screen('map');snap('atlas')
    before=E('fuji.status().time')
    click('to-mikuni');click('fast')
    check('Two modes','fuji.app.desk.route.byTime&&fuji.app.desk.selected.id==="mikuni"')
    snap('route')
    x,y=E('''()=>{const c=fuji.app.desk.chart,b=c.cv.getBoundingClientRect(),v=fuji.ctx.map.edges[35].sample(3929),[x,y]=c.toScreen(v.x,v.z);return [x+b.x,y+b.y]}''')
    p.mouse.move(x,y)
    p.mouse.wheel(0,-138);wait(120)
    p.mouse.click(x,y)
    check('Map pick on roadway','fuji.app.desk.selected.id==="pin"&&Math.abs(fuji.app.desk.selected.s-3929)<8')
    snap('point')
    assert before==E('fuji.status().time')
    click('navigate')
    screen('drive')
    key('u');key('j')
    check('Auto tour','fuji.status().guide&&fuji.status().spd>8')
    snap('guide')
    p.keyboard.down('w')
    check('Manual takeover','!fuji.status().guide&&fuji.status().spd>17')
    key('p');check('Reject shooting at speed','fuji.app.screen==="drive"&&document.querySelector("#notice").textContent.includes("刹车")')
    p.keyboard.up('w')
    p.keyboard.down('s')
    check('Brake to stop','Math.abs(fuji.status().spd)<.56')
    p.keyboard.up('s');key('Escape')
    screen('pause')
    snap('pause')
    p.click('#content [data-go=settings]')
    screen('settings');snap('settings')
    p.select_option('#set-car','1')
    click('paint-2')
    p.select_option('#set-traffic','0')
    p.select_option('#set-weather','2')
    check('Swap parked car & change settings','fuji.status().traffic.active===0&&fuji.ctx.trav.drive.model===1&&fuji.app.audio.m.model===1&&fuji.app.p.paint===2&&fuji.ctx.state.weather===2')
    key('Escape');key('Escape')
    screen('drive')
    wait(370)
    key('Escape')
    saved=E('fuji.app.journal.trip.save')
    p.reload(timeout=150000)
    check('Local photo, stamp, preferences survive reload','window.fuji&&fuji.app?.journal?.photos.length===1&&fuji.app.journal.trip.marks.panorama&&fuji.app.p.car===1&&fuji.app.p.weather===2',150000)
    click('continue')
    check('Custom waypoint persists','fuji.status().goal==="pin"&&Math.abs(fuji.ctx.trav.nav.goal.s-3929)<8')
    check('Restored position','Math.abs(fuji.ctx.trav.drive.x-('+str(saved['x'])+'))<.3')
    key('m');click('stopNav')
    check('Cancel route','!fuji.status().goal')
    click('to-honcho');click('fly')
    check('New departure','fuji.app.site().id==="honcho"&&fuji.status().road===24&&fuji.status().side<0')
    key('Enter')
    check('Independent stamps','Object.keys(fuji.app.journal.trip.marks).length===2')
    snap('town')
    if actual:
        key('Escape');p.click('#content [data-go=settings]')
        p.select_option('#set-car','0');p.select_option('#set-traffic','2');p.select_option('#set-weather','0')
        key('Escape');key('Escape')
        key('m');click('to-rail');click('navigate')
        if not E('fuji.ctx.trav.headingOK()'):key('u')
        key('j');check('Begin street drive','fuji.status().guide')
        track=[]
        until=time.perf_counter()+145
        while time.perf_counter()<until:
            wait(900)
            row=E('fuji.status()')
            track.append(row)
            if len(track) in [4,22,36]:snap('trip-'+str(len(track)))
            if not row['guide']:break
        report['realTimeDrive']=track
        save(out/'results.json',report)
        check('Realtime arrival','fuji.status().arrived&&fuji.status().hold&&fuji.status().hits===0&&fuji.app.site()?.id==="rail"')
        snap('arrival')
    key('l')
    p.locator('#collection .prints button').first.click()
    click('remove');click('remove')
    check('Delete after second click','!fuji.app.albums.viewing&&!fuji.app.journal.photos.length')
    if report['errors']:raise RuntimeError(report['errors'])
    report['passed']=True
    save(out/'results.json',report)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--build',type=Path)
    parser.add_argument('--q',type=int,default=1)
    parser.add_argument('--drive',action='store_true')
    parser.add_argument('--browser',default='chrome')
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    with browser(args.build,args.q,query='&ui=1',channel=args.browser) as (p,report):
        report.update(checks=[],views={},passed=False)
        try:run(p,report,args.output,args.drive)
        except Exception:
            save(args.output/'results.json',report)
            p.screenshot(path=str(args.output/'failure.png'))
            raise
if __name__=='__main__':main()

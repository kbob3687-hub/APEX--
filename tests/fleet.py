"""Exercise all four player models through the garage, cabin and road."""
from coast_run import Run
import time
with Run() as r:
    key=r.k.press
    click=r.p.click
    key('g')
    r.shot('garage',1400)
    for i in [1,2,3,0]:
        click('#bay'+str(i))
        r.shot('bay'+str(i),700)
        assert r.js('apex.info().model')==i
    key('2')
    key('ArrowUp')
    assert r.js('apex.info().paint')==3
    r.p.mouse.move(855,345)
    r.p.mouse.down();r.p.mouse.move(1230,331,steps=16);r.p.mouse.up()
    r.shot('rear',770)
    key('ArrowDown')
    key('ArrowRight')
    key('ArrowRight')
    assert r.js('apex.info().model')==3
    key('Enter')
    r.shot('cold',620)
    key('i')
    r.wait(1100)
    r.k.down('w')
    r.wait(1450)
    r.k.up('w')
    r.shot('road',210)
    assert r.js('apex.info().kmh')>8
    r.k.down('s');r.wait(1600);r.k.up('s')
    key('Escape')
    click('#home')
    key('g')
    key('2')
    assert r.js('apex.info().paint')==4
    click('#localDrive')
    assert r.js('apex.vehicle().running')
    for i in [1,2,3,0]:
        r.js("i=>{apex.model(i);apex.climate(16.8,0);apex.pose(15,4,2.3,2.35,1.29,6.84,36)}",i)
        r.shot('front'+str(i),920)
        r.js("apex.pose(140,4,2.36,-.88,1.17,6.85,34)")
        r.shot('back'+str(i),790)
        r.js("apex.nav(0,98,0,2.7)")
        r.k.press('.')
        r.k.down('w')
        r.time('drive'+str(i),2570)
        r.k.up('w')
        r.shot('chase'+str(i))
        assert r.js('apex.vehicle().engine')==i
        r.k.press('1')
        r.shot('cab'+str(i),540)

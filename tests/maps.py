"""Real input, maps, discoveries, wayfinding and manual take-over on a live road."""
from coast_run import Run
with Run() as r:
    key=r.k.press
    click=r.p.click
    def read():return r.js("apex.journey()")
    r.shot('menu',640)
    key('m')
    r.shot('coast',540)
    click('#streets')
    click('#jump10')
    r.shot('streets',320)
    r.p.mouse.move(320,332)
    r.p.mouse.wheel(0,-210)
    r.p.mouse.down()
    r.p.mouse.move(417,357,steps=5)
    r.p.mouse.up()
    r.shot('pan',220)
    click('#jumpNow')
    r.shot('carpark',700)
    assert 10 in read()['found']
    key('m')
    click('#jump8')
    r.shot('home',150)
    click('#navigate')
    assert read()['destination']==8
    key('j')
    r.time('parking',4300)
    r.shot('ramp')
    assert read()['assisted']
    r.k.down('s')
    r.wait(750)
    r.k.up('s')
    assert not read()['assisted'] and read()['active']
    key('m')
    click('#cancelRoute')
    assert not read()['active']
    key('m')
    key('g')
    if r.p.locator('#depart').is_visible():click('#depart')
    assert r.js("apex.info().state==='drive'&&apex.info().view===5")
    r.shot('cabin',450)
    key('j')
    r.time('departure',5700)
    r.shot('lights')
    key('m')
    r.shot('nav',445)
    click('#all')
    r.shot('scenic',270)
    key('m')
    assert read()['assisted']
    key('1')
    r.shot('rear',430)
    r.time('approach',4000)
    print(read())
    r.results['route']=read()
    assert read()['hits']==0 and read()['distance']>32 and read()['destination']==14
    key('Escape')
    r.wait(480)
    r.shot('paused')
    key('m');key('3')
    r.shot('school',620)
    assert not read()['active'] and r.js('apex.traffic().total')==0
    key('m')
    key('6')
    assert r.js("apex.info().road")==2 and r.js("apex.traffic().total")>0
    assert 8 in r.js("JSON.parse(localStorage.getItem('apex.vela.5')).found")

"""Exercise actual input and Web Audio routing on the WebGL game, offline."""
from coast_run import Run
with Run() as r:
    def state():
        return r.js('apex.vehicle()')
    def drive():
        return r.js('apex.inspect().drive')
    def check(name):
        v=state()
        v.update(r.js('apex.info()'))
        r.results.setdefault('controls',{})[name]=v
        print(name, v['kmh'],v['gear'],round(v['mirrors']),v.get('drops'), v['running'])
        r.report()
        return v
    r.k.press('Enter')
    r.k.press('1')
    r.wait(1000)
    v=check('inside')
    assert v['inside'] and v['mirrors']>1 and v['insideMix']>.65 and v['outsideMix']<.1
    r.k.press('i')
    r.k.down('w')
    r.wait(1000)
    v=check('park')
    assert not v['running'] and v['kmh']==0 and drive()['rpm']==0
    r.k.up('w')
    r.k.press('i')
    r.wait(130)
    assert check('starter')['starting']>0
    r.wait(880)
    assert check('on')['running']
    r.k.down('n')
    r.wait(240)
    assert check('horn')['fx']>.17
    r.k.up('n')
    r.k.press('o')
    r.k.press(',')
    r.wait(75)
    v=check('left')
    assert v['left'] and not v['right'] and v['lights'] and v['high']
    r.k.press('.')
    r.wait(60)
    assert check('right')['right']
    r.k.press('/')
    r.wait(60)
    v=check('hazard')
    assert v['left'] and v['right']
    r.k.press('o')
    r.k.press('1')
    r.wait(490)
    v=check('outside')
    assert not v['inside'] and v['outsideMix']>.9 and v['insideMix']<.05 and v['fx']<.01
    r.p.wait_for_function('apex.vehicle().left')
    r.k.press('p')
    r.k.press('h')
    r.shot('hazard',350)
    r.k.press('p')
    r.k.press('/')
    r.k.press('1')
    r.k.down('[')
    r.shot('shoulder',600)
    r.k.up('[')
    r.k.down(']')
    r.shot('passenger',600)
    r.k.up(']')
    r.wait(400)
    r.p.mouse.move(820,355)
    r.p.mouse.down()
    r.p.mouse.move(620,355,steps=8)
    r.wait(360)
    assert check('look')['look']>.44
    r.p.mouse.up()
    r.wait(480)
    assert abs(check('release')['look'])<.04
    r.k.down('w')
    r.wait(1650)
    r.k.press('i')
    assert check('lockout')['running']
    r.k.up('w')
    r.k.down('s')
    r.wait(2700)
    v=check('brake')
    assert v['gear']==1 and v['kmh']==0 and v['hold']
    r.k.up('s')
    r.wait(210)
    r.k.down('s')
    r.wait(990)
    assert check('reverse')['kmh']<0
    r.k.up('s')
    r.pose(0,1370,5,2.2,14,1)
    for _ in range(3):r.k.press('y')
    r.wait(2500)
    n=check('wet')['drops']
    assert n>700
    r.shot('rain')
    r.k.press('y')
    r.p.wait_for_function('apex.vehicle().swing>.2 && apex.vehicle().swing<.48')
    r.shot('sweep')
    r.wait(660)
    v=check('wiped')
    assert v['drops']<n and v['wiper']==0
    r.k.press('Escape')
    r.wait(340)
    v=check('pause')
    r.wait(470)
    assert state()['swing']==v['swing']
    r.k.press('Escape')
    r.wait(470)
    r.k.down('b')
    r.wait(260)
    assert not check('back')['inside']
    r.k.up('b')
    r.wait(410)
    assert check('forward')['inside']
    print('cockpit input, hold, lamps, wipers, mirrors and audio routing passed')
    for on in [True,False,True]:
        r.js('on=>apex.mirror(on)',on)
        r.pose(0,25,5,2.15,18,0)
        r.k.down('w')
        r.wait(500)
        r.time('mirror'+str(on)+'-'+str(len(r.results['timings'])),4400)
        r.k.up('w')
        r.wait(200)

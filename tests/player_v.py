"""Public APEX V path. All actions go through the game UI in a disposable, offline profile.
No query string, internal test APIs, direct save writes or scripted car poses.
"""
from coast_run import Run
with Run('完整玩家操作') as r:
    assert r.a.plain,'Run with --plain to exclude game test hooks'
    p=r.p
    click=p.click
    press=r.k.press
    def until(code):p.wait_for_function(code,timeout=35000)
    def saved():return r.js("JSON.parse(localStorage.getItem('apex.vela.5'))")
    assert not r.js("!!window.apex || !!location.search")
    r.shot('title',400)
    click('#settings')
    assert p.locator('#quality option').count()==4
    assert p.locator('#traffic option').count()==4
    assert p.locator('input[type=range]').count()==7
    p.select_option('#traffic',index=0)
    click('#apply')
    assert saved()['traffic']==0
    click('#settings')
    p.select_option('#traffic',index=2)
    p.select_option('#period',index=1)
    p.select_option('#weather',index=2)
    click('#apply')
    assert saved()['traffic']==2
    click('#garageEntry')
    click('#bay1')
    p.locator('#paintRow button').nth(5).click()
    assert p.locator('#specName').text_content()=='Kite R'
    assert saved()['coats'][1]==5
    p.mouse.move(895,324);p.mouse.down();p.mouse.move(721,318,steps=7);p.mouse.up()
    p.mouse.wheel(0,-235)
    r.shot('garage',810)
    press('Enter')
    until("document.querySelector('#status').textContent.includes('点火')")
    assert p.locator('#meter').is_hidden()
    r.shot('ignition',510)
    press('i')
    until("!document.querySelector('#status').textContent.includes('点火')")
    press('j')
    until("document.querySelector('#nav').innerText.includes('领航中')")
    r.shot('departure',4630)
    press('m')
    click('#streets')
    r.shot('route',420)
    press('m')
    until("document.querySelector('#nav').innerText.includes('领航中')")
    r.k.down('s')
    r.wait(711)
    r.k.up('s')
    until("document.querySelector('#nav').innerText.includes('按 J')")
    press('1')
    r.shot('takeover',570)
    assert p.locator('#meter').is_visible()
    press('m')
    click('#jump8')
    click('#jumpNow')
    r.wait(640)
    press('g')
    p.wait_for_selector('#depart')
    assert p.locator('#bay1').get_attribute('aria-pressed')=='true'
    assert p.locator('#paintRow button').nth(5).get_attribute('aria-pressed')=='true'
    click('#bay2')
    click('#localDrive')
    r.k.down('w')
    r.wait(1670)
    r.k.up('w')
    r.shot('local')
    press('Escape')
    p.wait_for_selector('#resume')
    click('#home')
    r.shot('return',655)
    assert saved()['car']==2 and 8 in saved()['found']
    assert saved()['coats'][1]==5
    assert p.locator('#garageEntry').is_visible()
    r.results.update(car=saved()['car'],coats=saved()['coats'],traffic=saved()['traffic'],found=saved()['found'])
    assert not r.errors

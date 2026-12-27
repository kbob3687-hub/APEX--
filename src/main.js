import {batchCost} from './probes.js'
import { bakeStatus, configureBake, probeBakes } from './baked.js'
import { adaptRoad, resolveStreet, roadFilm, atCity,insideGarage } from './access.js'
import { playerPose } from './traffic.js'
import { lightsAt } from './lanes.js'
import { wipeNames } from './electrics.js'
import { cars } from './cars.js'
import { showroom } from './showroom.js'
import { atlas } from './atlas.js'
import { journey,transfer,home,places,summitStop,location as pinPosition } from './journey.js'
import { createWorld, profiles } from './world.js'
import { Drive, pilot } from './drive.js'
import { MotorAudio } from './audio.js'
import { layout, dialog, hud, options, guide, $, fmt } from './ui.js'
import { clamp } from './route.js'

const query = new URLSearchParams(location.search),
  qa = query.has('qa')
const prefs = {
  q: __HD__ ? 3 : 1,
  paint: 0,car:0,coats:cars.map(v=>v.colour),scores:{},
  volume: 0.65,
  engine: 1,
  tyres: 1,
  fx: 1,
  ambient: 1,roadside:1,
  rain: 1,
  period: 0,
  weather: 0,
  lamps: 0,
  manual: false,
  best: 0,
  reference: [],
  view: 0,
  seat: 0, wiper: 0, gloves: true, traffic: 2, found: [],
}
const key = 'apex.vela.5' + (__HD__ ? '.hd' : '')
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(key) || '{}'))
} catch {}
prefs.car=clamp(prefs.car|0,0,cars.length-1)
prefs.coats[prefs.car]=prefs.paint
if (query.has('q')) prefs.q = clamp(+query.get('q') | 0, 0, 3)
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {}
}
const audio = new MotorAudio(),
  drive = new Drive(),
  keys = new Set()
const idle = () => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false })
function controls() {
  const has = (k) => keys.has(k)
  let pad = navigator.getGamepads?.()[0]
  let steer = Number(has('KeyD') || has('ArrowRight')) - Number(has('KeyA') || has('ArrowLeft'))
  if (pad && Math.abs(pad.axes[0]) > 0.12)
    steer = (Math.sign(pad.axes[0]) * (Math.abs(pad.axes[0]) - 0.12)) / 0.88
  return {
    steer,
    throttle: Number(has('KeyW') || has('ArrowUp')) || pad?.buttons[7]?.value || 0,
    brake: Number(has('KeyS') || has('ArrowDown')) || pad?.buttons[6]?.value || 0,
    handbrake: has('Space') || !!pad?.buttons[0]?.pressed,
    boost: has('ShiftLeft') || has('ShiftRight') || !!pad?.buttons[2]?.pressed,
  }
}
let noticeTimer
function note(msg, sec = 2.4) {
  clearTimeout(noticeTimer)
  $('notice').textContent = msg
  $('notice').style.opacity = 1
  noticeTimer = setTimeout(() => ($('notice').style.opacity = 0), sec * 1000)
}
async function stage(id,msg) {
  performance.mark('apex.'+id)
  $('progress').textContent=msg
  const strip=$('load')
  strip.style.setProperty('--loaded',Math.max(.018,(id-1)/11))
  $('step').textContent=String(id).padStart(2,'0')+' / 11'
  // Schedule work after the frame commits so that progress remains visible
  // even when asset decoding or the first driver link is synchronous.
  await new Promise(done=>requestAnimationFrame(()=>setTimeout(done,0)))
}
async function init() {
  layout()
  $('ui').inert=true
  await stage(1,'正在准备天空与环境光')
  const w = await createWorld(prefs.q, $('game'),stage),
    route = w.route,
    net = w.net,
    climate = w.climate,
    traffic=w.traffic,
    nav=journey(w.graph,traffic),
    drawHUD=hud(route,net,w.graph,nav,traffic,prefs)
  const poi=places.map(p=>pinPosition(w.graph,p))
  let reading=0, seenUntil=0, assistFrame=0, nextInput=idle(),autoSignal=0
  function discover(dt){
    if(seenUntil>0){
      seenUntil-=dt
      if(seenUntil<=0)$('discovery').hidden=true
    }
    reading-=dt
    if(reading>0)return
    reading=.24
    const p=playerPose(net,drive)
    for(const pt of places){
      if(pt.road!==p.road||prefs.found.includes(pt.id))continue
      const v=poi[pt.id]
      if(Math.hypot(p.wx-v.wx,p.wz-v.wz)>((pt.road===4||pt.id===14)?18:39))continue
      prefs.found.push(pt.id)
      save()
      $('discovery').textContent='已发现　'+pt.name+'　　 '+prefs.found.length+' / '+places.length
      $('discovery').hidden=false
      seenUntil=3.24
      break
    }
  }
  const population=()=>traffic.reset(prefs.traffic,mode==='free'&&!drill,playerPose(net,drive))
  let replay = null,
    frozen = false,
    tap = 0
  let drill = null,
    chain = { dist: 0, duration: 0, off: 1 }
  function practice() {
    net.place(drive, 0, 1370, 0)
    cut = true
    chain = { dist: 0, duration: 0, off: 1 }
    drill = { left: 0, right: 0, total: 0, hit: false }
    population()
    tap = 0
    $('notice').style.opacity = 0
  }
  function coach() {
    const el = $('mentor') 
    if (drill && (net.current.id !== 0 || net.dir !== 1 || drive.s < 1350 || drive.s > 1725)) drill = null
    el.hidden = !drill
    if (!drill) return
    let s = drive.s,
      a = drive.slipAngle * 57.296
    const cue =
      s < 1391
        ? '按住 W 加速，准备向右起漂'
        : s < 1418 && a < 8
          ? '按住 D，轻点空格，保持油门'
          : s < 1468
            ? a > 24
              ? '松开手刹，轻点 A 反打'
              : '稳住油门，准备左弯'
            : s < 1495 && a > -8
              ? '向左转，轻点空格切换方向'
              : s < 1573
                ? a < -23
                  ? '松开手刹，轻点 D 反打'
                  : '稳住油门，沿弯道修正'
                : s < 1602
                  ? '收油，反打回正'
                  : (drill.left > 10 && drill.right > 10 && !drill.hit ? '双弯完成' : '本次练习') +
                    '　' +
                    Math.round(drill.total) +
                    ' m　' +
                    Math.round(drill.right) +
                    '° / ' +
                    Math.round(drill.left) +
                    '°'
    if (el.dataset.cue !== cue) {
      el.dataset.cue = cue
      el.textContent = cue + '　　 X  重练'
    }
  }
  const hours = [18, 22, 6, 12],
    rainRates = [0, 0.38, 1]
  function environment(key) {
    if (!key || key === 'period') climate.hour = hours[prefs.period] ?? (key ? climate.hour : 18)
    climate.lamps = prefs.lamps
    if (!key || (state !== 'drive' && key === 'weather'))
      climate.wet = climate.rain = rainRates[prefs.weather]
    if(key==='traffic')population()
    save()
  }
  function change(k) {
    if (k === 'KeyT') {
      prefs.period = (prefs.period + 1) % 5
      environment('period')
      note(['黄昏', '夜晚', '清晨', '正午', '昼夜循环　/　16 分钟'][prefs.period])
    }
    if (k === 'KeyV') {
      prefs.weather = (prefs.weather + 1) % 3
      environment('weather')
      note(['雨停　·　道路逐渐变干', '小雨', '大雨'][prefs.weather])
    }
    if (k === 'KeyL') {
      sys.high=false
      prefs.lamps = (prefs.lamps + 1) % 3
      environment('lamps')
      note('前照灯　·　' + ['自动', '开启', '关闭'][prefs.lamps])
    }
  }
  function cycle(dt) {
    if (prefs.period === 4) climate.hour = (climate.hour + dt / 40) % 24
    climate.rain += (rainRates[prefs.weather] - climate.rain) * (1 - Math.exp(-dt * 1.5))
    climate.wet +=
      (climate.rain - climate.wet) * (1 - Math.exp(-dt * (climate.rain < climate.wet ? 0.125 : 0.63)))
    if (climate.wet < 0.001) climate.wet = 0
  }
  const { car, renderer } = w
  const sys=car.sys
  sys.seat=prefs.seat
  sys.wiper=prefs.wiper
  sys.gloves=prefs.gloves!==false
  let mode = 'menu',
    state = 'menu',
    sub = '',
    hide = false,
    view = prefs.view,
    elapsed = 0,
    clock = 0,
    remaining = 0,
    time = 0
  let accumulator = 0,
    last = 0,
    cut = true,
    benchmark = null,
    top = 0,
    pausedFrom = '',
    shotFrom = ''
  let splits = []
  let input = idle(),
    orbit = { a: 0.82, h: 1.23, r: 6.12, fov: 38 },
    frame = 0,
    statsTime = 0,
    lastFPS = 0
  function activate(index,shade){
    if(index!==prefs.car){
      prefs.scores[prefs.car]=[prefs.best,prefs.reference]
      const [time,refs]=prefs.scores[index]??[0,[]]
      prefs.best=time
      prefs.reference=refs
    }
    const profile=cars[index]
    prefs.car=drive.model=index
    prefs.paint=prefs.coats[index]=shade
    car.use(index)
    car.paint(shade)
    audio.engine(index)
    $('model').innerHTML='<strong>'+profile.name.toUpperCase()+'</strong><small>'+profile.motor+'　 /　 '+profile.drive+'　 /　 '+profile.speed+' SPEED</small>'
    save()
    cut=true
  }
  const room=showroom(prefs,activate,depart,menu)
  activate(prefs.car,prefs.paint)
  drive.reset(0, 1.8)
  function setState(s) {
    state = s
    tap = 0
    frozen = false
    keys.clear()
    sys.horn=false
    sys.pan=sys.tilt=0
    sub = ''
    $('dialog').hidden = true
    room.show(s==='garage')
    document.body.classList.toggle('exposing',s==='photo')
    $('photo').hidden = s !== 'photo'
    $('menu').hidden = s !== 'menu'
    $('hud').hidden = s !== 'drive'
    $('count').hidden = true
    $('notice').style.opacity = 0
    audio.setPaused(s !== 'drive')
    accumulator = 0
    cut = true
    last = performance.now()
  }
  function start(which) {
    document.activeElement?.blur()
    mode = which
    nav.clear(drive)
    reading=seenUntil=assistFrame=autoSignal=0
    $('discovery').hidden=true
    sys.reset()
    drill = null
    chain = { dist: 0, duration: 0, off: 1 }
    net.lock(which !== 'free')
    net.place(drive, 0, 0, 1.8)
    population()
    drive.manual = prefs.manual && which !== 'tour'
    try {
      audio.start()
    } catch (e) {
      console.warn(e)
    }
    input = idle()
    splits = []
    $('delta').textContent = ''
    clock = elapsed = top = 0
    remaining = mode === 'race' ? 3 : 0
    hide = false
    setState('drive')
    if (which === 'tour') note('自动巡航中　·　按方向键或油门接管', 4.2)
  }
  function menu() {
    nav.clear(drive)
    net.lock(false)
    net.place(drive, 0)
    mode = 'menu'
    population()
    sys.reset()
    remaining = 0
    setState('menu')
  }
  function resume() {
    document.activeElement?.blur()
    drive.manual = mode !== 'tour' && !nav.assisted && prefs.manual
    setState('drive')
  }
  function pause() {
    setState('pause')
    dialog(
      '已暂停',
      '<div class="note">' +
        route.area(drive.s)[2] +
        '　 /　 ' +
        (route.wrap(drive.s) / 1000).toFixed(2) +
        ' km</div>',
      [
        ['resume', '继续驾驶', 'ESC', resume],
        ['reset', mode === 'race' ? '重新挑战' : '重新出发', 'R', () => start(mode)],
        ...(mode === 'free' ? [['openAtlas', '路网地图', 'M', openAtlas]] : []),
        ['shoot', '摄影模式', 'P', photo],
        ['tune', '驾驶设置', '', settings],
        ['manual', '驾驶指南', 'H', help],
        ['home', '返回主菜单', '', menu],
      ],
    )
  }
  function openAtlas() {
    const old = state
    if (state === 'drive' && mode !== 'free') {
      note('路网地图仅在自由驾驶中开放')
      return
    }
    if (state === 'drive') setState('pause')
    sub = 'map'
    function back() {
      if (old === 'menu') menu()
      else if (old === 'pause') pause()
      else resume()
    }
    atlas(w.graph,drive,nav,prefs,{
      travel(pt) {
        start('free')
        transfer(net,drive,pt)
        traffic.relocate(playerPose(net,drive))
        if(pt.id===2)practice()
        else if(pt.id===8) note('私人车库　·　按 G 选车')
        else note(pt.name)
      },
      route(pt){
        if(old==='menu')start('free')
        else {
          if(drill){drill=null;population()}
          resume()
        }
        direct(pt)
      },
      cancel(){release();nav.clear(drive);back();note('已结束导航')},
      garage,back
    })
  }
  function direct(pt,scenic=false){
    release()
    if(nav.set(drive,pt,scenic)){
      note((scenic?'山海之旅':'导航至')+'　'+pt.name+'　·　按 J 领航')
      return true
    }
    nav.clear(drive)
    note('暂时无法规划，请先驶回公路')
  }
  function garage(){
    document.activeElement?.blur()
    nav.clear(drive)
    net.lock(false)
    transfer(net,drive,{...home,s:430,x:-205})
    sys.reset(false)
    drive.rpm=0
    drill=null
    mode='garage'
    population()
    setState('garage')
  }
  function depart(scenic){
    start('free')
    transfer(net,drive,home)
    traffic.relocate(playerPose(net,drive))
    view=scenic?5:prefs.view
    if(scenic){
      direct(summitStop,true)
      sys.reset(false)
      drive.rpm=0
      note('按 I 点火　·　W 驾驶或 J 领航',6)
    }else note('已点火　·　M 打开地图　·　1 驾驶舱',4)
  }
  function release() {
    nav.release(drive)
    if(autoSignal&&autoSignal===sys.indicator)sys.cancel()
    autoSignal=0
    net.cancelChoice()
    drive.manual=prefs.manual
  }
  function navigatorControl(){
    if(!nav.assisted){
      if(!nav.active){note('请先在地图选择目的地');return}
      if(!sys.running&&!sys.starting)sys.ignition(drive)
      assistFrame=0
      net.cancelChoice()
      note(nav.toggle(drive))
    }else{
      release()
      note('已接管车辆')
    }
  }
  function settings() {
    pausedFrom = state
    sub = 'settings'
    options(
      prefs,
      profiles,
      closeSub,
      (q) => {
        prefs.q = q
        save()
        let url = new URL(location.href)
        url.searchParams.delete('q')
        if (url.href === location.href) location.reload()
        else location.href = url.href
      },
      (v, name) => {
        prefs[name] = v
        if (name === 'volume') audio.setVolume(v)
        else audio.setMix(name, v)
      },
      (i) => {
        activate(prefs.car,i)
      },
      environment,
    )
  }
  function help() {
    pausedFrom = state
    sub = 'help'
    guide(closeSub)
  }
  function closeSub() {
    save()
    if (pausedFrom === 'menu') menu()
    else pause()
  }
  function finish() {
    const record = !prefs.best || elapsed < prefs.best
    if (record) {
      prefs.best = elapsed
      prefs.reference = splits.slice()
      save()
    }
    setState('finish')
    dialog(
      record ? '新的个人纪录' : '完成挑战',
      '<div style="font:italic 800 3.3rem Arial">' +
        fmt(elapsed) +
        '</div><p class="note">最佳圈速　' +
        fmt(prefs.best) +
        '　 /　 最高时速　' +
        Math.round(top) +
        ' km/h</p><hr>',
      [
        ['again', '再跑一圈', 'ENTER', () => start('race')],
        ['roam', '自由驾驶', '', () => start('free')],
        ['home', '返回主菜单', 'ESC', menu],
      ],
      'FINISH　 /　 5.88 KM',
    )
  }
  function photo() {
    shotFrom = state
    setState('photo')
    $('phint').hidden = false
  }
  function closePhoto() {
    if (shotFrom === 'pause') pause()
    else resume()
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else document.documentElement.requestFullscreen().catch(() => note('可用浏览器全屏快捷键切换'))
  }
  $('garageEntry').onclick=garage
  $('explore').onclick = openAtlas
  $('fs').onclick = full
  $('help').onclick = help
  $('settings').onclick = settings
  $('free').onclick = () => start('free')
  $('time').onclick = () => start('race')
  $('tour').onclick = () => start('tour')
  $('closephoto').onclick = closePhoto
  $('save').onclick = async () => {
    const button=$('save')
    if(button.disabled||state!=='photo')return
    button.disabled=true
    const start=performance.now()
    const stop=w.photo?.required||0
    try{
      // Give the shutter a chance to settle after a last-moment drag.
      // If the player keeps moving, save a current frame instead of stalling.
      w.draw(drive,time,0,4,orbit,false)
      while(w.photo&&w.photo.samples<stop&&performance.now()-start<4800){
        button.textContent='采样 '+w.photo.samples+' / '+stop
        await new Promise(requestAnimationFrame)
        if(state!=='photo')return
      }
      w.draw(drive,time,0,4,orbit,false)
    } finally {
      button.textContent='保存照片'
      button.disabled=false
    }
    $('game').toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'APEX-' + Date.now() + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    })
  }
  $('photo').onpointerdown = (e) => {
    if (e.target === $('photo')) $('photo').setPointerCapture(e.pointerId)
  }
  $('photo').onpointermove = (e) => {
    if ($('photo').hasPointerCapture(e.pointerId)) {
      orbit.a -= e.movementX * 0.007
      orbit.h = clamp(orbit.h + e.movementY * 0.018, 0.23, 5.2)
    }
  }
  $('photo').onwheel = (e) => (orbit.fov = clamp(orbit.fov + Math.sign(e.deltaY) * 2, 21, 66))
  function keydown(e) {
    let k = e.code
    if (['F3', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k) && !sub)
      e.preventDefault()
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (k === 'F3') {
      $('fps').hidden = !$('fps').hidden
      return
    }
    if (k === 'KeyF') {
      full()
      return
    }
    if(state==='garage'){
      if(k==='Enter')e.preventDefault()
      room.press(k)
      return
    }
    if (sub === 'map') {
      if (k === 'Escape' || k === 'KeyM') $('dismiss').click()
      if (/^Digit[1-8]$/.test(k)){
        $('jump' + (Number(k.slice(-1)) - 1)).click()
        $('jumpNow').click()
      }
      if(k==='Enter'&&e.target.tagName!=='BUTTON')$('navigate').click()
      if(k==='KeyG')garage()
      return
    }
    if (sub) {
      if (k === 'Escape') closeSub()
      else if (k === 'Enter' && e.target.tagName !== 'SELECT') {
        e.preventDefault()
        $('panel').querySelector('button.choice')?.click()
      }
      return
    }
    if (k === 'Enter' && e.target.tagName === 'BUTTON' && state === 'menu') return
    if (k === 'KeyM' && (state === 'menu' || state === 'drive' || (state === 'pause' && mode === 'free'))) {
      openAtlas()
      return
    }
    if (state === 'drive' || state === 'photo') change(k)
    if (state === 'menu') {
      if (k === 'KeyH') help()
      if (k === 'Enter' || k === 'KeyW') start('free')
      if (k === 'KeyT') start('race')
      if (k === 'KeyG') garage()
      if (k === 'KeyV') start('tour')
      if (k === 'KeyW') keys.add(k)
      return
    }
    if (state === 'pause') {
      if (k === 'Escape' || k === 'Enter') resume()
      if (k === 'KeyR') start(mode)
      if (k === 'KeyH') help()
      if (k === 'KeyP') photo()
      return
    }
    if (state === 'photo') {
      if (k === 'Escape' || k === 'KeyP') closePhoto()
      if (k === 'KeyH') $('phint').hidden = !$('phint').hidden
      if (k === 'Enter') $('save').click()
      return
    }
    if (state === 'finish') {
      if (k === 'Enter') start('race')
      if (k === 'Escape') menu()
      return
    }
    if (state !== 'drive') return
    keys.add(k)
    if (
      mode === 'tour' &&
      [
        'KeyA',
        'KeyD',
        'KeyW',
        'KeyS',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'ShiftLeft',
        'ShiftRight',
      ].includes(k)
    ) {
      mode = 'free'
      net.lock(false)
      drive.manual = prefs.manual
      note('已接管车辆')
    }
    if(mode==='free'){
      if(k==='KeyJ')navigatorControl()
      if(k==='KeyG'){
        if(insideGarage(net,drive)&&Math.abs(drive.speed)<1.1)garage()
        else if(drill)note('先退出漂移练习')
        else direct(home)
      }
      if(nav.assisted&&['KeyZ','KeyU','KeyI','KeyR','KeyQ','KeyE'].includes(k))release()
    }
    if (k === 'Space') tap = 0.041
    if (drill && k === 'KeyX') {
      practice()
      return
    }
    if (mode === 'free' && k === 'KeyU') {
      if (Math.abs(drive.speed) < 2.8) {
        net.reverse(drive)
        if(nav.active)nav.set(drive,nav.path.destination,nav.path.scenic,nav.stage)
        cut = true
        note('已掉头')
      } else note('降至 10 km/h 以下可掉头')
    }
    if (mode === 'free' && k === 'KeyZ') {
      if (net.query(drive.s)) {
        let prev = net.chosen
        if (!net.select(drive.s, drive) && !prev) note('距离不足，请沿当前车道行驶')
      } else note('接近分岔口时可启用引导')
    }
    if (k === 'Escape') pause()
    if(k==='KeyI' && mode==='free') note(sys.ignition(drive),1.8)
    if(k==='KeyK'&&view===5){
      sys.gloves=prefs.gloves=!sys.gloves
      note(sys.gloves?'显示驾驶手套':'隐藏驾驶手套',1.3)
      save()
    }
    if(k==='KeyY'){
      prefs.wiper=sys.wiper=(sys.wiper+1)%4
      note('雨刷　·　'+wipeNames[sys.wiper],1.25)
      save()
    }
    if(k==='KeyO' && sys.running) {
      sys.high=!sys.high
      note(sys.high?'远光灯开启':'远光灯关闭',1.2)
    }
    if(k==='Comma'||k==='Period'||k==='Slash'){
      const side=k==='Comma'?-1:k==='Period'?1:2
      sys.signal(side)
    }
    if((k==='Equal'||k==='Minus') && view===5) {
      prefs.seat=sys.seat=clamp(sys.seat+(k==='Equal'?1:-1)*.01,-.038,.033)
      note('座椅高度　'+Math.round(sys.seat*1000)+' mm',1)
      save()
    }
    if (k === 'KeyC' || k==='Digit1') {
      view = k==='Digit1' ? view===5?0:5 : [1, 2, 3, 5, 0, 0][view] ?? 0
      prefs.view = view
      save()
      cut = true
      note(['追尾视角', '远景跟随', '引擎盖视角', '保险杠视角', '', '驾驶舱'][view], 1.1)
    }
    if (k === 'KeyB') cut = true
    if (k === 'KeyH') hide = !hide
    if (k === 'KeyP') photo()
    if (k === 'KeyR') {
      drill = null
      if (mode === 'race') start(mode)
      else {
        net.place(drive, net.current.id, net.native(drive.s), 0, net.dir)
        cut = true
        traffic.relocate(playerPose(net,drive))
        note('已回到路中')
      }
    }
    if (drive.manual && remaining <= 0) {
      if (k === 'KeyQ') drive.shift(-1)
      if (k === 'KeyE') drive.shift(1)
    }
  }
  const screen=$('game')
  screen.onpointerdown=(e)=>{
    if(state==='drive'&&view===5&&e.button===0)screen.setPointerCapture(e.pointerId)
  }
  screen.onpointermove=(e)=>{
    if(state!=='drive'||view!==5||!screen.hasPointerCapture(e.pointerId))return
    sys.pan=clamp(sys.pan-e.movementX*.004,-1.24,1.34)
    sys.tilt=clamp(sys.tilt+e.movementY*.003,-.29,.24)
  }
  screen.onlostpointercapture=()=>{sys.pan=sys.tilt=0}
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code)
    if (e.code === 'KeyB') cut = true
    if(e.code.startsWith('Bracket'))sys.pan=0
  })
  window.addEventListener('blur', () => {
    keys.clear()
    if (state === 'drive' && !qa) pause()
  })
  window.addEventListener('resize', () => {
    w.resize()
    cut = true
  })
  $('game').addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    audio.setPaused(true)
    $('load').style.display = 'grid'
    $('progress').textContent = '图形设备已重置，正在恢复…'
  })
  $('game').addEventListener('webglcontextrestored', () => location.reload())
  car.paint(prefs.paint)
  audio.setVolume(prefs.volume)
  for (let name of ['engine', 'tyres', 'fx', 'ambient', 'rain','roadside']) audio.setMix(name, prefs[name])
  environment()
  audio.setPaused(true)
  const step = 1 / 120
  function physical(raw) {
    const s = drive.s
    if(nav.active){
      if(assistFrame===0){
        const driving=nav.assisted
        const update=nav.track(drive,4*step)
        if(update){
          if(driving&&!nav.assisted)release()
          note(update,3.2)
        }
        if(nav.assisted){
          nextInput=nav.control(drive,climate.wet)
          const side=drive.navTurn
          if(side!==autoSignal){
            if(!side&&sys.indicator===autoSignal)sys.cancel()
            if(side&&sys.indicator!==side&&sys.indicator!==2)sys.signal(side)
            autoSignal=side
          }
        }
      }
      assistFrame=(assistFrame+1)%4
      if(nav.assisted)raw=input=nextInput
    }
    drive.signal=sys.indicator
    if(traffic.active)traffic.step(step,playerPose(net,drive),climate.wet)
    const road = adaptRoad(net,drive,route.sample(s))
    road.wet = roadFilm(net,drive,climate.wet)
    let pad = tap > 0 ? { ...raw, handbrake: true } : raw
    tap -= step
    pad = sys.step(step,drive,pad)
    drive.step(step, mode === 'free' && sys.running && !nav.assisted ? net.sideAssist(drive, pad) : pad, road)
    sys.after(drive)
    traffic.contact(drive,net)
    resolveStreet(net,drive)
    if (drill && drive.s < 1602) {
      let a = drive.slipAngle * 57.296
      if (drive.hit > 0) drill.hit = true
      if (Math.abs(a) > 10 && drive.speed > 6 && !drive.hit) {
        drill.right = Math.max(drill.right, a)
        drill.left = Math.max(drill.left, -a)
        drill.total += drive.speed * step
      }
    }
    let title = net.transition(drive, s)
    if (title) note(title)
    if (Math.abs(drive.slipAngle) > 0.1396 && drive.speed > 6 && !drive.hit) {
      if (chain.off > 0.68) chain = { dist: 0, duration: 0, off: 0 }
      chain.dist += drive.speed * step
      chain.duration += step
      chain.off = 0
    } else chain.off += step
  }
  function replayTick() {
    let a = replay
    for (let i = 0; i < a.rate && a.list.length; i++) {
      let k = a.list[0][1]
      input = {
        steer: +k.includes('D') - k.includes('A'),
        throttle: +k.includes('W'),
        brake: +k.includes('S'),
        handbrake: k.includes('!'),
        boost: false,
      }
      physical(input)
      clock += step
      elapsed += step
      let slip = (drive.slipAngle * 180) / Math.PI
      a.log.push([drive.s, drive.x, drive.speed, slip, drive.hit])
      if (!--a.list[0][0]) a.list.shift()
    }
    if (!a.list.length) {
      replay = null
      frozen = true
      a.resolve(a.log)
    }
  }
  function advance(dt) {
    clock += dt
    if(mode==='free'&&!drill&&!traffic.active&&!benchmark&&!replay)population()
    let human = controls()
    if(mode==='free'&&!drill&&!benchmark){
      discover(dt)
      if(nav.assisted&&(human.steer||human.throttle>.05||human.brake>.05||human.boost||human.handbrake)){
        release()
        note('已接管车辆　·　继续导航')
      }
    }
    sys.horn=keys.has('KeyN')
    if(keys.has('BracketLeft')||keys.has('BracketRight'))sys.pan=keys.has('BracketLeft')?-.92:1.05
    if (mode === 'tour' && Object.values(human).some(Boolean)) {
      mode = 'free'
      net.lock(false)
      drive.manual = prefs.manual
      note('已接管车辆')
    }
    input = benchmark ? pilot(drive, benchmark.path) : mode === 'tour' ? pilot(drive, route, true) : human
    const race = mode === 'race'
    if (race) {
      $('count').hidden = remaining < -0.73
      $('count').textContent = remaining > 0 ? Math.ceil(remaining) : 'GO'
      remaining -= dt
      if (remaining > 0) {
        input = idle()
        return
      }
      if (remaining + dt > 0) dt = -remaining
    }
    accumulator += dt
    while (accumulator >= step) {
      physical(input)
      accumulator -= step
      elapsed += step
      top = Math.max(top, drive.speed * 3.6)
      if (race && drive.s >= (splits.length + 1) * 100) {
        const prev = prefs.reference?.[splits.length]
        if (prev) {
          const gap = elapsed - prev
          $('delta').textContent = (gap >= 0 ? '+' : '−') + Math.abs(gap).toFixed(2) + ' s'
          $('delta').style.color = gap > 0 ? '#ffab84' : '#91f7cf'
        }
        splits.push(elapsed)
      }
      if (race && drive.s >= route.length) {
        finish()
        break
      }
    }
  }
  const info = () => ({
    state,
    mode,
    view, model:drive.model,paint:prefs.paint,
    s: +drive.s.toFixed(1),
    station:+((net.current.id===0?(drive.s%route.length+route.length)%route.length:drive.s)).toFixed(1),
    x: +drive.x.toFixed(2),
    kmh: Math.round(drive.speed * 3.6),
    gear: drive.gear,
    road: net.current.id,
    dir: net.dir,
    deg: Math.round(drive.slipAngle * 57.296),
    hour: climate.hour,
    wet: +climate.wet.toFixed(2),
    nitro: +drive.nitro.toFixed(2),
    fps: lastFPS,
    draws: renderer.info.render.calls,
    tris: renderer.info.render.triangles,
  })
  function loop(now) {
    requestAnimationFrame(loop)
    let delta = now - last
    last = now
    let dt = clamp(delta * 0.001, 0, 0.12)
    if (state === 'drive' || state === 'menu') cycle(dt)
    if (state === 'drive' && !frozen) {
      if (replay) replayTick()
      else advance(dt)
    }
    if (state === 'drive' || state === 'menu') time += dt
    if (cut) {
      car.cut()
      cut = false
    }
    const garageView=state==='garage'
    sys.studio=garageView
    let cam = state === 'photo'||garageView ? 4 : mode === 'menu' ? -1 : view
    let tunnel = w.draw(drive, time, (state==='drive'||state==='menu'||garageView)?dt:0, cam, garageView?room.orbit:orbit, keys.has('KeyB'))
    if (state === 'drive') {
      audio.update(dt, drive, input, tunnel, climate.rain, climate.wet, sys, w)
      const status=(!sys.running?'I　点火　 ':'')+(sys.left?'◀　':'')+(sys.hold?'HOLD　':'')+(sys.high?'远光　':'')+(sys.right?'▶':'')
      if($('status').textContent!==status)$('status').textContent=status
      $('meter').hidden = view === 5 && !keys.has('KeyB')
      coach()
      drawHUD(drive, mode, view === 5 ? 14 : clock, elapsed, prefs.best, hide, chain)
    }
    if (now - statsTime > 700) {
      lastFPS = Math.round((frame * 1000) / (now - statsTime))
      frame = 0
      statsTime = now
      if (!$('fps').hidden)
        $('fps').textContent = lastFPS + ' FPS　' + $('game').width + ' × ' + $('game').height
    }
    frame++
    if (benchmark) sampleFrame(now, delta)
  }
  function sampleFrame(now, delta) {
    const b = benchmark
    if (b.timed && remaining > 0) return
    if (!b.start) {
      b.start = now
      b.prev = drive.hit
      return
    }
    const ms = now - b.start
    if (drive.hit > b.prev + 0.03) b.hits++
    b.prev = drive.hit
    b.samples.push([delta, drive.s, drive.speed, route.zone(drive.s), renderer.info.render.triangles])
    if (ms >= b.duration || (b.timed && state === 'finish')) {
      let data = {
        simSeconds: elapsed,
        peakKmh: top,
        gpu: w.gpu,
        quality: prefs.q,
        resolution: [$('game').width, $('game').height],
        hits: b.hits,
        ms,
        frames: b.samples.length,
        fps: (b.samples.length * 1000) / ms,
        ...info(),
        samples: b.samples,
      }
      data.fps = (b.samples.length * 1000) / ms
      benchmark = null
      b.resolve(data)
      if (state !== 'finish') pause()
    }
  }
  await stage(6,'正在准备星湾港的灯光')
  performance.mark('apex.first-'+renderer.info.programs.length)
  // Compile the first driving view during loading rather than at accelerator input.
  // Prime city windows, junction signs, foliage, and the transparent light pass.
  const initialHour = climate.hour
  climate.hour = 22
  net.place(drive, 1, 540)
  traffic.reset(2,true,playerPose(net,drive))
  car.cut()
  w.draw(drive, 0, 0, 0, orbit, false)
  await stage(7,'正在准备沿海公路')
  traffic.reset(0,false)
  climate.hour = initialHour
  net.place(drive, 0, 845)
  car.cut()
  w.draw(drive, 0, 0, 0, orbit, false)
  await stage(8,'正在准备林间光影')
  net.place(drive, 0, 1370)
  car.cut()
  w.draw(drive, 0, 0, 0, orbit, false)
  await stage(9,'正在接通仪表和后视镜')
  net.place(drive, 0)
  car.cut()
  w.draw(drive, 0, 0, 5, orbit, false)
  await stage(10,'正在准备车漆与倒影')
  car.cut()
  w.draw(drive, 0, 0, 0, orbit, false)
  car.cut()
  w.draw(drive, 0, 0, -1, orbit, false)
  await stage(11,'正在调校引擎声')
  audio.prepare()
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  performance.mark('apex.scene-'+renderer.info.programs.length)
  performance.mark('apex.ready')
  $('load').style.display = 'none'
  $('ui').inert=false
  window.addEventListener('keydown',keydown)
  last=statsTime=performance.now()
  frame=0
  if (qa)
    window.apex = {
      ready: true,
      life:()=>w.habitat.stats,
      sound:()=>audio.streets?.read(),
      batch:(label,n)=>batchCost(w,()=>w.draw(drive,time,1/60,view,orbit,false),label,n),
      sight:w.validateView,lens:w.lens,
      geology:w.geology,census:w.census,meters:(values)=>Object.assign(w.meters,values),
      sunUpdates:()=>w.schedule,
      depth:()=>({compare:w.hardware,range:w.terrainLight?.info,error:w.renderer.getContext().getError()}),
      gpu: w.gpu,
      bakes: bakeStatus,
      resample: w.resample,
      channels: configureBake,
      texels: () => probeBakes(w.renderer),
      meshes: () => {
        let items=[]
        w.scene.traverse(o=>{
          if(!o.isMesh||!(o.name.startsWith('Wheel')||o.material.name==='Cycles caliper'))return
          const g=o.geometry
          items.push([o.name,o.material.name,(g.index?.count??g.attributes.position.count)/3,g.attributes.uv?.count??0,o.parent.name,o.parent.rotation.x])
        })
        return items
      },
      info,
      journey:()=>({active:nav.active,assisted:nav.assisted,destination:nav.path?.destination.id,left:nav.active?nav.path.distance-nav.cursor.distance:0,
        length:nav.path?.distance,distance:nav.cursor?.distance,off:nav.cursor?.off,arrived:nav.arrived?.id,stage:nav.stage,event:nav.event(),wait:nav.waiting,found:prefs.found,
        time:traffic.time,hits:traffic.stats.contacts,hit:drive.hit,trip:drive.distance}),
      direct:(id,scenic=false)=>direct(places[id],scenic),
      density:(value)=>{prefs.traffic=value;population()},
      traffic:()=>({
        lights:w.lightsOnRoad,density:traffic.density,total:traffic.cars.length,drawn:w.pool.drawn,hi:w.pool.detail,spray:w.pool.spray,available:w.pool.candidates,proxy:w.pool.proxyTriangles,tri:w.pool.triangles,
        time:traffic.time,stats:{...traffic.stats},signals:w.graph.crossings.map(n=>[n.id,n.r.id,n.s,n.x,lightsAt(n,traffic.time)]),
        cars:traffic.visible.map(c=>({...c.p,v:c.v,id:c.id,type:c.type,edge:c.edge.id,u:c.u,braking:c.braking,indicator:c.indicator}))
      }),
      heading:a=>{drive.yaw=drive.course=a},
      street:(s,x,yaw=0,v=5)=>{
        window.apex.nav(4,s,v,x)
        drive.yaw=drive.course=yaw
        traffic.relocate(playerPose(net,drive))
      },
      glass:(on)=>{sys.glazing=on},
      mirror:(on)=>{sys.noMirror=!on},
      model:(index,colour=cars[index].colour)=>activate(index,colour),
      vehicle:()=>({...sys,capture:car.capture,shutter:w.photo,model:drive.model,engine:audio.model,mirrors:w.mirrors.frames,mirrorStats:w.mirrors.stats,fx:audio._horn?.gain.value,insideMix:audio._cabin?.gain.value,outsideMix:audio._outside?.gain.value}),
      pose(s = 0, v = 0, x = 1.8, ang = 0.84, h = 1.37, r = 6.3, f = 38) {
        drill = null
        nav.clear(drive)
        net.lock(false)
        net.place(drive, 0, s, x)
        chain = { dist: 0, duration: 0, off: 1 }
        orbit = { a: ang, h, r, fov: f }
        mode = 'free'
        population()
        view = v
        setState(v === 4 ? 'photo' : 'drive')
        $('phint').hidden = true
        hide = false
        cut = true
      },
      nav(id, s, view = 0, x = 1.8, dir = 1, ang = 0.84, h = 1.37, r = 6.3, f = 38) {
        window.apex.pose(0, view, x, ang, h, r, f)
        net.place(drive, id, s, x, dir)
        traffic.relocate(playerPose(net,drive))
        drive.manual = false
        clock = 16
      },
      climate(hour = 18, rain = 0, lamps = 0) {
        prefs.weather = rainRates.indexOf(rain)
        if (prefs.weather < 0) prefs.weather = 0
        prefs.period = 0
        Object.assign(climate, { hour, rain, wet: rain, lamps })
      },
      replay(list, rate = 4) {
        frozen = false
        traffic.reset(0,false)
        return new Promise((resolve) => (replay = { list, rate, resolve, log: [] }))
      },
      benchmark(duration, s = 0, timed = false, roadId = 0) {
        return new Promise((resolve) => {
          start(timed ? 'race' : 'free')
          traffic.reset(0,false)
          net.place(drive, roadId, s, 0)
          drive.manual = false
          view = 0
          benchmark = { resolve, duration, samples: [], hits: 0, timed, path: net.current }
        })
      },
      wheelLock:v=>{frozen=true;drive.steer=v},
      inspect: () => ({ drive: { ...drive }, remaining, elapsed, clock, hide, audio: audio.ctx?.state }),
      start,
    }
  requestAnimationFrame(loop)
}
init().catch((e) => {
  console.error(e.stack || e)
  $('progress').textContent = '加载失败，请使用启用硬件加速的新版 Chrome 或 Edge。 ' + e.message
})

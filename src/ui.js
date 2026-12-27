import { areaName } from './access.js'
import { radar,formatDistance } from './cartography.js'
import css from './style.css'
import { paints } from './vehicle.js'
import { clamp, PI, sin, cos, angle } from './route.js'
export const $ = (id) => document.getElementById(id)
export const fmt = (t) =>
  t > 0
    ? (Math.floor(t / 60) + '').padStart(2, '0') + ':' + (t % 60).toFixed(3).padStart(6, '0')
    : '--:--.---'
const icon = (p) => '<svg viewBox="0 0 24 24"><path d="' + p + '"/></svg>'
export function layout() {
  let style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  $('ui').innerHTML = `
 <div id="film"></div><div id="vignette"></div>
 <section id="menu">
 <div id="top"><div class="mark"><i></i><i></i><i></i></div><div class="eyebrow">COASTAL DRIVE　 /　 05</div>
 <button class="icon" id="fs" title="全屏 F">${icon('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')}</button>
 <button class="icon" id="explore">路网地图　M</button><button class="icon" id="settings">${icon('M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4v4m4-4v4m1 2v4m4-4v4M6 16v4m4-4v4')} 设置</button></div>
 <div id="wordmark">
 <svg viewBox="0 0 402 82" fill="#fff" aria-label="APEX">
 <g transform="translate(20 1) skewX(-14)">
 <path d="M0 79 32 1H65L96 79H70L64 62H30L37 44H58L48 17 24 79Z"/>
 <path fill-rule="evenodd" d="M101 79V1H169Q190 1 190 21V35Q190 56 169 56H126V79ZM126 20V37H161Q166 37 166 32V25Q166 20 161 20Z"/>
 <path d="M200 1H279V20H225V31H273V48H225V60H279V79H200Z"/>
 <path d="M285 1H315L333 23 353 1H381L347 39 382 79H351L332 55 311 79H282L317 39Z"/>
 </g></svg>
 <div id="edition">暮色海岸<i></i><small>AFTERGLOW</small></div></div>
 <div id="choices">
 <button class="entry primary" id="free">${icon('M9 3 3 21M15 3l6 18M12 4v3m0 4v3m0 4v3')}自由驾驶<span>ENTER　↗</span></button>
 <button class="entry" id="garageEntry">${icon('M2 10 12 3 22 10V21H2ZM6 21V11H18V21M6 15H18M6 18H18')}私人车库<span>G</span></button>
 <button class="entry" id="time">${icon('M20 14a8 8 0 1 0-16 0 8 8 0 1 0 16 0M9 2h6m-3 0v3m7 2 2-2M12 14l3-4')}计时挑战<span>5.88 KM</span></button>
 <button class="entry" id="tour">${icon('M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0')}观景巡航<span>AUTO</span></button>
 </div>
 <div id="bottom"><button id="help"><kbd>H</kbd>驾驶指南</button><div id="model"><strong>VELA <em style="color:var(--gold)">S</em></strong><small>V8　 /　 RWD　 /　 7 SPEED</small></div></div>
 </section>
 <section id="hud" hidden>
 <div id="discovery" hidden></div><div id="mentor" hidden></div><div id="nav" hidden></div><div id="slide" hidden></div><div id="hudtop"><span id="mode"></span><span id="section"></span></div>
 <canvas id="bend" hidden width="416" height="80" role="img"></canvas><div id="race" hidden><div id="timer"></div><div id="split"></div><div id="delta"></div></div>
 <div id="status"></div><canvas width="444" height="396" id="map"></canvas>
 <canvas width="552" height="392" id="meter"></canvas>
 <div id="hint"><span><kbd>C</kbd> 视角</span><span><kbd>Shift</kbd> 氮气</span><span><kbd>M</kbd> 地图</span><span><kbd>P</kbd> 摄影</span><span><kbd>Esc</kbd> 暂停</span></div></section>
 <div id="count" hidden></div><div id="photo" hidden><div id="phint">拖动环绕　滚轮变焦　<kbd>H</kbd>隐藏界面 <button id="save">保存照片</button><button id="closephoto">返回驾驶</button></div></div>
 <div id="dialog" hidden><section class="panel" id="panel"></section></div>
 <div id="fps" hidden></div><div id="notice"></div>`
}
export function dialog(name, body, actions, english = 'APEX　 /　 AFTERGLOW') {
  $('panel').className = 'panel'
  $('panel').scrollTop = 0
  $('dialog').hidden = false
  $('panel').innerHTML =
    '<div class="eyebrow">' +
    english +
    '</div><h2>' +
    name +
    '</h2>' +
    body +
    actions
      .map(
        ([id, t, k], i) =>
          '<button class="choice ' +
          (i === 0 ? 'primary' : '') +
          '" id="' +
          id +
          '">' +
          t +
          '<small>' +
          k +
          '</small></button>',
      )
      .join('')
  for (let [id, , , act] of actions) $(id).onclick = act
}
export function options(settings, profiles, back, reload, volume, paint, environment) {
  const names = ['熔岩橙', '深海蓝', '霜银', '曜石黑', '绯红', '日光黄']
  dialog(
    '驾驶设置',
    `
 <div class="tuning"><section><h3>驾驶与环境</h3><label class="row">画质预设<select id="quality">${profiles.map(({ name, height }, i) => '<option value="' + i + '">' + name + '　·　' + height + 'p</option>').join('')}</select></label>
 <label class="row">社会交通<select id="traffic"><option>关闭</option><option>稀疏</option><option>日常</option><option>繁忙</option></select></label>
 <label class="row">变速箱<select id="trans"><option value="0">自动</option><option value="1">手动</option></select></label>
 <label class="row">时段<select id="period"><option>黄昏</option><option>夜晚</option><option>清晨</option><option>正午</option><option>昼夜循环 · 16 分钟</option></select></label>
 <label class="row">天气<select id="weather"><option>晴朗</option><option>小雨</option><option>大雨</option></select></label>
 <label class="row">前照灯<select id="lamps"><option>自动</option><option>开启</option><option>关闭</option></select></label>
 <div class="row">车身颜色<div>${paints.map((v, i) => '<button class="swatch" title="' + names[i] + '" style="background:#' + v.toString(16).padStart(6, '0') + '"></button>').join('')}</div></div>
 </section><section><h3>声音混合</h3>${['主音量', '引擎与换挡', '轮胎与路面', '氮气、碰撞与鸣笛', '风浪与海鸟', '雨声', '社会车辆'].map((label, i) => '<label class="row">' + label + '<input type="range" id="' + ['volume', 'engine', 'tyres', 'fx', 'ambient', 'rain','roadside'][i] + '" min="0" max="100"><output></output></label>').join('')}</section></div>
 <div class="note">分辨率为渲染上限，随窗口调整。切换画质将重新载入游戏并返回主菜单。${__HD__ ? '当前已载入 4K 素材。' : ''}</div><hr>`,
    [
      [
        'apply',
        '完成',
        'ENTER',
        () => {
          if (settings.q !== +$('quality').value) reload(+$('quality').value)
          else back()
        },
      ],
    ],
  )
  $('quality').value = settings.q
  $('trans').value = +settings.manual
  $('panel').classList.add('wide')
  for (let name of ['period', 'weather', 'lamps', 'traffic']) {
    $(name).selectedIndex = settings[name]
    $(name).onchange = () => {
      settings[name] = $(name).selectedIndex
      environment(name)
    }
  }
  for (let name of ['volume', 'engine', 'tyres', 'fx', 'ambient', 'rain','roadside']) {
    let el = $(name)
    el.value = Math.round(settings[name] * 100)
    el.nextElementSibling.value = el.value
    el.oninput = () => {
      el.nextElementSibling.value = el.value
      volume(el.value / 100, name)
    }
  }
  $('trans').onchange = () => (settings.manual = !!+$('trans').value)

  const swatches = [...document.querySelectorAll('.swatch')]
  swatches.forEach((e, i) => {
    e.classList.toggle('on', i === settings.paint)
    e.onclick = () => {
      paint(i)
      swatches.forEach((b, j) => b.classList.toggle('on', i === j))
    }
  })
}
export function guide(back) {
  let keys = [
    ['W / S', '加速 / 刹车，刹停后松开再按 S 倒车'],
    ['A / D', '转向，方向键也可驾驶'],
    ['空格 / Shift', '手刹漂移 / 氮气加速'],
    ['Q / E', '手动降挡 / 升挡'],
    ['C / B / 1', '切换视角 / 按住回望 / 驾驶舱'],
    ['[　]　或拖动', '车内看左右，− / ＋ 调节座高'],
    ['I / N', '停车点火或熄火 / 按住鸣笛'],
    [',　.　/', '左转灯 / 右转灯 / 双闪，再按关闭'],
    ['Y / O / K', '雨刷 / 远光 / 驾驶手套'],
    ['M / U', '路网地图 / 低速掉头'],
    ['G / J', '车库或导航回家 / 切换路线领航'],
    ['Z', '分岔口引导，按方向键接管'],
    ['T / V / L', '驾驶时切换时段 / 天气 / 前照灯'],
    ['R', '回到路中，计时模式重新发车'],
    ['P / H', '摄影模式 / 隐藏仪表'],
    ['F / F3', '全屏 / 性能显示'],
    ['Esc', '暂停或返回'],
  ]
  dialog(
    '驾驶指南',
    keys.map(([k, v]) => '<div class="row"><kbd>' + k + '</kbd>' + v + '</div>').join('') +
      '<p class="note">地图选 03 松涛双弯，进入漂移练习。Kite R 约 70 km/h，Vela S 约 95 km/h。给油入弯时轻点空格，松手刹，车尾甩出后反向点按方向键，角度变小就松油回正。Kite R 车内可看侧滑角。按 X 重试双弯。</p>',
    [['return', '返回', 'ESC', back]],
  )
}
export function hud(route, net,graph,nav,traffic,prefs) {
  const radarDraw=radar(graph,nav,traffic,prefs)
  let lastDirection
  const map = $('map').getContext('2d'),
    meter = $('meter').getContext('2d')
  const paths = net.roads.map((r) => Array.from({ length: 231 }, (_, i) => r.sample((i * r.length) / 230)))
  let points = paths[0]
  const ice = '#78f7ef',
    white = '#fffefa',
    gold = '#ffbd62'
  function line(g, x, y, X, Y, c, w) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(X, Y)
    g.lineWidth = w
    g.strokeStyle = c
    g.stroke()
  }
  function text(g, x, y, t, size, color = white, align = 'left', font = 'italic 800 ') {
    g.textAlign = align
    g.fillStyle = color
    g.font = font + size + 'px Arial, sans-serif'
    g.fillText(t, x, y)
  }
  // Paint a small cached 2D tile like the other instruments. Avoid an
  // extra filtered browser layer the first time a fast bend is reached.
  const bend = $('bend')
  const cue = bend.getContext('2d')
  function advisoryDraw(left, speed, distance) {
    const label = (left ? '左弯' : '右弯') + '，建议 ' + speed + ' km/h，距离 ' + distance + ' m'
    if (bend.getAttribute('aria-label') === label) return
    bend.setAttribute('aria-label', label)
    cue.clearRect(0, 0, 416, 80)
    cue.fillStyle = '#101922d4'
    cue.fillRect(0, 0, 416, 76)
    cue.fillStyle = gold
    cue.fillRect(0, 76, 416, 4)
    cue.save()
    if (left) {
      cue.translate(80, 0)
      cue.scale(-1, 1)
    }
    cue.lineWidth = 7
    cue.strokeStyle = gold
    cue.beginPath()
    cue.moveTo(23, 59)
    cue.lineTo(23, 36)
    cue.quadraticCurveTo(23, 25, 34, 25)
    cue.lineTo(58, 25)
    cue.moveTo(44, 11)
    cue.lineTo(58, 25)
    cue.lineTo(44, 39)
    cue.stroke()
    cue.restore()
    text(cue, 80, 52, speed + ' km/h', 38, white)
    text(cue, 391, 51, distance + ' m', 29, '#ffe1bf', 'right', '600 ')
  }
  advisoryDraw(false, 120, 100)
  function meterDraw(d) {
    let g = meter
    g.clearRect(0, 0, 552, 392)
    g.lineCap = 'butt'
    let rev = clamp(d.rpm / d.spec.redline)
    // Graduated sweep with the last 1,000 rpm in red.
    for (let j = 0; j <= 52; j++) {
      let a = 2.93 + j * 0.0528,
        x = cos(a),
        y = sin(a),
        t = j % 6 === 0 ? 159 : 146
      line(
        g,
        333 + x * 127,
        218 + y * 127,
        333 + x * t,
        218 + y * t,
        j > 46 ? '#ff6f56' : j / 52 <= rev ? gold : '#ffffff62',
        j % 6 === 0 ? 5 : 3,
      )
    }
    g.beginPath()
    g.arc(333, 218, 118, 2.93, 2.93 + 2.75 * rev)
    g.lineWidth = 7
    g.strokeStyle = rev > 0.925 ? '#ff5d4d' : white
    g.stroke()
    text(g, 431, 248, Math.round(Math.abs(d.speed) * 3.6), 121, white, 'right', 'italic 700 ')
    text(g, 364, 287, 'KM/H', 25, white, 'center')
    text(g, 128, 243, d.gear < 0 ? 'R' : d.gear, 77, gold, 'center')
    text(g, 124, 278, d.manual ? 'MT' : 'AT', 22, white, 'center')
    line(g, 167, 189, 151, 267, '#ffffffa1', 3)
    text(g, 119, 340, 'N₂O', 25, ice, 'center')
    for (let i = 0; i < 26; i++)
      line(g, 160 + i * 10.6, 336, 164 + i * 10.6, 322, d.nitro * 26 > i ? ice : '#fff4', 8.1)
    if (Math.abs(d.slipAngle) > 0.139)
      text(g, 126, 137, Math.round((Math.abs(d.slipAngle) * 180) / PI) + '°', 32, gold, 'center')
  }
  function mapDraw(d, time) {
    let g = map,
      p = route.sample(d.s)
    g.clearRect(0, 0, 444, 396)
    g.lineJoin = g.lineCap = 'round'
    const x = (p) => 112 + p.x * 0.125,
      y = (p) => 215 + p.z * 0.12
    function draw(c, w, last) {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      for (let i = 0; i <= last; i++) g.lineTo(x(points[i % 230]), y(points[i % 230]))
      g.stroke()
    }
    for (let path of paths) {
      points = path
      draw('#09151eb8', 16, 230)
    }
    paths.forEach((path, id) => {
      points = path
      draw(net.current.id === id ? '#fffefa' : '#b6cad4c7', net.current.id === id ? 8 : 6, 230)
    })
    points = paths[0]
    if (time) draw(gold, 8, Math.floor((p.s / route.length) * 230))
    else {
      g.strokeStyle = gold
      g.lineWidth = 8
      g.beginPath()
      for (let s = 0; s < 690; s += 15) {
        let v = route.sample(d.s + s)
        g.lineTo(x(v), y(v))
      }
      g.stroke()
    }
    g.save()
    g.translate(x(p), y(p))
    g.rotate(p.heading + d.yaw)
    g.beginPath()
    g.moveTo(0, -22)
    g.lineTo(16, 16)
    g.lineTo(0, 10)
    g.lineTo(-16, 16)
    g.closePath()
    g.fillStyle = ice
    g.strokeStyle = '#102631'
    g.lineWidth = 6
    g.stroke()
    g.fill()
    g.restore()
    text(
      g,
      50,
      374,
      (p.s / 1000).toFixed(2) + '  /  ' + (net.current.length / 1000).toFixed(2) + ' KM',
      25,
      white,
      'left',
      '600 ',
    )
    text(g, 381, 374, Math.round(p.y) + ' M', 25, white, 'right', '600 ')
  }
  return function (d, mode, t, elapsed, best, hidden, chain) {
    $('hud').hidden = hidden
    if (hidden) return
    const race = mode === 'race'
    $('hint').hidden = t > 12
    const activity=race?'计时挑战':mode==='tour'?'观景巡航':'自由驾驶'
    const region=areaName(net,d)||route.area(d.s)[2]
    if($('mode').textContent!==activity)$('mode').textContent=activity
    if($('section').textContent!==region)$('section').textContent=region
    const instruction=mode==='free'&&nav.event()
    const fork = mode === 'free' && !instruction && net.query(d.s)
    $('nav').hidden = !fork&&!instruction
    if(instruction) {
      const {side,away,text,detail}=instruction
      const arrow=side<0?'↖':side>0?'↗':'↑'
      const dist=away<4?'现在':formatDistance(away)
      const hint=nav.assisted?'领航中'+(nav.waiting?'　'+nav.waiting:''):'按 J 开启领航'
      const label=`<b>${arrow}　${dist}　${text}</b><small>${detail}　<span>${hint}</span></small>`
      if(lastDirection!==label)$('nav').innerHTML=lastDirection=label
    } else lastDirection=''
    if (fork)
      $('nav').textContent =
        (net.chosen ? '引导中  ' : 'Z  驶入  ') +
        (fork.side < 0 ? '↖ ' : '↗ ') +
        fork.exit.code +
        '  ' +
        fork.exit.title +
        '　' +
        Math.ceil(fork.distance) +
        ' m'
    $('slide').hidden = chain.off > 0.68 || chain.duration < 0.18
    if (!$('slide').hidden)
      $('slide').textContent =
        'DRIFT　' + Math.round(chain.dist) + ' m　  ' + chain.duration.toFixed(1) + ' s'
    $('race').hidden = !race
    if (race) {
      $('timer').textContent = fmt(elapsed)
      $('split').textContent =
        'BEST　' + fmt(best) + '　/　' + Math.floor(clamp(d.s / route.length) * 100) + '%'
    }
    // Show a braking reference on approach, never apply the brakes.
    let warn = false
    if (mode !== 'tour' && d.speed > 25) {
      let speed = d.speed,
        look = Math.min(240, speed * 4.2),
        need = 0,
        turn,
        advisory,
        dist
      for (let z = 12; z <= look; z += 9) {
        let k = route.sample(d.s + z).curve
        let v = Math.sqrt(11.2 / Math.max(0.00025, Math.abs(k)))
        if (v < speed * 0.94 && Math.abs(k) > 0.0043) {
          let margin = (speed * speed - v * v) / 21 + speed * 1.28 - z
          if (margin > need) {
            need = margin
            turn = k
            advisory = Math.floor((v * 3.6) / 5) * 5
            dist = z
          }
        }
      }
      if (need > 0) {
        warn = true
        advisoryDraw(turn < 0, advisory, Math.round(dist / 10) * 10)
      }
    }
    if ($('bend').hidden === warn) $('bend').hidden = !warn
    if (!$('meter').hidden) meterDraw(d)
    if(mode==='free')radarDraw(map,d)
    else mapDraw(d, race)
  }
}

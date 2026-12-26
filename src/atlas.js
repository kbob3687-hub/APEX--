import { $, dialog } from './ui.js'
// Local map is projected in the same coordinate system as the roads.
const stops = [
  [0, 0, '落日岬', '沿海起点'],
  [0, 836, '北湾分岔', '体验分流'],
  [0, 1370, '松涛双弯', '漂移练习'],
  [1, 185, '星湾港', '海港街巷'],
  [4, 186, '滨海金融街', '城市夜行'],
  [2, 286, '杉岭天路', '高山折返'],
  [3, 103, '蓝屿高速', '跨海长桥'],
  [0, 5270, '回声隧道', '穿山入海'],
]
export function atlas(net, d, travel, back) {
  let pt = (p) => [+(p.x * 0.178 + 74).toFixed(2), +(p.z * 0.178 + 310).toFixed(2)]
  const lines = net.roads
    .map((r) => {
      let path = ''
      for (let i = 0; i <= 340; i++) path += (i ? ' L' : 'M') + pt(r.sample((i * r.length) / 340))
      return '<path class="route' + r.id + '" d="' + path + '"/>'
    })
    .join('')
  let dots = stops
    .map(([id, s], i) => {
      let [x, y] = pt(net.roads[id].sample(s))
      return (
        '<g id="pin' +
        i +
        '" transform="translate(' +
        x +
        ' ' +
        y +
        ')"><circle r="10"/><text y="3.7">' +
        (i + 1) +
        '</text></g>'
      )
    })
    .join('')
  const here = net.sample(d.s)
  let list = stops
    .map(
      ([id, s, label, type], i) =>
        '<button class="jump" id="jump' +
        i +
        '"><b>0' +
        (i + 1) +
        '</b>' +
        label +
        '<small>' +
        type +
        '</small></button>',
    )
    .join('')
  dialog(
    '暮色海岸　<small>' + (net.total / 1000).toFixed(2) + ' KM</small>',
    '<div class="atlas"><svg viewBox="0 0 440 494"><defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M0 34V0H34" stroke="#ffffff12" fill="none"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/><g stroke="#0b161c" stroke-width="10" stroke-linejoin="round" fill="none">' +
      lines +
      '</g><g fill="none" stroke-width="4" stroke-linejoin="round" stroke="#8297a5" class="paths">' +
      lines +
      '</g><g class="pins">' +
      dots +
      '</g><g transform="translate(' +
      pt(here).join(' ') +
      ') rotate(' +
      (here.heading * 180) / Math.PI +
      ')"><path d="M0 -13L9 9 0 6 -9 9Z" fill="#65ffed" stroke="#112329" stroke-width="2"/></g><text x="24" y="28" fill="#b2cbd3" font-size="11">N ↑</text></svg><section>' +
      list +
      '</section></div><p class="note">点选目的地或按数字键快速抵达。岔路前按 Z 引导驶入，停车按 U 掉头。</p>',
    [['dismiss', '返回', 'M / ESC', back]],
    'EXPLORE　 /　 路网地图',
  )
  const panel = $('panel')
  panel.classList.add('wide')
  panel.querySelector('.paths .route' + net.current.id).setAttribute('stroke', '#ffbd62')
  stops.forEach(([id, s, title], i) => {
    $('pin' + i).onclick = $('jump' + i).onclick = () => travel(id, s, title)
    for (const name of ['pin', 'jump']) {
      $(name + i).onpointerenter = () => {
        $('pin' + i).classList.add('focus')
        $('jump' + i).classList.add('focus')
      }
      $(name + i).onpointerleave = () => {
        $('pin' + i).classList.remove('focus')
        $('jump' + i).classList.remove('focus')
      }
    }
  })
}

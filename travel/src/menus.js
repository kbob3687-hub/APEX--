
import {profile} from './graphics.js'
import {atmospheres,clock} from './light.js'
import {wipeNames} from '../../src/electrics.js'
import {cars} from '../../src/cars.js'
import {paints} from '../../src/vehicle.js'
import {persist} from './journal.js'
import {metre} from './chart.js'
import {$,say,on,note,chosen,icon} from './ui.js'

export const buttons={map:['map','旅行地图','M'],photo:['camera','停车拍照','P'],album:['album','旅行相册','L'],guide:['navigate','路线领航','J'],home:['crest','更换出发地',''],drive:['wheel','继续驾驶','Esc'],settings:['gear','设置',''],help:['info','驾驶操作','?'],credits:['info','地图与素材','']}
export const lights=['自动','常亮','关闭']
export const viewsText=['近距追尾','远距追尾','引擎盖','前保险杠','','驾驶舱']
const shortcut=(a,b)=>`<div class="row">${a}<span>${b.split(' ').map(k=>' <kbd>'+k+'</kbd>').join('')}</span></div>`
const keymap=[
  ['驾驶与视角'],['加速，松开滑行','W ↑'],['刹车，停稳后再按倒车','S ↓'],['左右转向','A D ← →'],['手刹起漂　·　松开后反打','Space'],['氮气加速','Shift'],
  ['切换视角，驾驶舱','C 1'],['向后看，左右观察','B [ ]'],['降挡，升挡','Q E'],['停稳后掉头，救援复位','U R'],
  ['旅途与摄影'],['旅行地图，路线领航','M J'],['停稳打卡，旅行相册','Enter L'],['停车取景，拍照','P Enter'],['镜头切换，构图网格','C G'],['前后左右移动，升降','WASD Q E'],['切换天气，隐藏界面','T H'],
  ['车辆与系统'],['点火或熄火，鸣笛','I N'],['转向灯，双闪',', . /'],['雨刮器，车灯，远光','Y K O'],['全屏，帧率，暂停','F F3 Esc']
]
const volume={master:'总音量',engine:'引擎',tyres:'轮胎',rain:'雨水',ambient:'环境',roadside:'车流与铁路',fx:'车内与碰撞'}
export function menus(app){
  const {p,w,journal}=app,{trav:t,state:s,car}=w,{drive:d}=t
  const body=$('content')
  function pause(){
    const items=['map','guide','photo','album','settings','help','home','credits']
    const road=app.site()?.name||t.q.road.name
    body.innerHTML=`<p>${road}　 /　${d.spec.name}　 /　${metre(journal.startOdo+t.odo)}　总旅程</p>
      <button class="primary wide" data-go="drive">${icon('wheel')}继续驾驶</button><div class="pause">${items.map(k=>{
        const [i,title,key]=buttons[k]
        return `<button data-go="${k}">${icon(i)}${k==='guide'&&t.guided?'退出领航':title}${key?'<kbd>'+key+'</kbd>':''}</button>`
      }).join('')}</div><p>靠左行驶。在景点停车后按 Enter 盖章。领航时轻点任意方向或踏板即可接管。</p>`
  }
  function help(){
    body.innerHTML='<p>本地图采用左侧通行。按 M 选择景点，或点选任意道路设置目的地。领航沿当前路线行驶，遇到列车或红灯会等待。驶入停车位请手动接管。</p>'+
    keymap.map(([label,k])=>k?shortcut(label,k):'<h3>'+label+'</h3>').join('')+
    '<h3>标准手柄</h3><p>左摇杆转向，RT 油门，LT 制动，A 手刹，B 加速，X 切换视角，Y 切换地图，方向键上打卡，下拍照，Start 暂停。地图和相册使用鼠标操作。</p>'
  }
  function credits(){
    body.innerHTML=`<h3>APEX V　 /　 WORLD TOUR　 ・　 01</h3>
    <p>日本　山梨县　富士北麓<br>根据开放地理数据重建部分实地道路。建筑、招牌、铁路运行、道路宽度、停车区与景点的位置有艺术调整。请勿用于现实导航。</p>
    <h3>道路、水系、建筑轮廓</h3>
    <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>　·　ODbL 1.0<br>路网衍生数据库及数据许可见工程 travel 目录。</p>
    <h3>地形与地表</h3>
    <p>produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
    <p>© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. CC BY 4.0.</p>
    <p>Contains modified Copernicus Sentinel data (2023).</p>
    <h3>制作与存档</h3><p>Three.js　 /　 Blender　 /　 APEX V<br>车辆、动力学、声音与自然素材复用暮色海岸。完整清单与许可见随附文件。旅行进度和照片由当前浏览器保存在本机，切换浏览器或移动文件前请导出旅册。</p>`
  }
  function settings(){
    const item=(k,title,names)=>`<label>${title}<select id="set-${k}">${names.map((n,i)=>n?`<option value="${i}" ${p[k]===i?'selected':''}>${n}</option>`:'').join('')}</select></label>`
    const check=(k,title)=>`<label>${title}<input id="set-${k}" type="checkbox" ${p[k]?'checked':''}></label>`
    const range=(k,title,lo=0,hi=1,unit=.01)=>`<label>${title} <b id="read-${k}"></b><input type="range" id="set-${k}" min="${lo}" max="${hi}" step="${unit}" value="${p[k]}"></label>`
    const fixed=Math.abs(d.speed)>.56||t.guided
    body.innerHTML=`
    <h3>画面与世界</h3>${item('q','画质',profile.map(m=>m.name+'　'+m.width+' px'))}
    <button class="primary wide" id="apply" hidden>保存位置并重新载入画质</button>
    ${range('scale','渲染比例',.60,1,.05)}
    ${item('weather','天气',atmospheres.map(o=>o.name))}
    ${range('hour','当地时刻',0,23.98)}${check('auto','时间流动　·　每分钟一小时')}
    ${item('traffic','交通密度',['关闭','舒缓','日常','繁忙'])}
    <h3>车辆${fixed?'　·　请先停稳并退出领航再换车':''}</h3>
    ${item('car','车辆',cars.map(c=>c.name+'　'+c.drive+'　'+c.motor))}
    <label>金属车漆<div class="set">${paints.map((c,i)=>`<button aria-label="${['橙霞','湖蓝','珠银','石墨','朱红','日光'][i]}" id="paint-${i}" style="background:#${c.toString(16).padStart(6,'0')}"></button>`).join('')}</div></label>
    <p id="spec"></p>
    ${check('help','弯道转向辅助')}${check('manual','手动换挡　·　领航时切换自动')}
    ${item('view','驾驶视角',viewsText)}${check('mirror','车内后视镜')}${range('seat','坐姿高度',-.06,.11)}
    ${item('wiper','雨刮器',wipeNames)}${item('lights','前灯',lights)}
    <h3>音量</h3>${Object.entries(volume).map(([k,v])=>range(k,v)).join('')}
    <div class="pair"><button class="secondary" data-go="back">完成</button></div>`
    $('set-car').disabled=fixed
    $('set-q').onchange=e=>{$('apply').hidden=+e.target.value===w.q}
    on('apply',()=>{
      const n=+$('set-q').value
      const url=new URL(location.href)
      app.checkpoint()
      if(!journal.local||!persist({...p,q:n}))return note('当前浏览器禁止存档，无法保留位置')
      url.searchParams.set('q',String(n))
      if(app.playing)url.searchParams.set('resume','1')
      else url.searchParams.set('place',app.depart.id)
      location.replace(url)
    })
    const paint=i=>{
      p.paint=i;car.paint(i)
      for(let j=0;j<paints.length;j++)chosen('paint-'+j,j===i)
      say('spec',d.spec.kw+' kW　·　'+d.spec.mass+' kg　'+d.spec.detail)
      persist(p);app.dirty=true
    }
    paint(p.paint)
    for(let i=0;i<paints.length;i++)on('paint-'+i,()=>paint(i))
    for(const k of Object.keys(p)){
      const field=$('set-'+k)
      if(!field||k==='q')continue
      const read=()=>{
        const m=$('read-'+k)
        if(m)m.textContent=k==='hour'?clock(p.hour):k==='seat'?Math.round(p.seat*100)+' cm':Math.round(p[k]*100)+'%'
      }
      read()
      field.oninput=()=>{
        const v=p[k]=field.type==='checkbox'?field.checked:+field.value
        read()
        if(k==='car'&&!fixed){
          d.model=v;car.use(v)
          const spot=t.pose()
          t.teleport(spot.x,spot.z,d.yaw,t.q.edge,false)
          t.hold=true
          paint(cars[v].colour)
        }
        if(k==='traffic')w.traffic.sim.set(v)
        if(k==='scale')w.resize(innerWidth,innerHeight,v)
        if(k==='hour'||k==='weather')s[k]=v
        if(k==='view')car.cut()
        app.settings()
        persist(p);app.dirty=true
      }
    }
  }
  return function open(screen){
    say('heading',screen==='pause'?'暂停驾驶':buttons[screen][1])
    const fill=({pause,settings,help,credits})[screen]
    fill()
    body.scrollTop=0
  }
}

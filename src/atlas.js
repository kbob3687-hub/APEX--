import { $, dialog } from './ui.js'
import { places, plan } from './journey.js'
import { chartData,drawChart,drawRoute,dot,marker,formatDistance } from './cartography.js'
import { playerPose } from './traffic.js'
import { clamp } from './route.js'

const groups=[
  ['星湾街区',[8,9,10,11,12,13,4,3]],
  ['海岸与群山',[14,5,16,6,7,0,15,1,2]]
]
const cityID=id=>id>=8&&id<=13
export function atlas(graph,d,nav,prefs,{travel,route,garage,cancel,back}) {
  const data=chartData(graph)
  const {pins,extent}=data
  const here=playerPose(graph.net,d)
  const order=here.road===4?groups:[groups[1],groups[0]]
  const list=order.map(([name,ids])=>'<h4>'+name+'</h4>'+ids.map(id=>{
    const p=places[id], known=prefs.found.includes(id)
    return `<button id="jump${id}" class="destination${known?' visited':''}"><span>${String(id+1).padStart(2,'0')}</span>${p.name}<small>${p.area}</small></button>`
  }).join('')).join('')
  dialog('暮色海岸',`
    <div id="mapHead"><div>已发现　<strong>${prefs.found.length}</strong> / ${pins.length}</div>
      <button id="dismiss" title="关闭地图">返回　<kbd>Esc</kbd></button></div>
    <div id="atlas">
      <div id="chart">
        <canvas id="plot" aria-label="暮色海岸路网地图，可缩放和拖动"></canvas>
        <div id="zoom"><button title="缩小" id="zoomOut">−</button><button title="放大" id="zoomIn">＋</button><button id="locate">我的位置</button><button id="streets">街区</button><button id="all">全图</button></div>
        <div id="north">▲<br>N</div>
        <div id="legend">滚轮缩放　拖动查看　点选目的地</div>
      </div>
      <aside><div id="destList">${list}</div>
        <div id="destInfo"><span id="dist"></span><strong id="placeName"></strong>
          <p id="itinerary"></p>
          <button id="navigate"></button>
          <div id="alternatives"><button id="jumpNow">快速抵达</button><button id="pickCar">进入车库</button><button id="cancelRoute">结束导航</button></div>
        </div>
      </aside>
    </div>`,[], 'APEX　 /　 世界地图')
  $('panel').classList.add('explorer')
  const canvas=$('plot'),g=canvas.getContext('2d')
  let selected=nav.active?nav.path.destination.id:here.road===4?8:14
  let preview,guide,scale=1,x=0,z=0,base=0,W,H,ratio,hit=[],press=null
  const street=pins[9]
  const mapX=v=>W/2+(v-x)*scale,mapY=v=>H/2+(v-z)*scale
  function resize(reset=false){
    const rect=canvas.getBoundingClientRect()
    W=rect.width;H=rect.height
    if(W<1||H<1)return
    ratio=clamp(window.devicePixelRatio,1,2)*1.2
    canvas.width=Math.round(W*ratio)
    canvas.height=Math.round(H*ratio)
    const before=base||1
    base=Math.min(W/(extent[2]-extent[0]+348),H/(extent[3]-extent[1]+290))
    scale*=base/before
    if(reset)overview()
    else render()
  }
  function overview() {
    scale=base
    x=(extent[0]+extent[2])*.5
    z=(extent[1]+extent[3])*.5
    render()
  }
  function town(){
    x=street.wx+50;z=street.wz-14
    scale=Math.min(W/410,H/480)
    render()
  }
  function render(){
    if(!W||!H)return
    x=clamp(x,extent[0]-75,extent[2]+75)
    z=clamp(z,extent[1]-75,extent[3]+75)
    const city=scale>base*3.73
    g.setTransform(ratio,0,0,ratio,0,0)
    g.fillStyle='#112c39'
    g.fillRect(0,0,W,H)
    g.save()
    g.translate(W/2,H/2)
    g.scale(scale,scale);g.translate(-x,-z)
    drawChart(g,data,scale)
    const grid=scale>.95?50:scale>.39?100:250
    g.strokeStyle='#d6ece617';g.lineWidth=.91/scale
    g.beginPath()
    for(let a=-4500;a<4500;a+=grid){g.moveTo(-4600,a);g.lineTo(4600,a);g.moveTo(a,-4600);g.lineTo(a,4600)}
    g.stroke()
    if(preview)drawRoute(g,preview,scale,guide?nav.cursor.index:0)
    g.restore()
    g.textAlign='center'
    g.textBaseline='middle'
    if(!city){
      g.font='600 13px "Microsoft YaHei UI", sans-serif'
      for(const [label,X,Y] of [['星 湾 港',242,-1462],['松 涛 岭',705,-615],['白 帆 湾',-252,-375],['蓝 屿 海 峡',173,749],['杉 岭',1472,-42]]){
        g.fillStyle='#add6d47a';g.fillText(label,mapX(X),mapY(Y))
      }
    }
    const r=clamp(W*.019,11,16)
    hit=[]
    function pin(p) {
      const a=mapX(p.wx),b=mapY(p.wz)
      const active=p.id===selected,found=prefs.found.includes(p.id)
      if(!active&&!city&&cityID(p.id)&&p.id!==8)return
      if(a<-20||a>W+20||b<-20||b>H+20)return
      if(!active&&hit.some(t=>Math.hypot(t.a-a,t.b-b)<r*1.65))return
      hit.push({a,b,id:p.id})
      const colour=active?'#ffbc61':found?'#72eee7':'#e2ecec'
      if(active)dot(g,a,b,r+6,'#ffbc614a',colour,1)
      dot(g,a,b,active?r+1:r,active?colour:'#12242e',active?'#372f28':colour,1.5)
      g.fillStyle=active?'#14222b':colour
      g.font='bold '+r*.98+'px "Segoe UI", Arial'
      g.fillText(String(p.id+1).padStart(2,'0'),a,b+.2)
    }
    pins.forEach(p=>{if(p.id!==selected)pin(p)})
    pin(pins[selected])
    marker(g,mapX(here.wx),mapY(here.wz),here.heading,r)
    const unit=grid*scale
    g.fillStyle='#d1e2e5';g.textAlign='left';g.font='11px "Segoe UI", Arial'
    g.fillText(grid+' m',20,H-36)
    g.fillRect(20,H-25,unit,2)
    g.fillRect(20,H-29,2,4);g.fillRect(20+unit-2,H-29,2,4)
  }
  function select(id,focus=true){
    const p=pins[id]
    selected=id
    guide=nav.active&&id===nav.path.destination.id
    preview=guide?nav.path:plan(graph,here,places[id])
    const distance=guide?preview.distance-nav.cursor.distance:preview?.distance
    const close=Math.hypot(here.wx-p.wx,here.wz-p.wz)<12
    $('dist').textContent=close?'已到达':preview?formatDistance(distance):'请先驶回公路'
    $('placeName').textContent=p.name
    const codes=preview?.route.map(e=>e.r.code).filter((a,i,t)=>i===0||a!==t[i-1])
    $('itinerary').textContent=close?p.area:guide&&preview.scenic?'山海之旅　经跨海长桥、隧道与海岸':preview?.uTurn?'从当前位置掉头':codes?.join('　›　')||p.area
    $('navigate').disabled=!preview||close
    $('navigate').textContent=guide?'继续导航':close?'已在附近':'开始导航'
    $('navigate').onclick=()=>guide?back():route(places[id])
    $('jumpNow').textContent=id===2?'漂移练习':'快速抵达'
    $('jumpNow').onclick=()=>travel(places[id])
    $('pickCar').hidden=id!==8
    $('cancelRoute').hidden=!nav.active
    for(const pt of pins)$('jump'+pt.id).setAttribute('aria-pressed',pt.id===id?'true':'false')
    const btn=$('jump'+id)
    if(focus||btn.offsetTop-$('destList').offsetTop>$('destList').clientHeight*.92)btn.scrollIntoView({block:'center'})
    if(focus){
      if(cityID(id)&&scale<base*3.73)town()
      else if(mapX(p.wx)<28||mapX(p.wx)>W-28||mapY(p.wz)<50||mapY(p.wz)>H-30){
        if(cityID(id))town()
        else overview()
      }
    }
    render()
  }
  function zoom(delta,px=W*.5,py=H*.5){
    const k=clamp(scale*delta,base*.84,base*23)
    x+=(px-W/2)*(1/scale-1/k)
    z+=(py-H/2)*(1/scale-1/k)
    scale=k
    render()
  }
  function pick(e){
    return hit.slice().reverse().find(p=>Math.hypot(p.a-e.offsetX,p.b-e.offsetY)<18)
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    press={x,z,px:e.offsetX,py:e.offsetY,hold:false}
  }
  canvas.onpointermove=e=>{
    if(!press){canvas.style.cursor=pick(e)?'pointer':'grab';return}
    const a=e.offsetX-press.px,b=e.offsetY-press.py
    if(Math.hypot(a,b)<4&&!press.hold)return
    press.hold=true
    canvas.style.cursor='grabbing'
    x=press.x-a/scale;z=press.z-b/scale
    render()
  }
  canvas.onpointerup=e=>{
    if(press&&!press.hold){
      const p=pick(e)
      if(p)select(p.id)
    }
    press=null
    canvas.style.cursor='grab'
  }
  canvas.onlostpointercapture=()=>{press=null}
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0017),e.offsetX,e.offsetY)}
  canvas.ondblclick=e=>zoom(1.9,e.offsetX,e.offsetY)
  $('zoomIn').onclick=()=>zoom(1.47)
  $('zoomOut').onclick=()=>zoom(1/1.47)
  $('locate').onclick=()=>{x=here.wx;z=here.wz;scale=base*6;render()}
  $('streets').onclick=town
  $('all').onclick=overview
  $('pickCar').onclick=garage
  $('dismiss').onclick=back
  $('cancelRoute').onclick=cancel
  for(const p of pins)$('jump'+p.id).onclick=()=>select(p.id)
  resize(true)
  select(selected,cityID(selected))
  const observer=new ResizeObserver(()=>{if(!canvas.isConnected||$('dialog').hidden)observer.disconnect();else resize()})
  observer.observe(canvas)
}

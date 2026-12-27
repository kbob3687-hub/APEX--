import { cars } from './cars.js'
import { paints } from './vehicle.js'
import { $ } from './ui.js'
import { clamp } from './route.js'

const names=['熔岩橙','深海蓝','霜银','曜石黑','绯红','日光黄']
export function showroom(prefs,activate,leave,exit) {
  const wrap=document.createElement('section')
  wrap.id='showroom'
  wrap.hidden=true
  wrap.innerHTML=`
    <div id="booth"></div>
    <div id="pitHead"><div class="mark"><i></i><i></i><i></i></div><b>私人车库</b>
      <span id="rotateHint">拖动环绕　滚轮变焦</span>
      <button id="exitGarage">主菜单　<kbd>Esc</kbd></button>
    </div>
    <div id="sheet">
      <div id="specType"></div>
      <h1 id="specName"></h1>
      <div id="specs"></div>
      <p id="tuningNote"></p>
      <div id="paintRow">${paints.map((p,i)=>`<button aria-label="${names[i]}" style="--paint:#${p.toString(16).padStart(6,'0')}" title="${names[i]}"></button>`).join('')}<span id="coatName"></span></div>
      <button id="depart" class="entry primary">山海之旅<span>ENTER</span></button>
      <button id="localDrive" class="entry">街区自由驾驶<span>W</span></button>
      <div id="voyage">经星湾港、隧道与海岸，前往天际观景台</div>
    </div>
    <div id="fleet">
      <button id="prevCar" title="上一辆车">‹</button>
      ${cars.map((p,i)=>`<button class="bay" id="bay${i}"><span>${p.name}</span><small>${p.type}</small></button>`).join('')}
      <button id="nextCar" title="下一辆车">›</button>
    </div>`
  $('ui').appendChild(wrap)
  const orbit={a:2.19,h:1.34,r:7.13,fov:38.5,offset:.127}
  const swatches=Array.from($('paintRow').querySelectorAll('button'))
  function refresh(id,paint=prefs.coats[id]){
    const p=cars[id]
    activate(id,paint)
    $('specType').textContent=p.type
    $('specName').textContent=p.name
    $('specs').innerHTML=`<span>${p.motor}<small>${p.speed} 速</small></span><span>${p.drive}<small>${p.drive==='RWD'?'后轮驱动':'四轮驱动'}</small></span><span>${p.kw}<small>kW</small></span><span>${p.mass}<small>kg</small></span>`
    $('tuningNote').textContent=p.detail
    $('coatName').textContent=names[paint]
    for(const [i,b] of swatches.entries())b.setAttribute('aria-pressed',i===paint?'true':'false')
    for(let i=0;i<cars.length;i++)$('bay'+i).setAttribute('aria-pressed',i===id?'true':'false')
  }
  for(const [i,b] of swatches.entries())b.onclick=()=>refresh(prefs.car,i)
  for(let i=0;i<cars.length;i++)$('bay'+i).onclick=()=>refresh(i)
  $('prevCar').onclick=()=>refresh((prefs.car+cars.length-1)%cars.length)
  $('nextCar').onclick=()=>refresh((prefs.car+1)%cars.length)
  $('depart').onclick=()=>leave(true)
  $('localDrive').onclick=()=>leave(false)
  $('exitGarage').onclick=exit
  const pad=$('booth')
  pad.onpointerdown=e=>pad.setPointerCapture(e.pointerId)
  pad.onpointermove=e=>{
    if(!pad.hasPointerCapture(e.pointerId))return
    orbit.a-=e.movementX*.006
    orbit.h=clamp(orbit.h+e.movementY*.012,.34,3.18)
  }
  pad.onwheel=e=>{e.preventDefault();orbit.fov=clamp(orbit.fov+Math.sign(e.deltaY)*1.8,25,49)}
  return {
    orbit,
    show(open) {
      wrap.hidden=!open
      if(open)refresh(prefs.car)
    },
    press(k) {
      if(k==='Escape')exit()
      if(k==='ArrowLeft'||k==='KeyA')$('prevCar').click()
      if(k==='ArrowRight'||k==='KeyD')$('nextCar').click()
      if(k==='ArrowUp'||k==='ArrowDown')refresh(prefs.car,(prefs.paint+paints.length+(k==='ArrowUp'?-1:1))%paints.length)
      if(/^Digit[1-4]$/.test(k))refresh(Number(k[5])-1)
      if(k==='Enter')leave(true)
      if(k==='KeyW')leave(false)
    }
  }
}

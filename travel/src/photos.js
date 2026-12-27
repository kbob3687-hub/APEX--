
import {saveFrame,download} from './journal.js'
import {atmospheres,clock} from './light.js'
import {lens} from './world.js'
import {rad,clamp,azimuth} from './region.js'
import {origin} from './chart.js'
import {fuji} from './places.js'
import {$,show,on,chosen,icon,say,note,escapeText,seal,dateOf} from './ui.js'

export function photography(app){
  const {w,journal}=app,{state:s,trav:t,map,renderer}=w
  const cv=renderer.domElement
  let entering,current,hold,grid=false,hidden=false,busy=false
  const detail=()=>({
    place:app.site()?.name||t.q.road.name,
    caption:dateOf(Date.now()),clock:clock(s.hour),
    sky:atmospheres[s.weather].name,coord:origin(map,t.pose()),
    car:t.drive.spec.name
  })
  function initial(scenic){
    const p=t.pose(),site=app.site(),def=site||{lens:azimuth(fuji.x-p.x,fuji.z-p.z)/rad,zoom:32}
    const o=s.orbit=lens(def)
    if(!scenic){
      Object.assign(o,{scenic:false,a:.43,h:1.39,r:7.9,fov:38,shift:.049})
      if(t.q.road.tunnel(t.q.s)>.05)o.a=.19
      if(site?.id==='honcho')Object.assign(o,{a:-.055,r:8.8,fov:31,shift:.076})
    }else if(!site)o.pitch=.063
    else if(site.id==='panorama'){o.pitch=.024;o.fov=30}
    else if(['forest','station','mikuni'].includes(site.id))o.pitch=.045
    s.ev=0
    sync(true)
  }
  function sync(reset=false){
    const o=s.orbit
    chosen('carShot',!o.scenic);chosen('landShot',o.scenic)
    $('fov').value=o.fov;$('solar').value=s.hour;$('ev').value=s.ev
    const ratio=cv.width/cv.height
    const focal=Math.round(18/ratio/Math.tan(o.fov*.5*rad))
    say('exif',focal+' mm　'+(s.ev>0?'+':'')+s.ev.toFixed(1)+' EV　　'+clock(s.hour)+'　'+atmospheres[s.weather].name)
    app.dirty=true
    if(reset)w.car.cut()
  }
  function toggle(){
    hidden=!hidden
    show('photoControls',!hidden);show('thirds',!hidden&&grid)
  }
  function open(){
    if(entering)return
    t.disengage();t.hold=true
    t.drive.speed=0
    entering={hour:s.hour,weather:s.weather}
    current=detail()
    say('photoName',current.place)
    say('photoPosition',current.coord+'　  /　  '+Math.round(t.q.y)+' m')
    s.mode=4;s.ev=0;s.back=false
    hold=null;hidden=false
    show('photoControls');show('thirds',grid)
    initial(false)
  }
  function close(){
    if(!entering)return
    s.mode=app.p.view
    Object.assign(s,entering,{ev:0})
    hold=entering=undefined
    w.car.cut()
    app.dirty=true
  }
  function tick(dt,has){
    if(!entering||app.screen!=='photo')return
    const axis=(a,b)=>Number(has(a))-Number(has(b))
    const dx=axis('KeyD','KeyA')+axis('ArrowRight','ArrowLeft')
    const f=axis('KeyW','KeyS')+axis('ArrowUp','ArrowDown')
    const dy=axis('KeyE','KeyQ')
    if(!dx&&!f&&!dy)return
    const o=s.orbit,k=dt*(has('ShiftLeft')?2.9:1)
    if(o.scenic){
      const ss=Math.sin(o.yaw),c=Math.cos(o.yaw)
      o.dx=clamp(o.dx+(ss*f+c*dx)*k*5,-34,34)
      o.dz=clamp(o.dz+(-c*f+ss*dx)*k*5,-34,34)
      o.lift=clamp(o.lift+dy*k*3,.36,25)
    }else{
      o.r=clamp(o.r-f*k*4,3.6,18)
      o.a+=dx*k
      o.h=clamp(o.h+dy*k*3,.25,10)
    }
    app.dirty=true
  }
  cv.addEventListener('pointerdown',e=>{
    if(app.screen!=='photo')return
    cv.setPointerCapture(e.pointerId)
    hold={id:e.pointerId,x:e.clientX,y:e.clientY,o:{...s.orbit}}
  })
  cv.addEventListener('pointermove',e=>{
    if(!hold||e.pointerId!==hold.id||app.screen!=='photo')return
    const scale=hold.o.fov*rad/innerHeight
    const dx=(e.clientX-hold.x)*scale,dy=(e.clientY-hold.y)*scale
    const o=s.orbit
    if(o.scenic){
      o.yaw=hold.o.yaw-dx
      o.pitch=clamp(hold.o.pitch+dy,-1.52,1.52)
    }else{
      o.a=hold.o.a+dx*3.1
      o.shift=clamp(hold.o.shift+dy,-.37,.37)
    }
    app.dirty=true
  })
  cv.onpointerup=cv.onpointercancel=()=>{hold=null}
  cv.onwheel=e=>{
    if(app.screen!=='photo')return
    e.preventDefault()
    s.orbit.fov=clamp(s.orbit.fov*Math.exp(clamp(e.deltaY,-130,130)*.0011),14,94)
    sync()
  }
  const shutter=async()=>{
    if(busy||app.screen!=='photo')return
    busy=true
    const meta={...detail(),camera:s.orbit.scenic?'风景':'环绕',fov:s.orbit.fov,ev:s.ev}
    const W=cv.width,H=cv.height
    try{
      // One exposure at native or higher resolution. Read the WebGL back
      // buffer inside this task, before the browser has a chance to clear it.
      const factor=Math.max(1,Math.min([1440,1920,2880,4096][w.q]/W,[1050,1440,2048,3072][w.q]/H))
      w.resize(W*factor,H*factor,s.scale,true)
      w.draw(0,true)
      const frame=saveFrame(cv)
      meta.width=cv.width;meta.height=cv.height
      w.resize(W,H,s.scale,true);w.draw(0)
      $('photo').classList.add('shot')
      setTimeout(()=>$('photo').classList.remove('shot'),320)
      const row=await journal.put(await frame,meta)
      app.tallies()
      if(app.screen==='album')app.albums.paint()
      note(journal.ram.has(row.id)?'当前照片仅暂存，请在退出前导出':'已收入旅行相册　·　'+meta.width+' × '+meta.height)
    }catch(e){
      w.resize(innerWidth,innerHeight)
      note('照片未保存　'+e.message)
    }finally{busy=false;app.dirty=true}
  }
  const lines=()=>{grid=!grid;show('thirds',grid&&!hidden);chosen('gridBtn',grid)}
  on('carShot',()=>initial(false));on('landShot',()=>initial(true))
  on('gridBtn',lines);on('resetShot',()=>initial(s.orbit.scenic))
  on('shutter',shutter)
  $('fov').oninput=e=>{s.orbit.fov=+e.target.value;sync()}
  $('ev').oninput=e=>{s.ev=+e.target.value;sync()}
  $('solar').oninput=e=>{s.hour=+e.target.value;sync()}
  return {open,close,tick,sync,toggle,lines,shutter,initial,detail,get active(){return !!entering}}
}

export function collection(app){
  const {w,journal}=app,box=$('collection')
  const list=w.map.places
  let tab='photos',selected=null,negative=null,file=null,urls=[],arm,job=false
  function clear(){
    closeViewer()
    for(const u of urls)URL.revokeObjectURL(u)
    urls=[]
    box.replaceChildren()
  }
  function paint(view=tab){
    clear();tab=view
    const marks=journal.trip.marks,photos=journal.photos,book=view==='passport'
    chosen('photos',!book);chosen('passport',book)
    const n=Object.keys(marks).length
    const tag=book?`收集进度　${n} / ${list.length}`:`${photos.length} 张照片`
    const help=book?'选择纪念章，在地图查看位置':journal.ram.size||!journal.db?'临时存储中　·　请及时导出照片':'保存在此浏览器　·　迁移前请导出'
    box.innerHTML=`<div class="census"><b>${tag}</b><span>${help}</span></div>`
    if(book){
      const grid=document.createElement('div')
      grid.className='seals'
      for(let i=0;i<list.length;i++){
        const v=list[i],m=marks[v.id]
        const cell=document.createElement('button')
        cell.innerHTML=seal(v,i,m)+`<span>${v.name}</span><small>${m?dateOf(m.when)+'　 /　'+escapeText(m.clock):'未打卡'}</small>`
        cell.onclick=()=>{app.pin=v;app.go('map')}
        grid.append(cell)
      }
      box.append(grid)
    }else if(!photos.length){
      box.insertAdjacentHTML('beforeend',`<div class="empty">${icon('camera')}<h3>拍下第一张旅途照片</h3><p>停车后按 P 取景，按 Enter 拍照。</p><button id="photoTrip" class="primary">${icon('map')}去看旅行地图</button></div>`)
      on('photoTrip',()=>app.go('map'))
    }else{
      const grid=document.createElement('div')
      grid.className='prints'
      for(let i=0;i<photos.length;i++){
        const row=photos[i],u=URL.createObjectURL(row.preview)
        urls.push(u)
        const b=document.createElement('button')
        b.innerHTML=`<img loading="lazy" src="${u}" alt=""><div><b>${escapeText(row.place)}</b><small>${escapeText(row.clock)}　${escapeText(row.sky)}</small></div>`
        b.onclick=()=>openViewer(i)
        grid.append(b)
      }
      box.append(grid)
    }
    box.scrollTop=0
    $('export').disabled=job||!photos.length&&!n
  }
  function closeViewer(){
    if(negative)URL.revokeObjectURL(negative)
    negative=file=selected=null
    $('original').removeAttribute('src')
    show('viewer',false)
    say('remove','删除')
    clearTimeout(arm);arm=0
  }
  async function openViewer(i){
    const photos=journal.photos,n=photos.length
    closeViewer()
    if(!n)return
    const row=selected=photos[(i+n)%n]
    say('caption',row.place+'　/　'+row.caption)
    say('metadata',row.clock+'　'+row.sky+'　·　'+row.car+'　·　'+row.coord+'　·　'+row.width+' × '+row.height)
    show('viewer')
    $('download').disabled=true
    try{
      const b=await journal.original(row.id)
      if(selected!==row)return
      if(!b)throw Error('找不到原片')
      file=b
      $('original').src=negative=URL.createObjectURL(b)
      $('download').disabled=false
    }catch(e){closeViewer();note(e.message)}
  }
  const flip=dir=>{if(selected)openViewer(journal.photos.indexOf(selected)+dir)}
  on('photos',()=>paint('photos'));on('passport',()=>paint('passport'))
  on('closeViewer',closeViewer);on('older',()=>flip(-1));on('newer',()=>flip(1))
  on('download',()=>{if(file)download(file,journal.name(selected))})
  on('remove',async()=>{
    if(!selected)return
    if(!arm){
      say('remove','确认删除')
      arm=setTimeout(()=>{arm=0;say('remove','删除')},3800)
      return
    }
    try{
      const row=selected
      await journal.remove(row.id)
      app.tallies()
      if(app.screen==='album'){paint();note('已删除照片')}
    }catch(e){note(e.message)}
  })
  on('export',async()=>{
    if(job)return
    job=true;$('export').disabled=true
    note('正在整理原片和纪念章…',30000)
    try{await journal.export();note('已生成包含原片和相册网页的 ZIP')}
    catch(e){note('旅册导出失败　'+e.message)}
    finally{job=false;$('export').disabled=false}
  })
  return {paint,clear,flip,closeViewer,get viewing(){return !!selected}}
}

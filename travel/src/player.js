
import {rad,clamp,point,sq} from './region.js'
import {Journal,persist,saveTrip} from './journal.js'
import {routeDesk} from './atlas.js'
import {num,metre} from './chart.js'
import {collection,photography} from './photos.js'
import {hud} from './hud.js'
import {menus} from './menus.js'
import {controls} from './controls.js'
import {soundtrack} from './sound.js'
import {atmospheres} from './light.js'
import {lens} from './world.js'
import {$,show,say,on,icon,note,seal,fillIcons} from './ui.js'

const sections=['home','drive','map','photo','album','overlay']
const hero={
  panorama:[-3,14,218,-.585,1.72,10.62,31,.066],
  oishi:[-3,40,158,-.46,1.47,10.98,28,.053],
  nagaike:[-2,7,213,-.46,1.64,11,29,.067],
  honcho:[0,0,0,.027,1.38,9.5,29,.078]
}
function saved(map,v){
  return v&&map.edges[v.edge]&&[v.x,v.z,v.h,v.hour,v.weather,v.day].every(Number.isFinite)&&
    Math.abs(v.x)<18000&&Math.abs(v.z)<18000&&Number.isInteger(v.weather)&&atmospheres[v.weather]&&
    map.surface(v.x,v.z,v.edge).gap<1.1?v:null
}
export async function player(w,p,params,journal){
  const {trav:t,state:s,car,map}=w,{drive:d,nav}=t,sys=car.sys
  const sites=map.places,find=id=>sites.find(v=>v.id===id)
  const stack=[]
  const app={w,p,journal,depart:find(params.place)||find('panorama'),screen:'',hidden:false,playing:false,dirty:true}
  let checkpointAt=0,homeTime=0,stampTimer,initialAngle=0
  const closest=(x,z,near=true)=>{
    let dist=Infinity,who=null
    for(const v of sites){
      const a=sq(v.x-x,v.z-z)
      if((!near||a<v.radius*v.radius)&&a<dist){who=v;dist=a}
    }
    return who
  }
  app.site=()=>closest(d.x,-d.s)
  journal.startOdo=Number.isFinite(journal.trip.distance)?journal.trip.distance:0
  app.checkpoint=()=>{
    if(!app.playing)return
    const snapshot=app.camera.active?{hour:s.hour,weather:s.weather}:null
    if(snapshot){s.hour=p.hour;s.weather=p.weather}
    journal.checkpoint(w)
    if(snapshot)Object.assign(s,snapshot)
    checkpointAt=t.seconds
  }
  app.tallies=()=>{
    const marks=Object.keys(journal.trip.marks).length
    say('stampCount',marks+' / '+sites.length)
    say('tally',journal.photos.length||'')
    const v=saved(map,journal.trip.save)
    show('continue',!!v)
    if(v)$('continue').innerHTML=icon('route')+'继续上次旅程　·　'+(closest(v.x,v.z)?.name||map.edges[v.edge].name)
  }
  app.settings=()=>{
    sys.wiper=p.wiper;sys.seat=p.seat;sys.gloves=p.gloves
    t.help=p.help;d.manual=p.manual&&!t.guided
    s.lights=p.lights;s.mirror=p.mirror;s.auto=p.auto
    if(app.screen==='drive')s.mode=p.view
    app.audio.apply(p)
  }
  function preview(){
    const dest=app.depart,h=hero[dest.id]
    w.snap(dest)
    s.mode=4;s.ev=0;s.back=false
    let o=s.orbit={...lens(dest),scenic:false,r:9.2,h:1.42,fov:33,a:.095,offset:.154,shift:.058}
    if(h){
      const [u,v,head,a,height,r,fov,shift]=h
      if(dest.lot&&v){
        const pos=point(dest.lot.p,u,v*dest.lot.sign)
        t.teleport(pos.x,pos.z,head*rad,dest.edge)
      }
      Object.assign(o,{a,h:height,r,fov,shift})
    }
    homeTime=0;initialAngle=o.a
    say('placeTitle',dest.name)
    say('departure','出发地　 /　 '+num(sites.indexOf(dest)+1))
    app.tallies()
    w.car.cut()
    app.dirty=true
  }
  app.departure=inc=>{
    app.depart=sites[(sites.indexOf(app.depart)+inc+sites.length)%sites.length]
    preview()
  }
  function enter(screen){
    if(!screen)return
    const old=app.screen
    if(old===screen)return
    if(old==='album')app.albums.clear()
    if(old==='photo'&&screen!=='album')app.camera.close()
    if(screen==='drive'||screen==='home'||screen==='map'&&app.camera.active){
      app.camera.close()
      if(screen==='map')stack.splice(0,stack.length,'drive')
    }
    if(old==='drive')app.checkpoint()
    if(old==='home'&&screen==='map'){w.snap(app.depart);s.mode=p.view}
    app.input.clear()
    const active=document.activeElement
    if(active&&active!==document.body)active.blur()
    app.screen=screen;app.hidden=false
    if(screen!=='drive')app.audio.pause()
    show('stampPopup',false)
    note('')
    document.body.dataset.screen=screen
    const page=sections.includes(screen)?screen:'overlay'
    for(const k of sections)show(k,k===page)
    show('mast',screen==='home');show('source',screen==='drive'||screen==='home')
    app.dirty=true;elapsed=0;lag=0
    switch(screen){
      case 'home':
        if(app.playing)app.checkpoint()
        app.playing=false
        preview()
        break
      case 'drive':
        app.playing=true
        s.mode=p.view;s.back=false;s.ev=0
        app.settings()
        w.car.cut()
        app.audio.start()
        app.hud.update(1)
        app.checkpoint()
        break
      case 'map':app.desk.open();break
      case 'photo':app.camera.open();break
      case 'album':app.albums.paint();break
      default:app.menu(screen)
    }
  }
  app.back=()=>{
    if(app.screen==='album'&&app.albums.viewing)return app.albums.closeViewer()
    if(app.screen==='drive')return app.go('pause')
    if(app.screen==='home')return
    enter(stack.pop()||(app.playing?'drive':'home'))
  }
  app.go=(screen,top=false)=>{
    if(screen==='full'){
      const action=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.()
      action?.catch(()=>note('全屏不可用，请按 F11'))
      return
    }
    if(screen==='back')return app.back()
    if(screen==='guide'){
      if(!nav.goal)return app.go('map')
      app.go('drive',true);app.guide();return
    }
    if(screen===app.screen)return
    if(screen==='photo'){
      if(!app.playing)return note('出发后停车即可取景')
      if(Math.abs(d.speed)>.56)return note('先刹车停稳，再按 P 取景')
      if(app.camera.active&&app.screen==='album')return app.back()
      if(app.screen==='pause'||app.screen==='map'){stack.length=0;stack.push('drive');return enter(screen)}
      if(app.screen!=='drive')return
    }
    if(screen==='drive'||screen==='home'||top)stack.length=0
    else if(stack.at(-1)===screen)return app.back()
    else stack.push(app.screen)
    enter(screen)
  }
  app.start=()=>{
    w.snap(app.depart)
    t.hold=true
    app.go('drive',true)
    note('靠左行驶　·　W 加速　M 地图　P 取景',4000)
  }
  app.resume=()=>{
    const v=saved(map,journal.trip.save)
    if(!v){note('未找到上次的行驶位置');return}
    t.seconds=v.day
    t.teleport(v.x,v.z,v.h,v.edge)
    s.hour=p.hour=v.hour;s.weather=p.weather=v.weather
    t.hold=true
    let goal=find(v.goal)
    if(v.goal==='pin'&&v.pin){
      const r=map.edges[v.pin.edge]
      if(r&&Number.isFinite(v.pin.s))goal=app.desk.chart.pinOn(r,clamp(v.pin.s,6,r.length-6))
    }
    if(goal)t.goto(goal,v.fast)
    app.go('drive',true)
    note('已恢复上次停车位置　·　W 起步')
  }
  app.guide=()=>{
    if(t.guided){t.disengage();d.manual=p.manual;note('已退出领航');return}
    if(!nav.goal)return app.go('map')
    const err=t.engage()
    note(err||'领航已开启　·　按方向或踏板随时接管',2800)
  }
  app.stamp=()=>{
    const site=app.site()
    if(!site)return note('请在地图上选择一处景点，抵达后停车')
    if(Math.abs(d.speed)>.56)return note('请先在景点附近停稳')
    if(t.guided)t.disengage()
    t.hold=true;d.speed=0;d.manual=p.manual
    const row=app.camera.detail(),marks=journal.trip.marks
    const first=journal.stamp(site,row)
    app.checkpoint()
    const title=first?'已收集 · ':'已打卡 · '
    const count=Object.keys(marks).length
    $('stampPopup').innerHTML=seal(site,sites.indexOf(site),true)+`<div><b>${title}${site.name}</b><small>${count} / ${sites.length}　·　${journal.local?'按 L 查看旅册':'仅当前会话有效'}</small></div>`
    note('');show('stampPopup')
    clearTimeout(stampTimer)
    stampTimer=setTimeout(()=>show('stampPopup',false),3180)
    app.tallies()
  }
  app.audio=soundtrack(w)
  app.desk=routeDesk(app)
  app.albums=collection(app)
  app.camera=photography(app)
  app.menu=menus(app)
  app.hud=hud(app)
  app.input=controls(app)
  app.settings()
  app.audio.m.prepare()
  fillIcons()
  on('brand',()=>app.go('home'))
  on('start',app.start);on('continue',app.resume)
  on('nextPlace',()=>app.departure(1));on('prevPlace',()=>app.departure(-1))
  $('app').addEventListener('click',e=>{
    const b=e.target.closest('button[data-go]')
    if(b&&!b.disabled){b.blur();app.go(b.dataset.go)}
  })
  const STEP=1/120
  let lag=0,elapsed=0,last=0,frames=0,drawn=0,report=0
  const frame=now=>{
    const dt=last?clamp((now-last)*.001,0,.134):0
    last=now
    app.input.poll()
    const live=app.screen==='drive'
    const home=app.screen==='home'
    elapsed+=dt
    if(live){
      lag+=dt
      while(lag>=STEP){
        const was=t.guided
        t.tick(STEP,app.input.input(STEP))
        if(was&&!t.guided)d.manual=p.manual
        lag-=STEP
      }
      if(p.auto)s.hour=p.hour=(s.hour+dt/60)%24
      if(t.seconds-checkpointAt>8)app.checkpoint()
    }else if(app.screen==='photo')app.camera.tick(dt,app.input.has)
    if(live||app.dirty||home&&elapsed>.051){
      if(home){
        homeTime+=elapsed
        s.orbit.a=initialAngle+.017*Math.sin(homeTime*.20)
      }
      w.draw(live?dt:0)
      if(live){app.audio.update(dt);app.hud.update(dt)}
      elapsed=0;app.dirty=false
      drawn++
    }
    if(now-report>=1000){
      const hz=1000*drawn/(now-report),stats=w.stats,cnv=w.renderer.domElement
      if(!$('perf').hidden)say('perf',`${hz.toFixed(1)} FPS   ${cnv.width}×${cnv.height}   ${w.config.name}\n${stats.calls} draws   ${(stats.tris/1e3).toFixed(0)}k tris\n${t.traffic.cars.length} cars   ${(t.odo/1000).toFixed(2)} km`)
      app.fps=hz;report=now;drawn=0
    }
    frames++
    requestAnimationFrame(frame)
  }
  window.addEventListener('resize',()=>{
    w.resize(innerWidth,innerHeight,p.scale)
    if(app.screen==='map')app.desk.chart.sync()
    app.dirty=true
  })
  window.addEventListener('pointerdown',()=>{if(app.screen==='drive')app.audio.start()},{passive:true})
  window.addEventListener('keydown',()=>{if(app.screen==='drive'&&app.audio.m.ctx?.state!=='running')app.audio.start()})
  w.resize(innerWidth,innerHeight,p.scale)
  show('app');enter('home')
  if(params.resume){
    const u=new URL(location.href)
    u.searchParams.delete('resume')
    try{history.replaceState(null,'',u)}catch{}
    app.resume()
  }
  if(!journal.local)note('浏览器禁止保存进度，请在退出前导出照片')
  w.draw(0,true);w.draw(0)
  requestAnimationFrame(frame)
  return app
}

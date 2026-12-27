
import {clamp} from './region.js'
import {wipeNames} from '../../src/electrics.js'
import {persist} from './journal.js'
import {lights,viewsText} from './menus.js'
import {views} from './drive.js'
import {atmospheres} from './light.js'
import {$,show,note,on} from './ui.js'

export function controls(app){
  const {w,p}=app,{trav:t,state:s}=w,{drive:d}=t,sys=w.car.sys
  const keys=new Set
  let pad=null,last=[],tap=0,disabled=false,lean=0
  const has=k=>keys.has(k)
  const pedals=document.querySelectorAll('[data-pedal]')
  const touch=matchMedia('(pointer:coarse)')
  show('touch',touch.matches)
  function setView(view){
    p.view=s.mode=view
    w.car.cut();persist(p);note(viewsText[view],1170)
  }
  function overview(){
    app.hidden=!app.hidden
    show('drive',!app.hidden);show('source',!app.hidden)
    if(!app.hidden)app.hud.update(1)
  }
  function clear(){
    tap=0;keys.clear()
    s.back=sys.horn=false
    sys.tilt=sys.pan=lean=0
    for(const b of pedals)b.classList.remove('pressed')
  }
  function press(k){
    const screen=app.screen
    if(k==='F3'){show('perf',$('perf').hidden);return}
    if(k==='KeyF')return app.go('full')
    if(k==='Escape')return app.back()
    if(k==='KeyL')return screen==='album'?app.back():app.go('album')
    if(screen==='album'&&app.albums.viewing){
      if(k==='ArrowLeft'||k==='ArrowRight')app.albums.flip(k==='ArrowLeft'?-1:1)
      return
    }
    if(k==='KeyM')return screen==='map'?app.back():app.go('map')
    if(k==='KeyP')return screen==='photo'?app.back():app.go('photo')
    if(k==='Help')return screen==='help'?app.back():app.go('help')
    if(k==='KeyT'&&(screen==='photo'||screen==='drive')){
      s.weather=(s.weather+1)%atmospheres.length
      if(screen==='photo')app.camera.sync()
      else{p.weather=s.weather;persist(p)}
      note(atmospheres[s.weather].name,1220);return
    }
    if(screen==='home'){
      if(k==='Enter')app.start()
      if(k==='ArrowRight'||k==='ArrowLeft')app.departure(k==='ArrowRight'?1:-1)
      return
    }
    if(screen==='map'){
      if(k==='Enter')app.desk.go()
      if(k==='Equal'||k==='Minus')app.desk.chart.zoom(k==='Equal'?1.53:.65)
      return
    }
    if(screen==='photo'){
      if(k==='Enter'||k==='Space')app.camera.shutter()
      if(k==='KeyH')app.camera.toggle()
      if(k==='KeyG')app.camera.lines()
      if(k==='KeyR'||k==='KeyC')app.camera.initial(k==='KeyR'?s.orbit.scenic:!s.orbit.scenic)
      return
    }
    if(screen!=='drive')return
    switch(k){
      case 'Space':tap=Math.max(tap,.072);break
      case 'KeyC':setView(views[(views.indexOf(s.mode)+1)%views.length]);break
      case 'Digit1':setView(5);break
      case 'Digit2':setView(0);break
      case 'KeyH':overview();break
      case 'KeyI':t.disengage();note(sys.ignition(d));break
      case 'KeyJ':app.guide();break
      case 'Enter':app.stamp();break
      case 'KeyR':t.recover();t.hold=true;w.car.cut();note('已复位到左侧车道');break
      case 'KeyU':
        if(Math.abs(d.speed)>2.8){note('请先减速到 10 km/h 以下');break}
        t.recover(true);t.hold=true;w.car.cut();note('已掉头');break
      case 'KeyQ':case 'KeyE':if(!t.guided)d.shift(k==='KeyE'?1:-1);break
      case 'KeyO':
        if(!sys.running)note('请先点火')
        else{
          sys.high=!sys.high
          if(sys.high)s.lights=p.lights=1
          note(sys.high?'远光灯':'近光灯',1270)
        }
        break
      case 'KeyK':s.lights=p.lights=(s.lights+1)%3;sys.high=false;persist(p);note('车灯　'+lights[s.lights],1270);break
      case 'KeyY':sys.wiper=p.wiper=(sys.wiper+1)%4;persist(p);note('雨刮器　'+wipeNames[p.wiper],1270);break
      case 'Comma':sys.signal(-1);break
      case 'Period':sys.signal(1);break
      case 'Slash':sys.signal(2);break
      case 'KeyN':sys.horn=true;break
    }
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const k=e.code==='Slash'&&e.shiftKey?'Help':e.code==='NumpadEnter'?'Enter':e.code
    if(k==='Tab')return
    const active=e.target
    const field=active.matches?.('input,select,textarea')
    if(k!=='Escape'&&field&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageDown','PageUp','Space'].includes(k))return
    if(active.matches?.('button,a')&&(k==='Enter'||k==='Space'))return
    if(k.startsWith('F')&&k!=='F3')return
    e.preventDefault()
    keys.add(k)
    if(!e.repeat)press(k)
  })
  window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyN')sys.horn=false})
  for(const b of pedals){
    const k=b.dataset.pedal
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId)
      b.classList.add('pressed');keys.add(k);if(k==='Space')tap=.09
    }
    b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>{keys.delete(k);b.classList.remove('pressed')}
  }
  function poll(){
    pad=null
    if(!navigator.getGamepads||disabled)return
    try{
      for(const p of navigator.getGamepads())if(p?.connected&&p.mapping==='standard'){pad=p;break}
    }catch{disabled=true}
    if(!pad){last=[];return}
    for(const [i,k]of [[2,'KeyC'],[3,'KeyM'],[9,'Escape'],[12,'Enter'],[13,'KeyP'],[4,'KeyQ'],[5,'KeyE']]){
      const down=pad.buttons[i]?.pressed||false
      if(down&&!last[i])press(k)
      last[i]=down
    }
  }
  function input(dt){
    const axis=(u,v)=>Number(has(u))-Number(has(v))
    const analog=x=>Math.abs(x)<.12?0:Math.sign(x)*((Math.abs(x)-.12)/.88)**1.35
    const stick=pad?.axes[0]??0,look=pad?.axes[2]??0
    const key=axis('KeyD','KeyA')||axis('ArrowRight','ArrowLeft')
    const handbrake=!!(has('Space')||tap>0||pad?.buttons[0]?.pressed)
    tap=Math.max(0,tap-dt)
    s.back=!!(has('KeyB')||pad?.buttons[10]?.pressed)
    sys.horn=!!(has('KeyN')||pad?.buttons[11]?.pressed)
    sys.pan=clamp(axis('BracketRight','BracketLeft')+analog(look),-1,1)*1.05+lean
    return {
      steer:key||analog(stick),
      throttle:has('KeyW')||has('ArrowUp')?1:pad?.buttons[7]?.value||0,
      brake:has('KeyS')||has('ArrowDown')?1:pad?.buttons[6]?.value||0,
      boost:!!(has('ShiftLeft')||has('ShiftRight')||pad?.buttons[1]?.pressed),
      handbrake
    }
  }
  const road=$('road')
  let start=null
  road.addEventListener('pointerdown',e=>{
    if(app.screen!=='drive'||s.mode!==5)return
    road.setPointerCapture(e.pointerId)
    start={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  road.addEventListener('pointermove',e=>{
    if(app.screen!=='drive'||start?.id!==e.pointerId)return
    lean=clamp((e.clientX-start.x)*.0041,-1.21,1.21)
    sys.tilt=clamp((start.y-e.clientY)*.0031,-.53,.54)
  })
  road.addEventListener('lostpointercapture',()=>{start=null;sys.tilt=lean=0})
  const pause=()=>{
    clear()
    if(app.screen==='drive')app.go('pause')
    app.checkpoint()
  }
  window.addEventListener('blur',pause)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  window.addEventListener('pagehide',()=>app.checkpoint())
  return {press,input,has,clear,poll}
}

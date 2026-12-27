
import {clock,atmospheres} from './light.js'
import {metre} from './chart.js'
import {clamp} from './region.js'
import {railPhase} from './drive.js'
import {$,show,say,note} from './ui.js'

const guideIcons={'直行':'↑','沿路行驶':'↑','左转':'↰','右转':'↱','前方掉头':'↶','重新规划':'⋯','到达附近':'◎'}
const waits={signal:'等候绿灯',rail:'列车通过',car:'前车等待'}
export function hud(app){
  const {w,journal}=app,{state:s,trav:t,car}=w,{drive:d,nav}=t,sys=car.sys
  let lapse=0,prompt='',next='',station=0,out=false
  const dash=$('revs'),nitro=$('nitro')
  $('approach').onclick=()=>app.stamp()
  function update(dt){
    if(t.message){note(t.message);t.message=null}
    if(app.hidden)return
    const speed=Math.abs(d.speed),km=Math.round(speed*3.6)
    const rpm=clamp(d.rpm/d.spec.redline)
    say('speed',km)
    say('gear',!sys.running?'OFF':t.hold?'P':d.gear<0?'R':(d.manual?'M':'D')+d.gear)
    say('turns',(sys.left?'◀':' ')+(sys.high?'   ◆   ':'       ')+(sys.right?'▶':' '))
    dash.style.stroke=rpm>.86?'#ff5635':'#fffbf0'
    dash.style.strokeDasharray=rpm*100+' 100'
    nitro.style.strokeDasharray=d.nitro*100+' 100'
    lapse+=dt
    if(lapse<.091)return
    lapse=0
    app.desk.chart.inset()
    const q=t.q,road=q.road,local=app.site()
    say('clock',clock(s.hour));say('climate',atmospheres[s.weather].name)
    say('local',local?.name||road.name||'山梨县')
    say('roadName',(local&&road.name?road.name+'　·　':'')+Math.round(q.y)+' m　/　'+(q.bay?'停车区':road.speed+' km/h'))
    let info=''
    if(local&&!journal.trip.marks[local.id]){
      info=speed<.55?'到达 '+local.name+'<kbd>Enter</kbd>打卡':'驶近 '+local.name+'　·　停稳可打卡'
    }else if(local&&speed<.55&&!t.guided)info='已打卡　·　'+local.name+'<kbd>P</kbd>取景'
    if(q.bay&&speed<.55&&!local)info='停车区<kbd>P</kbd>取景'
    const crossing=road.crossings?.find(c=>Math.abs(c.s-q.s)<69&&railPhase(t.seconds,c.t).ring)
    if(crossing)info='铁路道口关闭　·　停车等候'
    if(info!==prompt){
      $('approach').innerHTML=prompt=info;show('approach',!!info)
    }
    show('navCard',!!nav.goal)
    let advice=t.guided?'J　领航中':''
    if(nav.goal){
      const n=nav.info
      const turn=n?.turn||'沿路行驶'
      say('nextTurn',guideIcons[turn]||'↑')
      say('nextMetre',nav.arrived?'已到达':turn+'　'+metre(n?.d??nav.remaining))
      say('nextTitle',n?.place||nav.goal.name)
      say('routeLength','剩余\n'+metre(nav.remaining))
      if(!t.guided&&!nav.arrived)advice=n?.uturn?'U　停稳掉头':'J　开启领航'
      if(t.guided&&nav.trace?.waiting&&nav.trace.pending)advice=waits[nav.trace.pending]||advice
    }
    if(!sys.running)advice=sys.starting?'点火中':'I　点火'
    if(advice!==next){say('roadAdvice',advice);next=advice;show('roadAdvice',!!next)}
    show('driveKeys',km<54&&!t.guided)
  }
  return {update}
}

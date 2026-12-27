
import {Chart,metre,origin,num} from './chart.js'
import {itinerary} from './navigation.js'
import {$,on,show,icon,chosen,say,note} from './ui.js'

export function routeDesk(app){
  const {w,journal}=app,{trav:t,map}=w,{drive:d}=t
  const chart=new Chart(w,journal,p=>select(p))
  let card,alt=false,path
  const sites=map.places
  function select(p,fit=false){
    if(!p)return note('请选择道路或编号景点')
    card=p
    const j=sites.indexOf(p)
    say('marker',j<0?'◎':num(j+1));say('chosen',p.name)
    say('description',p.text);say('chosenJP',p.jp+'　·　'+p.category)
    path=itinerary(map,t.q,p,alt)
    const order=path.order
    const b=order.filter(q=>q.turn&&q.turn!=='直行')
    const duration=Math.max(1,Math.ceil((path.seconds*1.17+order.reduce((a,o)=>a+(map.nodes[o.exit]?.signal?8:0),0))*(1+.12*t.wet)/60))
    const first=order[0]
    const reverse=first&&Math.cos(first.road.sample(first.start,0,first.dir).heading-d.yaw)<.10
    const hint=reverse?'需掉头':b.length?b.length+' 个转弯':'沿路行驶'
    $('tripInfo').innerHTML=path.length<5?(p.id==='pin'?'已在路点附近':'已在此处　·　停车后按 Enter 打卡'):
      `<b>${metre(path.length)}</b><span>约 ${duration} 分钟　·　${hint}</span>`
    $('navigate').innerHTML=icon('navigate')+(path.length<5?'回到驾驶':'设为目的地')
    chosen('short',!alt);chosen('fast',alt)
    for(let i=0;i<sites.length;i++)chosen('to-'+sites[i].id,i===j)
    show('stopNav',!!t.nav.goal)
    chart.plan(p,path)
    if(fit){
      if(path.length>35)chart.fit(true)
      else chart.pin(p.x,p.z,6)
    }
  }
  function open(){
    alt=t.nav.alt
    const got=journal.trip.marks
    say('mapCount',Object.keys(got).length+' / '+sites.length+' 枚')
    $('sites').innerHTML=sites.map((p,i)=>`<button id="to-${p.id}"><b class="${got[p.id]?'mark':''}">${got[p.id]?'✓':num(i+1)}</b>${p.name}<small>${metre(itinerary(map,t.q,p,alt).length)}</small></button>`).join('')
    for(const p of sites)on('to-'+p.id,()=>select(p,true))
    chart.sync()
    const initial=t.nav.goal||(app.site()?.id==='honcho'?sites.find(p=>p.id==='rail'):sites[0])
    select(app.pin||initial)
    chart.fit()
    app.pin=null
    const b=$('to-'+card.id)
    if(b)b.scrollIntoView({block:'nearest'})
  }
  const go=()=>{
    if(!card)return
    if(path.length>=5){
      t.goto(card,alt)
      app.go('drive',true)
      note(t.headingOK()?'开往 '+card.name+'　·　J 开启领航':'请先停稳，按 U 掉头　·　J 开启领航',3500)
    }else app.go('drive',true)
    app.checkpoint()
  }
  on('navigate',go);on('fly',()=>{
    w.snap(card)
    if(card.id!=='pin')app.depart=card
    app.go('drive',true)
    note('已抵达 '+card.name+'　·　靠左行驶')
    app.checkpoint()
  })
  on('stopNav',()=>{
    t.disengage();t.nav.clear();app.checkpoint()
    select(card);note('导航已取消')
  })
  on('short',()=>{alt=false;select(card,true)})
  on('fast',()=>{alt=true;select(card,true)})
  on('zoomIn',()=>chart.zoom(1.52))
  on('zoomOut',()=>chart.zoom(1/1.52))
  on('centre',()=>chart.pin(d.x,-d.s,7))
  on('all',()=>chart.fit())
  on('fit',()=>chart.fit(true))
  return {chart,open,go,get selected(){return card},get route(){return path}}
}

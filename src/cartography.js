// Both maps are built from the driving graph in world metres. The coastal
// outline is schematic. Lane ribbons, turns and vehicle positions are exact.
import { places, location } from './journey.js'
import { playerPose } from './traffic.js'
import { chart, lightsAt } from './lanes.js'
import { clamp, smooth } from './route.js'

export const formatDistance=m=>m<995?Math.ceil(m)+' m':(m/1000).toFixed(2)+' km'
const gold='#ffbc61',ice='#72eee7',pale='#eef5f4',ink='#0b1922'
export function chartData(graph) {
  const roads=new Path2D(),spurs=new Path2D(),coast=new Path2D(),terrain=new Path2D(),pier=new Path2D()
  const {net}=graph
  const pins=places.map(pt=>({...pt,...location(graph,pt)}))
  const extent=[1e8,1e8,-1e8,-1e8]
  const vertex=(path,p,start=false)=>{
    path[start?'moveTo':'lineTo'](p.x,p.z)
    extent[0]=Math.min(extent[0],p.x)
    extent[1]=Math.min(extent[1],p.z)
    extent[2]=Math.max(extent[2],p.x)
    extent[3]=Math.max(extent[3],p.z)
  }
  for(const e of graph.edges){
    if(e.dir<0)continue
    const path=e.kind==='cross'||e.kind==='street'?spurs:roads
    const n=Math.ceil(e.length/7)
    for(let j=0;j<=n;j++){
      const {s,x}=chart(e,e.length*j/n,0)
      vertex(path,e.r.flat(s,x),!j)
    }
  }
  for(const r of net.roads){
    if(r.id===3)continue
    let prev=true
    for(let k=0;k<=320;k++){
      const s=r.length*k/320
      const b=r.id===0&&(s>332&&s<797)
      const p=r.flat(s,b?120:0)
      if(!r.id)vertex(coast,p,!k)
      if(!b)vertex(terrain,p,prev)
      prev=b
    }
  }
  coast.closePath()
  for(let j=0;j<=56;j++){
    const s=317+(597-317)*j/56
    vertex(pier,net.roads[4].flat(s,-114),!j)
  }
  const roofs=new Path2D()
  const city=net.roads[4]
  for(const u of [330,430])for(const x of [-156,-76]){
    for(let i=0;i<4;i++){
      const a=u+10+i*20,b=x+10
      if(x===-76&&a>=450)continue
      roofs.moveTo(...xz(city,a,b))
      for(const [ds,dx] of [[0,52],[16,52],[16,0]])roofs.lineTo(...xz(city,a+ds,b+dx))
      roofs.closePath()
    }
  }
  return {roads,spurs,coast,terrain,roofs,pier,pins,extent,graph}
}
function xz(r,s,x){const p=r.flat(s,x);return [p.x,p.z]}
function stroke(g,path,col,w) {
  g.lineWidth=w
  g.strokeStyle=col
  g.stroke(path)
}
export function marker(g,x,y,h=0,r=14) {
  g.save()
  g.translate(x,y)
  g.rotate(h)
  g.beginPath()
  g.moveTo(0,-1.25*r);g.lineTo(.85*r,r);g.lineTo(0,.59*r);g.lineTo(-.85*r,r);g.closePath()
  g.fillStyle=ice;g.strokeStyle=ink;g.lineWidth=r*.36;g.stroke();g.fill()
  g.restore()
}
export function dot(g,x,y,r,fill,colour,width=1.5){
  g.beginPath()
  g.arc(x,y,r,0,Math.PI*2)
  g.fillStyle=fill;g.fill()
  if(colour){g.strokeStyle=colour;g.lineWidth=width;g.stroke()}
}
export function drawChart(g,m,k,mini=false){
  g.lineJoin=g.lineCap='round'
  const {roads,spurs,coast,terrain,pier,roofs}=m
  if(!mini){
    g.fillStyle='#213f42';g.fill(coast)
    stroke(g,terrain,'#22454a',212)
    stroke(g,pier,'#25484a',212)
    // Bathymetric bands, shown at overview scale only.
    for(let i=0;i<4;i++)stroke(g,terrain,['#2c5050','#305353','#315555','#355757'][i],184-i*29)
    stroke(g,pier,'#315555',184)
    g.fillStyle='#3b595a';g.fill(roofs)
  }
  const w=mini?13:5
  const a=Math.max(w/k,11.45),b=Math.max(w*.72/k,10.8)
  stroke(g,roads,'#0c1e29da',a+(mini?7:3)/k)
  stroke(g,spurs,'#0c1e29da',b+(mini?7:3)/k)
  stroke(g,roads,mini?'#dfe4e1e8':'#a2bab8',a)
  stroke(g,spurs,mini?'#b5cfce':'#90a5a6',b)
}
export function drawRoute(g,path,k,from=0,mini=false){
  if(!path)return
  const pts=path.points, line=new Path2D()
  line.moveTo(pts[from].wx,pts[from].wz)
  const far=mini?pts[from].distance+565:path.distance
  for(let i=from+1;i<pts.length&&pts[i-1].distance<far;i++)line.lineTo(pts[i].wx,pts[i].wz)
  stroke(g,line,'#5e4140',Math.max(mini?5.2:3,(mini?14:7)/k))
  stroke(g,line,gold,Math.max(mini?3:2,(mini?9:4.6)/k))
}
export function radar(graph,nav,traffic,prefs) {
  const data=chartData(graph)
  const clip=new Path2D()
  clip.roundRect(22,18,400,312,34)
  let next=0
  return function(g,d) {
    if(performance.now()<next)return
    next=performance.now()+(Math.abs(d.speed)<.32?99:44)
    const p=playerPose(graph.net,d)
    const k=1.89-.93*smooth(7,33,Math.abs(d.speed))
    const vision=340/k
    const city=graph.net.current.id===4
    g.clearRect(0,0,444,396)
    g.save()
    g.fillStyle='#0b1b27b5';g.fill(clip)
    stroke(g,clip,'#c0dfdf4d',2.4)
    g.clip(clip)
    g.translate(222,217)
    g.rotate(-p.heading)
    g.scale(k,k);g.translate(-p.wx,-p.wz)
    drawChart(g,data,k,true)
    if(nav.active)drawRoute(g,nav.path,k,nav.cursor.index,true)
    for(const n of graph.crossings){
      const dx=n.pos.x-p.wx,dz=n.pos.z-p.wz
      if(Math.abs(dx)>vision||Math.abs(dz)>vision)continue
      const axis=Math.round((p.heading-n.r.sample(n.s).heading)*2/Math.PI)&1
      const col=['#ff7168','#86e5b3',gold][lightsAt(n,traffic.time,axis)]
      dot(g,n.pos.x,n.pos.z,5.45/k,col,ink,2.6/k)
    }
    for(const c of traffic.visible){
      if(Math.abs(c.p.wx-p.wx)>vision||Math.abs(c.p.wz-p.wz)>vision||Math.abs(c.p.y-p.y)>15) continue
      dot(g,c.p.wx,c.p.wz,3.6/k,c.braking?'#f58072':ink,'#fafff9a1',1/k)
    }
    for(const pt of data.pins){
      if(Math.abs(pt.wx-p.wx)>vision||Math.abs(pt.wz-p.wz)>vision)continue
      const dest=pt.id===nav.path?.destination.id
      if(!dest&&((pt.road===4)!==city||Math.hypot(pt.wx-p.wx,pt.wz-p.wz)<18))continue
      dot(g,pt.wx,pt.wz,(dest?12:7)/k,dest?gold:ink,dest?ink:prefs.found.includes(pt.id)?ice:pale,3/k)
      if(dest)dot(g,pt.wx,pt.wz,4/k,ink)
    }
    g.restore()
    marker(g,222,217,0,16)
    g.font='600 24px "Segoe UI", "Microsoft YaHei UI", sans-serif'
    g.textAlign='left'
    g.fillStyle=pale
    g.fillText(nav.active?nav.path.destination.name:graph.net.current.code+'   '+graph.net.current.title,28,372)
    g.textAlign='right';g.fillStyle=nav.active?gold:pale
    g.fillText(nav.active?formatDistance(nav.path.distance-nav.cursor.distance):Math.round(p.y)+' m',415,372)
  }
}

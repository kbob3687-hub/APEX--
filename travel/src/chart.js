import topo from '../assets/terrain/map.webp'
import {clamp,rad,sq} from './region.js'
import {fuji} from './places.js'
import {routeLine} from './navigation.js'
export const metre=n=>n<1000?Math.round(n)+' m':(n/1000).toFixed(n>=10000?1:2)+' km'
export const num=n=>String(n).padStart(2,'0')
export const origin=(m,p)=>{
  const {lon,lat}=m.locate(p.x,p.z)
  return lat.toFixed(4)+'° N  '+lon.toFixed(4)+'° E'
}
function path(rows,p=new Path2D,close=false){
  if(!rows?.length)return p
  p.moveTo(rows[0].x,rows[0].z)
  for(let j=1;j<rows.length;j++)p.lineTo(rows[j].x,rows[j].z)
  if(close)p.closePath()
  return p
}
function ink(g,p,color,w){
  g.strokeStyle=color;g.lineWidth=w;g.stroke(p)
}
function dot(g,x,y,r,fill,stroke,lw=1){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2)
  g.fillStyle=fill;g.fill()
  if(stroke){g.lineWidth=lw;g.strokeStyle=stroke;g.stroke()}
}
function tag(g,s,x,y,size,fill='#314239',outline='#eef1df',w=3){
  g.textAlign='center';g.textBaseline='middle'
  g.font='bold '+size+'px "Microsoft YaHei","PingFang SC","Yu Gothic",sans-serif'
  if(outline){g.lineWidth=w;g.strokeStyle=outline;g.strokeText(s,x,y)}
  g.fillStyle=fill;g.fillText(s,x,y)
}
function player(g,x,y,angle,s=1){
  g.save()
  g.translate(x,y);g.rotate(angle);g.scale(s,s)
  g.shadowColor='#14283280';g.shadowBlur=6;g.shadowOffsetY=2
  g.beginPath();g.moveTo(0,-14);g.lineTo(-10,10);g.lineTo(0,5);g.lineTo(10,10);g.closePath()
  g.strokeStyle='#fff';g.lineWidth=3;g.stroke()
  g.fillStyle='#1068c3';g.fill()
  g.restore()
}
function projected(map){
  const water=new Path2D(),road=new Path2D(),tunnels=new Path2D()
  const segments=new Map()
  for(const lake of map.water)for(const ring of lake.rings)path(ring,water,true)
  for(const row of map.roads){
    path(row.path,road)
    for(const [kind,a,b] of row.structures)if(kind==='t')path(row.path.filter(p=>p.s>=a&&p.s<=b),tunnels)
    const list=[]
    for(let k=0;k<row.path.length-1;k+=45){
      const rows=row.path.slice(k,k+46),p=rows[rows.length>>1]
      list.push({p,line:path(rows)})
    }
    segments.set(row.i,list)
  }
  return {water,road,tunnels,segments}
}
const font='"Microsoft YaHei","PingFang SC",sans-serif'
export class Chart{
  constructor(w,journal,select,redraw){
    this.w=w;this.map=w.map;this.journal=journal
    this.cv=document.getElementById('atlas')
    this.g=this.cv.getContext('2d')
    this.mini=document.getElementById('mini')
    this.m=this.mini.getContext('2d')
    this.select=select;this.redraw=redraw
    this.lines=projected(w.map)
    this.base=new Image()
    this.base.onload=()=>this.render()
    this.base.src=topo
    this.selected=null;this.z=1;this.drag=null
    this.cx=1020;this.cz=-1870
    this.sync()
    this.install()
  }
  sync(){
    const b=this.cv.getBoundingClientRect(),r=Math.min(devicePixelRatio,2)
    if(!b.width||!b.height)return
    this.scale=r;this.W=b.width;this.H=b.height
    this.cv.width=b.width*r;this.cv.height=b.height*r
    this.k0=Math.max(.002,Math.min((b.width-96)/21650,(b.height-108)/19260))
    this.render()
  }
  get k(){return this.k0*this.z}
  plan(goal,route){
    this.selected=goal;this.route=route;this.track=route?path(routeLine(route)):null
    this.render()
  }
  fit(trip=false){
    this.z=1
    this.cx=1485;this.cz=680
    if(trip&&this.route?.order.length){
      let l=Infinity,r=-Infinity,u=Infinity,b=-Infinity
      for(const p of routeLine(this.route)){l=Math.min(l,p.x);r=Math.max(r,p.x);u=Math.min(u,p.z);b=Math.max(b,p.z)}
      this.cx=(l+r)/2;this.cz=(u+b)/2
      this.z=clamp(Math.min((this.W-165)/(r-l+520),(this.H-155)/(b-u+620))/this.k0,.67,17.5)
    }
    this.render()
  }
  pin(x,z,level=5){
    this.cx=x;this.cz=z;this.z=level
    this.render()
  }
  toScreen(x,z){
    return [(x-this.cx)*this.k+this.W/2,(z-this.cz)*this.k+this.H/2]
  }
  toWorld(x,y){
    return [this.cx+(x-this.W*.5)/this.k,this.cz+(y-this.H*.5)/this.k]
  }
  zoom(step,x=this.W*.5,y=this.H*.5){
    const [u,v]=this.toWorld(x,y)
    this.z=clamp(this.z*step,.57,45)
    this.cx=u-(x-this.W*.5)/this.k;this.cz=v-(y-this.H*.5)/this.k
    this.render()
  }
  at(x,y){
    const [u,v]=this.toWorld(x,y)
    let best=18**2,site=null
    for(const p of this.map.places){
      const d=sq(u-p.x,v-p.z)*this.k**2
      if(d<best){best=d;site=p}
    }
    if(site)return site
    const q=this.map.find(u,v,-1,true)
    if(!q||q.d2>Math.max(31/this.k,24)**2||q.d2>1320**2)return
    return this.pinOn(q.road,clamp(q.s,6,q.road.length-6))
  }
  pinOn(r,s){
    const p=r.sample(s)
    return {id:'pin',edge:r.i,s,p,dir:1,x:p.x,z:p.z,y:p.y,radius:18,
      name:r.name+' · 路点',area:'自定地点',category:'路点',jp:origin(this.map,p),lens:p.heading/rad,zoom:46,
      text:'已贴合最近的道路。可在沿途的任意位置重新选择路点，停止导航不会清除旅行相册。'}
  }
  install(){
    const cv=this.cv
    const xy=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.x,e.clientY-b.y]}
    cv.addEventListener('wheel',e=>{
      e.preventDefault()
      this.zoom(Math.exp(-clamp(e.deltaY,-142,142)*.0025),...xy(e))
    },{passive:false})
    cv.onpointerdown=e=>{
      if(e.button!==0)return
      cv.setPointerCapture(e.pointerId)
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,u:this.cx,v:this.cz,moved:false}
      cv.style.cursor='grabbing'
    }
    cv.onpointermove=e=>{
      const p=this.drag
      if(!p){cv.style.cursor=this.at(...xy(e))?'pointer':'grab';return}
      if(p.id!==e.pointerId)return
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      if(dx*dx+dy*dy<25&&!p.moved)return
      p.moved=true;this.cx=p.u-dx/this.k;this.cz=p.v-dy/this.k;this.render()
    }
    cv.onpointerup=e=>{
      const p=this.drag
      if(!p||p.id!==e.pointerId)return
      this.drag=null;cv.style.cursor='grab'
      if(!p.moved)this.select(this.at(...xy(e)))
    }
    cv.onpointercancel=()=>{this.drag=null;cv.style.cursor='grab'}
  }
  render(){
    if(!this.W||!this.cv.clientWidth)return
    const g=this.g,k=this.k,w=this.W,h=this.H
    const z=this.z
    this.cx=clamp(this.cx,-10450,11900);this.cz=clamp(this.cz,-9760,10200)
    const {road,tunnels,water}=this.lines
    g.setTransform(this.scale,0,0,this.scale,0,0)
    g.fillStyle='#e2e7d3';g.fillRect(0,0,w,h)
    g.lineJoin=g.lineCap='round'
    g.save();g.translate(w*.5,h*.5);g.scale(k,k);g.translate(-this.cx,-this.cz)
    if(this.base.naturalWidth){
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
      g.drawImage(this.base,-24588,-24588,49176,49176)
    }
    g.fillStyle='#76aab2';g.fill(water,'evenodd');ink(g,water,'#567e816b',1/k)
    if(k>.35){
      g.fillStyle='#47595729'
      for(const [x,y,ww,dd,angle] of this.map.db.blocks){
        if(Math.abs(x-this.cx)*k>w*.6||Math.abs(y-this.cz)*k>h*.6)continue
        g.save();g.translate(x,y);g.rotate(angle);g.fillRect(-ww/2,-dd/2,ww,dd);g.restore()
      }
    }
    const t=this.map.tracks
    const rail=path([t.sample(t.start),t.sample(t.end)])
    ink(g,rail,'#3a4644ad',1.65/k)
    g.setLineDash([3/k,4/k]);ink(g,rail,'#fff',.95/k);g.setLineDash([])
    const width=clamp(1.91+z*.57,2.34,10.8)
    ink(g,road,'#47544bbe',(width+2)/k)
    ink(g,road,'#fffdf5',width/k)
    g.setLineDash([3/k,4/k]);ink(g,tunnels,'#687a70',1.59/k);g.setLineDash([])
    if(this.track){
      ink(g,this.track,'#fffcf8',(width+4.7)/k)
      ink(g,this.track,'#cf3c25',(width+1.88)/k)
      ink(g,this.track,'#ff723b',width*.49/k)
    }
    g.restore()
    const labels=[
      [-5190,-6945,'河 口 湖','#214753'],[6720,3540,'山 中 湖','#214753'],
      [844,-3576,'富士吉田'],[3891,-2064,'忍 野'],[-4480,-4149,'船 津'],[8423,1269,'平 野'],
      [-5530,2490,'富士山麓'],[4606,6994,'东富士'],[-3020,-9745,'御坂山地']
    ]
    for(const [x,y,name,col] of labels){
      const [u,v]=this.toScreen(x,y)
      if(u<-28||v<0||u>w+23||v>h||u<336&&v<79||u>w-69&&v>h-280)continue
      tag(g,name,u,v,clamp((col?11:10)+z*1.6,11,21),col||'#3c513e',col?'#97c1c3':'#e8ebd8',3)
    }
    const [ux,uy]=this.toScreen(fuji.x,fuji.z)
    g.fillStyle='#37473c';g.beginPath();g.moveTo(ux-8,uy+6);g.lineTo(ux,uy-6);g.lineTo(ux+8,uy+6);g.fill()
    tag(g,'富士山　3,776 m',ux,uy+19,14)
    if(uy>h+26&&ux>-114&&ux<w+102&&z<2.2){
      tag(g,'富士山 ↓',clamp(ux,85,w-121),h-47,12)
    }
    const card=this.selected,marks=this.journal.trip.marks
    const used=[]
    const sites=[...this.map.places]
    if(card?.id==='pin')sites.push(card)
    for(const p of sites){
      if(card===p)continue
      const [x,y]=this.toScreen(p.x,p.z)
      if(x<-16||x>w+16||y<-16||y>h+16)continue
      const i=this.map.places.indexOf(p)
      const filled=marks[p.id]
      dot(g,x,y,8.7,filled?'#d6482f':'#1a353c','#fffef8',1.85)
      tag(g,filled?'✓':num(i+1),x,y+.6,filled?12:9.7,'#fff',null)
    }
    for(const p of sites){
      const [x,y]=this.toScreen(p.x,p.z)
      if(!(z>1.71||['oishi','mikuni','honcho','panorama'].includes(p.id))||p===card)continue
      const title=p.name.split(' · ').at(-1)
      const r=title.length*6+6
      if(x-r<5||x+r>w-7||y<25||y>h+8||x+r>w-71&&y>h-274||y<94&&x-r<298)continue
      if(used.some(([u,v,w])=>Math.abs(x-u)<w+r&&Math.abs(y-v)<32))continue
      if(card&&sq(x-this.toScreen(card.x,card.z)[0],y-this.toScreen(card.x,card.z)[1])<65**2)continue
      used.push([x,y,r])
      tag(g,title,x,y-19.5,11.5,'#2d4339','#f9f6e9')
    }
    if(card){
      const [x,y]=this.toScreen(card.x,card.z)
      if(x>-35&&x<w+35&&y>-25&&y<h+40){
        dot(g,x,y,18,'rgba(230,64,31,.23)')
        dot(g,x,y,11.9,'#da4227','#fffef9',2.27)
        dot(g,x,y,3.29,'#fff')
        const title=card.name,G=Math.min(w-14,title.replaceAll(' · ',' ').length*13.55+18),r=clamp(x,G*.5+6,w-G*.5-6),row=y<59||(y<128&&x<301)?y+34:y-34
        g.fillStyle='#bc3923';g.beginPath();g.roundRect(r-G/2,row-14,G,27,6);g.fill()
        tag(g,title,r,row,13,'#fffef7',null)
      }
    }
    const d=this.w.trav.drive
    player(g,...this.toScreen(d.x,-d.s),d.yaw,1.02)
    const steps=[5,10,20,50,100,200,500,1000,2000,5000,10000]
    const bar=steps.filter(v=>v*k<=107).at(-1)??5
    g.fillStyle='#2b423f'
    const a=20,b=h-46
    g.fillRect(a,b,k*bar,1.9);g.fillRect(a,b-3,2,5);g.fillRect(a+k*bar-2,b-3,2,5)
    tag(g,bar>=1000?bar/1000+' km':bar+' m',a+bar*k*.5,b-11,11)
  }
  inset(){
    const g=this.m,dim=296
    const {drive:d,nav}=this.w.trav
    const r=dim*.5,k=.951-.482*clamp(Math.abs(d.speed)/52)
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,dim,dim)
    g.save();g.translate(r,r)
    g.fillStyle='rgba(8,22,29,.73)';g.beginPath();g.arc(0,0,r-1,0,Math.PI*2);g.fill()
    g.clip();g.lineJoin='round';g.lineCap='round'
    g.save();g.translate(0,30);g.rotate(-d.yaw);g.scale(k,k);g.translate(-d.x,d.s)
    const {segments,water}=this.lines
    g.fillStyle='#50838d';g.fill(water,'evenodd')
    const wide=(r+40)/k+108,draw=[]
    for(const parts of segments.values())for(const b of parts){
      if(sq(b.p.x-d.x,b.p.z+d.s)<wide*wide)draw.push(b.line)
    }
    for(const l of this.map.lots){
      const {p,sign,span,depth}=l
      if(sq(p.x-d.x,p.z+d.s)>wide**2)continue
      g.save();g.translate(p.x,p.z);g.rotate(p.heading)
      g.fillStyle='#c8e3dc66';g.fillRect(0,-span,sign*depth,span*2);g.restore()
    }
    for(const b of draw)ink(g,b,'#06121b',11.8/k)
    for(const b of draw)ink(g,b,'#f4f3e6',7.4/k)
    if(nav.path){
      if(nav.path!==this.shown){this.shown=nav.path;this.leg=path(nav.line)}
      ink(g,this.leg,'#fe693d',7/k)
      dot(g,nav.goal.x,nav.goal.z,10/k,'#ec4d25','#fff',2/k)
    }
    if(this.w.traffic)for(const c of this.w.traffic.sim.visible)dot(g,c.p.x,c.p.z,2.8/k,'#fad98b')
    for(const p of this.map.places)if(sq(p.x-d.x,p.z+d.s)>25**2&&sq(p.x-d.x,p.z+d.s)<wide**2){
      dot(g,p.x,p.z,7/k,this.journal.trip.marks[p.id]?'#ea4c32':'#13232a','#fff',2.4/k)
    }
    g.restore()
    const a=d.yaw
    tag(g,'N',-Math.sin(a)*(r-17),-Math.cos(a)*(r-17),17,'white','#1e2c32')
    player(g,0,30,0,1.41)
    g.restore()
    g.beginPath();g.arc(r,r,r-2,0,Math.PI*2);g.lineWidth=3;g.strokeStyle='#ffffff96';g.stroke()
  }
}

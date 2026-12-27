import {station} from './seamart.js'
import * as T from 'three'
import { lookoutCenter } from './headlands.js'
import { Parts } from './works.js'
import { avenues,deck,gridPoint,bay,summit } from './streets.js'
import { apartments } from './residence.js'
import { mix,clamp,random } from './route.js'
import { streetLightmap,sidewalkLight } from './footprint.js'
import { showcases } from './interior.js'
import { boulevard } from './boulevard.js'
import { workshop as fitOut } from './workshop.js'
import { amenities } from './amenities.js'

const sand=0xc2b5a3, concrete=0x9e9a90, edge=0xd1c7b3, asphalt=0x464747
const {sin,cos,abs,PI}=Math
const up=new T.Vector3(0,1,0)

// One bilingual atlas for the entire neighbourhood, shared even across the
// physically separate summit and city groups. Glyphs are rendered locally.
function directory() {
  const c=document.createElement('canvas')
  c.width=2048;c.height=2048
  const g=c.getContext('2d'),rows=new Map()
  g.fillStyle='#141c21'
  g.fillRect(0,0,c.width,c.height)
  function slot(title,hue,ink){
    const k=[title,hue,ink].join('/')
    if(rows.has(k))return rows.get(k)
    const id=rows.size
    if(id>=64)throw Error('Directory capacity')
    const x=id%4*512,y=(id>>2)*128
    g.fillStyle=hue
    g.fillRect(x,y,512,128)
    g.strokeStyle='#ffffff37'
    g.lineWidth=2
    g.strokeRect(x+9,y+9,494,110)
    g.fillStyle=ink
    g.textAlign='center'
    g.textBaseline='middle'
    const [zh,en]=title.split('|')
    g.font='700 '+(en?56:67)+'px "Microsoft YaHei",Arial,sans-serif'
    g.fillText(zh,x+256,y+(en?49:66),456)
    if(en){
      g.font='600 23px Arial,sans-serif'
      g.fillText(en,x+256,y+94,444)
    }
    const rect=[(x+3)/2048,1-(y+124)/2048,(x+509)/2048,1-(y+3)/2048]
    rows.set(k,rect)
    return rect
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  const m=new T.MeshStandardMaterial({map:tex,emissiveMap:tex,emissive:0xffe8ca,
    roughness:.64,metalness:.06,emissiveIntensity:.25,side:T.DoubleSide})
  return {slot,m}
}
export function siteKit(scene,r,m,shared,q) {
  const group=new T.Group()
  scene.add(group)
  const parts={}
  for(const name of ['iron','cement','road','paint','bronze','glass','lit','sign','wall','detail','land','pane'])parts[name]=new Parts()
  if(r.id===4&&q<2)parts.pavement=new Parts()
  const {iron,cement,sign}=parts
  const pt=(s,x,h=0)=>gridPoint(r,s,x,h)
  function frame(s,x,a=0,h=0) {
    const center=pt(s,x,h), t=r.sample(s).heading+a
    const across=new T.Vector3(cos(t),0,sin(t)),along=new T.Vector3(sin(t),0,-cos(t))
    return (u,v,z=0)=>center.clone().addScaledVector(across,u).addScaledVector(along,v).addScaledVector(up,z)
  }
  function board(A,x,y,h,w,z,title,hue='#244649',ink='#fff6df') {
    const [l,t,r,b]=shared.labels.slot(title,hue,ink)
    const j=sign.p.length/3
    const a=A(x-w/2,y,h-z*.5),d=A(x+w/2,y,h-z*.5)
    sign.add(a,l,t)
    sign.add(d,r,t)
    sign.add(A(x-w/2,y,h+z*.5),l,b)
    sign.add(A(x+w/2,y,h+z*.5),r,b)
    sign.strip(j,2)
    iron.bar(A(x-w/2-.035,y+.080,h),A(x+w/2+.035,y+.080,h),.092,z+.074,0x252d2e)
  }
  function block(b,P,x,y,z,w,d,h,c) {
    b.bar(P(x-w*.5,y,z+h*.5),P(x+w*.5,y,z+h*.5),d,h,c)
  }
  // Sample the road's height field, including the descending car park.
  function tile(b,a,end,l,r,h,color=concrete,n=4){
    const rows=Math.ceil((end-a)/n),cols=Math.ceil((r-l)/n)
    for(let i=0;i<=rows;i++){
      const s=mix(a,end,i/rows),first=b.p.length/3
      for(let j=0;j<=cols;j++){
        const x=mix(l,r,j/cols)
        b.add(pt(s,x,h),x/6,s/6,color)
      }
      if(i)b.strip(first-cols-1,cols+1)
    }
  }
  function finish() {
    for(const [name,b] of Object.entries(parts)){
      const o=b.mesh(group,name==='pavement'?shared.cement:shared[name]||m[name],['cement','wall','iron','bronze'].includes(name),name!=='lit')
      if(!o)continue
      if(['wall','glass','cement','road','lit','pane'].includes(name)){
        o.userData.mirror=true
        o.layers.enable(2)
      }
      if(name==='pavement'||(r.id===4&&name==='road'))o.userData.detailRadius=249
      if(r.id===4&&name==='paint')o.userData.detailRadius=179
      if(name==='detail'||name==='bronze'||name==='iron')o.userData.detailRadius=name==='iron'?187:119
      o.name='Quay '+r.id+' '+name
    }
    return group
  }
  return {...parts,pt,r,q,frame,tile,board,block,finish,lighting:shared.lighting}
}
function roadworks(k) {
  const {r,pt,cement,road,tile,iron}=k
  // Grade only the paving. Keep retaining walls, structural slabs and
  // building shells intact when looking across the bay.
  const pavement=k.pavement??cement
  // The original D4 deck remains continuous. Transverse bands are tessellated
  // in physical metres so the carriageways retain their width round each bend.
  // Keep each inner street and bare plaza in its own UV range.
  // pavement.js decodes the station before sampling the aggregate.
  function band(s,x,axis,length,half,h) {
    const n=Math.ceil(length/1.55)
    for(let i=0;i<=n;i++){
      const first=road.p.length/3,f=i*length/n
      for(let j=-3;j<=3;j++) {
        const u=half*j/3,xx=x+(axis?f:u),ss=s+(axis?-u/deck(s,xx):f)
        road.add(pt(ss,xx,h),u,axis?52000+x+f:(x< -110?52900:52000)+s+f,0xe9ebed,1-.23*(abs(j)===3))
      }
      if(i)road.strip(first-7,7)
    }
  }
  const plaza=(s,t,a,b,h)=>{
    for(let u=s;u<t;u+=1.55){
      const z=Math.min(t,u+1.55)
      const j=road.p.length/3
      const n=Math.ceil((b-a)/2)
      for(let y of [u,z])for(let i=0;i<=n;i++){
        const x=mix(a,b,i/n)
        road.add(pt(y,x,h),x,53800+y,0xe9e7df)
      }
      road.strip(j,n+1)
    }
  }
  band(325,-76,0,210,5.91,.008)
  band(325,-156,0,260,5.91,.008)
  for(const s of avenues) {
    const from=s===530?-161.92:s===330?-216:-218
    band(s,from,1,-from-5.71,5.91,-.013)
  }
  plaza(458,510,-71,-36,-.016)
  plaza(562,596,-176,-135,-.016)
  plaza(320,354,-220,-201,-.023)
  plaza(423,438,-217.4,-194,-.02)
  // Foundation slabs, pavement and quay walls. Keep the P1 ramp open.
  tile(cement,300,601,-180,-5.76,-.22,0xab9f8b,5)
  tile(cement,318,356,-221,-178,-.24,0xb6afa4,3)
  tile(cement,419,441,-221,-178,-.25,0xab9f8b,4)
  for (const [a,b] of [[300,319],[354,420],[440,600]]){
    for(let s=a;s<b;s+=5) {
      const t=Math.min(s+5,b),l=pt(s,-180,0),u=pt(t,-180,0)
      cement.quad(l,u,u.clone().setY(-5),l.clone().setY(-5),0xaca394,1,9)
      iron.bar(pt(s,-179,.33),pt(t,-179,.33),.82,.75,0x9a9387)
      iron.bar(pt(s,-179,.85),pt(t,-179,.85),.079,.11,0x494f52)
    }
  }
  for (const s of [300,600])for(let x=-180;x<-6;x+=6){
    const a=pt(s,x,.17),b=pt(s,x+6,.17)
    cement.quad(a,b,b.clone().setY(-4),a.clone().setY(-4),concrete,1,8)
  }
  // Sidewalks surrounding the blocks, with a single break for the fuel apron.
  function island(a,b,x1,x2) {
    const cement=pavement
    const n=Math.ceil((b-a)/4),m=Math.ceil((x2-x1)/3.95)
    for(let i=0;i<=n;i++){
      const s=mix(a,b,i/n),first=cement.p.length/3
      for(let j=0;j<=m;j++){
        const x=mix(x1,x2,j/m)
        cement.add(pt(s,x,.155),x/5,s/6,sand)
      }
      if(i)cement.strip(first-m-1,m+1)
    }
    for(const x of [x1,x2])for(let i=0;i<n;i++){
      const u=mix(a,b,i/n),v=mix(a,b,(i+1)/n)
      cement.quad(pt(u,x,-.25),pt(u,x,.158),pt(v,x,.158),pt(v,x,-.25),edge)
      iron.bar(pt(u,x,.165),pt(v,x,.165),.162,.021,i%6<3?0xc1b5a4:0xe2d6c6)
    }
    for(const s of [a,b])for(let i=0;i<m;i++){
      const l=mix(x1,x2,i/m),z=mix(x1,x2,(i+1)/m)
      cement.quad(pt(s,l,-.24),pt(s,l,.157),pt(s,z,.157),pt(s,z,-.24),edge)
    }
  }
  for(const [lo,hi] of [[300,324],[336,424],[436,524],[536,559]]){
    island(lo,hi,-150.14,-81.86)
    if(lo===436){
      island(lo,458,-70.14,-5.82)
      island(510,hi,-70.14,-5.82)
      island(458,510,-36,-5.82)
    } else island(lo,hi,-70.14,-5.82)
  }
  island(355,424,-179,-161.86)
  island(436,556,-179,-161.86)

}
function lookout(k){
  const {pt,frame,cement,road,iron,board}=k
  const s0=summit
  for(let s=s0-62;s<s0+62;s+=1.5){
    const t=s+1.5
    const first=road.p.length/3
    for(const u of [s,t])for(let j=0;j<=4;j++){
      const x=-5.736-(.98+bay(u))*j/4
      road.add(pt(u,x,.027),x,56000+u,0xd7d4d2)
    }
    road.strip(first,5,true)
    const x=-6.51-bay(s),z=-6.51-bay(t)
    cement.quad(pt(s,x,-.074),pt(t,z,-.074),pt(t,z,-28),pt(s,x,-28),0x998675,1,4)
    // The deck meets the asphalt at a 120 mm threshold. Omit only the
    // eight rail spans in front of it. Keep the retaining wall below.
    if(abs(.5*(s+t)-lookoutCenter)<6)continue
    cement.quad(pt(s,x,.011),pt(t,z,.011),pt(t,z,.238),pt(s,x,.238),0xb5b5a7)
    iron.bar(pt(s,x,.226),pt(s,x,1.117),.073,.091,0x3e4549)
    for(const h of [.452,.676,.891,1.1]){
      const u=h===1.1?.086:.035
      iron.bar(pt(s,x,h),pt(t,z,h),u,u,h===1.1?0x684a35:0x576063)
    }
  }
  // Individual wheel stops line up with the worn markings in pavement.js.
  for(let j=-10;j<6;j++){
    const s=s0+2.64*j
    for(let i=0;i<5;i++){
      const u=s-.864+i*.346
      iron.bar(pt(u,-21.678,.124),pt(u+.346,-21.678,.124),.273,.171,
        i%2?0x2a3336:0xc89539)
    }
  }
  const A=frame(lookoutCenter,-22.604,-PI/2,.095)
  board(A,4.269,-.163,1.912,4.17,1.007,'天际观景台|SKY RIDGE     /     155 M','#203738')
  for(const side of [-1,1]){
    const s=s0+side*58
    const D=frame(s,-7.04-bay(s),side===1?PI:0)
    board(D,0,0,2.367,3.281,.91,'P   观景台|SCENIC OVERLOOK','#144b65')
    for(const u of [-1.142,1.142])iron.bar(D(u,.112,-1.6),D(u,.112,2.78),.088,.101,0x616766)
  }
}
export function quay(scene,net,m,q) {
  const labels=directory()
  const windows=m.showcases??=showcases()
  const lighting=m.lighting=streetLightmap(q)
  const fixed=(opt)=>new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,...opt})
  const shared={
    labels,sign:labels.m,pane:windows.pane,lighting,
    wall:apartments(false),
    bronze:fixed({roughness:.41,metalness:.41}),
    glass:apartments(true),
    paint:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),
    detail:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),
    lit:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
  }
  const k=siteKit(scene,net.roads[4],m,{...shared,cement:sidewalkLight(m.cement,lighting)},q)
  roadworks(k)
  // Enclosures have separate bounds and stay solid in the small rear
  // pass. A single open block used to show the sea through the back wall.
  const enclosed=()=>siteKit(scene,net.roads[4],m,shared,q)
  const workshop=enclosed(),parking=enclosed()
  const forecourt=station(scene,k,q,m.cement.map)
  const district=amenities(k,workshop,parking)
  const shop=fitOut(scene,net.roads[4],m,q)
  const shelters=[workshop.finish(),parking.finish()]
  for(const group of shelters)group.traverse(o=>{
    if(!o.isMesh)return
    o.name='Shelter '+o.name
    o.layers.enable(2)
    o.userData.mirror=true
  })
  const streets=boulevard(scene,k,q)
  const town=k.finish()
  const peak=siteKit(scene,net.roads[2],m,shared,q)
  lookout(peak)
  const viewpoint=peak.finish()
  return {shop,signs:shelters[0],parked:district.parked,update(pos,day,dt,net,d,cam) {
    town.visible=pos.z< -1010&&pos.x<1330
    for(const group of shelters)group.visible=town.visible
    viewpoint.visible=pos.x>922&&pos.z<160
    shared.lit.color.setScalar(.96+1.7*(1-day))
    shared.wall.emissiveIntensity=.015+.9*(1-day)
    shared.glass.emissiveIntensity=.022+.85*(1-day)
    lighting.lights.value=(1-day)**1.6
    windows.light(day)
    labels.m.emissiveIntensity=.12+.67*(1-day)
    forecourt(pos)
    streets(town.visible,cam,day)
    district.update?.(pos,dt,net,d)
  }}
}

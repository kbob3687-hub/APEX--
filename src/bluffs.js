import * as T from 'three'
import {noise,random,smooth,mix} from './route.js'
import {Parts} from './works.js'
import {createGrove} from './grove.js'

// Natural edges flanking the wharf. Both roads approach it some 30–65 m
// above sea level. Every shoreline vertex belongs to the D4 frame. The
// geologic material projects in world space, independent of this chart.
function bankPoint(r,s,u){
  const p=r.sample(s),d=r.gap(s)
  const extent=smooth(28,156,d)
  const cut=smooth(106,135,d)
  const shoulder=6.45+8.25*cut
  const x=shoulder+u*(53+12*noise(.031*s,5.47)+8*extent)
  const v=r.point(p,-x)
  const fracture=noise(v.x*.24,v.z*.24)*.37+noise(v.x*.106,v.z*.106)*.86
  const cap=1.95+4.14*noise(s*.023,x*.033)
  const raw=p.y-p.bank*shoulder-.35
  const crest=raw+smooth(.01,.226,u)*(cap+fracture)*extent
  const drop=smooth(.048+.31*extent,.99,u)
  v.y=mix(crest,-6,drop)
    +Math.sin(Math.PI*drop)*(fracture*2.2+noise(s*.082,x*.043)*3.77)
    -Math.min(9,Math.max(0,107-d)*.12)*smooth(.02,.67,u)
  return v
}
function shoulder(rock,r,a,b,q){
  const n=Math.ceil((b-a)/(q>1?1.95:3.25)),m=q>1?24:15
  for(let i=0;i<=n;i++){
    const start=rock.p.length/3,t=i/n,s=mix(a,b,t)
    for(let j=0;j<=m;j++){
      const u=j/m,p=bankPoint(r,s,u)
      const lip=smooth(0,.14,u)
      p.y-=(1-smooth(0,.114,t)*smooth(1,.896,t))*lip*13
      rock.add(p,s*.12,u*5,u<.44?0xbbbfa1:0xc6c4bc,.73+.24*noise(p.x*.17,p.z*.17))
    }
    if(i)rock.strip(start-m-1,m+1,true)
  }
}
// Connect the real edge of H1 to the D4 shoulder across both approach
// wedges. A low wooded median replaces the open gap beneath the junction.
function median(raw,r,a,b,add){
  const v=r.parent
  const n=Math.ceil((b-a)/2.3),m=12,rand=random(11455+a)
  for(let i=0;i<=n;i++){
    const s=mix(a,b,i/n),p=r.flat(s,6.4,-.071)
    let l=r.a,h=r.b
    for(let j=0;j<15;j++){
      const t=(l+h)*.5,u=v.sample(t)
      if(u.fx*(p.x-u.x)+u.fz*(p.z-u.z)>0)l=t
      else h=t
    }
    const z=v.flat((l+h)*.5,-6.44,-.065),distance=p.distanceTo(z)
    const start=raw.p.length/3
    for(let j=0;j<=m;j++){
      const u=j/m,c=p.clone().lerp(z,u)
      const outer=Math.min(u,1-u)*distance
      const soil=noise(c.x*.21,c.z*.21)
      const flat=smooth(16,29,distance)
      c.y+=Math.sin(Math.PI*u)*(-.325+flat*(.31*soil-.18))
      raw.add(c,s*.11,u*6,0xbaba99,.634+.26*soil)
      if(outer<1.88||i===0||i===n||distance>59)continue
      const free=s<98||s>r.length-98
      if(!free&&outer<13.5||rand()>.41)continue
      const high=distance>11&&outer>3.1&&rand()<.138
      const type=high?(rand()<.48?'olive-tree':'italian-cypress-mature'):(rand()<.7?'hazel-shrub':'juniper-shrub')
      c.y-=high?.38:.235
      add(type,c,(high?(type==='olive-tree'?.62:.372):.416)*(.758+.407*rand()),.87+.4*rand(),distance<22&&high)
    }
    if(i)raw.strip(start-m-1,m+1)
  }
}
// A rough, outward-sloping rock toe and cast concrete retaining cap on
// either end of the developed terrace, visible on the two merge lanes.
function apron(rock,kerb,rail,r,station,direction,add){
  const h=r.sample(station).heading
  const f=new T.Vector3(Math.sin(h)*direction,0,-Math.cos(h)*direction)
  const at=(x,out,y)=>r.flat(station,-x,y).addScaledVector(f,out)
  const m=14,n=67
  for(let i=0;i<=n;i++){
    const x=15+165*i/n,base=rock.p.length/3
    const w=smooth(15,42,x)*smooth(184,167,x)
    for(let j=0;j<=m;j++){
      const u=j/m
      const step=noise(x*.158,u*6)*1.17+noise(x*.057,u*4)*3.54
      const toe=w*(31+12*noise(.033*x,station))+5
      const extra=smooth(.02,.63,u)
      const out=1.65+toe*u+extra*step*1.45
      const p=at(x,out,-4.33)
      p.y=mix(p.y,-8,u)+extra*step+1.98*Math.sin(u*14.62+.013*x)*Math.sin(Math.PI*u)
      rock.add(p,x*.13,u*8,0xc6c2b5,.82+.21*noise(x*.125,u*8))
    }
    if(i)rock.strip(base-m-1,m+1,direction<0)
  }
  for(let x=17,i=0;x<179;x+=6,i++){
    const y=Math.min(180,x+6)
    kerb.quad(at(x,0,.18),at(y,0,.18),at(y,2.13,.12),at(x,2.13,.12),0x9d9d8f,1,.35)
    kerb.quad(at(x,2.13,.13),at(y,2.13,.13),at(y,2.13,-4.41),at(x,2.13,-4.41),i%3?0x97938b:0x88847b,1.32,1.17)
    kerb.bar(at(x,2.01,.172),at(y,2.01,.172),.69,.43,0xc5bfaf)
    kerb.bar(at(x,2.1,-4.34),at(y,2.1,-4.34),.91,.42,0x8e8676)
    kerb.bar(at(x,2.19,-4.28),at(x,2.19,.27),.54,.56,0xb3a898)
    rail.bar(at(x,1.76,.39),at(x,1.76,1.22),.087,.086,0x435159)
    for(const z of [.785,1.252])rail.bar(at(x,1.76,z),at(y,1.76,z),.083,.075,0x596365)
    if(i%2===0)add('italian-cypress-mature',at(x+.56,.33,.034),.533,.96)
    add('hazel-shrub',at(x+.19,.12,.092),.455,1.52)
    add('olive-tree',at(x+2.65,3.13,-6.84),.83,1.17)
  }
}

export function bluffs(scene,city,net,m,q,plots){
  const r=net.roads[4],rand=random(10481)
  const garden=[],rock=new Parts(),wall=new Parts(),rail=new Parts()
  const belt=()=>{
    const rows={crowns:[],shrubs:[]}
    garden.push(rows)
    return (type,p,scale,width=1,local=false)=>{
      const t=.78+rand()*.275
      rows.crowns.push({type,s:0,x:local?0:80,p,scale,width,yaw:rand()*6.283,
          tint:new T.Color(t*(.86+rand()*.14),t,t*.84)})
    }
  }
  for(const [a,b,end,side] of [[14,302,300,-1],[601,r.length-14,600,1]]){
    const add=belt()
    shoulder(rock,r,a,b,q)
    apron(rock,wall,rail,r,end,side,add)
    const lo=side<0?84:619,hi=side<0?268:r.length-77
    for(let s=lo;s<hi;s+=2.3+rand()*2.531){
      for(const u of [.066,.174,.323,.436]){
        if(rand()<.16)continue
        const f=u+.06*rand(),p=bankPoint(r,s+1.65*rand(),f)
        if(s<106||r.gap(s)<106)continue
        const shrub=u<.1||rand()<.42
        const type=shrub?(rand()>.32?'hazel-shrub':'juniper-shrub')
          :rand()<.75?'olive-tree':'scots-pine'
        const tall=type==='scots-pine'
        p.y-=shrub?.47:1.15
        add(type,p,(tall?.39:shrub?.53:1.02)*(.63+rand()*.67),.94+rand()*.6)
      }
    }
  }
  median(rock,r,27,227,belt())
  median(rock,r,r.length-197,r.length-21,belt())
  // Break up empty lots between the original H1 and D4 shop blocks.
  for(const road of [net.roads[1],r]){
    const add=belt()
    for(let s=road.id===1?197:120;s<road.length-(road.id===1?188:115);s+=6.24+rand()*2.38){
      const p=road.flat(s,13.347)
      if(plots.some(([x,z,len])=>(p.x-x)**2+(p.z-z)**2<(len*.5+2.8)**2))continue
      const A=(u,x,h)=>road.flat(s+u,13.347+x,h)
      const h=.676
      wall.bar(A(-2.91,0,.35),A(2.91,0,.35),2.15,.56,0x9b9186)
      wall.bar(A(-3,0,h),A(3,0,h),2.24,.139,0xccc7b8)
      rail.bar(A(-2.84,0,h+.063),A(2.84,0,h+.063),1.89,.063,0x444136)
      m.esplanade.ground(m.esplanade.local(road,s,13.347),0,5.85,2.2,.85,1.55)
      add(rand()<.24?'plane-tree':'silver-birch',A(0,.04,.6),.407+.132*rand(),1,true)
      for(let i=0;i<4;i++)add('hazel-shrub',A(i*1.34-1.9,.17*rand(),h-.113),.308+.064*rand(),1.21)
    }
  }
  const stone=rock.mesh(city,m.woods,false,true)
  // Retain the same PBR litter, normals and wetness as the wooded road,
  // but use only the local plant contacts here, away from A0's strip map.
  const cells=new Map()
  const rootKey=(x,z)=>Math.floor(x/8)*10000+Math.floor(z/8)
  if(q!==3)for(const plot of garden)for(const t of plot.crowns){
    const key=rootKey(t.p.x,t.p.z)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(t.p)
  }
  const bio=[],g=stone.geometry,a=g.attributes.position,c=g.attributes.color
  const tmp=new T.Vector3()
  for(let j=0;j<a.count;j++){
    tmp.fromBufferAttribute(a,j)
    const k=rootKey(tmp.x,tmp.z)
    let d2=24
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      const strip=cells.get(k+x*10000+z)
      if(strip)for(const p of strip)d2=Math.min(d2,p.distanceToSquared(tmp))
    }
    const shade=.54+.46*smooth(.1,15,d2)
    c.setXYZ(j,c.getX(j)*shade,c.getY(j)*shade,c.getZ(j)*shade)
    bio.push((.785+.24*noise(tmp.x*.137,tmp.z*.158))*smooth(5,18,tmp.y),0,0)
  }
  g.setAttribute('biome',new T.Float32BufferAttribute(bio,3))
  stone.name='Wharf headlands'
  wall.mesh(city,m.cement,true,true).name='Retaining cap'
  const trim=rail.mesh(city,m.iron,true,true)
  trim.name='Wharf rail';trim.userData.detailRadius=212
  const live=createGrove(scene,r,q,true,garden)
  return (cam,day)=>{
    live.root.visible=city.visible
    if(city.visible)live.update(0,day,cam)
  }
}

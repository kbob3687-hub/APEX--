import * as T from 'three'
import {seed,clamp,point,turn,rad,sq,smooth,mix} from './region.js'
import {key,cell,width,urban} from './civil.js'
import {colour} from './graphics.js'
import {botany} from './botany.js'
import {field} from './field.js'

// Fit a plant to the actual TWO triangles emitted by the streamed ground
// sector. A height look-up on the original DEM can be metres too high where
// banks were cut, or slightly too high on the edge of a parking lot.
export function plantBase(ctx,x,z){
  const i=Math.floor(x/width),j=Math.floor(z/width)
  const a=ctx.stream.soil(i,j),m=ctx.config.ground
  if(!a)return {x,z,y:ctx.terrain.land(x,z,Math.min(m,5)),gx:0,gz:0}
  const u=(x-i*width)/m,v=(z-j*width)/m,n=width/m+1
  const l=Math.floor(u),t=Math.floor(v),k=t*n+l
  const b=a.getY(k),c=a.getY(k+1),d=a.getY(k+n),e=a.getY(k+n+1)
  const p=u-l,q=v-t
  return p+q<=1?{x,z,y:b+(c-b)*p+(d-b)*q,gx:(c-b)/m,gz:(d-b)/m}:
    {x,z,y:e+(d-e)*(1-p)+(c-e)*(1-q),gx:(e-d)/m,gz:(e-c)/m}
}
const pine='scots-pine',fir='norway-spruce',cedar='italian-cypress-mature',birch='silver-birch',maple='plane-tree'
const young='young-spruce',hazel='hazel-shrub',ground='meadow-grass-patch',juniper='juniper-shrub'
const reed='miscanthus',flowers='wildflower-patch'
const sides=['oishi','quay','lake','deck','birch','pass']
const deciduous=[0xb4a769,0xcf965a,0xd0bf84,0xb69561,0xf3a15c,0xbdbf78,0xa38254]
function autumn(r){
  return colour(deciduous[Math.floor(r()*deciduous.length)]).multiplyScalar(1.86+1.34*r())
}
function forestColour(r,type){
  if(type===birch||type===maple)return r()<.518?autumn(r):new T.Color(.89,.87,.627).multiplyScalar(.69+r()*.57)
  if(type===cedar||type===fir)return new T.Color(.633,.686,.556).multiplyScalar(.66+r()*.73)
  return new T.Color(.778,.799,.693).multiplyScalar(.61+r()*.753)
}
function openSight(map,x,z){
  const dx=9925-x,dz=z-4142
  // The westward sightline descends across the two hairpins, several tiles
  // away from the parking pad. It cuts diagonally across the local road frame.
  if(dx>-18&&dx<620&&Math.abs(dz-dx*.065)<57+dx*.742)return true
  for(const i of [0,8,10,11,3,1,9]){
    const a=map.lots[i],p=a.p
    const along=(x-p.x)*p.fx+(z-p.z)*p.fz
    const across=(-(x-p.x)*p.fz+(z-p.z)*p.fx)*a.sign
    if(across<-1)continue
    if(i===10&&along>-24&&along<380&&across<495)return true
    if(i===0&&across<268&&Math.abs(along+across*.42)<44+across*.39)return true
    if(across<208&&Math.abs(along)<a.span+across*.5)return true
  }
  return false
}
function excluded(ctx,x,z,margin,habitat){
  const {terrain,town}=ctx
  if(!town.estate.free(x,z,.85*margin)||!terrain.free(x,z,margin))return true
  if(!habitat)return false
  const {road,s}=habitat
  if(road.tunnel(s)>.08)return true
  if(road.i===35&&s>1670&&s<3924&&habitat.side<0)return true
  if(urban(road.i,s)&&habitat.d2<(road.half+margin+2.06)**2)return true
  return false
}
export function vegetation(ctx){
  const {q,terrain,map,relief,config}=ctx
  const bot=botany(ctx),fieldSet=field(ctx)
  const tileKinds=bot.tiles
  const debug={trees:0,low:0}
  function build(group,i,j,k,lod){
    const x0=i*width,z0=j*width
    const trees=[],shrubs=[],tufts=[]
    const rnd=seed(0x36c2d8^Math.imul(i,0xdf1727)^Math.imul(j,0xa41c1f1))
    function grow(list,name,p,height,root,width=1,tint,random=rnd){
      const data=tileKinds[name]
      const w=height*width*data[4]/data[5]
      p.y-=root
      list.push({name,p,w,h:height,yaw:random()*6.2831,tint:tint||forestColour(random,name)})
    }
    function tree(x,z,r,hedge=false,garden=false){
      const road=terrain.survey(x,z),land=relief.cover(x,z)
      const urbanNode=road&&urban(road.edge,road.s)
      const small=urbanNode||land===50||garden
      const loose=land===30||land===40
      if(!hedge&&!garden){
        const odds=land===10?.97:land===20?.47:loose?.136:land===50?.138:.05
        if(r()>odds)return
      }
      if(excluded(ctx,x,z,garden?1.12:small?1.82:2.7,road)||openSight(map,x,z))return
      const p=plantBase(ctx,x,z)
      if(p.y<terrain.water(x,z).level-3&&terrain.water(x,z).sdf(x,z)<6||Math.abs(p.gx)+Math.abs(p.gz)>1.66)return
      const species=r(),pineBelt=!small&&(.5+.5*Math.sin(.014*x+.016*z)+.25*Math.sin(.027*x-.009*z)>.56||x>1200&&z>500)
      let kind=garden?r()>.4?juniper:birch:small?species<.33?birch:species<.46?maple:species<.73?juniper:pine:
        pineBelt?species<.51?fir:species<.72?pine:species<.822?birch:species<.938?cedar:maple:
        species<.26?pine:species<.495?birch:species<.71?maple:species<.91?fir:cedar
      const multi=kind===juniper?.214:1
      const h=multi*(small?3.72+r()*6.37:(hedge?8.75:10.85)+r()*10.73+r()*2.25)
      const w=(kind===fir?.831:kind===cedar?1.27:kind===maple?.803:.91)*(.835+.31*r())
      grow(trees,kind,p,h,.081+.012*h,w,forestColour(r,kind),r)
    }
    // Jitter is independent of the sector LOD. Same crown at every range.
    const cells=22
    for(let a=0;a<cells;a++)for(let b=0;b<cells;b++){
      const x=x0+(a+.044+rnd()*.911)*width/cells,z=z0+(b+.044+rnd()*.911)*width/cells
      tree(x,z,rnd)
    }
    const route=ctx.road.tiles.get(k)
    if(route){
      for(const section of route.sections){
        const {r,s,t}=section
        const local=seed(Math.imul(r.i+41,31337)^Math.imul(section.j+721,1101971))
        const station=(s+t)/2
        if(r.tunnel(station)>.005||r.bridge(station)||station<16||station>r.length-16)continue
        const city=urban(r.i,station),meadow=r.i===35&&station>1780&&station<3970
        for(const sign of [-1,1]){
          const sparse=city&&local()>.192
          if(sparse||r.onBay(station,sign,3))continue
          const f=r.sample(station,sign*(r.half+(city?3.81:5.33)+local()*5.7))
          const gap=terrain.water(f.x,f.z).sdf(f.x,f.z)
          const belt=r.i===19||r.i===23||r.i===15
          const visible=gap>0&&(belt||gap>26||local()>.72)&&(!meadow||sign>0)
          if(visible&&local()<(city?.625:belt?.657:.363))tree(f.x,f.z,local,true,!!city)
          if(lod===2)continue
          const n=city?1:(q===0?3:q===1?5:q===2?7:9)
          for(let h=0;h<n;h++){
            const dist=city?3.22+local()*2.91:h===0?.63+local()*1.02:.95+local()**2*8.9
            const q0=r.sample(mix(s,t,local()),sign*(r.half+dist))
            const x=q0.x,z=q0.z
            const shrubby=!meadow&&dist>2.4&&local()<.386
            if(!ctx.town.estate.free(x,z,shrubby?.988:.424)||!terrain.free(x,z,shrubby?1.93:.58))continue
            const p=plantBase(ctx,x,z)
            if(sq(p.gx,p.gz)>1.33||p.y<q0.y-7)continue
            const t0=local()
            const autumnGrass=meadow||gap<39||local()>.68
            const k=shrubby?(t0<.22?young:t0<.81?hazel:juniper):
              autumnGrass?t0>.655?ground:reed:t0<.16?flowers:t0<.7?ground:reed
            const v=shrubby?.78+local()*2.11:meadow?.8+local()*.73:.285+local()*.596
            const tint=shrubby&&local()<.69?forestColour(local,k):autumnGrass?
              new T.Color(1.17,.826,.508).multiplyScalar(.724+local()*.548):new T.Color(.721,.739,.49).multiplyScalar(.67+local()*.55)
            const span=1+local()*.5
            if(k===reed){
              const yaw=local()*6.283
              const index=Math.floor(t0*91)%4
              tufts.push({p,index,h:v,w:v*span,yaw,tint:tint.lerp(new T.Color(.795,.82,.746),.58)})
            }else grow(shrubs,k,p,v,.04,span,tint,local)
          }
        }
      }
    }
    // Shore tufts and the silver-grass field outside the two viewing bays.
    if(lod<2){
      for(const l of map.lots){
        if(!sides.includes(l.id)||Math.abs(l.p.x-x0-96)>209||Math.abs(l.p.z-z0-96)>209)continue
        const isPark=l.id==='oishi',isLookout=l.id==='deck'
        const r=seed(197477*(l.edge+1)+l.s)
        const n=isLookout?1130:isPark?1810:334
        for(let h=0;h<n;h++){
          const a=isLookout?-l.span-.37-r()**1.521*53.52:(r()-.5)*(l.span*2+27)
          const b=isLookout?-18+r()*67:l.depth+1.04+r()**1.39*(isPark?35:16)
          const g=point(l.p,a,b*l.sign)
          const x=g.x,z=g.z
          if(key(x,z)!==k||!terrain.free(x,z,1)||!ctx.town.estate.free(x,z,.63))continue
          const p=plantBase(ctx,x,z)
          const spr=seed(13391*h+48177)
          const wave=.44*Math.sin(.461*x-.163*z)+.376*Math.sin(.551*z+.156*x)+.237*Math.sin(.924*x+.371*z)
          const d=b-l.depth-.86*Math.sin(a*.297)
          const yaw=spr()*6.283
          if(isPark&&d<16.31){
            if(Math.abs(a-.387*Math.sin(d*.769))<1.87)continue
            const front=d<5.72,back=d>11.51
            const index=front?8:back?7:spr()<.124?6:4+Number(wave+spr()*.537>.27)
            const size=(front?.45:back?.69:.866)+spr()*.177+wave*.112
            const tint=new T.Color(.966,.941,.948).multiplyScalar(.703+spr()*.322)
            tufts.push({p,index,h:size*(front?1.385:1),w:size*(front?1.74:1.309),tint,yaw})
          }else{
            if(wave<-.19&&spr()>.396||isPark&&spr()>.52)continue
            const index=Math.floor(spr()*4)
            const size=(isLookout?.86:isPark?.44:.61)+spr()*(isLookout?.74:.485)+wave*.332
            const tint=new T.Color(1.082,1.014,.919).multiplyScalar(.714+spr()*.476)
            tufts.push({p,index,h:size,w:size*(1.04+spr()*.55),tint,yaw})
          }
        }
      }
    }
    bot.batch(group,trees,lod)
    bot.batch(group,shrubs,lod,true)
    fieldSet.batch(group,tufts,lod)
    debug.trees+=trees.length;debug.low+=shrubs.length+tufts.length
  }
  return {build,update:bot.update,bot,debug}
}

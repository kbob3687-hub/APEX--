import * as T from 'three'
import {vehicle} from '../../src/vehicle.js'
import {texturesReady} from '../../src/baked.js'
import {cars} from '../../src/cars.js'
import {database} from './data.js'
import {Traveller} from './drive.js'
import {profile,visits} from './graphics.js'
import {clamp,mix,rad,smooth,point,azimuth,turn} from './region.js'
import {daylight,hours,atmospheres} from './light.js'
import {Terrain,landscape} from './earth.js'
import {lakes} from './lake.js'
import {roads} from './civil.js'
import {models} from './models.js'
import {fleet} from './fleet.js'
import {bodywork} from './coachwork.js'
import {town} from './town.js'
import {vegetation} from './vegetation.js'
import {streaming} from './stream.js'

export const pauseTurn=()=>new Promise(resolve=>setTimeout(resolve,0))
export function lens(place){
  return {scenic:true,yaw:place.lens*rad,pitch:3.6*rad,lift:1.75,dx:0,dz:0,fov:place.zoom,a:.13,h:1.71,r:7}
}
function rearWindow(ctx){
  const {car,climate,config,renderer,scene}=ctx
  const c=new T.PerspectiveCamera(30,4.2,.23,55500)
  c.layers.set(2)
  let elapsed=100,frames=0
  const last=new T.Vector3
  return {get frames(){return frames},draw(dt,blocked,force){
    if(!car.sys.inside){elapsed=100;return}
    elapsed+=dt
    if(!force&&elapsed<(blocked?1.35:1)/config.mirrors&&last.distanceToSquared(car.root.position)<156)return
    elapsed=0;frames++
    const old=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate
    const {root,cam}=car
    last.copy(root.position)
    c.position.set(0,car.sys.eye+.15,1.18).applyQuaternion(root.quaternion).add(root.position)
    c.quaternion.copy(root.quaternion);c.rotateY(Math.PI);c.rotateX(-.045)
    try{
      cam.visible=false
      climate.sky.sky.position.copy(c.position)
      renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(car.rear)
      renderer.render(scene,c)
    }finally{
      renderer.setRenderTarget(old);cam.visible=true
      climate.sky.sky.position.copy(cam.position)
      renderer.shadowMap.needsUpdate=shadow
    }
  }}
}
export async function world(canvas,options={},stage=()=>{}){
  const q=clamp(options.q|0,0,3),config=profile[q]
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',alpha:false,antialias:config.aa})
  renderer.info.autoReset=false
  renderer.toneMapping=T.AgXToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.setClearColor(0x95afc5)
  const scene=new T.Scene()
  stage(.08,'读取富士北麓高程')
  await pauseTurn()
  const {map,relief}=database()
  const terrain=new Terrain(map,relief)
  stage(.25,'采样天空与湖面')
  await pauseTurn()
  const [climate,car]=await Promise.all([daylight(scene,renderer,q),vehicle(scene,q)])
  const model=clamp(options.car|0,0,cars.length-1)
  car.use(model);car.paint(options.paint??cars[model].colour)
  scene.add(car.cam)
  scene.traverse(o=>{if(o.isLight)visits(o,true,false)})
  const trav=new Traveller(map,car.sys,model)
  const ctx={renderer,q,scene,config,car,climate,trav,map,terrain,relief}
  stage(.46,'划分地貌与道路')
  await pauseTurn()
  ctx.earth=landscape(ctx)
  ctx.water=lakes(ctx)
  ctx.road=roads(ctx)
  stage(.61,'整理沿途街景')
  await pauseTurn()
  ctx.kit=models(ctx)
  ctx.town=town(ctx)
  ctx.forest=vegetation(ctx)
  const stream=ctx.stream=streaming(ctx)
  const rear=rearWindow(ctx)
  const settings=ctx.state={
    hour:options.hour??hours[0],weather:options.weather||0,mode:options.mode||0,
    lights:0,back:false,orbit:lens(map.places[0]),zoom:1,mirror:true,
    scale:1,auto:false,followRoad:false
  }
  const {cam,sys}=car
  const stats=ctx.stats={frame:0,calls:0,tris:0,geometries:0,textures:0,mirrors:0,lake:0,day:1,shadow:0,tunnel:0}
  const pos=new T.Vector3(1e5,1e5,1e5),shadowFrom=pos.clone()
  let placed=-1,aspect=1,lastMode=-2,lastWeather=-1,lastHour=-1
  const place=map.places.find(a=>a.id===options.place)||map.places[0]
  trav.place(place,options.dir||place.dir)
  trav.seconds=options.time??4.95
  ctx.traffic=await fleet(ctx,options.traffic??2)
  ctx.coach=bodywork(ctx)
  ctx.resize=(w,h,scale=settings.scale,unlimited=false)=>{
    aspect=w/h
    const r=unlimited?1:Math.min(devicePixelRatio,config.pixel,config.width/w,config.width*.76/h)*scale
    renderer.setSize(Math.max(2,w*r|0),Math.max(2,h*r|0),false)
    settings.scale=scale
  }
  ctx.resize(innerWidth,innerHeight)
  const snap=ctx.snap=(site,dir)=>{
    trav.place(site,dir||site.dir)
    settings.orbit=lens(site)
    car.cut()
  }
  const frame=ctx.draw=(dt=0,fresh=false)=>{
    const s=settings,d=trav.drive,qry=trav.q,time=trav.seconds,p=trav.pose()
    const reset=trav.placed!==placed
    if(reset)car.cut()
    stream.update(p.x,p.z,reset||fresh)
    const photo=s.mode===4
    const tunnel=qry.road.tunnel(qry.s),localWeather=atmospheres[s.weather]
    const lights=sys.running&&(s.lights===1||(s.lights===0&&(tunnel>.22||s.hour>16.47||s.hour<6.5||localWeather.rain>0)))
    const change=fresh||reset||s.mode!==lastMode||s.weather!==lastWeather||Math.abs(lastHour-s.hour)>.12
    lastMode=s.mode;lastWeather=s.weather;lastHour=s.hour;placed=trav.placed
    stats.tunnel=tunnel;trav.wet=localWeather.wet
    sys.rain=localWeather.rain*(1-tunnel)
    sys.day=stats.day;sys.hour=s.hour
    sys.wind(dt,sys.rain,d.speed)
    cam.near=s.mode===5?.078:photo?.165:.275
    cam.far=56000
    car.update(p,trav.visual(),tunnel,time,dt,s.mode,aspect,s.orbit,s.back,lights)
    if(photo&&s.orbit.scenic){
      const {yaw,pitch,lift,dx,dz,fov}=s.orbit
      cam.position.set(p.x+dx,p.y+lift,p.z+dz)
      cam.rotation.set(pitch,-yaw,0,'YXZ')
      cam.fov=fov;cam.clearViewOffset()
      car.root.visible=false
    }else if(photo){
      if(s.orbit.shift)cam.rotateX(s.orbit.shift)
      cam.updateProjectionMatrix()
    }else if(s.zoom!==1){
      cam.fov*=s.zoom
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    stats.day=sys.day=climate.update(car.root.position,cam,s.hour,localWeather,time,tunnel,photo,lights,sys.high)
    renderer.toneMappingExposure*=2**(s.ev||0)
    climate.u.headPos.value.copy(car.root.position).add(new T.Vector3(0,.75,0))
    climate.u.headDir.value.set(p.fx,p.grade,p.fz).normalize()
    ctx.town?.update(p,time,dt)
    ctx.forest.update(p,time,dt,change)
    ctx.traffic?.sync(p,time,dt)
    renderer.info.reset()
    const moving=pos.distanceToSquared(car.root.position)>.00001
    const cast=change||shadowFrom.distanceToSquared(car.root.position)>16||
      stats.frame%config.sun===0&&(moving||Math.abs(d.speed)>.2||stats.frame%12===0||photo)
    if(cast){
      renderer.shadowMap.needsUpdate=true
      shadowFrom.copy(car.root.position);stats.shadow++
    }
    pos.copy(car.root.position)
    const lake=ctx.water.draw(cam,dt,change)
    if(s.mirror)rear.draw(dt,lake,change)
    ctx.coach.draw(dt,change,lake||cast&&q===1)
    stats.probe=ctx.coach.faces
    renderer.render(scene,cam)
    const info=renderer.info
    stats.frame++;stats.calls=info.render.calls;stats.tris=info.render.triangles
    stats.geometries=info.memory.geometries;stats.textures=info.memory.textures
    stats.mirrors=rear.frames;stats.lake=ctx.water.frames
    return stats
  }
  ctx.status=()=>{
    const {drive:d,nav,q:p}=trav
    return {...stats,size:[canvas.width,canvas.height],road:p.edge,at:p.s,side:p.side,gap:p.gap,heading:d.yaw/rad,
      xyz:car.root.position.toArray(),eye:cam.position.toArray(),fov:cam.fov,hour:settings.hour,weather:settings.weather,
      spd:d.speed*3.6,rpm:d.rpm,gear:d.gear,odo:trav.odo,time:trav.seconds,placed:trav.placed,hits:trav.hits,
      engine:sys.running,inside:sys.inside,lights:sys.lights,wait:nav.trace?.pending,guide:trav.guided,remaining:nav.remaining,
      goal:nav.goal?.id,arrived:nav.arrived,hold:trav.hold,replans:nav.replans,mode:settings.mode,
      traffic:{...ctx.traffic.sim.stats,drawn:ctx.traffic.pool.drawn,active:ctx.traffic.sim.cars.length},fullTrees:ctx.forest.bot.count,lots:ctx.town.estate.all.length,survey:ctx.town.estate.survey,train:ctx.town.junction.line.at,tiles:stream.stats(),models:[...ctx.kit.seen]}
  }
  stream.request(trav.drive.x,-trav.drive.s,true)
  stage(.72,'铺设首段道路')
  while(stream.resolve(35))await pauseTurn()
  await texturesReady()
  stage(.85,'准备车漆与地表材质')
  await pauseTurn()
  frame(0,true)
  stage(.97,'校准视角')
  await pauseTurn()
  frame(0)
  return ctx
}

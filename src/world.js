import { luminous } from './luminous.js'
import { architecture } from './cornice.js'
import { cityLight } from './cityLight.js'
import { cameraWalls } from './cameraWalls.js'
import { roofs } from './portico.js'
import { sunSchedule } from './sunSchedule.js'
import { fieldView } from './fieldView.js'
import { streetView } from './sightline.js'
import { solarCache } from './solarCache.js'
import { depthSun } from './sunDepth.js'
import { lightBridges } from './stays.js'
import { texturesReady } from './baked.js'
import { stills } from './still.js'
import { contactPass } from './contact.js'
import { scenery } from './scenery.js'
import { shallows } from './shore.js'
import { formation } from './formation.js'
import * as T from 'three'
import { reflections, drivingEffects } from './effects.js'
import { createSky, sunDir } from './sky.js'
import { createRoute, smooth } from './route.js'
import { materials, landscape } from './land.js'
import { infrastructure } from './works.js'
import { createNetwork } from './network.js'
import { districts } from './districts.js'
import { createWeather } from './weather.js'
import { adaptRoad,shelter } from './access.js'
import { quay } from './quay.js'
import { lanes } from './lanes.js'
import { makeTraffic } from './traffic.js'
import { waterfront } from './waterfront.js'
import { life } from './life.js'
import { motorpool } from './motorpool.js'
import { crossings } from './crossings.js'
import { rearCamera } from './rear.js'
import { vehicle } from './vehicle.js'
import { createGrove,windAt } from './grove.js'
export const profiles = [
  { name: '流畅', height: 600, aa: false, far: 610, shadow: 2 },
  { name: '均衡', height: 720, aa: true, far: 710, shadow: 1 },
  { name: '高', height: 1080, aa: true, far: 1150, shadow: 1 },
  { name: '极致写实', height: 2160, aa: true, far: 1570, shadow: 1 },
]
export async function createWorld(quality, canvas, stage) {
  const opt = profiles[quality]
  // The game covers the viewport. Keep MSAA alpha-to-coverage in the
  // foliage shader but never export its coverage as transparent sky pixels.
  // The HDR contact pass uses its own RGBA target with separate storage.
  const context=canvas.getContext('webgl2',{alpha:false, antialias:opt.aa,depth:true,stencil:false,
    premultipliedAlpha:true,powerPreference:'high-performance'})
  if(!context) throw new Error('WebGL 2')
  const renderer=new T.WebGLRenderer({canvas,context,alpha:false,antialias:opt.aa})
  renderer.toneMapping = T.AgXToneMapping
  renderer.toneMappingExposure = 0.87
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type =
    quality === 0 ? T.BasicShadowMap : quality === 1 ? T.PCFSoftShadowMap : T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const finish = quality === 3 ? contactPass(renderer) : null
  const photo=stills(renderer,quality,finish)
  const gl = renderer.getContext(),
    dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL2'
  const scene = new T.Scene(),
    base = createRoute(),
    net = createNetwork(base),
    route = net.route
  const graph=lanes(net), traffic=makeTraffic(graph)
  const sky = await createSky(scene, renderer, quality)
  await stage(2,'正在铺设路网与海岸地形')
  const staticFrom = scene.children.length
  const m = materials(quality),
    chunks = landscape(scene, base, m, quality)
  infrastructure(scene, base, m, chunks, quality)
  await stage(3,'正在布置林地与街区')
  const grove = createGrove(scene, base, quality, false, null, m.woods.userData.imprint),
    surroundings = districts(scene, net, m, quality, opt.far)
  const quarter=quay(scene,net,m,quality)
  const shoal=shallows(scene,m,quality)
  sky.uniforms.tidalBand.value=shoal.field
  const scans=formation(scene,base,quality,shoal.points,net.roads[3])
  for (const item of chunks) item.center = base.flat(item.mid)
  // Buildings, terrain and tree parents never move. Vegetation LOD changes instance buffers.
  for (const root of scene.children.slice(staticFrom)) {
    root.updateMatrixWorld(true)
    root.traverse((obj) => {
      obj.matrixAutoUpdate = false
      obj.matrixWorldAutoUpdate = false
    })
  }
  const streetLight=cityLight(scene,m,quality)
  const cladding=architecture(scene,quality)
  const cityCamera=cameraWalls(scene)
  const lightsOnRoad=luminous(scene,quality)
  const signals=crossings(scene,graph,m,lightsOnRoad)
  const farLod=scenery(scene,quality)
  await stage(4,'正在装配车辆与驾驶舱')
  const [car,pool,habitat,pier]=await Promise.all([
    vehicle(scene,quality),motorpool(scene,net,quality,lightsOnRoad),life(scene,net,quality),waterfront(scene,net,m,quality)])
  scene.add(car.cam)
  quarter.shop.connect(renderer,car,quarter.signs)
  const sight=quality<=1?streetView(scene,quarter.shop):null
  const fields=sight?fieldView(scene):null
  const reflect = reflections(renderer, scene, car, quality),
    fx = drivingEffects(scene, car)
  const weather = createWeather(scene, renderer, quality, sky, m, car, roofs(net.roads[4]).shader)
  const mirrors = rearCamera(renderer,scene,car,quality,net,m)
  const query=new URLSearchParams(location.search)
  const hardware=quality===1&&!(query.has('qa')&&query.has('packedSun'))&&depthSun(renderer,scene,sky.sun)
  const terrainLight=solarCache(renderer,scene,sky.sun,quality)
  const climate = { hour: 18, rain: 0, wet: 0, lamps: 0 }
  let prev = 0
  let count = 0,
    aspect,
    h
  function resize(scale = 1) {
    aspect = innerWidth / innerHeight
    h = Math.min(Math.round(devicePixelRatio * innerHeight), opt.height) * scale
    renderer.setSize(Math.round(h * aspect), Math.round(h), false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
  }
  resize()
  const forward = new T.Vector3(),
    projected = new T.Vector3(),
    flare = document.getElementById('sun')
  await stage(5,'正在准备材质与反射')
  await texturesReady()
  // Ask the browser to link the initial programs together on the graphics
  // driver. Use the same render target encoding as the real player view.
  if(renderer.extensions.has('KHR_parallel_shader_compile')){
    performance.mark('apex.link-start')
    if(!finish)await renderer.compileAsync(scene,car.cam)
    performance.mark('apex.screen-'+renderer.info.programs.length)
    const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
    renderer.setRenderTarget(hdr)
    try{
      if(finish)await renderer.compileAsync(scene,car.cam)
      else{
        // Offscreen reflection receivers use the same light layout but a
        // linear target. Borrow only the environmental drawing objects.
        const reflection=new T.Group()
        for(const root of scene.children)if(root!==car.root&&root!==car.cam)
          root.traverse(o=>{
            if(o.isMesh||o.isPoints||o.isSprite)reflection.children.push(o)
          })
        await renderer.compileAsync(reflection,car.cam,scene)
      }
    }finally{renderer.setRenderTarget(null);hdr.dispose()}
    performance.mark('apex.link-end-'+renderer.info.programs.length)
  }
  // Optional pass census for offline QA. Instrument one draw only, including
  // depth passes that WebGLRenderer.info normally resets before the main view.
  const schedule=sunSchedule()
  const meters={schedule:true,cells:true,microLights:true,streetView:true,horizon:true,multiSample:true,shadows:true,reflections:true,mirror:true,wetMirror:true,fullFleet:false,fullScenery:false}
  let lastCamera
  function census() {
    const fn=renderer.renderBufferDirect
    const samples=[]
    return new Promise(resolve=>{
      renderer.renderBufferDirect=function(camera,scene,geometry,material,obj,group){
        const type=material.isMeshDepthMaterial?'shadow':camera===lastCamera?'main':'aux'
        const name=obj.name||obj.parent?.name||material.name||material.type
        const n=Math.min(geometry.drawRange.count,group?.count??Infinity,geometry.index?.count??geometry.attributes.position.count)/3*(obj.isInstancedMesh?obj.count:1)
        if(n>=1)samples.push([type,name,Math.round(n),material.id])
        return fn.apply(this,arguments)
      }
      requestAnimationFrame(()=>{
        renderer.renderBufferDirect=fn
        resolve(samples)
      })
    })
  }
  // QA only. Pick the actual visible road-cut triangles for an image pixel,
  // excluding billboard vegetation, the sky dome and the cockpit.
  function geology(probes){
    const objects=[],ray=new T.Raycaster()
    scene.traverseVisible(o=>{
      if(!o.isMesh)return
      if(o.userData.hillside||o.material===m.rock||o.material===m.land||
         o.material.name==='Alluvium'||o.material.name==='Litter')objects.push(o)
    })
    return probes.map(([u,v])=>{
      ray.setFromCamera({x:2*u-1,y:1-2*v},lastCamera)
      const hit=ray.intersectObjects(objects,false)[0]
      if(!hit)return null
      const {object,point,face,distance}=hit
      let s=0,dist=Infinity,x=0
      for(let t=0;t<base.length;t+=1){
        const p=base.sample(t)
        const d=(p.x-point.x)**2+(p.z-point.z)**2
        if(d<dist){dist=d;s=t;x=(point.z-p.z)*p.fx-(point.x-p.x)*p.fz}
      }
      return {name:object.name||object.material.name||(object.userData.hillside?'Verge':'Rock'),
        m:object.material.name, side:object.userData.hillside,distance,s,x,y:point.y,normal:face.normal.toArray(),
        point:point.toArray(),triangle:[face.a,face.b,face.c].map(i=>[i,...new T.Vector3().fromBufferAttribute(object.geometry.attributes.position,i).toArray()])}
    })
  }
  function validateView(){
    if(!lastCamera||!sight)return null
    const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
    function draw(){
      renderer.render(scene,lastCamera)
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return [renderer.info.render.calls,renderer.info.render.triangles]
    }
    const gross=draw(),reference=pixels.slice()
    sight.clip(lastCamera)
    let net
    if(meters.cells)fields.clip(lastCamera,sky.sun.shadow.getFrustum())
    try{net=draw()}finally{fields.restore();sight.restore()}
    let count=0,peak=0
    for(let i=0;i<pixels.length;i++)if(reference[i]!==pixels[i]){
      count++
      peak=Math.max(peak,Math.abs(reference[i]-pixels[i]))
    }
    return {...sight.stats,...fields.stats,gross,net,count,peak}
  }
  function resample(){
    if(finish)finish(scene,lastCamera)
    else renderer.render(scene,lastCamera)
    return renderer.domElement.toDataURL('image/png')
  }
  function draw(d, t, dt, view, orbit, back) {
    let p = adaptRoad(net,d,route.sample(d.s)),
      sheltered=shelter(net,d),
      tr = Math.max(smooth(-4,15,route.depth(d.s)),sheltered),
      z = route.zone(d.s)
    const { hour, rain, wet, lamps } = climate
    const sys=car.sys
    const day = smooth(-0.15, 0.095, 0.108 - 0.819 * Math.sin(((hour - 18) * Math.PI) / 12))
    const lights = sys.high || lamps === 1 || (sys.running && lamps === 0 && (hour > 18.12 || hour < 6.22 || rain > 0.13 || tr > 0.07))
    m.bank.userData.moisture.value=m.woods.userData.moisture.value=wet
    m.esplanade.wet.value=m.lighting.wet.value=wet
    lightBridges(m,day)
    streetLight(day,rain)
    sys.day=day
    sys.hour=hour
    sys.rain=rain*(1-tr)
    sys.wind(dt,sys.rain,d.speed)
    const cam = car.update(p, d, tr, t, dt, view, aspect, orbit, back, lights, p.free?cityCamera:null)
    windAt(scene,t,rain,car.root.position)
    forward.set(p.fx, 0, p.fz)
    const beam=m.returns.axis.value.set(0,-.024,-1).normalize().applyQuaternion(car.root.quaternion)
    const head=car.root.position
    m.returns.origin.value.set(head.x+beam.x*1.68,head.y+.77+beam.y*1.68,head.z+beam.z*1.68,
      lights?(sys.high?6.8:3.64):0)
    for (let item of chunks) {
      let delta = Math.abs(item.mid - p.s)
      item.root.visible = net.current.id
        ? item.center.distanceToSquared(car.root.position) < (opt.far * (quality < 2 ? 0.75 : 1)) ** 2
        : Math.min(delta, base.length - delta) <
          (quality < 2 && (z === 'forest' || z === 'mountain') ? opt.far * 0.72 : opt.far)
    }
    farLod(car.root.position,meters.fullScenery)
    cladding(car.root.position)
    scans(cam)
    grove.update(net.nearby(base, d.s), day, cam)
    surroundings(d.s, day, cam, car.root.position)
    lightsOnRoad.start(cam,wet,rain,day,tr,meters.microLights)
    signals(traffic.time,car.root.position,quality<2&&!meters.fullScenery)
    quarter.update(car.root.position,day,dt,net,d,cam)
    pier.update(car.root.position,day,t)
    habitat.update(cam,t,dt,day,rain,sys.inside)
    pool.update(traffic,cam,day,rain,quarter.parked,view,car,meters.fullFleet,wet)
    lightsOnRoad.finish()
    quarter.shop.update(cam,car.root.position)
    sky.update(car.root.position, forward, t, tr, view === 4 || view < 0)
    fx(d, dt, t, view, Math.abs(prev - d.s) > 20, wet * (1 - 0.82 * tr))
    prev = d.s
    const cityRoad=net.current.id===4||(net.current.id===1&&net.current.urban(Math.abs(d.s)))
    const { exposure, flare: flarePower,captured } = weather.update({
      central:cityRoad,
      openBay:sheltered>0&&p.s>370,
      cityShelter:sheltered,
      updateRange:terrainLight?.update,horizon:meters.horizon,
      wetMirror:meters.wetMirror,
      hour,
      rain,
      wet,
      lights,
      t,
      dt,
      tr,
      view,
      cam,
      d,
      p,
    })
    if(meters.reflections)reflect(view, d, dt, hour, rain,p,tr)
    lastCamera=cam
    renderer.toneMappingExposure=sys.studio?1.09:exposure
    quarter.shop.ground(cam,view===4,d.model,hour,rain,lights)
    const mirrorsBefore=mirrors.frames
    if(meters.mirror)mirrors.draw(dt,sys.inside,quality===1&&captured)
    // Draw secondary views with the matching old light matrix before
    // computing this frame's light frustum. Share at most one sun pass.
    const slowStreet=cityRoad&&view!==4&&Math.abs(d.speed)<9.3
    if(sky.sun.intensity===0)count=0
    const due=quality===1&&sys.inside&&view===5&&meters.schedule
      ?schedule.step(sky.sun,dt,true,!!captured||mirrors.frames!==mirrorsBefore,slowStreet)
      :sky.sun.intensity>0&&count++%(quality===1&&slowStreet?2:opt.shadow)===0
    if(quality===1&&(!sys.inside||view!==5||!meters.schedule))schedule.clear()
    renderer.shadowMap.needsUpdate=!sky.sun.shadow.map||(meters.shadows&&due)
    if(renderer.shadowMap.needsUpdate)farLod.shadows(sky.sun,meters.fullScenery)
    const showroom=sys.studio&&quarter.shop.closed
    const shutter=view===4&&(!sys.studio||showroom)&&photo&&meters.multiSample
    let resolved=false
    if(shutter){
      const key=[hour,rain,wet,lamps,lights,showroom?'studio':t,d.model,car.materials.Paint.color.getHex()].join(',')
      resolved=photo.draw(scene,cam,key,car.capture.faces===6&&car.capture.weight>.995)
    }else if(photo?.info.samples)photo.clear()
    if(!resolved){
      const occlusion=sight&&meters.streetView&&!meters.fullScenery&&view!==4
      const grouped=fields&&meters.cells&&!meters.fullScenery&&view!==4
      if(occlusion)sight.clip(cam)
      if(grouped)fields.clip(cam,renderer.shadowMap.needsUpdate?sky.sun.shadow.getFrustum():null)
      try{
        if (finish) finish(scene, cam)
        else renderer.render(scene, cam)
      }finally{
        if(grouped)fields.restore()
        if(occlusion)sight.restore()
      }
    }
    if (flare) {
      projected.copy(cam.position).addScaledVector(sunDir, 500).project(cam)
      const visible = projected.z < 1 && Math.abs(projected.x) < 1.4 && Math.abs(projected.y) < 1.4
      flare.style.opacity = visible
        ? 0.12 * flarePower * Math.max(0, (1 - tr) * (z === 'forest' ? 0.16 : z === 'mountain' ? 0.22 : 0.85))
        : 0
      if (visible) {
        flare.style.left = (projected.x + 1) * 50 + '%'
        flare.style.top = (1 - projected.y) * 50 + '%'
      }
    }
    return tr
  }
  return { draw, schedule:schedule.stats,lightsOnRoad:lightsOnRoad.stats, lens:()=>cityCamera.measure(car.cam.position),validateView,hardware, terrainLight, geology, photo:photo?.info,habitat,census,meters,resample, net, climate, route, renderer, scene, gpu, car, sky, resize, mirrors, graph, traffic, pool }
}

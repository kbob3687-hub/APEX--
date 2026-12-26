import { texturesReady } from './baked.js'
import { contactPass } from './contact.js'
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
import { vehicle } from './vehicle.js'
import { createGrove } from './grove.js'
export const profiles = [
  { name: '流畅', height: 600, aa: false, far: 610, shadow: 2 },
  { name: '均衡', height: 720, aa: true, far: 710, shadow: 1 },
  { name: '高', height: 1080, aa: true, far: 1150, shadow: 1 },
  { name: '极致写实', height: 2160, aa: true, far: 1570, shadow: 1 },
]
export async function createWorld(quality, canvas) {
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
  const gl = renderer.getContext(),
    dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL2'
  const scene = new T.Scene(),
    base = createRoute(),
    net = createNetwork(base),
    route = net.route
  const sky = createSky(scene, renderer, quality)
  const staticFrom = scene.children.length
  const m = materials(quality),
    chunks = landscape(scene, base, m, quality)
  infrastructure(scene, base, m, chunks, quality)
  const scans = formation(scene, base, quality)
  const grove = createGrove(scene, base, quality),
    surroundings = districts(scene, net, m, quality, opt.far)
  for (const item of chunks) item.center = base.flat(item.mid)
  // Buildings, terrain and tree parents never move. Vegetation LOD changes instance buffers.
  for (const root of scene.children.slice(staticFrom)) {
    root.updateMatrixWorld(true)
    root.traverse((obj) => {
      obj.matrixAutoUpdate = false
      obj.matrixWorldAutoUpdate = false
    })
  }
  const car = await vehicle(scene, quality)
  scene.add(car.cam)
  const reflect = reflections(renderer, scene, car, quality),
    fx = drivingEffects(scene, car)
  const weather = createWeather(scene, renderer, quality, sky, m, car)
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
  await texturesReady()
  let lastCamera
  function resample(){
    if(finish)finish(scene,lastCamera)
    else renderer.render(scene,lastCamera)
    return renderer.domElement.toDataURL('image/png')
  }
  function draw(d, t, dt, view, orbit, back) {
    let p = route.sample(d.s),
      tr = smooth(-4, 15, route.depth(d.s)),
      z = route.zone(d.s)
    const { hour, rain, wet, lamps } = climate
    const lights = lamps === 1 || (lamps === 0 && (hour > 18.12 || hour < 6.22 || rain > 0.13 || tr > 0.07))
    const cam = car.update(p, d, tr, t, dt, view, aspect, orbit, back, lights)
    forward.set(p.fx, 0, p.fz)
    for (let item of chunks) {
      let delta = Math.abs(item.mid - p.s)
      item.root.visible = net.current.id
        ? item.center.distanceToSquared(car.root.position) < (opt.far * (quality < 2 ? 0.75 : 1)) ** 2
        : Math.min(delta, base.length - delta) <
          (quality < 2 && (z === 'forest' || z === 'mountain') ? opt.far * 0.72 : opt.far)
    }
    const day = smooth(-0.15, 0.095, 0.108 - 0.819 * Math.sin(((hour - 18) * Math.PI) / 12))
    scans(cam)
    grove.update(net.nearby(base, d.s), day, cam)
    surroundings(d.s, day, cam, car.root.position)
    sky.update(car.root.position, forward, t, tr, view === 4 || view < 0)
    fx(d, dt, t, view, Math.abs(prev - d.s) > 20, wet * (1 - 0.82 * tr))
    prev = d.s
    const { exposure, flare: flarePower } = weather.update({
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
    reflect(view, d, dt, hour, rain,p,tr)
    // Heavy rain and a fully enclosed gallery have zero direct sun. Reusing
    // an unlit shadow atlas avoids a full vegetation pass with no visible effect.
    if(sky.sun.intensity===0)count=0
    renderer.shadowMap.needsUpdate=!sky.sun.shadow.map||(sky.sun.intensity>0&&count++%opt.shadow===0)
    lastCamera=cam
    renderer.toneMappingExposure = exposure
    if (finish) finish(scene, cam)
    else renderer.render(scene, cam)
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
  return { draw, resample, net, climate, route, renderer, scene, gpu, car, sky, resize }
}

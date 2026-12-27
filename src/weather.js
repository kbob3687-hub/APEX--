import { wetSources } from './luminous.js'
import { roadWater } from './pavement.js'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { sunDir } from './sky.js'
import { clamp, mix, random, smooth } from './route.js'

const up = new T.Vector3(0, 1, 0),
  zAxis = new T.Vector3(0, 0, 1)
const white = new T.Color(0xffffff)
const nightFog = new T.Color(0x263958),
  amberFog = new T.Color(0xd8c4b0),
  blueFog = new T.Color(0xa3b4c0)
const rainFog = new T.Color(0xa5b0b6),
  darkRain = new T.Color(0x23334b)
const sunGold = new T.Color(0xffd6a6),
  sunIce = new T.Color(0xabcfff),
  sunNoon = new T.Color(0xfff4dd)
const gallerySky = new T.Color(0xffe5cc),galleryFloor=new T.Color(0x918379)
const hemiGold = new T.Color(0xc6deff),
  hemiBlue = new T.Color(0x9acaff),
  hemiDark = new T.Color(0x86b4ed)
const groundGold = new T.Color(0xd9ae94),
  groundBlue = new T.Color(0xcdbfaf),
  groundDark = new T.Color(0x6181a7)

// Project a short stretch of the local road plane into an oblique camera.
// The reflective sheet is an input to the asphalt material, never a second
// road mesh. Reusing the last matrix keeps the result world-anchored.
function reflections(renderer, scene, quality, materials, car, uniforms) {
  if (!quality) return () => {}
  const width = [0, 320, 608, 960][quality]
  // Ground cover and very distant trees only occupy subpixels in a
  // 320px reflection. Preserve full geometry in the main view.
  const detail = [],
    restore = []
  if (quality === 1)
    scene.traverse((o) => {
      if(o.isInstancedMesh && (o.name==='Verge'||o.name==='Highland'||
        o.name.startsWith('Coastal scan 0')||(o.name.startsWith('Coastal scan ')&&o.name.endsWith('L0'))))detail.push(o)
    })
  const reflector = new Reflector(new T.PlaneGeometry(1, 1), {
    textureWidth: width,
    textureHeight: Math.round(width * 0.57),
    multisample: 0,
    clipBias: 0.001,
  })
  if (quality===1){
    // A fourth layer for narrow water reflections. City decoration and
    // landscape geometry behind the buildings would be fully submitted to
    // a 320-wide buffer. Keep the lit silhouette and the moving vehicles.
    scene.traverse(o=>{
      if(o.isLight){o.layers.enable(3);return}
      if(!o.isMesh&&!o.isPoints&&!o.isSprite)return
      if(o.renderOrder===1000||o.renderOrder===50||o.userData.mirror||
         o.name==='Canopy'||o.name==='Massif'||o.name==='Inland ridge'||
         o.name==='Wharf headlands'||o.name==='Palms'||o.name==='Palm trunks'||o.name==='Avenue sign'||o.name==='Waterfront show windows'||o.name.startsWith('Shelter ')||
         o.name.startsWith('Quay 4 ')&&/ (wall|glass|lit|sign|pane)$/.test(o.name)||
         /^Network (pool|glow|iron)$/.test(o.name)||
         /^(V · (Derrick|Shelter)|Quay signals|Bridge|A0 tunnel|Quay \/|Span)/.test(o.name||o.material?.name||''))o.layers.enable(3)
      if(o.name==='Quay 4 cement'||o.name==='Quay 4 road')o.layers.disable(3)
    })
  }
  const toLocal = new T.Matrix4(),
    normal = new T.Vector3()
  const captureTexture = reflector.getRenderTarget().texture
  captureTexture.generateMipmaps = true
  captureTexture.minFilter = T.LinearMipmapLinearFilter
  uniforms.roadReflection.value = captureTexture
  let skip = 0,
    lastView = -99
  return function capture(cam, view, amount, mesh, central) {
    if (amount < 0.025) {
      uniforms.sheetEnabled.value = 0
      skip = 0
      return
    }
    if (view !== lastView) skip = 0
    lastView = view
    if (skip-- > 0) return
    skip = [0, 3, 1, 0][quality]
    cam.updateMatrixWorld()
    normal.copy(up).applyQuaternion(car.root.quaternion)
    reflector.position.copy(car.root.position).addScaledVector(normal, -0.015)
    reflector.quaternion.setFromUnitVectors(zAxis, normal)
    reflector.updateMatrixWorld()
    const shadowFlag = renderer.shadowMap.needsUpdate
    const carVisible = car.root.visible,
      camVisible = cam.visible
    const visibility = materials.map((m) => m.visible)
    try {
      renderer.shadowMap.needsUpdate = false
      cam.visible = false
      mesh.visible = false
      if (quality === 1) {
        car.root.visible = false
        for (const object of detail)
          if (object.visible) {
            object.visible = false
            restore.push(object)
          }
      }
      for (const material of materials) material.visible = false
      if(quality===1)reflector.camera.layers.set(central?3:0)
      reflector.camera.layers.enable(wetSources)
      reflector.onBeforeRender(renderer, scene, cam)
      toLocal.copy(reflector.matrixWorld).invert()
      uniforms.roadProject.value.multiplyMatrices(reflector.material.uniforms.textureMatrix.value, toLocal)
      uniforms.sheetEnabled.value = 1
      return true
    } finally {
      materials.forEach((material, i) => {
        material.visible = visibility[i]
      })
      for (const object of restore) object.visible = true
      restore.length = 0
      car.root.visible = carVisible
      cam.visible = camVisible
      renderer.shadowMap.needsUpdate = shadowFlag
    }
  }
}

// A deterministic world-space volume. Each drop sweeps out a short
// exposure-aligned segment; camera speed and wind control its inclination.
function shower(scene, quality,roofsGL) {
  const count = [2450, 4400, 6800, 9300][quality],
    rand = random(893)
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  geo.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: 4 * count }, rand), 4))
  geo.instanceCount = count
  const uniforms = {
    windTime: { value: 0 },
    density: { value: 0 },
    dSpeed: { value: new T.Vector3() },
    nightHead: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: roofsGL+`
      attribute vec4 seed;
      uniform float windTime, density, nightHead;
      uniform vec3 dSpeed;
      varying float a,w;
      void main(){
        vec3 size=vec3(41.,18.,41.);
        vec3 wind=vec3(2.6,-14.-seed.w*7.,1.25);
        vec3 rel=mod(seed.xyz*size+wind*windTime-cameraPosition+size*.5,size)-size*.5;
        vec3 eye=mat3(viewMatrix)*rel;
        float range=length(eye);
        vec3 mv=mat3(viewMatrix)*(wind-dSpeed);
        vec2 lineDir=normalize(mv.xy+mv.z*eye.xy/max(.1,-eye.z)+vec2(.0001));
        float span=mix(.0028,.0081,seed.w);
        eye+=mv*span*position.y;
        eye.xy+=vec2(lineDir.y,-lineDir.x)*position.x*max(.004,range*.0009);
        gl_Position=projectionMatrix*vec4(eye,1.);
        float vis=smoothstep(1.1,3.,range)*(1.-smoothstep(13.,20.4,range));
        float head=(1.-smoothstep(.1,.51,length(eye.xy)/max(.01,-eye.z)))*nightHead;
        float terrace=roofDistance(roofRanges(cameraPosition.xz+rel.xz));
        a=smoothstep(-.095,.45,terrace)*density*vis*(.061+seed.w*.21+head*.115);
        w=position.x;
      }`,
    fragmentShader: `
      varying float a,w;
      void main(){ gl_FragColor=vec4(.75,.83,.9,a*max(0.,1.-w*w)*${quality === 3 ? '0.24' : '0.87'}); }
    `,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 15
  scene.add(mesh)
  mesh.name = 'Rain'
  return {
    mesh,
    update(t, rain, car, d, head) {
      mesh.visible = rain > 0.015
      if (!mesh.visible) return
      uniforms.density.value = Math.sqrt(rain)
      uniforms.windTime.value = t
      uniforms.dSpeed.value.set(0, 0, -d.speed).applyQuaternion(car.root.quaternion)
      uniforms.nightHead.value = head ? 1 : 0
      geo.instanceCount = Math.floor(count * (0.29 + 0.71 * rain))
    },
  }
}

export function createWeather(scene, renderer, quality, sky, m, car, roofsGL) {
  const u = sky.uniforms
  const water = {
    arcade:m.lighting.sampler,nightPower:m.lighting.lights,
    roadProject: { value: new T.Matrix4() },
    vehicleInverse: { value: new T.Matrix4() },
    roadNoise: u.ripples,
    roadReflection: { value: null },
    filmWater: { value: 0 },
    sheetEnabled: { value: 0 },
    downpour: { value: 0 },
    wetClock: u.clock,
    brakeGlow: { value: 0 },
    headGlow: { value: 0 },
  }
  const surfaces = Array.from(new Set([m.road, ...(m.roads || [])]))
  for (let mat of surfaces) roadWater(mat, water,roofsGL)
  const capture = reflections(renderer, scene, quality, surfaces, car, water)
  const drops = shower(scene, quality,roofsGL),
    aim = new T.Vector3()
  const uniforms = { day: 1, exposure: 0.9, flare: 1, captured:false }
  const { sun, hemi } = sky
  const tempFog = new T.Color()
  return {
    update({ updateRange,horizon,central=false, wetMirror=true, hour = 18, rain = 0, wet = rain, lights = false, t = 0, tr = 0, openBay = false, cityShelter = 0, view = 0, cam, d }) {
      const phase = ((hour - 18) * Math.PI) / 12,
        azimuth = 0.4633 + phase
      const elevation = 0.108 - 0.819 * Math.sin(phase)
      const horizontal = Math.sqrt(1 - elevation * elevation)
      sunDir.set(-Math.sin(azimuth) * horizontal, elevation, -Math.cos(azimuth) * horizontal)
      const nightAngle = ((hour > 12 ? hour - 24 : hour) * Math.PI) / 12
      u.moon.value
        .set(
          -Math.sin(0.41 + nightAngle * 0.46),
          Math.max(0.06, 0.191 * Math.cos(nightAngle)),
          -Math.cos(0.41 + nightAngle * 0.46),
        )
        .normalize()
      const sunFade = smooth(-0.053, 0.098, elevation)
      const noon = smooth(0.108, 0.49, elevation)
      const day = smooth(-0.15, 0.095, elevation)
      const light = smooth(-0.16, 0.108, elevation)
      const overcast = 1 - (1 - clamp(rain)) ** 2
      const twilight = (1 - smooth(-0.087, 0.098, elevation)) * smooth(-0.22, -0.057, elevation)
      u.noon.value = noon
      u.daylight.value = sunFade
      u.solar.value = sunFade
      u.overcast.value = overcast
      u.twilight.value = twilight
      aim.copy(u.moon.value).lerp(sunDir, sunFade)
      aim.y = Math.max(0.12 + 0.056 * sunFade, aim.y)
      sun.position.copy(sun.target.position).addScaledVector(aim.normalize(), 135)
      sun.color
        .copy(sunGold)
        .lerp(sunNoon, noon)
        .lerp(sunIce, 1 - light)
        .lerp(white, overcast * 0.56)
      // Outside a garage the facades, trees and pavement still get the full
      // sky. The workshop shell casts its own direct shadow and damps the
      // indirect light in the material. Only the vehicle is under the roof.
      const enclosure=openBay?0:tr
      const directionality=(1-enclosure)*(1-overcast)
      sun.intensity = directionality<.002 ? 0 : mix(.36,4.32+noon*.73,sunFade)*directionality
      updateRange?.(horizon,sunFade)
      hemi.color
        .copy(hemiGold)
        .lerp(hemiBlue, noon)
        .lerp(hemiDark, 1 - light).lerp(gallerySky,enclosure)
      hemi.groundColor
        .copy(groundGold)
        .lerp(groundBlue, noon)
        .lerp(groundDark, 1 - light).lerp(galleryFloor,enclosure)
      hemi.intensity = mix(0.58, 1.78 + 0.39 * noon, light) * (1 + 0.27 * overcast)
      hemi.intensity = mix(hemi.intensity, 1.10, enclosure)
      const envPower = mix(0.095, 1, light) * (1 - 0.49 * overcast)
      const lighting = sky.lighting(noon,overcast)
      scene.environment = lighting
      scene.environmentIntensity = mix(0.38 * envPower, 0.13, enclosure)
      scene.environmentRotation.y = -phase
      const fog = scene.fog
      fog.color
        .copy(nightFog)
        .lerp(amberFog, day)
        .lerp(blueFog, noon)
        .lerp(tempFog.copy(darkRain).lerp(rainFog, day), overcast)
      fog.density = 0.00093 + 0.0011 * (1 - day) + overcast * 0.00089
      fog.density = mix(fog.density, 0.00113, enclosure)
      for (let name of ['Paint', 'Glass', 'Alloy', 'Carbon', 'Steel', 'Piano']) {
        const mat = car.materials[name]
        if (!mat) continue
        const amplitude = name === 'Paint' ? 0.63 : name === 'Glass' ? 0.6 : 0.86
        const minimum = name === 'Glass' ? 0.07 : 0.17
        if (mat.envMap) mat.envMap = lighting
        mat.envMapIntensity = mix(amplitude * envPower, minimum, tr)
        mat.envMapRotation.y = -phase
      }
      car.root.updateMatrixWorld()
      water.vehicleInverse.value.copy(car.root.matrixWorld).invert()
      // The wet field is spatial in D4. Parked in a dry bay, the view
      // through the door must not lose rain and pools on the street.
      const precipitation=cityShelter>0?1:1-tr
      water.filmWater.value = wet * (.18+.82*precipitation)
      water.downpour.value = rain * precipitation
      water.brakeGlow.value = (d.braking ? 2.1 : 0.49) * (1 - day * 0.59)
      water.headGlow.value = lights ? 0.81 : 0
      uniforms.captured=wetMirror&&!!capture(cam,view,water.filmWater.value,drops.mesh,central)
      drops.update(t, rain * precipitation, car, d, lights)
      uniforms.day = day
      uniforms.flare = (1 - overcast) * sunFade
      uniforms.exposure = mix(1.04 + overcast * 0.12 + (1 - day) * 0.4, openBay ? mix(1.44,1.24,day) : 1.36, tr)
      return uniforms
    },
  }
}

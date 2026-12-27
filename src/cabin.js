import { driverDials, telemetry } from './gauges.js'
import { rearGlass } from './rear.js'
import { gauntlets,speedProjection } from './grip.js'
import { windscreen } from './windscreen.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import cockpit from '../assets/cockpit_v_ao.glb'
import helms from '../assets/helm_ao.glb'
import bay from '../assets/cycles/gallery.json'

// All positions below are in the same metric driver frame as cockpit.py.
// Restrict only the distant directional source. Trees still cast their own
// shadow map and the moving wheel carries only its own local occlusion.
const cabinLight=T.ShaderChunk.lights_fragment_begin.replace(
  /getDirectionalLightInfo\([^;]*;/,
  `$&
   if(directLight.visible){
     vec3 p=cellPoint;
     vec3 d=mat3(driverFrame)*directLight.direction;
     // Raked glass and two side apertures. A 15 mm penumbra avoids hard
     // jumps over the spoke buttons and matches the thin moulded seals.
     float t=(p.z-1.47*p.y+.805)/max(.0001,1.47*d.y-d.z);
     vec3 q=p+t*d;
     float w=.836-.184*(q.y+.19);
     float a=min(.224-q.y,min(q.y+.233,w-abs(q.x-.359)));
     float wind=smoothstep(-.013,.013,min(a,t));
     float dx=d.x>0.?1.19-p.x:p.x+.475;
     vec3 r=p+d*dx/max(.001,abs(d.x));
     float zLimit=-.827+1.07*(r.y+.185);
     float b=min(.208-r.y,min(r.y+.174,min(.523-r.z,r.z-zLimit)));
     float side=smoothstep(-.012,.012,min(b,dx));
     directLight.color*=.023+max(.812*wind,.652*side);
   }`)
function trimShader(material,uniforms){
  material.customProgramCacheKey=()=>'cockpit-baked-v1'
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms)
    s.vertexShader='attribute float _visibility; varying float localVisibility;\n'+s.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlocalVisibility=_visibility;')
    s.fragmentShader='uniform mat4 driverFrame; uniform vec2 cabinLights; varying float localVisibility;\n'+s.fragmentShader
      .replace('#include <lights_fragment_begin>',`
        vec3 cellPoint=(driverFrame*vec4(-vViewPosition,1.)).xyz;
        ${cabinLight}`)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        float vp=mix(.284,1.,localVisibility);
        vec3 fieldN=mat3(driverFrame)*normal;
        // Indirect bounce and cockpit occlusion are kept separate from
        // directional light, the instrument display and the button legends.
        reflectedLight.indirectDiffuse*=vp*.915;
        reflectedLight.indirectSpecular*=vp*.842;
        vec3 pad=(cellPoint-vec3(0.,-.227,-.669))*vec3(2.2,4.9,2.4);
        float cluster=cabinLights.y*max(.06,.645-.55*fieldN.z)/(1.+dot(pad,pad)*3.5);
        float warm=cabinLights.x*(.103+.514*max(0.,fieldN.y));
        vec3 spill=cluster*vec3(.096,.214,.397)+warm*vec3(1.,.713,.444);
        reflectedLight.directDiffuse+=material.diffuseColor*spill;
        vec3 ray=mat3(driverFrame)*reflect(-normalize(vViewPosition),normal);
        float corona=pow(clamp(.82*ray.y+.52*abs(ray.x),0.,1.),13.);
        reflectedLight.directSpecular+=material.specularColor*cabinLights.x*corona*vec3(.91,.62,.46);
      `)
  }
}

// Procedural miniature fabric swatches. UVs are local to the mesh, so the
// weave moves with the rim. No extra fetches or texture decoding required.
function swatch(fiber) {
  const n = 128,
    buf = new Uint8Array(4 * n * n)
  let state = 81275
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const grain = state / 4294967296
      const u = x,
        v = (y + Math.floor(x / 4) * 4 + 128) % 16
      const light =
        v < 8 ? 70 + 55 * Math.cos(((u % 4) - 1.5) * 0.89) : 154 + 87 * Math.cos((v - 11.5) * 0.48)
      const c = fiber ? light + grain * 10 : 138 + 117 * grain
      const k = (y * n + x) * 4
      buf[k] = buf[k + 1] = buf[k + 2] = c
      buf[k + 3] = 255
    }
  const map = new T.DataTexture(buf, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
function instruments(parent) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const g = canvas.getContext('2d'),
    texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const lcd = new T.Mesh(
    new T.PlaneGeometry(0.346, 0.12),
    new T.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false }),
  )
  lcd.position.set(0, -0.245, -0.698)
  parent.add(lcd)
  const white = '#fff8ef',
    dim = '#b5c0ce',
    hot = '#ff5236',
    cold = '#4ce7ff'
  function label(text, x, y, sz, tint = white, weight = 700, limit=692) {
    g.font = 'italic ' + weight + ' ' + sz + 'px Arial, sans-serif'
    g.fillStyle = tint
    g.textAlign = 'center'
    g.fillText(text, x, y,limit)
  }
  let last = 0,
    lastGear = -2,displayed=""
  return (d,sys,p) => {
    const now = performance.now()
    if (now - last < 30 && lastGear === d.gear) return
    last = now
    lastGear = d.gear
    const red = d.rpm >= d.spec.redline*.943,
      spd = Math.abs(d.speed) * 3.6
    // Don't re-upload a 768x256 RGBA dashboard when all indicators and
    // digits are unchanged, especially at lights and with the motor off.
    const reading=sys.running?telemetry(d,sys,p):0
    const page=[reading,d.model,sys.running,!!sys.starting,sys.left,sys.right,sys.lights,sys.high,sys.hold,
      d.manual,d.gear,d.shifting>0,Math.round(spd),d.boosting,Math.round(310*d.nitro),
      Math.round(100*d.nitro),Math.floor([43,45,126,22][d.model]*d.rpm/d.spec.redline),red].join('|')
    if(page===displayed)return
    displayed=page
    g.fillStyle = '#090c13'
    g.fillRect(0, 0, 768, 256)
    const band = g.createLinearGradient(0, 0, 0, 256)
    band.addColorStop(0, red ? '#a52412' : ['#202d3c','#35252a','#263b48','#243434'][d.model])
    band.addColorStop(0.5, '#0b111d')
    band.addColorStop(1, '#06080d')
    g.fillStyle = band
    g.fillRect(0, 0, 768, 256)
    if (!sys.running) {
      label(d.spec.name.toUpperCase(),384,109,48,dim)
      label(sys.starting ? 'STARTING …' : 'I    /    START',384,176,38,'#f9c777')
      texture.needsUpdate=true
      return
    }
    function arrow(x,side,lit){
      g.save()
      g.translate(x,120)
      g.scale(side,1)
      g.fillStyle=lit?'#6bff8d':'#263344'
      if(lit){g.shadowColor='#25ff97';g.shadowBlur=12}
      g.fill(new Path2D('M-29 -9 H1 V-24 L31 0 L1 24 V9 H-29 Z'))
      g.restore()
    }
    arrow(100,-1,sys.left)
    arrow(671,1,sys.right)
    if (sys.lights) {
      g.lineWidth=5
      g.strokeStyle=sys.high?'#77bcff':'#76eab4'
      g.stroke(new Path2D('M654 154 C692 154 692 186 654 186 Q648 170 654 154Z'))
      for(let i=0;i<4;i++){g.beginPath();g.moveTo(644,157+8*i);g.lineTo(620,157+8*i+(sys.high?0:8));g.stroke()}
    }
    if(sys.hold) label('HOLD',99,184,26,'#73f5c1')
    if(d.model!==0){
      driverDials(g,d,red,reading)
      texture.needsUpdate=true
      return
    }
    const dialRange=d.spec.redline/1000
    for (let i = 0; i <= dialRange; i++) {
      label(i, 86 + 630 * i/dialRange, 30, 30, i>dialRange-1.6 ? hot : dim)
    }
    for (let j = 0; j < 43; j++) {
      const on = d.rpm >= d.spec.redline/43 * j
      g.fillStyle = on ? (j > 35 ? hot : j > 26 ? '#ffc350' : white) : j > 35 ? '#78261d' : '#404a5a'
      let x = 79 + j * 14.8
      g.beginPath()
      g.moveTo(x, 39)
      g.lineTo(x + 11, 39)
      g.lineTo(x + 4, 67)
      g.lineTo(x - 7, 67)
      g.fill()
    }
    label(d.gear<0?'':d.manual ? 'M' : 'D', 176, 143, 41, d.manual ? hot : dim)
    label(d.gear < 0 ? 'R' : d.gear, 235, 180, 117, d.shifting > 0 ? hot : '#ffca68')
    label(Math.round(spd), 405, 178, 125, white, 900,178)
    label('km/h', 568, 170, 32, dim)
    label(d.boosting ? 'BOOST' : 'N₂O', 174, 224, 29, cold,700,96)
    g.fillStyle = '#1d3441'
    g.fillRect(229, 203, 310, 17)
    g.fillStyle = d.boosting ? white : cold
    g.fillRect(229, 203, 310 * d.nitro, 17)
    label(Math.round(100 * d.nitro) + '%', 594, 224, 29, cold)
    texture.needsUpdate = true
  }
}

export async function cabin(camera,quality) {
  const [{scene:rig},{scene:parts}]=await Promise.all([cockpit,helms].map(
    asset=>new GLTFLoader().parseAsync(asset.buffer,'')))
  // A local frame with the head's independent yaw/pitch removed. The dashboard
  // remains in the vehicle when looking into a side street or loading the tyres.
  const frame=new T.Group()
  camera.add(frame)
  frame.add(rig)
  // One metric grip and steering pivot. The horn cover, spokes and rim
  // move together. Air registers are attached to the fixed shell.
  const wheel=rig.getObjectByName('Wheel')
  const factory=new T.Group()
  factory.name='Wheel0'
  factory.add(...wheel.children.slice())
  wheel.add(factory)
  const wheels=[factory],registers=[rig.getObjectByName('Vents')]
  for(let i=1;i<=3;i++){
    const rim=parts.getObjectByName('Wheel'+i),air=parts.getObjectByName('Vents'+i)
    rim.visible=air.visible=false
    wheel.add(rim)
    rig.add(air)
    wheels.push(rim)
    registers.push(air)
  }
  const grain = swatch(false),
    cloth = swatch(true)
  const mats = new Set()
  const uniforms={driverFrame:{value:new T.Matrix4()},cabinLights:{value:new T.Vector2()}}
  rig.visible = false
  rig.traverse((o) => {
    if (!o.isMesh) return
    if(!o.geometry.attributes._visibility)throw Error('Missing driver visibility data in '+o.name)
    const m = o.material
    if(!mats.has(m))trimShader(m,uniforms)
    mats.add(m)
    o.receiveShadow=quality>0
    if(!m.transparent)o.renderOrder=-5
    m.fog = false
    if (['Piano', 'Suede', 'Woven', 'Leather', 'Trim', 'Mesh', 'Pewter', 'Seal'].includes(m.name)) {
      m.emissive.copy(m.color).multiplyScalar(m.name === 'Pewter' ? .051 : .132)
    }
    if(m.name==='Pewter')m.roughness=.276
    if(m.name==='Woven')m.roughness=.286
    if (['Leather', 'Suede', 'Woven'].includes(m.name)) {
      const isCF = m.name === 'Woven',
        a = o.geometry.attributes.position
      const k = isCF ? 11 : 8.5
      const uv = new Float32Array(a.count * 2)
      for (let i = 0; i < a.count; i++) {
        uv[2 * i] = (a.getX(i) + a.getY(i) * 0.26 + a.getZ(i) * 0.61) * k
        uv[2 * i + 1] = (a.getY(i) - a.getX(i) * 0.67 + a.getZ(i) * 0.91) * k
      }
      o.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
      m.map = isCF ? cloth : grain
      m.bumpMap = m.map
      m.bumpScale = isCF ? 0.00033 : 0.000195
    }
  })
  let trim=-1
  const hands=await gauntlets(wheel,quality,m=>trimShader(m,uniforms),grain)
  const rear=rearGlass(rig,quality), glass=windscreen(rig,quality)
  const draw = instruments(rig),project=speedProjection(rig)
  function update(d,enabled,tunnel,sys,dt,p) {
    const station=p.s
    rig.visible = enabled
    if (!enabled) return
    if(d.model!==trim){
      trim=d.model
      for(let i=0;i<wheels.length;i++)wheels[i].visible=registers[i].visible=i===trim
      for(const m of mats){
        if(m.name==='Dial')m.color.setHex([0xe73616,0xbb3233,0xb1965a,0xbc7c26][trim])
        if(m.name==='Racelight')m.emissive.setHex([0xff3715,0xf26321,0xfac98c,0xa9d3e6][trim])
        if(m.name==='Leather'){
          m.color.setHex([0x23252a,0x202025,0x383438,0x382f2a][trim])
          m.emissive.copy(m.color).multiplyScalar(.132)
        }
        if(m.name==='Thread')m.color.setHex([0xbd3526,0xcd3129,0xd6be94,0xcad2da][trim])
        if(m.name==='Suede'){
          m.color.setHex([0x21242a,0x351e20,0x21252f,0x453a34][trim])
          m.emissive.copy(m.color).multiplyScalar(.132)
        }
      }
    }
    // Rack ratio softens at parking lock. Positive steer is clockwise.
    wheel.rotation.set(-0.171, 0, -1.86 * Math.tanh(d.steer * 6.8), 'XYZ')
    hands(sys.gloves!==false,tunnel)
    project(d,sys,dt,wheel.rotation.z)
    frame.rotation.set(-sys.tilt,sys.look,sys.lean,'XYZ')
    rig.position.set(Math.max(-0.022, Math.min(.022, d.ay * .0011)), -.007-sys.seat, -.022-d.ax*.0015)
    rig.updateMatrix()
    frame.updateMatrix()
    uniforms.driverFrame.value.multiplyMatrices(frame.matrix,rig.matrix).invert()
    const pitch=Math.PI*2/bay.spacing
    const tube=station>bay.start&&station<bay.end?.80+.2*Math.cos((station-bay.start-1.30)*pitch):.42
    uniforms.cabinLights.value.set(tunnel*tube,sys.running?1-.86*sys.day+.445*tunnel:0)
    glass(dt,d,sys,sys.rain,sys.day,tunnel)
    for (const m of mats) {
      m.envMapIntensity = (m.name === 'Mirror' ? 0.94 : 0.55) * (1 - 0.81 * tunnel)
      if (m.name === 'Racelight') m.emissiveIntensity = d.boosting ? 3.8 : 1.55
    }
    draw(d,sys,p)
  }
  return {update,rear}
}

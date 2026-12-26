import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import cockpit from '../assets/cockpit.glb'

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
  function label(text, x, y, sz, tint = white, weight = 700) {
    g.font = 'italic ' + weight + ' ' + sz + 'px Arial, sans-serif'
    g.fillStyle = tint
    g.textAlign = 'center'
    g.fillText(text, x, y)
  }
  let last = 0,
    lastGear = -2
  return (d) => {
    const now = performance.now()
    if (now - last < 30 && lastGear === d.gear) return
    last = now
    lastGear = d.gear
    const red = d.rpm >= 8110,
      spd = Math.abs(d.speed) * 3.6
    g.fillStyle = '#090c13'
    g.fillRect(0, 0, 768, 256)
    const band = g.createLinearGradient(0, 0, 0, 256)
    band.addColorStop(0, red ? '#a52412' : '#202d3c')
    band.addColorStop(0.5, '#0b111d')
    band.addColorStop(1, '#06080d')
    g.fillStyle = band
    g.fillRect(0, 0, 768, 256)
    for (let i = 0; i <= 8; i++) {
      label(i, 86 + 74 * i, 30, 30, i > 6 ? hot : dim)
    }
    for (let j = 0; j < 43; j++) {
      const on = d.rpm >= 200 * j
      g.fillStyle = on ? (j > 35 ? hot : j > 26 ? '#ffc350' : white) : j > 35 ? '#78261d' : '#404a5a'
      let x = 79 + j * 14.8
      g.beginPath()
      g.moveTo(x, 39)
      g.lineTo(x + 11, 39)
      g.lineTo(x + 4, 67)
      g.lineTo(x - 7, 67)
      g.fill()
    }
    label(d.manual ? 'M' : 'D', 185, 143, 41, d.manual ? hot : dim)
    label(d.gear < 0 ? 'R' : d.gear, 242, 181, 124, d.shifting > 0 ? hot : '#ffca68')
    label(Math.round(spd), 411, 178, 127, white, 900)
    label('km/h', 577, 170, 36, dim)
    label(d.boosting ? 'BOOST' : 'N₂O', 183, 224, 30, cold)
    g.fillStyle = '#1d3441'
    g.fillRect(229, 203, 310, 17)
    g.fillStyle = d.boosting ? white : cold
    g.fillRect(229, 203, 310 * d.nitro, 17)
    label(Math.round(100 * d.nitro) + '%', 594, 224, 29, cold)
    texture.needsUpdate = true
  }
}

export async function cabin(camera) {
  const { scene: rig } = await new GLTFLoader().parseAsync(cockpit.buffer, '')
  camera.add(rig)
  const wheel = rig.getObjectByName('Wheel')
  const grain = swatch(false),
    cloth = swatch(true)
  const mats = new Set()
  rig.visible = false
  rig.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material
    mats.add(m)
    m.fog = false
    if (['Piano', 'Suede', 'Woven', 'Leather', 'Trim', 'Mesh', 'Pewter', 'Seal'].includes(m.name)) {
      m.emissive.copy(m.color).multiplyScalar(m.name === 'Pewter' ? 0.092 : 0.245)
    }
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
  const draw = instruments(rig)
  return (d, enabled, tunnel) => {
    rig.visible = enabled
    if (!enabled) return
    // Rack ratio softens at parking lock. Positive steer is clockwise.
    wheel.rotation.set(-0.171, 0, -1.86 * Math.tanh(d.steer * 6.8), 'XYZ')
    rig.position.set(Math.max(-0.019, Math.min(0.019, d.ay * 0.00075)), d.ax * 0.00054, 0)
    for (const m of mats) {
      m.envMapIntensity = (m.name === 'Mirror' ? 0.94 : 0.51) * (1 - 0.81 * tunnel)
      if (m.name === 'Racelight') m.emissiveIntensity = d.boosting ? 3.8 : 1.55
    }
    draw(d)
  }
}

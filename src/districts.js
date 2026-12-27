import { streetLightmap, sidewalkLight } from './footprint.js'
import { cutSurface } from './roadcut.js'
import { fittings } from './stays.js'
import { cityOpening,summitOpening } from './streets.js'
import { barrier } from './galvanized.js'
import * as T from 'three'
import { width, taper } from './network.js'
import { Parts } from './works.js'
import { Batch } from './land.js'
import { town } from './urban.js'
import { createVerge } from './grove.js'
import { smooth, noise, mix } from './route.js'

function lampHaze(scene, net) {
  const positions = []
  for (let r of net.roads.slice(1))
    for (let s = 32; s < r.length; s += 32)
      for (let side of [-1, 1]) {
        if (r.gap(s) < 109 || (!r.urban(s) && !r.bridge(s)) || (side < 0 && (cityOpening(r,s)||r.clearance(s, -6)))) continue
        const v = r.flat(s, 4.5 * side, 8.1)
        positions.push(...v.toArray())
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const mat = new T.ShaderMaterial({
    uniforms: { dim: { value: 0 }, scale: { value: 756 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `uniform float scale; varying float fade;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);
     fade=(1.-smoothstep(76.,244.,-p.z))*smoothstep(1.,4.,-p.z);
     gl_Position=projectionMatrix*p;
     gl_PointSize=clamp(scale/max(1.,-p.z),2.,160.);}`,
    fragmentShader: `varying float fade;uniform float dim;
    void main(){float r=length(gl_PointCoord-.5)*2.;
    float a=.118*pow(max(0.,1.-r),2.)+.49*exp(-r*9.)+.48*exp(-r*25.);
    gl_FragColor=vec4(1.,.76,.48,dim*fade*a);}`,
  })
  const mesh = new T.Points(g, mat)
  scene.add(mesh)
  return (day) => {
    mesh.visible = day < 0.98
    mat.uniforms.dim.value = (1 - day) * 0.93
    mat.uniforms.scale.value = 3.4 * Math.min(1700, innerHeight * devicePixelRatio)
  }
}
function batches() {
  const out = {}
  for (const key of ['zinc', 'iron', 'cement', 'walk', 'fill', 'glow', 'pool', 'rock', 'land', 'road', 'shoulder'])
    out[key] = new Parts()
  out.zinc.flatStock=true
  return out
}
function ribbon(b, f, n, offset, reverse = false) {
  let m = offset.length
  for (let j = 0; j <= n; j++) {
    let start = b.p.length / 3
    for (let x of offset) b.add(...f(j / n, x))
    if (j) b.strip(start - m, m, reverse)
  }
}
function rail(r, b, s, t, x, z) {
  barrier(r, b.zinc, b.fill, s, t, x, z, Math.floor(s / 4) % 3 === 0, false)
}
function sign(scene, e, dir) {
  const r = e.parent,
    s = dir === 1 ? e.a - 135 : e.b + 135
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#063d43'
  g.fillRect(0, 0, 1024, 256)
  g.strokeStyle = '#dceadc'
  g.lineWidth = 7
  g.strokeRect(9, 9, 1006, 238)
  g.fillStyle = '#ffc455'
  g.fillRect(41, 44, 155, 99)
  g.fillStyle = '#10272d'
  g.font = 'bold 78px Arial'
  g.textAlign = 'center'
  g.fillText(e.code, 119, 122)
  g.fillStyle = '#edf7ed'
  g.font = 'bold 83px "Microsoft YaHei",sans-serif'
  g.textAlign = 'left'
  g.fillText(e.title, 238, 125)
  g.font = 'bold 45px Arial'
  g.fillText(
    ['', 'XINGWAN  /  PORT', 'SHANLING  PASS', 'BLUE  ISLE  EXPRESS', 'MARINA  DISTRICT'][e.id] + '    130 m',
    50,
    209,
  )
  g.font = 'bold 152px Arial'
  g.fillText(dir > 0 ? '↖' : '↗', 800, 173)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const panel = new T.Mesh(
    new T.PlaneGeometry(6.9, 1.73),
    new T.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0x606060 }),
  )
  panel.position.copy(r.flat(s, -3.5, 6.36))
  panel.rotation.y = -r.sample(s).heading + (dir < 0 ? Math.PI : 0)
  scene.add(panel)
  const a = new Parts()
  a.bar(r.flat(s, -6.84, -2), r.flat(s, -6.84, 6.33), 0.19, 0.2, 0x838d91)
  a.bar(r.flat(s + dir * 0.24, -6.94, 6.11), r.flat(s + dir * 0.24, -0.15, 6.11), 0.24, 0.23, 0x737f82)
  a.bar(r.flat(s + dir * 0.24, -6.82, 4.21), r.flat(s + dir * 0.24, -4.71, 6.1), 0.14, 0.15, 0x818888)
  a.mesh(scene, new T.MeshLambertMaterial({ vertexColors: true }), true)
}
// An additional pavement strip and its own retaining wall cover the diverging lane.
function turnout(b, e, dir) {
  const r = e.parent,
    split = dir === 1 ? e.a : e.b,
    start = split - (dir === 1 ? taper : 0)
  const S = (t) => start + t * taper
  ribbon(
    b.road,
    (t, v) => {
      const s = S(t),
        x = -width / 2 - r.widen(s) * v
      return [r.flat(s, x, 0.023), x + width, s + 40000, 0xffffff, 1]
    },
    60,
    [1, 0.8, 0.55, 0.25, 0],
  )
  for (let j = 0; j < 30; j++) {
    const s = S(j / 30),
      t = S((j + 1) / 30),
      x = -6.18 - r.widen(s),
      z = -6.18 - r.widen(t)
    rail(r, b, s, t, x, z)
    const A = (u, h) => r.flat(s, u, h),
      B = (u, h) => r.flat(t, u, h)
    b.cement.quad(A(x - 0.23, 0), A(-5.76, -0.009), B(-5.76, -0.009), B(z - 0.23, 0), 0x8d887e, 3, 1)
    b.cement.quad(A(x - 0.22, -11), A(x - 0.22, 0), B(z - 0.22, 0), B(z - 0.22, -11), 0xb6b0a7, 2, 3)
  }
}
// Lower the exposed cross-sections at each end of C3 into a rocky
// abutment. The first row uses exactly the deck-approach edge samples.
function bridgeFoot(b,r,dir){
  const s=dir>0?160:r.length-160
  const p=r.sample(s)
  const rings=[0,.078,.213,.424,.57,.71,.802,.91,1]
  const north=[6.52,7.8,9,11,15,21,29,41,58]
  const span=[...north.map(x=>-x).reverse(),-4,-1,2,4,...north.slice(0,7)]
  const initial=span.map(x=>{
    const u=Math.min(Math.abs(x),x>0?26:58)
    const a=r.at(s,Math.sign(x)*u)
    if(u>=6.52)a.y-=smooth(159,162,r.gap(s))*.99*(u-6)
    else a.y-=1.483
    return a
  })
  const cols=span.length
  for(const t of rings){
    const j=b.rock.p.length/3
    for(let i=0;i<cols;i++){
      const x=span[i],v=initial[i].clone()
      const ravine=noise(v.x*.188+t*2.7,v.z*.144)
      const run=(16.7+6.1*noise(x*.042,s)+3.1*ravine)*t
      v.x+=dir*run*p.fx
      v.z+=dir*run*p.fz
      v.y=mix(v.y,-8,t)+(3.04*ravine-1.93)*Math.sin(t*Math.PI)
      if(i===0||i===cols-1)v.y=mix(v.y,-9,smooth(0,.14,t))
      b.rock.add(v,x/7,v.y/8,0xbbc0b9,.91+ravine*.25)
    }
    if(t)b.rock.strip(j-cols,cols,dir<0)
  }
}
function bridge(b, r, scene, m) {
  const kit=fittings(Parts,scene,r,m,true)
  bridgeFoot(b,r,1)
  bridgeFoot(b,r,-1)
  const start = 195,
    end = r.length - 195,
    half = (start + end) / 2
  const paint = 0xb45033,
    white = 0xf6e4c2
  for (const u of [start, half, end]) {
    for (let side of [-1, 1]) {
      const x = side * 8.9
      kit.tower(r.flat(u,x,-3),r.flat(u,x*.81,38),1.32,1.62)
      b.iron.bar(r.flat(u, x * 0.81, 38), r.flat(u, x * 0.81, 43), 1.28, 1.59, paint)
      kit.aircraft(r.flat(u,x*.81,43.17))
    }
    for (let h of [28, 36]) kit.crossbar(r.flat(u, -7.8, h), r.flat(u, 7.8, h), 1.38, 1.31, paint)
    b.cement.bar(r.flat(u, -11.2, -2), r.flat(u, 11.2, -2), 4, 2.6, 0xa79d95)
    b.cement.bar(r.flat(u, 0, -66), r.flat(u, 0, -2), 14.5, 4.3, 0x99887e)
  }
  for (let side of [-1, 1]) {
    for (let [s, t, ya, yb] of [
      [125, start, 0, 39],
      [start, half, 39, 39],
      [half, end, 39, 39],
      [end, r.length - 125, 39, 0],
    ]) {
      let n = Math.ceil((t - s) / 9)
      const X = (a) => side * (7.13 + 0.17 * Math.sin(Math.PI * a))
      const P = (a, h = mix(ya, yb, a) - (ya && yb ? 125 : 14) * a * (1 - a)) => r.flat(mix(s, t, a), X(a), h)
      for (let i = 0; i < n; i++) {
        let v = i / n
        kit.beam(P(v),P((i+1)/n),.38,.38,paint,3)
        if(i&&i%2===1){
          const eye=P(v)
          b.glow.bar(eye,eye.clone().add(new T.Vector3(0,.362,0)),.207,.207,0xffd093)
          kit.optic(eye.add(new T.Vector3(0,.396,0)),true,1.037)
        }
        if(i)kit.beam(P(v,0),P(v),.086,.086,white,2)
      }
    }
  }
  kit.install()
}

function chunk(b, r, start, end, sheet) {
  const S = (t) => mix(start, end, t),
    n = Math.ceil((end - start) / 2)
  ribbon(
    b.road,
    (t, x) => {
      const s = S(t)
      return [r.flat(s, x), x, s + 8000 * r.id + 440, 0xffffff, 1 - 0.31 * smooth(4.95, 5.77, Math.abs(x))]
    },
    n,
    [-5.77, -5.18, -3, 0, 3, 5.18, 5.77],
  )
  for (const side of [-1, 1]) {
    ribbon(
      b.shoulder,
      (t, x) => [r.flat(S(t), x * side, -0.012), x / 3, S(t) / 3, 0xbcb3a7],
      n,
      [5.765, 6.65],
      side < 0,
    )
    // Skirts close the cliffs to the waterline, including in reverse views.
    if (!r.bridge((start + end) / 2)) {
      let right = side > 0
      ribbon(
        right ? b.rock : b.land,
        (t, x) => {
          let s = S(t),
            u = Math.min(x, right ? 26 + 32 * smooth(180, 260, r.gap(s)) : 58),
            v = r.at(s, side * u)
          // Round the ridge away from the cut. The closure drops to the
          // seabed only behind the summit, never at the highest sample.
          if(right&&r.id===2&&x>21){
            const limit=26+32*smooth(180,260,r.gap(s))
            const u2=21+(limit-21)*Math.min(1,(x-21)/37)
            v=r.at(s,u2)
            const base=r.sample(s).y
            v.y-=smooth(21,56,x)*Math.max(0,v.y-base+10.68+4.7*noise(v.x*.063,v.z*.041))
          }
          if (r.type === 'ocean') v.y -= smooth(159, 162, r.gap(s)) * 0.99 * Math.max(0, u - 6)
          if (x > 58) v.y = -9
          if (!right && (cityOpening(r,s)||summitOpening(r,s))) v.y-=smooth(6.4,7.4,u)*Math.max(4,(u-6)*.6)
          if (r.id === 4 && right) v.y -= Math.max(0, u - 16) * 1.48
          if(r.id===4&&!right)v.y=Math.min(v.y,r.flat(s,-u).y-.06-Math.max(0,u-6.55)*1.42)
          let k = 0.9 + 0.18 * noise(v.x * 0.11, v.z * 0.11)
          if (r.urban(s)) v.y -= smooth(6, 14, u) * 3
          return [v, s / 11, (u + v.y * 0.49) / 10, right ? 0xc8c1ab : 0xb7b994, k]
        },
        n,
        [6.52, 7.8, 9, 11, 15, 21, 29, 41, 58, 59],
        side < 0,
      )
    }
    let m = Math.ceil((end - start) / 4)
    for (let i = 0; i < m; i++) {
      let s = S(i / m),
        t = S((i + 1) / m),
        mid = (s + t) / 2,
        x = side * 6.18
      let A = (x, h) => r.flat(s, side * x, h),
        B = (x, h) => r.flat(t, side * x, h)
      if (side < 0 && (r.widen(mid) > 0 ||cityOpening(r,mid)||summitOpening(r,mid))) continue
      const urban = r.urban(mid) && r.gap(mid) > 103
      if (urban && !(side < 0 && r.clearance(s, -8))) {
        const first=b.walk.p.length/3
        for(const u of [s,t])for(const dx of [5.82,6.16,9,14.5,18.1]){
          const pos=sheet.local(r,u,side*dx)
          b.walk.add(r.flat(u,side*dx,.18),pos.x/5,pos.z/6,dx<6?0xd1cbc1:0xb5a899,dx>14?.85:1)
        }
        b.walk.strip(first,5,side<0)
        const lamp=sheet.local(r,s,side*6.23)
        sheet.ground(lamp,0,.16,.16,.84,.68)
        sheet.pool(lamp,0,.084,.084,.148,1.94)
        // The seaward walk stops at the three intersecting avenues. Avoid
        // advertising a crossing or closing a street with a length of rail.
        if(side<0&&(r.id===4||r.id===1)&&!(r.id===4&&mid>283&&mid<585)){
          const dx=12.53
          b.cement.bar(A(dx,.272),B(dx,.272),.31,.264,0xab9e8e)
          b.iron.bar(A(dx,.385),A(dx,1.24),.092,.091,0x47535b)
          b.iron.bar(A(dx,1.22),B(dx,1.22),.112,.08,0x656d69)
          for(const y of [.667,.915])b.iron.bar(A(dx,y),B(dx,y),.036,.045,0x555e65)
          sheet.ground(sheet.local(r,mid,-dx),0,t-s,.23,.74,.86)
        }
        b.cement.quad(A(5.82, -0.05), B(5.82, -0.05), B(5.82, 0.18), A(5.82, 0.18), 0xddd6c7)
        b.iron.bar(A(6.23, 0.16), A(6.23, 0.98), 0.13, 0.13, 0x363d41)
        b.glow.bar(A(6.23, 0.89), A(6.23, 0.96), 0.139, 0.139, 0xffca77)
      } else if (!(side > 0 && r.gap(mid) < 18)) rail(r, b, s, t, x, x)
      if (r.bridge(mid) || r.gap(mid) < 165 || urban) {
        b.cement.quad(A(6.46, -0.05), B(6.46, -0.05), B(6.46, -1.55), A(6.46, -1.55), 0xbfb6a8, 1, 1)
        if (r.bridge(mid)) b.iron.bar(A(5.5, -1.71), B(5.5, -1.71), 2.2, 1.6, 0x934336)
        if (side > 0) b.cement.quad(A(-6.46, -1.5), A(6.46, -1.5), B(6.46, -1.5), B(-6.46, -1.5), 0x998d83)
      }
    }
    for (let s = Math.ceil(start / 32) * 32; s < end; s += 32) {
      if (r.gap(s) < 109 || (!r.urban(s) && !r.bridge(s)) || (side < 0 && (cityOpening(r,s)||r.clearance(s, -6)))) continue
      if(r.urban(s)){
        sheet.pool(sheet.local(r,s,side*5.8),0,.44,.37,.44,10.2)
        sheet.ground(sheet.local(r,s,side*6.35),0,.24,.28,.8,.96)
      }
      let v = (x, y) => r.flat(s, x * side, y),
        k = 0x4d5356
      b.iron.bar(v(6.35, 0), v(6.35, 7.87), 0.132, 0.132, k)
      b.iron.bar(v(6.35, 7.72), v(5.31, 8.31), 0.09, 0.09, k)
      b.iron.bar(v(5.31, 8.31), v(3.89, 8.31), 0.21, 0.154, k)
      b.glow.bar(v(5.01, 8.2), v(3.95, 8.2), 0.21, 0.085, 0xffe2a3)
      ribbon(
        b.pool,
        (t, x) => [r.flat(s - 11 + 22 * t, x, 0.057), (x - side * 3.42) / 17 + 0.5, t, 0xffb769],
        8,
        [-5.76, -2, 2, 5.76],
      )
    }
  }
}
function falloff() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'white')
  g.addColorStop(0.56, 'rgba(255,255,255,.39)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
export function districts(scene, net, m, q, far) {
  const strip=m.esplanade=streetLightmap(q,true)
  const parts = [],
    verges = [],
    city = town(scene, net, m, q),
    haze = lampHaze(scene, net)
  const glow = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const pool = new T.MeshBasicMaterial({
    map: falloff(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const materials = { ...m, glow, pool, walk:sidewalkLight(m.cement,strip) }
  function add(b, c, extent = 120,hillside=null) {
    const root = new T.Group()
    scene.add(root)
    parts.push({ root, c, extent })
    for(const [key,part] of Object.entries(b)){
      if(key==='rock'&&hillside){
        cutSurface(...hillside,part,root,m.bank,q)
        continue
      }
      const item=part.mesh(root,materials[key],['zinc','iron','cement'].includes(key),!['pool','glow','fill'].includes(key))
      if(item){
        item.name='Network '+key
        if(extent<220&&['iron','zinc','fill'].includes(key))item.userData.detailRadius=196
      }
    }
  }
  for (let r of net.roads.slice(1)) {
    for (let dir of [-1, 1]) {
      sign(scene, r, dir)
      const b = batches()
      turnout(b, r, dir)
      add(b, r.flat(dir > 0 ? 0 : r.length))
    }
    if (r.type === 'ocean') {
      const b = batches()
      bridge(b,r,scene,m)
      add(b, r.flat(r.length / 2), 470)
    }
    const L = r.length
    let marks = r.type === 'ocean' ? [0, 160, L - 160, L] : [0, L]
    for (let j = 1; j < marks.length; j++) {
      let from = marks[j - 1],
        to = marks[j],
        count = Math.ceil((to - from) / 170)
      for (let i = 0; i < count; i++) {
        const a = mix(from, to, i / count),
          z = mix(from, to, (i + 1) / count),
          b = batches()
        chunk(b, r, a, z, strip)
        add(b, r.flat((a + z) / 2),120,r.id===2?[r,a,z]:null)
      }
    }
    if (r.type !== 'downtown') verges.push([r, createVerge(scene, r, q)])
  }
  return (s, day, cam, pos) => {
    for (let { root, c, extent } of parts)
      root.visible = c.distanceToSquared(pos) < (far * (q < 2 ? 0.61 : 1) + extent) ** 2
    strip.lights.value=(1-day)**1.6
    city(day, pos, cam)
    haze(day)
    glow.color.setScalar(0.87 + 3 * (1 - day))
    pool.visible = day < 0.97
    pool.opacity = (1 - day) * (q === 3 ? 0.017 : 0.147)
    for (let [r, v] of verges) v.update(net.nearby(r, s), day, cam)
  }
}

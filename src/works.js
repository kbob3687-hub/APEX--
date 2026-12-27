import { fittings } from './stays.js'
import { buildGallery } from './gallery.js'
import { zinc, barrier } from './galvanized.js'
import * as T from 'three'
import { Batch } from './land.js'
import { PI, cos, sin, abs, max, min, mix, random, noise, smooth } from './route.js'
const V = (x, y, z) => new T.Vector3(x, y, z),
  up = V(0, 1, 0)
export class Parts extends Batch {
  quad(a, b, c, d, col, u = 1, v = 1, k = 1) {
    let j = this.p.length / 3
    this.add(a, 0, 0, col, k)
    this.add(b, u, 0, col, k)
    this.add(c, u, v, col, k)
    this.add(d, 0, v, col, k)
    this.i.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  bar(a, b, w, h, color, ref = up) {
    const firstUV=this.uv.length
    let l = b.clone().sub(a),
      x = l.clone().cross(ref)
    if (x.lengthSq() < 1e-8) x = l.clone().cross(V(0, 0, 1))
    let y = x
      .clone()
      .cross(l)
      .normalize()
      .multiplyScalar(h * 0.5)
    x.normalize().multiplyScalar(w * 0.5)
    let q = (p, s, t) => p.clone().addScaledVector(x, s).addScaledVector(y, t)
    let A = q(a, -1, -1),
      B = q(a, 1, -1),
      C = q(a, 1, 1),
      D = q(a, -1, 1)
    let E = q(b, -1, -1),
      F = q(b, 1, -1),
      G = q(b, 1, 1),
      H = q(b, -1, 1),
      u = l.length() / 4
    this.quad(B, A, E, F, color, w, u, 0.63)
    this.quad(D, C, G, H, color, w, u)
    this.quad(A, D, H, E, color, h, u, 0.84)
    this.quad(C, B, F, G, color, h, u, 0.84)
    this.quad(A, B, C, D, color)
    this.quad(F, E, H, G, color)
    if(this.flatStock)for(let j=firstUV;j<this.uv.length;j+=2){
      // Keep rectangular posts out of the bolt groups and lapped ends.
      this.uv[j]=.24+.22*this.uv[j]
      this.uv[j+1]=.35+.44*this.uv[j+1]
    }
  }
}
function railings(r, a, b, iron, fill, cement, high) {
  const n = Math.ceil((b - a) / 4),
    P = r.flat
  for (let side of [-1, 1]) {
    for (let j = 0; j < n; j++) {
      let s = mix(a, b, j / n),
        t = mix(a, b, (j + 1) / n),
        z = r.zone((s + t) * 0.5)
      if (z === 'tunnel' || (side < 0 && r.widen((s + t) / 2) > 0)) continue
      let x = side * 6.14
      if (z === 'bridge') {
        cement.bar(P(s, x, 0.21), P(t, x, 0.21), 0.51, 0.48, 0xb3aba4)
        iron.bar(P(s, x, 0.32), P(s, x, 1.05), 0.13, 0.13, 0x535865)
        for (let h of [0.72, 1.04]) iron.bar(P(s, x, h), P(t, x, h), 0.094, 0.098, 0x87919b)
      } else {
        barrier(r, iron, fill, s, t, x, x, j % 3 === 0, high)
        continue
      }
      if (j % 3 === 0) {
        let X = x - side * 0.16,
          y = z === 'bridge' ? 1.04 : 0.83
        iron.bar(P(s, X, y - 0.06), P(s, X, y + 0.135), 0.13, 0.07, 0x292c33)
        fill.bar(P(s, X, y + 0.015), P(s, X, y + 0.11), 0.089, 0.078, side < 0 ? 0xff6c29 : 0xffdf9a)
      }
    }
  }
}
function span(root, r, m) {
  const kit=fittings(Parts,root,r,m)
  let [a, b] = r.bridge,
    L = b - a,
    P = r.flat,
    c = new Parts(),
    i = new Parts()
  for (let j = 0; j < 72; j++) {
    let s = a + (L * j) / 72,
      t = s + L / 72
    c.bar(P(s, 0, -0.98), P(t, 0, -0.98), 13.05, 1.86, 0xc5c1b6)
    for (let side of [-1, 1]) i.bar(P(s, side * 6.53, -0.5), P(t, side * 6.53, -0.5), 0.16, 0.35, 0xc57246)
    if (j % 8 === 0 && j !== 16 && j !== 56) c.bar(P(s, 0, -1), P(s, 0, -37), 3, 5, 0xb3afa7)
  }
  for (let s of [a + L * 0.254, b - L * 0.254]) {
    for (let side of [-1, 1]) {
      let p = (y) => P(s, side * (7.62 - y * 0.047), y)
      c.bar(P(s, side * 5, -37), p(-1.15), 3.6, 3.4, 0xd4d1c8)
      kit.tower(p(-1.15),p(51),1.92,2.68)
      i.bar(p(51), p(51.8), 1.95, 2.69, 0xc44c32)
      kit.aircraft(p(51.95))
      for (let dir of [-1, 1])
        for (let k = 0; k < 12; k++) {
          let t = s + dir * (18 + k * 8)
          kit.cable(p(23+k*2.43),P(t,side*6.56,-.32),0xebe3d4)
        }
    }
    kit.crossbar(P(s, -6.5, 18), P(s, 6.5, 18), 1.95, 1.3, 0xf8f3ed)
    kit.crossbar(P(s, -5.15, 49.6), P(s, 5.15, 49.6), 2.38, 2.16, 0xf8f3ed)
  }
  c.mesh(root, m.cement, true)
  i.mesh(root, m.iron, true)
  kit.install()
}
function tunnel(root, r, m) {
  let [a, b] = r.tunnel,
    P = r.flat,
    c = new Parts(),
    i = new Parts(),
    f = new Parts(),
    stone = new Batch()
  function profile(s, j, d = 0) {
    let ang = (j * PI) / 18
    return P(s, (6.56 + d) * cos(ang), 3.12 + (5.23 + d) * sin(ang))
  }
  let n = Math.ceil((b - a) / 6)
  const vault=new T.Group()
  vault.name='A0 gallery fixtures'
  vault.userData.coveredCenter=P((a+b)/2,0,3)
  root.add(vault)
  buildGallery(Parts,vault,r,m.cement)
  for (let k = 0; k < n; k++) {
    let s = mix(a, b, k / n),
      t = mix(a, b, (k + 1) / n)
    for (let j = 0; j < 18; j++) {
      if (k % 3 === 0) i.bar(profile(s, j, -0.05), profile(s, j + 1, -0.05), 0.15, 0.18, 0x49454a)
    }
    for (let side of [-1, 1]) {
      let x = side * 6.54
      i.bar(P(s, 6.46 * side, 1.72), P(t, 6.46 * side, 1.72), 0.12, 0.33, 0xd18e37)
      f.bar(P(s, 5.93 * side, 0.56), P(s, 5.93 * side, 0.66), 0.055, 1.25, 0xffbd57)
      let X = side * 3.63
      i.bar(P(s, X, 7.35), P(t, X, 7.35), 0.47, 0.23, 0x26252a)
      f.bar(P(s, X, 7.2), P(s + 2.6, X, 7.2), 0.36, 0.079, 0xffe2ba)
      // Powder-coated channel edges, recessed lens and three wall conduits.
      for(const offset of [-.209,.209])i.bar(P(s,X+offset,7.196),P(t,X+offset,7.196),.054,.095,0x464349)
      i.bar(P(s,side*6.445,1.941),P(t,side*6.445,1.941),.071,.053,0x727172)
      i.bar(P(s,side*6.445,1.496),P(t,side*6.445,1.496),.074,.051,0x666465)
      i.bar(P(s,side*6.394,1.435),P(s,side*6.394,1.989),.078,.048,0x70685d)
      if (k % 5 === 1) {
        i.bar(P(s,side*6.442,2.55),P(s+.92,side*6.442,2.55),.176,.43,0x414748)
        f.bar(P(s+.04,side*6.342,2.55),P(s+.88,side*6.342,2.55),.034,.329,0x197f65)
        let arrow=(d,h)=>P(s+d,side*6.322,2.55+h)
        f.bar(arrow(.25,0),arrow(.72,0),.021,.043,0xd3efd6)
        for(const h of [-.105,.105])f.bar(arrow(.25,0),arrow(.37,h),.021,.041,0xd3efd6)
      }
    }
  }
  for (let s of [a, b]) {
    for (let j = 0; j < 18; j++) {
      c.quad(profile(s, j), profile(s, j + 1), profile(s, j + 1, 2.4), profile(s, j, 2.4), 0xcfcbc5)
      i.bar(profile(s, j, 0.45), profile(s, j + 1, 0.45), 0.36, 0.42, 0xbab5aa)
    }
    for (let d of [-1, 1]) {
      c.bar(P(s, d * 7.7, -2), P(s, d * 7.7, 3.24), 2.3, 2.4, 0xcec9bd)
      c.bar(P(s, d * 8.5, 0.5), P(s + (s === a ? -9 : 9), d * 10, 0.5), 1.85, 6, 0xad9e89)
    }
  }
  for (let k = 0; k <= n; k++) {
    let s = mix(a, b, k / n),
      base = stone.p.length / 3
    for (let j = 0; j <= 32; j++) {
      let x = (j - 16) * 2.55,
        v = P(s, x),
        d = abs(x)
      let y = d < 8 ? Math.sqrt(max(0, 1 - (d / 9) ** 2)) * 6.65 + 3.2 : mix(6, -21, smooth(8, 40, d))
      let alpha = smooth(0, 58, min(s - a, b - s))
      v.y +=
        y + alpha * (36 + noise(x / 30, s / 33) * 13 + noise(x * 0.25, s * 0.12) * 3.5) * smooth(40, 9, d)
      if (x > 10) v.y = max(v.y, r.at(s, x).y - 2)
      stone.add(v, x / 10, (s + 0.48 * v.y) / 12, 0xada69a)
    }
    if (k) stone.strip(base - 33, 33)
  }
  c.mesh(root, m.cement, true)
  i.mesh(vault, m.iron).name='A0 tunnel supports'
  f.mesh(vault, m.fill).name='A0 tunnel lamps'
  stone.mesh(root, m.rock, true)
}
// A centre rib on black glass-bead tape. Both faces are clipped on the
// same plane as the backplate. Reversing the approach reverses left/right.
function chevronFinish(m){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const g=canvas.getContext('2d')
  const rand=random(480)
  g.fillStyle='#2d2d29'
  g.fillRect(0,0,512,512)
  const ochre=g.createLinearGradient(0,0,0,512)
  ochre.addColorStop(0,'#ffca30')
  ochre.addColorStop(.71,'#ffb918')
  ochre.addColorStop(1,'#db9316')
  g.fillStyle=ochre
  g.fillRect(9,9,494,494)
  g.beginPath()
  for(const [x,y] of [[70,26],[249,26],[452,256],[249,486],[70,486],[273,256]])g.lineTo(x,y)
  g.closePath()
  g.fillStyle='#15191b'
  g.fill()
  for(let i=0;i<5100;i++){
    const x=rand()*512,y=rand()*512
    g.fillStyle=i%3?'rgba(41,35,22,.06)':'rgba(250,240,224,.123)'
    g.fillRect(x,y,.93+rand()**6*2,1+rand()**8*4)
  }
  for(const x of [27,485])for(const y of [36,476]){
    g.beginPath();g.arc(x,y+2,7,0,2*PI);g.fillStyle='#6e541e';g.fill()
    g.beginPath();g.arc(x,y,5,0,2*PI);g.fillStyle='#c8c3ac';g.fill()
    g.fillStyle='#5a5446';g.fillRect(x-3,y-1,6,2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const facing=new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness:.416,metalness:.084})
  facing.name='Curve delineator'
  m.returns={origin:{value:new T.Vector4()},axis:{value:new T.Vector3()}}
  facing.customProgramCacheKey=()=> 'glass-bead-tape'
  facing.onBeforeCompile=s=>{
    s.uniforms.bulb=m.returns.origin
    s.uniforms.aimBeam=m.returns.axis
    s.fragmentShader='uniform vec4 bulb;uniform vec3 aimBeam;\n'+s.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 eyeRay=vViewPosition*mat3(viewMatrix);
      vec3 target=cameraPosition-eyeRay;
      vec3 delta=target-bulb.xyz;
      float r=max(.4,length(delta));
      vec3 d=delta/r;
      float upSlope=d.y-aimBeam.y;
      float main=smoothstep(.881,.986,dot(d,aimBeam));
      float cone=1.-smoothstep(.071,.264,abs(upSlope));
      float response=smoothstep(.71,.984,dot(normalize(eyeRay),-d));
      float returnPower=response*cone*main*bulb.w/(1.+.00161*r*r);
      totalEmissiveRadiance+=returnPower*diffuseColor.rgb;
    `)
  }
  return facing
}
function signs(root, r, m) {
  const cv = document.createElement('canvas')
  cv.width = 1024
  cv.height = 512
  const g = cv.getContext('2d')
  g.fillStyle = '#183e3b'
  g.fillRect(0, 0, 1024, 512)
  const places = ['白帆大桥', '松涛林道', '云脊山道', '琥珀谷', '南麓长弯', '岬角隧道', '落日岬', '北湾']
  const en = [
    'SAIL BRIDGE',
    'PINE FOREST',
    'SKY RIDGE',
    'AMBER VALLEY',
    'SOUTH PASS',
    'CAPE TUNNEL',
    'SUNSET CAPE',
    'NORTH BAY',
  ]
  for (let j = 0; j < 8; j++) {
    let x = (j % 2) * 512,
      y = (j >> 1) * 128
    g.strokeStyle = '#e8eddb'
    g.lineWidth = 4
    g.strokeRect(x + 5, y + 5, 502, 118)
    g.fillStyle = '#ffffed'
    g.font = 'bold 51px Microsoft YaHei, sans-serif'
    g.fillText(places[j], x + 29, y + 66)
    g.font = 'bold 29px Arial'
    g.fillText(en[j], x + 31, y + 105)
    g.font = 'bold 74px sans-serif'
    g.fillText('↑', x + 394, y + 88)
  }
  let tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const names = new Batch(),
    posts = new Parts(),
    P = r.flat
  for (let [s, , place] of r.zones.slice(1)) {
    s -= 65
    const j = places.indexOf(place),
      u = (j % 2) * 0.5,
      v = 0.75 - (j >> 1) * 0.25
    let n = names.p.length / 3
    for (let i = 0; i < 4; i++) {
      names.add(P(s, i % 2 ? 9.88 : 6.28, i >= 2 ? 3.34 : 2.44), u + (i % 2) * 0.5, v + (i >> 1) * 0.25)
    }
    names.strip(n, 2)
    for (let x of [6.84, 9.24]) posts.bar(P(s + 0.09, x, -2), P(s + 0.09, x, 3.25), 0.089, 0.089, 0x858280)
  }
  names.mesh(root, new T.MeshBasicMaterial({ map: tex }), false, false)
  let panels = new Parts(),
    last = -100
  for (let s = 8; s < r.length; s += 9) {
    let v = r.sample(s)
    if (abs(v.curve) < 0.006 || s - last < 17 || r.zone(s) === 'tunnel') continue
    let d = Math.sign(v.curve),
      x = -6.72 * d
    if (r.clearance(s, x)) continue
    const axis=V(v.fx,0,v.fz)
    const right=V(-v.fz*d,0,v.fx*d)
    const origin=P(s,x,1.635)
    const plate=(u,y,z=0)=>origin.clone().addScaledVector(right,u).addScaledVector(axis,z).addScaledVector(up,y)
    posts.bar(P(s,x,-1.8),plate(0,-.419),.081,.065,0x787e7c,axis)
    posts.bar(plate(0,-.58),plate(0,-.4),.103,.083,0x616468,axis)
    posts.bar(plate(-.423,0),plate(.423,0),.067,.893,0x676962)
    for(const k of [-1,1]){
      const pt=(u,y)=>plate(u,y,k*.041)
      panels.quad(pt(-.409,-.435),pt(.409,-.435),pt(.409,.435),pt(-.409,.435),0xffffff,1,1,.83+.11*sin(s*.206))
    }
    last = s
  }
  posts.mesh(root, m.iron)
  const signs=panels.mesh(root,chevronFinish(m))
  signs.name='Glass-bead chevrons'
  signs.userData.detailRadius=201
}
function landmarks(scene, r, m) {
  // The light station is assembled from Headlands.blend in waterfront.js.
  let sails = new Parts()
  for (let [x, z, s] of [
    [-130, -235, 1],
    [-357, -102, 1.3],
    [-420, -324, 0.8],
    [-85, -686, 0.9],
    [183, -590, 1.2],
    [650, 810, 1.5],
    [-458, 240, 1.5],
  ]) {
    let p = (a, b) => V(x + a * s, b * s, z + 0.46 * a * s)
    sails.bar(p(0, 0.35), p(0, 14.28), 0.092 * s, 0.092 * s, 0x5f5751)
    sails.bar(p(-3.7, 1.4), p(2, 1.4), 0.61 * s, 0.72 * s, 0xd0cbba)
    sails.quad(p(-5, 0.95), p(5, 0.95), p(4, -0.25), p(-4, -0.25), 0x322f30)
    sails.quad(p(-4.4, 1.56), p(-0.12, 1.56), p(-0.12, 14), p(-0.24, 14), 0xfff4d7)
    sails.quad(p(0.22, 1.55), p(4.7, 1.7), p(0.26, 12.8), p(0.22, 12.8), 0xd9cab3)
  }
  sails.mesh(scene, m.iron)
}
export function infrastructure(scene, r, m, chunks, q) {
  m.zinc = zinc()
  span(scene, r, m)
  tunnel(scene, r, m)
  signs(scene, r, m)
  landmarks(scene, r, m)
  for (let { root, a, b } of chunks) {
    const rails = new Parts(),
      lamps = new Parts(),
      cement = new Parts()
    rails.flatStock=true
    railings(r, a, b, rails, lamps, cement, q > 1)
    rails.mesh(root, m.zinc, true)
    lamps.mesh(root, m.fill, false, false)
    cement.mesh(root, m.cement, true)
  }
}


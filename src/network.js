import * as T from 'three'
import { clamp, angle, smooth, mix, noise, cos, sin } from './route.js'

// The pavement widens over a clothoid-like taper before every split.
// Switching the local coordinate chart preserves world position, velocity,
// yaw and chassis state. A fork is chosen by the car's actual lateral position.
export const width = 11.54,
  taper = 118
export const rosters = [
  {
    id: 1,
    from: 0,
    a: 1050,
    b: 2210,
    title: '星湾港',
    type: 'city',
    code: 'H1',
    data: [
      [143, 1134, 43],
      [175, 1263, 35],
      [275, 1367, 27],
      [434, 1391, 28],
      [635, 1399, 41],
      [813, 1411, 57],
      [946, 1389, 72],
      [1037, 1310, 87],
    ],
  },
  {
    id: 2,
    from: 0,
    a: 2940,
    b: 4090,
    title: '杉岭天路',
    type: 'ridge',
    code: 'R2',
    data: [
      [1334, 536, 130],
      [1485, 571, 144],
      [1615, 516, 154],
      [1632, 389, 153],
      [1518, 267, 140],
      [1541, 152, 129],
      [1683, 85, 121],
      [1755, -33, 114],
      [1718, -188, 101],
      [1661, -282, 92],
      [1509, -345, 82],
      [1417, -382, 75],
    ],
  },
  {
    id: 3,
    from: 0,
    a: 4470,
    b: 5180,
    title: '蓝屿高速',
    type: 'ocean',
    code: 'C3',
    data: [
      [933, -666, 54],
      [898, -783, 47],
      [790, -854, 38],
      [645, -846, 36],
      [520, -770, 38],
      [425, -657, 43],
    ],
  },
  {
    id: 4,
    from: 1,
    a: 424,
    b: 1090,
    title: '滨海金融街',
    type: 'downtown',
    code: 'D4',
    data: [
      [440, 1453, 31],
      [539, 1540, 36],
      [699, 1556, 46],
      [831, 1510, 60],
    ],
  },
]
function forkWidth(r, s) {
  for (let { a, b } of r.exits) {
    if (s >= a - taper && s <= a) return width * smooth(a - taper, a - 12, s)
    if (s >= b && s <= b + taper) return width * smooth(b + taper, b + 12, s)
  }
  return 0
}
function equip(r) {
  r.exits = []
  r.widen = (s) => forkWidth(r, s)
  const terrain = r.at
  r.clearance = (s, x) => x < 0 && r.exits.some((e) => Math.abs(s - e.a) < 175 || Math.abs(s - e.b) < 175)
  r.at = (s, x) => {
    const q = terrain(s, x)
    if (x < -6.4 && r.clearance(s, x)) {
      const p = r.sample(s)
      q.y = Math.min(q.y, p.y + p.bank * x - 0.09 - 0.24 * Math.abs(x + 6.4))
    }
    return q
  }
  return r
}
function branch(def, parent) {
  let { a, b, type } = def
  let first = parent.flat(a, -width),
    last = parent.flat(b, -width)
  const pts = [first, ...def.data.map(([x, n, y]) => new T.Vector3(x, y, -n)), last]
  // Cubic Hermite segments. Join tangents and deck heights come from
  // the physical left lane at the split, including its bank.
  const tangents = pts.map((v, i) => {
    if (!i || i === pts.length - 1) {
      let p = parent.sample(!i ? a : b)
      return new T.Vector3(p.fx, p.grade, p.fz)
    }
    return pts[i + 1]
      .clone()
      .sub(pts[i - 1])
      .normalize()
  })
  const raw = []
  let length = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i],
      B = pts[i + 1],
      L = A.distanceTo(B)
    const c = new T.CubicBezierCurve3(
      A,
      A.clone().addScaledVector(tangents[i], L * 0.345),
      B.clone().addScaledVector(tangents[i + 1], -L * 0.345),
      B,
    )
    let m = Math.ceil(L * 2)
    for (let j = i ? 1 : 0; j <= m; j++) {
      let v = c.getPoint(j / m),
        t = c.getTangent(j / m)
      if (raw.length) {
        let u = raw[raw.length - 1]
        length += Math.hypot(u.x - v.x, u.z - v.z)
      }
      raw.push({
        s: length,
        x: v.x,
        y: v.y,
        z: v.z,
        heading: Math.atan2(t.x, -t.z),
        grade: t.y / Math.hypot(t.x, t.z),
      })
    }
  }
  const ab = parent.sample(a).bank,
    bb = parent.sample(b).bank
  function index(s) {
    let lo = 0,
      hi = raw.length - 1
    while (hi - lo > 1) {
      let mid = (lo + hi) >> 1
      if (raw[mid].s < s) lo = mid
      else hi = mid
    }
    return lo
  }
  for (let p of raw) {
    let left = raw[index(p.s - 9)],
      right = raw[index(p.s + 9) + 1]
    p.curve = angle(right.heading - left.heading) / (right.s - left.s)
    p.bank = mix(
      mix(ab, bb, p.s / length),
      -Math.tanh(p.curve * 105) * 0.055,
      smooth(0, 46, Math.min(p.s, length - p.s)),
    )
  }
  function sample(s) {
    s = clamp(s, 0, length)
    const i = index(s),
      u = raw[i],
      v = raw[i + 1],
      f = (s - u.s) / (v.s - u.s)
    let heading = u.heading + angle(v.heading - u.heading) * f
    return {
      s,
      x: mix(u.x, v.x, f),
      y: mix(u.y, v.y, f),
      z: mix(u.z, v.z, f),
      heading,
      fx: sin(heading),
      fz: -cos(heading),
      bank: mix(u.bank, v.bank, f)*(def.id===4?1-smooth(255,303,s)*smooth(645,601,s):1),
      curve: mix(u.curve, v.curve, f),
      grade: mix(u.grade, v.grade, f),
      limit: 5.03,
    }
  }
  const point = parent.point,
    flat = (s, x = 0, h = 0) => point(sample(s), x, h)
  const gap = (s) => Math.min(s, length - s)
  const urban = (s) => type === 'downtown' || (type === 'city' && s > 185 && s < length - 183)
  const bridge = (s) => type === 'ocean' && s > 160 && s < length - 160
  function at(s, x) {
    const v = flat(s, x),
      d = Math.max(0, Math.abs(x) - 6.55)
    if (d === 0) return v
    const n = noise(v.x * 0.024, v.z * 0.024),
      f = noise(v.x * 0.165, v.z * 0.165)
    let h = urban(s) ? 0 : type === 'ridge' ? (x > 0 ? 0.39 : -0.54) : -0.37
    v.y += d * (h + 0.19 * n) + Math.min(1, d * 0.25) * (0.43 * f + 1.18 * n)
    v.y -= d * 0.65 * smooth(163, 70, gap(s))
    if (x > 0 && gap(s) < 165) v.y -= smooth(165, 34, gap(s)) * 6
    return v
  }
  // The main loop curves away from both ends of the ridge bypass. Limit
  // the first trees using physical separation, also when approaching from B.
  const medians=type==='ridge'?[a,b].map(c=>Array.from({length:151},(_,k)=>parent.sample(c+4*k-300))):null
  function density(s, x) {
    if(medians&&x>0&&gap(s)<176){
      if(gap(s)<60||x>21.25)return 0
      const p=flat(s,x)
      let dist2=1e6
      for(const k of medians[s>length*.5?1:0])
        dist2=Math.min(dist2,(p.x-k.x)**2+(p.z-k.z)**2)
      const margin=smooth(14,29,Math.sqrt(dist2))*smooth(60,102,gap(s))
      return margin*clamp(.76+.337*noise(s*.011,x*.081))
    }
    if(type==='ridge' && x<0&&Math.abs(s-454)<86)return 0
    if (bridge(s) || gap(s) < (x > 0 ? 176 : 65) || urban(s)) return 0
    return type === 'ridge' ? clamp(0.68 + 0.35 * noise(s * 0.011, x * 0.081)) : 0.43
  }
  const zone = (s) => (urban(s) ? 'city' : bridge(s) ? 'bridge' : type === 'ridge' ? 'mountain' : 'coast')
  let r = equip({
    ...def,
    parent,
    length,
    sample,
    point,
    flat,
    at,
    urban,
    bridge,
    gap,
    density,
    depth: () => -300,
    wrap: (s) => clamp(s, 0, length),
    zone,
    area: (s) => [0, zone(s), def.title],
  })
  parent.exits.push(r)
  return r
}

export function createNetwork(base) {
  const roads = [equip(Object.assign(base, { id: 0, title: '暮色环线', code: 'A0', type: 'loop' }))]
  for (const spec of rosters) roads.push(branch(spec, roads[spec.from]))
  const total = roads.reduce((n, r) => n + r.length, 0)
  let road = base,
    dir = 1,
    chosen = false,
    locked = false,
    alignment = null
  function place(d, id, s = 0, x = 1.8, orientation = 1) {
    road = roads[id]
    dir = orientation
    chosen = false
    alignment = null
    d.reset(dir * s, x)
  }
  function rebase(d) {
    const newYaw=angle(d.yaw+Math.PI)
    d.course=newYaw+angle(d.course-d.yaw)
    d.yaw=newYaw
    dir=-dir
    d.x=-d.x
    d.s=-d.s
    chosen=pending=false
    alignment=null
  }
  function reverse(d) {
    const heading=d.yaw
    dir = -dir
    d.reset(-d.s, -d.x)
    d.yaw=d.course=heading
    chosen = false
    alignment = null
  }
  const native = (s) => road.wrap(dir * s)
  function sample(s) {
    let u = native(s),
      r = road
    if (road.id && dir * s > road.length) {
      r = road.parent
      u = road.b + dir * s - road.length
    }
    if (road.id && dir * s < 0) {
      r = road.parent
      u = road.a + dir * s
    }
    let p = r.sample(u)
    if (dir < 0) {
      p.fx *= -1
      p.fz *= -1
      p.heading = angle(p.heading + Math.PI)
      p.curve *= -1
      p.grade *= -1
      p.bank *= -1
    }
    if (!locked) {
      // At the painted nose, keep room for a car straddling the two lanes.
      // Fade to the normal half-width before the first divider guardrail.
      const shoulder = 1.9
      const widen = r.widen(u)
      if (widen > 0) p[dir > 0 ? 'limitL' : 'limitR'] = p.limit + widen
      else
        for (const e of r.exits) {
          const gap = Math.min(Math.abs(u - e.a), Math.abs(u - e.b))
          if (gap < 16) p[dir > 0 ? 'limitL' : 'limitR'] = p.limit + shoulder * smooth(16, 0, gap)
        }
      if (r.id && r.gap(u) < 16)
        p[dir > 0 ? 'limitR' : 'limitL'] = p.limit + shoulder * smooth(16, 0, r.gap(u))
    }
    return p
  }
  function query(s) {
    const pos = native(s)
    if (locked) return null
    for (const e of road.exits) {
      const delta = dir > 0 ? e.a - pos : pos - e.b
      if (delta >= 0 && delta < 245) return { exit: e, distance: delta, side: -dir }
    }
    return null
  }
  // Check reachability once per request. Rechecking during the manoeuvre
  // would disengage steering precisely when approaching the divider.
  let pending = false
  function reachable(d, exit) {
    if (!exit || d.speed < 0) return false
    const across = Math.max(0, width + dir * d.x)
    const braking = Math.max(0, d.speed * d.speed - 27 * 27) / 20
    const laneChange = Math.max(34, 2.15 * d.speed) * Math.sqrt(across / width)
    return exit.distance >= braking + laneChange
  }
  function sideAssist(d, input) {
    // Keep all assists in driver inputs. In particular no translation is applied
    // to the car while merging from an exit lane back onto the parent road.
    if (alignment) {
      const distance = d.s - alignment.start
      if (
        Math.abs(input.steer) > 0.12 ||
        input.handbrake ||
        d.speed < 0 ||
        distance < 0 ||
        distance >= alignment.length
      )
        alignment = null
    }
    if (chosen && (Math.abs(input.steer) > 0.12 || input.handbrake || d.speed < 0)) chosen = pending = false
    if (!chosen && !alignment) return input
    const exit = chosen ? query(d.s) : null
    if (chosen && pending) {
      pending = false
      if (!reachable(d, exit)) {
        chosen = false
        return input
      }
    }
    if (!exit && !alignment) {
      chosen = false
      return input
    }
    const speed = Math.max(0, d.speed),
      v2 = speed * speed
    const path = exit
      ? (ds) => -dir * width * smooth(taper + 8, 9, exit.distance - ds)
      : (ds) => alignment.offset * smooth(taper - 6, 0, d.s - alignment.start + ds)
    const p = sample(d.s),
      ds = speed * 0.13
    const aim = path(ds)
    const along = (speed * cos(d.course)) / (1 - p.curve * d.x)
    const aimRate = (path(ds + 2) - path(ds - 2)) * 0.25 * along
    const vx = speed * sin(d.course)
    // Feed forward curvature and invert the same speed-sensitive steering
    // characteristic used by Drive. Damping is relative to the moving lane.
    const target =
      3.1 * (aim - d.x) + 3.1 * (aimRate - vx) + (p.curve * v2) / (1 - p.curve * d.x) + 9.81 * p.bank
    const cap = (13.7 + 0.00063 * v2) * 0.975 * (d.spec?.grip??1)
    const feed = smooth(4, 16, speed) * clamp(0.41 * p.curve * v2 - 2.75 * vx, -0.68 * cap, 0.68 * cap)
    const diff = target - feed
    const raw = clamp(diff / (cap - 0.68 * feed * Math.sign(diff)), -1, 1)
    const steer = (Math.sign(raw) * (Math.sqrt(0.72 * 0.72 + 1.12 * Math.abs(raw)) - 0.72)) / 0.56
    return {
      ...input,
      steer,
      boost: false,
      throttle: Math.min(input.throttle, clamp((27 - speed) * 0.4)),
      brake: Math.max(input.brake, clamp((speed - 27) * 0.22)),
    }
  }
  function transition(d, before) {
    if (locked) return
    const old = road.wrap(dir * before),
      u = dir * d.s
    if (road.id && (u > road.length || u < 0)) {
      let end = u > road.length
      d.s = dir * (end ? road.b + u - road.length : road.a + u)
      d.x -= width * dir
      road = road.parent
      chosen = false
      alignment = d.speed > 0 ? { start: d.s, length: taper, offset: d.x } : null
      return road.title
    }
    let now = native(d.s)
    for (let e of road.exits) {
      let f = old <= e.a && now >= e.a && now > old && now - old < 10
      let r = old >= e.b && now <= e.b && now < old && old - now < 10
      if (f || r) {
        const assisted = chosen
        chosen = false
        if (dir * d.x < -width / 2) {
          road = e
          d.s = dir * (f ? now - e.a : e.length + now - e.b)
          d.x += width * dir
          alignment = assisted ? { start: d.s, length: 45, offset: 0 } : null
          return road.title
        }
      }
    }
  }
  function nearby(r, s, position) {
    if (r === road) return native(s)
    if (road.parent === r) return mix(road.a, road.b, native(s) / road.length)
    if (r.parent === road) {
      const u = native(s)
      return u < r.a
        ? u - r.a
        : u > r.b
          ? r.length + u - r.b
          : u - r.a < r.b - u
            ? -Math.abs(u - r.a)
            : r.length + Math.abs(r.b - u)
    }
    return -1500
  }
  const route = {
    length: base.length,
    wrap: native,
    area: (s) => road.area(native(s)),
    zone: (s) => road.zone(native(s)),
    depth: (s) => road.depth(native(s)),
    sample,
  }
  return {
    roads,
    route,
    total,
    place,
    reverse, rebase,
    sample,
    native,
    transition,
    query,
    nearby,
    sideAssist,
    get current() {
      return road
    },
    get dir() {
      return dir
    },
    cancelChoice(){ chosen=pending=false;alignment=null },
    get chosen() {
      return chosen
    },
    select(s, d) {
      const exit = query(s)
      if (exit) {
        chosen = !chosen && (!d || reachable(d, exit))
        pending = chosen && !d
      }
      return chosen
    },
    lock(v) {
      locked = v
      if (v) {
        chosen = false
        alignment = null
      }
    },
  }
}

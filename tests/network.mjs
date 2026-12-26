// Run from the project root with node tests/network.mjs.
import assert from 'node:assert/strict'
import { createRoute } from '../src/route.js'
import { createNetwork, width, taper } from '../src/network.js'
import { Drive } from '../src/drive.js'

const base = createRoute(),
  net = createNetwork(base)
const dt = 1 / 120
const cruise = { throttle: 0.25, brake: 0, steer: 0, boost: false, handbrake: false }
const position = (d) => base.point(net.sample(d.s), d.x)
const split = (r, dir) => (dir > 0 ? r.a : r.b)
const end = (r, dir) => (dir > 0 ? r.length : 0)
let count = 0,
  maxTravel = 0,
  maxCrossing = 0,
  maxExitOffset = 0

function geometry(r) {
  let radius = Infinity,
    grade = 0,
    gap = Infinity
  const parent = []
  for (let s = r.a - 10; s < r.b + 12; s += 2) parent.push(r.parent.sample(s))
  for (let s = 0; s < r.length; s++) {
    const p = r.sample(s)
    radius = Math.min(radius, 1 / Math.abs(p.curve))
    grade = Math.max(grade, Math.abs(p.grade))
    if (r.gap(s) < 20) continue
    for (const q of parent) gap = Math.min(gap, Math.hypot(p.x - q.x, p.z - q.z))
  }
  console.log(
    r.code,
    r.title,
    'length',
    r.length.toFixed(2),
    'min R',
    radius.toFixed(1),
    'gradient',
    grade.toFixed(3),
    'clearance',
    gap.toFixed(2),
  )
  assert.ok(radius > 80 && grade < 0.14 && gap > 12, r.code + ' alignment')
  for (const dir of [1, -1]) {
    const s = end(r, -dir),
      t = split(r, dir)
    for (const x of [-4, 0, 4]) {
      assert.ok(
        r.flat(s, x).distanceTo(r.parent.flat(t, x - width)) < 0.002,
        r.code + ' junction position / bank',
      )
    }
  }
}

function start(r, dir, entry) {
  const d = new Drive()
  if (entry) {
    net.place(d, r.from, split(r, dir) - 210 * dir, 1.8, dir)
    assert.equal(net.query(d.s).exit.id, r.id)
    assert.equal(net.query(d.s).side, -dir)
    assert.equal(net.select(d.s), true)
  } else net.place(d, r.id, end(r, dir) - 20 * dir, 0, dir)
  d.speed = 25
  d.gear = 2
  return d
}

// Use the same integration order as gameplay, with a fresh raw steering
// command each step. Entry and exit start separately to isolate each join.
function driveJoin(r, dir, entry, wet, throttle) {
  const name = [r.code, dir, entry ? 'entry' : 'exit', wet, throttle].join(' ')
  const d = start(r, dir, entry),
    raw = { ...cruise, throttle }
  let at = null
  const follow = entry ? 65 : taper + 7
  for (let i = 0; i < 2300; i++) {
    const s = d.s,
      prev = position(d),
      p = net.sample(s)
    p.wet = wet
    d.step(dt, net.sideAssist(d, raw), p)
    const switchRoad = net.transition(d, s)
    const travel = position(d).distanceTo(prev)
    assert.ok(travel < 0.4, name + ' step travel ' + travel)
    assert.equal(d.hit, 0, name + ' impact')
    assert.equal(d.scrub, 0, name + ' scraping')
    maxTravel = Math.max(maxTravel, travel)
    if (switchRoad) {
      assert.equal(at, null, name + ' duplicate crossing')
      assert.equal(net.current.id, entry ? r.id : r.from, name)
      assert.equal(net.chosen, false)
      maxCrossing = Math.max(maxCrossing, travel)
      at = d.s
    }
    if (at !== null && d.s - at >= follow) break
  }
  assert.ok(at !== null && d.s - at >= follow, name + ' timed out')
  assert.ok(Math.abs(d.x) < 1.6, name + ' final lateral offset ' + d.x)
  if (!entry) maxExitOffset = Math.max(maxExitOffset, Math.abs(d.x))
  assert.equal(net.sideAssist(d, raw), raw, name + ' control returned')
  count++
}

function takeover(r, dir) {
  const d = start(r, dir, false)
  for (let i = 0; i < 160; i++) {
    const s = d.s
    d.step(dt, net.sideAssist(d, cruise), net.sample(s))
    if (net.transition(d, s)) break
  }
  assert.equal(net.current.id, r.from)
  assert.notEqual(net.sideAssist(d, cruise), cruise)
  const manual = { ...cruise, steer: dir }
  assert.equal(net.sideAssist(d, manual), manual)
  assert.equal(net.sideAssist(d, cruise), cruise, 'release must not rearm merge')
}

function straddle(r, dir) {
  // Just either side of the painted divider. A lane decision must never
  // snap the car by a body width, even for an unassisted player.
  for (const offset of [-0.02, 0.02]) {
    const d = new Drive()
    net.place(d, r.from, split(r, dir) - 0.09 * dir, dir * (-width / 2 + offset), dir)
    d.speed = 25
    d.gear = 2
    for (let i = 0; i < 6; i++) {
      const s = d.s,
        prev = position(d)
      d.step(dt, cruise, net.sample(s))
      net.transition(d, s)
      assert.ok(position(d).distanceTo(prev) < 0.4)
    }
    assert.equal(net.current.id, offset < 0 ? r.id : r.from)
  }
}

console.log('Network length', net.total.toFixed(2), 'm')
for (const r of net.roads.slice(1)) {
  geometry(r)
  for (const dir of [-1, 1]) {
    for (const wet of [0, 1])
      for (const throttle of [0.25, 1])
        for (const entry of [false, true]) {
          driveJoin(r, dir, entry, wet, throttle)
        }
    takeover(r, dir)
    straddle(r, dir)
    const late = new Drive()
    net.place(late, r.from, split(r, dir) - 30 * dir, 1.8, dir)
    late.speed = 25
    assert.equal(net.select(late.s, late), false)
    assert.equal(net.sideAssist(late, cruise), cruise)
    net.place(late, r.from, split(r, dir) - 90 * dir, 1.8, dir)
    late.speed = 45
    assert.equal(net.select(late.s, late), false)
    late.speed = 25
    assert.equal(net.select(late.s, late), true)
    assert.equal(net.select(late.s, late), false)
  }
}
net.lock(true)
const d = new Drive()
net.place(d, 0, net.roads[1].a - 12)
assert.equal(net.query(d.s), null)
assert.equal(net.select(d.s), false)
assert.equal(net.sample(d.s).limitL, undefined)
console.log(
  count,
  'joins without contact. Max 3D travel per tick',
  maxTravel.toFixed(3),
  'm, at join',
  maxCrossing.toFixed(3),
  'm, max merge offset',
  maxExitOffset.toFixed(3),
  'm. Takeover, manual fork and lock OK.',
)

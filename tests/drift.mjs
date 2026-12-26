// node tests/drift.mjs
// Optional baseline comparison: node tests/drift.mjs ../APEX/src/drive.js
// Each pair is [physics ticks at 120 Hz, keyboard input]. ! means Space.
// The two versions get identical inputs and samples of the same main circuit.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Drive } from '../src/drive.js'
import { createRoute } from '../src/route.js'

const route = createRoute(),
  Hz = 120
const controls = (keys) => ({
  throttle: Number(keys.includes('W')),
  brake: Number(keys.includes('S')),
  steer: Number(keys.includes('D')) - Number(keys.includes('A')),
  handbrake: keys.includes('!'),
  boost: false,
})
const degrees = (angle) => (angle * 180) / Math.PI
function replay(sequence, { Vehicle = Drive, s = 0, x = 1.8, wet = 0, flat = false } = {}) {
  const d = new Vehicle()
  d.reset(s, x)
  let peak = 0,
    active = 0,
    longest = 0,
    released = 0,
    continuous = 0,
    maxX = 0
  let lastHand = false,
    tick = 0
  const marks = []
  for (const [ticks, keys] of sequence) {
    const input = controls(keys)
    for (let i = 0; i < ticks; i++) {
      const road = flat ? { limit: 5.03 } : route.sample(d.s)
      road.wet = wet
      d.step(1 / Hz, input, road)
      tick++
      // Use the two independent headings for both builds, never the drift flag.
      const slip = d.yaw - d.course,
        angle = Math.abs(degrees(slip))
      assert.ok(Number.isFinite(d.s + d.x + angle + d.speed + d.steer + d.rpm))
      if (Vehicle === Drive) assert.equal(d.slipAngle, slip)
      assert.equal(d.hit, 0, 'collision at tick ' + tick)
      assert.equal(d.scrub, 0, 'rail contact at tick ' + tick)
      peak = Math.max(peak, angle)
      maxX = Math.max(maxX, Math.abs(d.x))
      if (input.handbrake) lastHand = true
      if (angle >= 10) active++
      if (angle >= 10 && lastHand && !input.handbrake) {
        released++
        longest = Math.max(longest, ++continuous)
      } else continuous = 0
    }
    marks.push({
      tick,
      angle: degrees(d.yaw - d.course),
      wheel: degrees(d.steer),
      weight: d.drift,
      kmh: d.speed * 3.6,
    })
  }
  return { marks, peak, maxX, active: active / Hz, released: released / Hz, longest: longest / Hz }
}
function report(label, r) {
  console.log(
    label,
    'peak',
    r.peak.toFixed(2),
    'deg, >=10 deg',
    r.active.toFixed(2),
    's, handbrake OFF total / longest',
    r.released.toFixed(2),
    '/',
    r.longest.toFixed(2),
    's, max |x|',
    r.maxX.toFixed(2),
    'm',
  )
}

const start = [
  [300, 'W'],
  [18, 'WD!'],
]
const tap = [...start, [50, 'W'], [29, 'WA'], [336, 'W'], [144, '']]
if (process.argv[2]) {
  const { Drive: Vehicle } = await import(pathToFileURL(resolve(process.argv[2])))
  const old = replay(tap, { Vehicle })
  report('Baseline, 150 ms', old)
  assert.ok(old.peak < 10 && old.longest === 0)
}
const launch = replay(tap)
report('Tap, 150 ms', launch)
assert.ok(launch.marks[0].kmh > 98 && launch.marks[0].kmh < 101)
assert.ok(launch.peak > 15 && launch.released > 3 && launch.longest > 2)

// Start each steering test in exactly the same state.
const correction = (keys) => replay([...start, [84, 'W'], [48, keys], [32, keys], [90, 'W']]).marks
const turn = correction('WD'),
  neutral = correction('W'),
  counter = correction('WA')
console.log(
  'After 400 ms same / neutral / opposite',
  [turn, neutral, counter].map((m) => m[3].angle.toFixed(2)),
  'deg',
)
assert.ok(turn[3].angle > neutral[3].angle + 5 && neutral[3].angle > counter[3].angle + 5)
assert.ok(counter[3].angle > 4 && counter[3].angle < 10)
for (const marks of [counter, correction(''), correction('S')]) {
  assert.ok(Math.abs(marks[4].angle) < 3 && Math.abs(marks[5].angle) < 3 && marks[5].weight < 0.05)
}

// Right to left in the forest. The wet launch arrives at the transition later.
for (const wet of [0, 1]) {
  const chain = replay(
    [
      [300, 'W'],
      [22, 'WD!'],
      [38, 'WD'],
      [90, 'W'],
      [24, 'WA'],
      [wet ? 270 : 168, 'W'],
      [22, 'WA!'],
      [36, 'WA'],
      [216, 'W'],
      [42, 'WD'],
      [150, 'W'],
      [144, ''],
    ],
    { s: 1370, x: 0, wet },
  )
  report(wet ? 'Wet link' : 'Dry link', chain)
  const { marks: m } = chain
  assert.ok(m[2].angle > 20 && m[2].wheel < -10)
  assert.ok(m[5].angle > 10 && m[7].angle < -18 && m[7].wheel > 10)
  assert.ok(chain.released > 6 && chain.longest > 2 && chain.maxX < 3)
  assert.ok(Math.abs(m.at(-1).angle) < 4 && m.at(-1).weight < 0.02)
}

// Grace period if Space lands before D. No initiation at parking speeds or
// when just pulling the handbrake straight ahead. A straight unloads a slide.
const flat = { flat: true, x: 0 }
assert.ok(
  replay(
    [
      [300, 'W'],
      [8, 'W!'],
      [24, 'WD'],
      [48, 'W'],
    ],
    flat,
  ).peak > 14,
)
assert.equal(replay([[42, 'WD!']], flat).marks[0].weight, 0)
assert.equal(
  replay(
    [
      [300, 'W'],
      [60, 'W!'],
    ],
    flat,
  ).peak,
  0,
)
assert.equal(replay([...start, [360, 'W']], flat).marks.at(-1).weight, 0)

function stop(wet) {
  const car = new Drive(),
    brake = controls('S')
  car.speed = 100 / 3.6
  for (let i = 0; i < 600 && car.speed > 0; i++) car.step(1 / Hz, brake, { wet })
  assert.equal(car.speed, 0)
  return car.s
}
const dry = stop(0),
  rain = stop(1)
assert.ok(rain > dry * 1.1 && rain < dry * 1.3)
console.log('100–0 km/h dry / wet', dry.toFixed(2), '/', rain.toFixed(2), 'm')
for (const side of [-1, 1]) {
  const car = new Drive(),
    road = { limit: 5, [side > 0 ? 'limitR' : 'limitL']: 9 }
  for (const x of [-7, 7, 11]) {
    car.reset(0, side * x)
    car.step(1 / Hz, controls(''), road)
    assert.equal(car.x, side * Math.max(-5, Math.min(9, x)))
  }
}
console.log('Input ordering, exit, low speed, wet braking and asymmetric limits OK')

// Single-track dynamics in an arc-length frame. All quantities are SI, clockwise positive.
// The velocity vector has its own heading (course). yaw is the body heading.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t))
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt)
import { cars, motorForce, lateralLimit } from './cars.js'
const assist = (k, v, course, spec) => {
  const cap = 0.68 * lateralLimit(v * v, spec)
  return smooth((v - 4) / 12) * clamp(0.41 * k * v * v - 2.75 * v * Math.sin(course), -cap, cap)
}

export class Drive {
  get spec(){return cars[this.model]}
  constructor(index=0) {
    this.model=index
    this.manual = false
    this.reset()
  }
  reset(s = 0, x = 0) {
    this.s = s
    this.x = x
    this.navEdge=null
    this.navTurn=0
    this.yaw = this.course = this.yawRate = this.speed = this.distance = 0
    this.roll = this.pitch = this._rollV = this._pitchV = this.ax = this.ay = 0
    this._lock = this.steer = this.drift = this._driftSign = this.slip = 0
    this._hand = this._tap = this._entry = this._catch = this._unloaded = 0
    this._loadSlide = 0
    this.slipAngle = 0
    this._reverseHold = this.shifting = this._cut = this._regen = 0
    this._load = this._gearHold = 0
    this.hit = this.scrub = this._scrape = this._impactCool = 0
    this.rpm = this.spec.idle
    this.gear = 1
    this.nitro = 1
    this.boosting = this.braking = false
  }
  shift(direction) {
    const gearSpeed=this.spec.gears
    const g = this.gear + Math.sign(direction)
    if (
      this.shifting > 0 ||
      this.gear < 1 ||
      g < 1 ||
      g >= gearSpeed.length ||
      this.speed > gearSpeed[g] * 0.99
    )
      return false
    this.gear = g
    this.shifting = direction > 0 ? 0.145 : 0.116
    this._gearHold = direction > 0 ? 0.64 : 0.4
    return true
  }
  // Advance at a fixed 120 Hz. Automatic clutch and reverse work in both transmission modes.
  step(dt, input, road) {
    const spec=this.spec
    const {gears:gearSpeed,redline,lf,lr,base:wheelbase,frontLoad,rearLoad,front:cFront,rear:cRear}=spec
    const gas = clamp(input.throttle, 0, 1)
    const brake = clamp(input.brake, 0, 1)
    const k = road.curve || 0,
      slope = road.slope ?? road.grade ?? 0,
      bank = road.bank || 0
    // Project the corners onto the road normal so a sideways tail reaches the rail
    // earlier than an aligned car. The road limit already includes normal body width.
    const halfSpan = spec.length * Math.abs(Math.sin(this.yaw)) + spec.width * Math.cos(this.yaw)
    const overhang = Math.max(0, halfSpan - 1.36)
    const left = (road.limitL ?? road.limit ?? 5.5) - overhang
    const right = (road.limitR ?? road.limit ?? 5.5) - overhang
    const wet = clamp(road.wet || 0, 0, 1)
    const friction = 1 - spec.wet * wet
    const hand = input.handbrake ? 1 : 0
    const v = Math.abs(this.speed),
      v2 = v * v
    this.hit = Math.max(0, this.hit - dt * 2.9)
    this._impactCool = Math.max(0, this._impactCool - dt)
    this.shifting = Math.max(0, this.shifting - dt)
    this._gearHold = Math.max(0, this._gearHold - dt)
    this._cut = Math.max(0, this._cut - dt)
    if (this.gear < 0 && gas > 0.03 && v < 0.4) {
      this.speed = this.shifting = 0
      this.gear = 1
    } else if (this.gear > 0 && v < 0.4 && brake > 0.25 && gas < 0.03 && !hand) {
      this._reverseHold += dt
      if (this._reverseHold > 0.23) {
        this.speed = this.shifting = 0
        this.gear = -1
      }
    } else this._reverseHold = 0
    const rev = this.gear < 0
    const sign = rev ? -1 : 1
    const power = rev ? brake : gas
    const pedal = rev ? gas : brake
    this.braking = !!(pedal > 0.05 || hand)
    // Retain a low gear through a brief throttle lift before a bend.
    this._load = Math.max(power, damp(this._load, power, 1.3, dt))
    if (
      !this.manual &&
      !rev &&
      this.shifting <= 0 &&
      (!this._gearHold || v > gearSpeed[this.gear] * 0.97 || v < gearSpeed[this.gear] * 0.3)
    ) {
      const up = 0.665 + 0.307 * smooth((this._load - 0.17) / 0.61)
      if (v > gearSpeed[this.gear] * up && power > 0.04) this.shift(1)
      else if (v < gearSpeed[this.gear - 1] * (0.48 + power * 0.3)) this.shift(-1)
    }
    const ratio = v / (rev ? 15.5 : gearSpeed[this.gear])
    const clutchRPM = spec.idle + 2270 * power * (redline/8600)
    const rpmTarget = Math.max(clutchRPM, redline * ratio + this.drift * power * (1 - hand) * 870)
    if (ratio > 1 && this._cut === 0) this._cut = 0.073
    this.rpm = damp(
      this.rpm,
      Math.min(redline + 110, rpmTarget) - 245 * (this._cut > 0),
      this.shifting > 0 ? 16 : 22,
      dt,
    )
    const turnInput = clamp(input.steer, -1, 1)
    const turnRate =
      Math.abs(turnInput) < Math.abs(this._lock)
        ? 15
        : turnInput * this._lock < -0.02
          ? 12
          : 7.6 - 2.65 * smooth(v / 48)
    this._lock = damp(this._lock, turnInput, turnRate*spec.rate, dt)

    // A tap releases the rear contact patches; the throttle can keep them
    // spinning. Allow a small overlap window so key order is not critical.
    this._tap = hand && !this._hand ? 0.135 : Math.max(0, this._tap - dt)
    this._hand = hand
    this._entry = Math.max(0, this._entry - dt)
    const threshold=this.model===1?7:9
    const rolling = !rev && v > threshold && !this._scrape
    const intent = Math.abs(turnInput) > 0.13 ? turnInput : Math.abs(this._lock) > 0.21 ? this._lock : 0
    if (rolling && intent && (this._tap || (hand && !this._driftSign && this._catch === 0))) {
      this._driftSign = Math.sign(intent)
      this._tap = 0
      this._entry = 0.34*spec.rotate
      this._catch = this._unloaded = 0
    }
    const winding = this._driftSign * this._lock
    // A brief opposite steer trims angle. Holding it catches the rear.
    this._catch = Math.max(0, this._catch + dt * (winding < -0.37 ? 1 : -2.5))
    // Rolling straight or entering a bend the other way eventually unloads
    // the slide. Another handbrake tap transfers the rear across the road.
    this._loadSlide = damp(this._loadSlide, this._driftSign * this.ay, 5, dt)
    const light = this._loadSlide < 0.84 && winding < 0.14
    this._unloaded = this._driftSign ? clamp(this._unloaded + dt * (light ? 1 : -2), 0, 1.31) : 0
    const breakaway = this._entry > 0 || hand
    const sustain = smooth((gas - (this.model===1?.11:.17)) / .56) * (1 - smooth((this._unloaded - 0.65) / 0.65))
    const caught = this._catch > 0.46*Math.sqrt(spec.rotate) || (!breakaway && pedal > 0.25) || !rolling || this._unloaded >= 1.3
    if (caught) this._entry = this._tap = this._driftSign = 0
    const skid = this._driftSign ? smooth((v - threshold) / 6) * (breakaway ? 1 : sustain) : 0
    this.drift = damp(this.drift, skid, skid > this.drift ? 10.2 : caught ? 8 : 4.7, dt)
    // Once the rear has hooked up, going back on power alone must not
    // resurrect an old drift after the car is already pointing straight.
    if (this.drift < 0.14 && !skid && !breakaway) this._driftSign = 0
    if (this.drift < 0.01 && !skid) this._driftSign = this.drift = 0

    const oldBoost = this.boosting
    this.boosting = !!(
      input.boost &&
      !rev &&
      !this.braking &&
      v > 2 &&
      this.nitro > (oldBoost ? 0 : 0.08) &&
      this._cut <= 0
    )
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - dt / 4.6)
      this._regen = 1.3
    } else {
      this._regen = Math.max(0, this._regen - dt)
      if (!this._regen) this.nitro = Math.min(1, this.nitro + dt * (0.05 + 0.095 * this.drift))
    }
    const traction = motorForce(spec,this.gear, this.rpm)
    const drive =
      this._cut > 0
        ? 0
        : (traction * power * (this.shifting > 0.048 ? 0.18 : 1) + (this.boosting ? 6.4*1480/spec.mass : 0)) *
          (1 - pedal) *
          (1 - hand * 0.57) *
          (1 - this.drift * 0.44) *
          (1 - wet * (spec.drive==='AWD'?.062:.15))
    const drag = 0.16 + spec.drag * v2 + (1 - power) * (0.32 + 0.58 * Math.min(1, ratio))
    const stop = Math.min(14.7, pedal * spec.brakes + hand * 7.2) * friction
    const slideLoss = this.drift * (1.16 + 0.092 * v) + Math.abs(this.ay) * 0.038
    // Abrading a rail costs speed even at a shallow contact angle. Separate sustained
    // friction from the collision impulse so rounding at the boundary can't pin the car.
    this.scrub = damp(this.scrub, this._scrape > 0 ? 1 : 0, this._scrape > 0 ? 5.3 : 10, dt)
    const wallLoss = this.scrub * Math.min(29, 1.45 + 0.0165 * v2)
    const aLong = drive - drag - stop - slideLoss - slope * sign * 9.81 - wallLoss
    this.speed = sign * clamp(Math.abs(this.speed) + dt * aLong, 0, rev ? 15.7 : gearSpeed[this.gear] * 1.015)
    if (v < 0.25 && power === 0) this.speed = 0

    // Wheel lock is limited by available lateral acceleration at speed. The neutral
    // steering assist damps heading error without targeting the centre of the lane.
    const cap = lateralLimit(v2,spec) * friction
    const lock = rev ? this._lock * 0.87 : this._lock
    const raw = lock * (0.72 + 0.28 * Math.abs(lock))
    const margin = this.x > 0 ? right - this.x : left + this.x
    const away = Math.sign(this.x) * 1.8 * smooth(1 - margin / 0.55)
    const support = road.free ? 0 : assist(k, this.speed, this.course,spec) - away * smooth((v - 2) / 6)
    const demand = clamp(raw * cap + support * (1 - 0.68 * Math.abs(raw)), -cap, cap)
    const maxCurv=spec.corner
    const curve = demand / Math.sqrt(v2 * v2 + Math.pow(cap / maxCurv, 2))
    const grip = (cap / 0.975) * Math.sqrt(Math.max(0.61, 1 - 0.00133 * aLong * aLong))
    const lat = clamp(demand / grip, -0.972, 0.972)
    const slipCorrection = Math.atanh(lat) * grip * (1 / cFront - 1 / cRear)
    const delta = Math.atan(wheelbase * curve) + slipCorrection * smooth((v - 5) / 8)
    const kineR = (this.speed * Math.tan(delta)) / wheelbase
    const kineSlip = -Math.atan((lr * Math.tan(delta)) / wheelbase)
    const blend = rev ? 0 : smooth((v - 6) / 5)
    let bodySlip = this.yaw - this.course
    let latForce = kineR * this.speed
    this.steer = delta

    if (blend > 0) {
      const drift = this.drift
      const wf = Math.atan2(lf * this.yawRate, v)
      const wr = Math.atan2(lr * this.yawRate, v)
      const esp = smooth((Math.abs(bodySlip) - 0.089) / 0.15)
      const sliding = smooth(drift * 3.7)
      const control = Math.max(esp, sliding)
      // Rear spin and braking consume the lateral part of the friction circle.
      const ar = bodySlip + wr
      const rearGrip = grip * (1 - drift * spec.rotate * (0.23 + 0.11 * gas + 0.17 * hand))
      const fr = rearLoad * rearGrip * Math.tanh((cRear * ar) / rearGrip)
      const cross = -9.81 * bank
      // Compensate for rear lateral force with front axle countersteer.
      // Curvature feed-forward stabilises heading, never lane position.
      const chase = road.free ? 0 : k * v2 * 0.72 - 2.9 * v * Math.sin(this.course) - away
      const requested = chase + raw * 0.51 * cap
      const front = clamp((requested - fr - cross) / (frontLoad * grip), -0.972, 0.972)
      const counter = wf - bodySlip + (Math.atanh(lat + sliding * (front - lat)) * grip) / cFront
      this.steer = clamp(delta + control * (counter - delta), -0.53, 0.53)
      const af = this.steer + bodySlip - wf
      const ff = frontLoad * grip * Math.tanh((cFront * af) / grip)
      latForce = ff + fr + cross
      const rFree = this.yawRate + (dt * (lf * ff - lr * fr)) / spec.inertia
      const rollingSlip = (Math.atanh(lat) * grip) / cRear - wr
      const loadAngle = 0.074 * smooth((this._loadSlide - 0.3) / 9.8)
      const slideAngle = 0.28*spec.rotate + 0.018 * wet + loadAngle + (winding < 0 ? 0.177 : 0.136) * winding
      const targetSlip = (1 - drift) * rollingSlip + this._driftSign * drift * slideAngle
      const rTarget = latForce / v + clamp((targetSlip - bodySlip) * 9.7, -1.7, 1.7)
      const rStabilized = damp(this.yawRate, rTarget, 17, dt)
      this.yawRate = rFree + control * (rStabilized - rFree)
      bodySlip = clamp(bodySlip + (this.yawRate - latForce / v) * dt, -0.52, 0.52)
    }
    if (blend < 1) {
      this.yawRate = damp(this.yawRate, kineR, 40 * (1 - blend), dt)
      bodySlip = damp(bodySlip, kineSlip * smooth(v / 0.4), 35 * (1 - blend), dt)
    }

    // In a bend the inside lane covers more centre-line metres for a given tyre travel.
    const d = this.speed * dt
    const dx = d * Math.sin(this.course)
    const ds = (d * Math.cos(this.course)) / Math.max(0.45, 1 - this.x * k)
    this.distance += d
    this.s += ds
    this.x += dx
    const yaw=this.yaw+dt*this.yawRate-ds*k
    this.yaw = road.free ? yaw : clamp(yaw, -1.25, 1.25)
    this.course = road.free ? this.yaw-bodySlip : clamp(this.yaw - bodySlip, -1.35, 1.35)
    const side = Math.sign(this.x)
    const into = side * this.speed * Math.sin(this.course)
    this._scrape = Math.max(0, this._scrape - dt)
    if (this.x >= right || this.x <= -left) {
      this.x = clamp(this.x, -left, right)
      if (into > 0) {
        const grazing = this._scrape > 0
        const impulse = Math.min(1, into / 11)
        if (!this._impactCool && into > 0.65) {
          this.hit = Math.max(this.hit, 0.15 + impulse * 0.85)
          this._impactCool = 0.24
        }
        if (into > 0.012) this._scrape = 0.16
        const retained =
          Math.abs(this.speed * Math.cos(this.course)) * (grazing ? 1 : 1 - 0.13 * impulse) -
          into * (grazing ? 0.58 : 0.47)
        this.speed = sign * Math.max(0, retained)
        this.course = -sign * side * Math.min(0.16, (into * 0.24) / Math.max(4, Math.abs(this.speed)))
        this.yaw = this.course + bodySlip * 0.34
        this.yawRate = clamp(this.yawRate * 0.12 - side * impulse * 0.38, -0.56, 0.56)
      }
    }
    this.slipAngle = this.yaw - this.course
    this.ax = damp(this.ax, this.speed === 0 ? 0 : sign * aLong, 12, dt)
    this.ay = damp(this.ay, latForce, 13, dt)
    this.slip = damp(
      this.slip,
      Math.max(
        this.drift,
        smooth((Math.abs(this.ay) / grip - 0.68) / 0.34),
        smooth((stop - 10) / 4) * 0.44,
        hand * 0.78,
      ) * smooth((v - 2) / 9),
      11,
      dt,
    )
    // Sprung mass response, with a short pass through equilibrium after abrupt weight transfer.
    this._pitchV += dt * (213 * (clamp(this.ax * .0031*spec.flex, -.046*spec.flex, .041*spec.flex) - this.pitch) - 18 * this._pitchV)
    this._rollV += dt * (166 * (clamp(this.ay * .0038*spec.flex, -.064*spec.flex, .064*spec.flex) - this.roll) - 16 * this._rollV)
    this.pitch += dt * this._pitchV
    this.roll += dt * this._rollV
  }
}

// Cache a continuous speed profile for each closed circuit. Integrating speed² in
// space lets the driver slow down before the apex, without pulsing the brake pedal.
const plans = new WeakMap()
function plan(route, scenic) {
  if (!plans.has(route)) plans.set(route, [])
  const cache = plans.get(route),
    mode = scenic ? 1 : 0
  if (cache[mode]) return cache[mode]
  const n = Math.ceil(route.length / 2.5),
    ds = route.length / n
  const limit = scenic ? 34.35 : 77,
    turn = scenic ? 5.15 : 9.3
  const decel = scenic ? 3.2 : 8.7,
    accel = scenic ? 2.85 : 9.7
  const v2 = new Float32Array(n),
    path = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const k = Math.abs(route.sample(i * ds).curve)
    v2[i] = Math.min(limit * limit, turn / Math.max(0.0001, k))
  }
  for (let j = n * 2 - 1; j >= 0; j--) {
    const i = j % n
    v2[i] = Math.min(v2[i], v2[(i + 1) % n] + 2 * ds * decel)
  }
  for (let j = 0; j < n * 2; j++) {
    const i = j % n
    v2[i] = Math.min(v2[i], v2[(i + n - 1) % n] + 2 * ds * accel)
  }
  const k = scenic ? 11 : 7
  for (let i = 0; i < n; i++) {
    let sum = 0
    for (let j = -k; j <= k; j++) sum += v2[(i + j + n) % n] * (k + 1 - Math.abs(j))
    path[i] = sum / ((k + 1) * (k + 1))
  }
  return (cache[mode] = (s) => {
    const p = (((s / ds) % n) + n) % n,
      i = Math.floor(p)
    return path[i] + (path[(i + 1) % n] - path[i]) * (p - i)
  })
}

// Scene tour and test driver. Both use the same throttle, brake and steering as the player.
export function pilot(drive, route, scenic = false) {
  const v = Math.max(0, drive.speed),
    s = drive.s
  if (drive.gear < 0) return { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false }
  const profile = plan(route, scenic)
  const road = route.sample(s)
  const near = route.sample(s + v * 0.18)
  const far = route.sample(s + v * 0.38 + 1)
  const vx = v * Math.sin(drive.course)
  const bend = 0.21 * road.curve + 0.4 * near.curve + 0.39 * far.curve
  const offset = scenic ? 1.92 : 0
  const lat =
    (v * v * bend) / (1 - offset * bend) -
    (scenic ? 1.44 : 2.08) * (drive.x - offset) -
    (scenic ? 2.35 : 2.7) * vx +
    9.81 * (road.bank || 0)
  const {spec}=drive
  const feed = assist(road.curve, v, drive.course,spec)
  const diff = lat - feed
  const raw = clamp(diff / (lateralLimit(v * v,spec) - 0.68 * feed * Math.sign(diff)), -1, 1)
  const steer = (Math.sign(raw) * (Math.sqrt(0.72 * 0.72 + 1.12 * Math.abs(raw)) - 0.72)) / 0.56
  const goal = Math.sqrt(profile(s)*spec.grip),
    range = scenic ? 7.5 : 5
  const targetAccel = (profile(s + range) - profile(s - range)) / (4 * range)
  const accel = clamp(targetAccel + (goal - v) * (scenic ? 1.35 : 2.2), -13.6, scenic ? 3.15 : 11.5)
  const engineDrag = 0.32 + 0.58 * Math.min(1, v / spec.gears[drive.gear])
  const effort =
    accel + 0.16 + spec.drag * v * v + engineDrag + 9.81 * (road.grade || 0) + Math.abs(drive.ay) * 0.038
  return {
    throttle: clamp(effort / (motorForce(spec,drive.gear, drive.rpm) + engineDrag), 0, 1),
    brake: clamp(-effort / spec.brakes, 0, 1),
    steer,
    boost: false,
    handbrake: false,
  }
}

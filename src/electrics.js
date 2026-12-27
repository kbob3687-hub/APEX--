// Shared between the physics, the instrument pack, the light clusters and Web Audio.
// All timers are simulation seconds. No wall clock callbacks survive a pause or a reset.
const offPedals = Object.freeze({ throttle:0, brake:0, handbrake:true, boost:false, steer:0 })
export const wipeNames = ['自动', '慢速', '快速', '关闭']
export class Electrics {
  constructor() {
    this.wiper = 0
    this.seat = 0
    this.reset()
  }
  reset(running=true) {
    this.running = running
    this.starting = this.flare = this.look = this.pan = this.tilt = 0
    this.high = this.lights = this.horn = this.hold = this.brakeLatched = false
    this.phase = this.swing = this.delay = this.sweep = this.tick = 0
    this.cancel()
  }
  cancel() {
    this.indicator = this.wait = this.turn = this.blink = 0
    this.left = this.right = false
  }
  signal(side) {
    const same = side === this.indicator
    this.cancel()
    if (!same) {
      this.indicator = side
      this.flash(true)
    }
  }
  flash(v) {
    if (this.indicator && v !== !!(this.left || this.right)) this.tick++
    this.left = v && (this.indicator===-1 || this.indicator===2)
    this.right = v && this.indicator>0
  }
  ignition(d) {
    if (this.starting>0) return '正在点火'
    if (Math.abs(d.speed)>0.32) return '请先停车'
    d.speed = 0
    d.gear = 1
    d.rpm = 0
    this.brakeLatched = this.hold = false
    if (this.running) {
      this.running = this.high = false
      this.flare = 0
      if (this.indicator!==2) this.cancel()
      return '已熄火　·　按 I 点火'
    }
    this.starting = 0.67
    return '点火'
  }
  step(dt, d, input) {
    this.flare = Math.max(0,this.flare-dt)
    if (this.starting>0) {
      this.starting = Math.max(0,this.starting-dt)
      if (!this.starting) {
        this.running = true
        this.flare = 0.61
        d.rpm = 1680
      }
    }
    if (this.indicator) {
      this.blink = (this.blink + dt) % .74
      this.flash(this.blink<.38)
      if (this.indicator!==2) {
        // Cancel on return through centre after a real turn, not a short wiggle.
        this.turn = Math.max(0,this.turn + d.yawRate * this.indicator * dt)
        this.wait += Math.abs(d.speed)*dt
        if ((this.turn>.37 && Math.abs(d.steer)<.052 && Math.abs(d.yawRate)<.25) || this.wait>240)
          this.cancel()
      }
    }
    if (!this.running) return offPedals
    // Hill hold at a red light. An intentional second press from rest selects reverse.
    if (!input.brake || input.throttle) this.hold = this.brakeLatched = false
    else if (d.gear>0 && d.speed>.5) this.brakeLatched = true
    if (this.brakeLatched && d.speed<.4) this.hold = true
    return this.hold ? { ...input, handbrake:true } : input
  }
  after(d) {
    if (!this.running) d.rpm = this.starting>0 ? 235+53*Math.sin(this.starting*68) : 0
    else if (this.flare>0) d.rpm = Math.max(d.rpm,970+this.flare*1165)
  }
  wind(dt, amount, speed) {
    const rate = !this.running || this.wiper===3 ? 0 : this.wiper===2 ? 2 :
      this.wiper===1 ? 1 : amount>.69 ? 2 : amount>.06 ? 1 : 0
    this.delay -= dt
    if (!this.phase && rate && this.delay<=0) {
      this.phase = .00001
      this.period = rate===2 ? .99 : 1.52
      this.sweep++
    }
    if (this.phase) {
      const prev = this.phase
      this.phase += dt/this.period
      if (prev<.5 && this.phase>=.5) this.sweep++
      if (this.phase>=1) {
        this.phase = 0
        this.delay = this.wiper===0 && rate===1 ? Math.max(.13,2.21-amount*2.96-Math.abs(speed)*.031) : .085
      }
    }
    this.swing = (1-Math.cos(Math.PI*2*this.phase))*.5
  }
}

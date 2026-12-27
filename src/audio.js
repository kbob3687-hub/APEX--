// All samples are generated locally. No network, worklet or decoded audio assets.
import { streetsound } from './soundscape.js'
import { cars } from './cars.js'
const sat = (x) => Math.max(0, Math.min(1, x))
const TAU = 2 * Math.PI
const nominalRPM = 3000
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648
}

// Two banks of a cross-plane V8. Each sample period spans 35 complete 720° cycles.
// The opposite bank reaches the listener later through a second exhaust path.
function combustion(ctx,index=0) {
  const spec=cars[index]
  const sr = ctx.sampleRate,
    cycles = 35
  const n = Math.round((sr * cycles * 120) / nominalRPM)
  const out = ctx.createBuffer(2, n, sr)
  const bank=spec.banks, count=bank.length
  const individual = [1.19, 0.93, 0.82, 0.94, 1.16, 1.065, 0.79, 1.025]
  const noise = random(5669)
  // Bake pressure impulses once per resonant frequency, then add fresh combustion
  // turbulence per cylinder. This avoids expensive exponentials on every overlap.
  const size = Math.floor(0.016 * sr)
  const kernels = Array.from({ length: 9 }, (_, k) => {
    const impulse = new Float32Array(size)
    const envelope = new Float32Array(size)
    for (let i = 0; i < size; i++) {
      const t = (i * (0.962 + k * 0.0095)) / sr * spec.resonance
      const pressure = (Math.exp(-1160 * t) - Math.exp(-12800 * t)) * 1.16 - 0.35 * Math.exp(-352 * t)
      impulse[i] =
        pressure +
        0.58 * Math.sin(TAU * 176 * t) * Math.exp(-475 * t) +
        0.14 * Math.sin(TAU * 412 * t) * Math.exp(-515 * t)
      envelope[i] = Math.exp(-630 * t)
    }
    return { impulse, envelope }
  })
  for (let j = 0; j < count * cycles; j++) {
    const start = (j * n) / (cycles * count) + noise() * sr * 0.000115
    const power = individual[j % count]*Math.sqrt(8/count) * (0.93 + 0.085 * noise())
    const { impulse, envelope } = kernels[Math.floor((1 + noise()) * 4.5)]
    for (let ch = 0; ch < 2; ch++) {
      const opposite = bank[j % count] !== ch
      const sent = Math.floor(start + (opposite ? sr * spec.bypass : 0) + n)
      const amp = power * (opposite ? 0.47 : 0.98)
      const a = out.getChannelData(ch)
      let turbulence = 0
      for (let i = 0; i < size; i++) {
        turbulence = 0.55 * turbulence + 0.45 * noise()
        const rasp = (0.115 * turbulence + 0.057 * noise()) * envelope[i]
        a[(sent + i) % n] += amp * (impulse[i] + rasp)
      }
    }
  }
  // Both ears receive the central exhaust note. Keep the separate bank pulses wide.
  const left = out.getChannelData(0),
    right = out.getChannelData(1)
  for (let i = 0; i < n; i++) {
    const l = left[i],
      r = right[i]
    left[i] = 0.84 * l + 0.21 * r
    right[i] = 0.84 * r + 0.21 * l
  }
  return out
}

function stereoNoise(ctx) {
  const b = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate)
  const rnd = random(1778)
  for (let ch = 0; ch < 2; ch++) {
    const a = b.getChannelData(ch)
    for (let i = 0; i < a.length; i++) a[i] = rnd()
  }
  return b
}

// Brief mechanical sounds are generated once and reused across gear changes and impacts.
function transient(ctx, crash) {
  const rnd = random(8311)
  const b = ctx.createBuffer(2, Math.round((crash ? 0.59 : 0.22) * ctx.sampleRate), ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = b.getChannelData(ch)
    let low = 0,
      high = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate
      low += (rnd() - low) * 0.046
      high += (rnd() - high) * 0.42
      const envelope = Math.min(1, 1000 * t) * Math.exp(-(crash ? 14 : 34) * t)
      const pitch = (crash ? 103 : 157) / (1 + t * 5)
      const thump = (0.47 * Math.sin(TAU * pitch * t) + 1.23 * low + 0.23 * high) * envelope
      const clank = crash
        ? (low + 0.23 * high) * Math.exp(-6.2 * t) * (0.56 + 0.36 * Math.sin(137 * t)) +
          0.033 * (Math.sin(2704 * t) + Math.sin(4083 * t)) * Math.exp(-9 * t)
        : 0.38 * (low + 0.39 * high) * Math.exp(-Math.abs(t - 0.084) * 79)
      data[i] = Math.tanh(thump + clank)
    }
  }
  return b
}

// Diffuse rain and individual drops hitting the roof and glass. The loop is
// generated once, with circular tails to avoid a click at its seam.
function rainDrops(ctx) {
  const sr = ctx.sampleRate,
    len = Math.round(sr * 5.93)
  const buf = ctx.createBuffer(2, len, sr)
  const left = buf.getChannelData(0),
    right = buf.getChannelData(1)
  const rand = random(74908)
  for (let i = 0; i < len; i++) {
    left[i] = rand() * 0.093
    right[i] = rand() * 0.093
  }
  for (let n = 0; n < 3190; n++) {
    const x = (1 + rand()) * 0.5,
      start = Math.floor(len * x)
    const pan = rand(),
      tilt = rand()
    const gain = 0.034 + 0.26 * ((1 + rand()) * 0.5) ** 4
    const pitch = 1180 + 780 * tilt
    const decay = Math.exp(-(371 + 113 * tilt) / sr)
    let envelope = gain,
      phase = 0
    for (let i = 0; i < sr * 0.013; i++) {
      phase += (TAU * pitch * (1 + 0.00083 * i)) / sr
      const tap = (Math.sin(phase) + 1.3 * rand()) * envelope * Math.min(1, (i * 6000) / sr)
      left[(start + i) % len] += tap * (0.77 - 0.45 * pan)
      right[(start + i) % len] += tap * (0.77 + 0.45 * pan)
      envelope *= decay
    }
  }
  return buf
}

function voiceBuffers(c){
  return {motor:combustion(c),noise:stereoNoise(c),rain:rainDrops(c),shift:transient(c,false),crash:transient(c,true)}
}

export class MotorAudio {
  constructor() {
    this.ctx = null
    this._volume = 0.68
    this._levels = { engine: 1, tyres: 1, ambient: 1, fx: 1, rain: 1, roadside:1 }
    this._paused = false
    this.model=0
    this._lastHit = this._lastPower = this._cool = 0
  }
  // Allocate a silent, unconnected context during loading. First playback
  // is still requested by a user gesture. Some browsers require both the
  // context and its buffers to be created inside start(), so keep that path.
  prepare(device){
    if(this.idle||this.ctx)return
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!device&&!Audio)return
    try{
      const c=this.idle=device??new Audio({latencyHint:'interactive'})
      if(c.state==='running')c.suspend().catch(()=>{})
      this.prepared=voiceBuffers(c)
    }catch{
      this.idle?.close?.().catch(()=>{})
      this.idle=this.prepared=null
    }
  }
  engine(index) {
    if(index===this.model)return
    this.model=index
    this._lastPower=this._lastHit=0
    this._spool=0
    this._startMotor?.()
  }
  start() {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    if(!this.ctx){
      const c=this.idle&&this.idle.state!=='closed'?this.idle:new Audio({latencyHint:'interactive'})
      if(c!==this.idle)this.prepared=null
      this.idle=null
      this._init(c)
    }
    if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})
  }
  _init(c) {
    this.ctx = c
    const voices=this.prepared??voiceBuffers(c)
    this.prepared=null
    const gain = (amount, destination) => {
      const g = c.createGain()
      g.gain.value = amount
      if (destination) g.connect(destination)
      return g
    }
    const eq = (type, hz, q, amount = 0) => {
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = hz
      f.Q.value = q
      f.gain.value = amount
      return f
    }
    const loop = (buffer) => {
      const s = c.createBufferSource()
      s.buffer = buffer
      s.loop = true
      s.start()
      return s
    }
    const master = (this._master = gain(0, c.destination))
    const compressor = c.createDynamicsCompressor()
    compressor.threshold.value = -12
    compressor.knee.value = 10
    compressor.ratio.value = 5
    compressor.attack.value = 0.004
    compressor.release.value = 0.13
    compressor.connect(master)
    const trim = eq('highpass', 34, 0.71)
    trim.connect(compressor)
    // Parallel dry / filtered bus keeps the exterior mix intact. Glass and
    // seals attenuate high frequencies while leaving the engine fundamentals.
    const mix = gain(.67)
    const shell = eq('lowpass',1690,.69)
    this._outside = gain(1,trim)
    this._cabin = gain(0,trim)
    mix.connect(this._outside)
    mix.connect(shell).connect(this._cabin)
    const bus = gain(1, mix)
    this._echo = gain(0, mix)
    // Two different reflection intervals avoid a single pitched echo in the tunnel.
    for (const period of [0.047, 0.089]) {
      const d = c.createDelay(0.15)
      d.delayTime.value = period
      const bounce = eq('lowpass', period < 0.05 ? 4200 : 2350, 0.56)
      bus.connect(d).connect(bounce)
      bounce.connect(gain(period < 0.05 ? 0.44 : 0.57, d))
      bounce.connect(this._echo)
    }

    // Route each group before the original tunnel sends, keeping the dry
    // V8, transmission and spatial response at unity by default.
    const channels = (this._channels = {})
    for (const name of Object.keys(this._levels))
      channels[name] = gain(this._levels[name], name === 'ambient' || name === 'rain' ? mix : bus)
    const motor=gain(1)
    const clips=[voices.motor]
    this._startMotor=()=>{
      if(this._source){
        this._source.stop()
        this._source.disconnect()
      }
      clips[this.model]??=combustion(c,this.model)
      const source=this._source=loop(clips[this.model])
      if(this.model)source.playbackRate.value=cars[this.model].idle/nominalRPM
      source.connect(motor)
    }
    this._startMotor()
    const pipe = (this._pipe = eq('lowpass', 880, 0.58))
    const exhaustGain = (this._exhaust = gain(0, channels.engine))
    motor
      .connect(eq('highpass', 42, 0.63))
      .connect(eq('peaking', 135, 0.72, 3.7))
      .connect(eq('peaking', 490, 0.9, -4))
      .connect(pipe)
      .connect(exhaustGain)
    const intake = (this._intake = eq('bandpass', 720, 0.92))
    motor.connect(intake).connect((this._induction = gain(0, channels.engine)))
    const hiss = loop(voices.noise)
    const band = (hz, q, output) => {
      const f = eq('bandpass', hz, q)
      const amp = gain(0, output)
      hiss.connect(f).connect(amp)
      return { amp: amp.gain, hz: f.frequency }
    }
    this._air = band(385, 0.37, channels.ambient)
    this._sea = band(840, 0.62, channels.ambient)
    this._tyre = band(162, 0.7, channels.tyres)
    this._skid = band(972, 8.5, channels.tyres)
    this._edge = band(1620, 17, channels.tyres)
    this._jet = band(2920, 0.63, channels.fx)
    this._compressor=band(1550,14,channels.engine)
    this._release=band(1670,1.25,channels.engine)
    this._spool=0
    this._intakeAir = band(1480, 0.62, channels.engine)
    this._scrape = band(2145, 1.1, channels.fx)
    this._wetTyres = band(2740, 0.83, channels.tyres)
    const rain = loop(voices.rain)
    this._rain = gain(0, channels.rain)
    this._roof = eq('lowpass', 4350, 0.46)
    rain
      .connect(eq('highpass', 235, 0.67))
      .connect(this._roof)
      .connect(this._rain)
    this._wipe = band(780,1.7,channels.rain)
    this._horn = gain(0,channels.fx)
    const partials = new Float32Array([0,1,.48,.28,.14,.09,.07,.024])
    const reed = c.createPeriodicWave(new Float32Array(partials.length),partials)
    for (const hz of [398.3,493.7]) {
      const voice=c.createOscillator()
      voice.setPeriodicWave(reed)
      voice.frequency.value=hz
      voice.connect(this._horn)
      voice.start()
    }
    this.streets=streetsound(c,channels,hiss,eq,gain)
    this._shiftSound = voices.shift
    this._crashSound = voices.crash
    this.setPaused(this._paused)
  }
  _oneShot(buffer, amp, pitch, name = 'engine') {
    const c = this.ctx
    const sound = c.createBufferSource()
    sound.buffer = buffer
    sound.playbackRate.value = pitch
    const g = c.createGain()
    g.gain.value = amp
    sound.connect(g).connect(this._channels[name])
    sound.start()
  }
  setMix(name, value) {
    if (!Object.prototype.hasOwnProperty.call(this._levels, name) || !Number.isFinite(value)) return
    this._levels[name] = sat(value)
    if (this._channels)
      this._channels[name].gain.setTargetAtTime(this._levels[name], this.ctx.currentTime, 0.03)
  }
  setVolume(volume) {
    this._volume = sat(volume)
    this.setPaused(this._paused)
  }
  setPaused(paused) {
    this._paused = paused
    if (this._master)
      this._master.gain.setTargetAtTime(paused ? 0 : 0.86 * this._volume, this.ctx.currentTime, 0.035)
  }
  update(dt, drive, input, tunnel = 0, rain = 0, wet = 0, sys={running:true},world=null) {
    const c = this.ctx
    if (!c || this._paused || c.state === 'suspended') return
    const t = c.currentTime
    const target = (param, value, smooth = 0.047) => param.setTargetAtTime(value, t, smooth)
    const inside = !!sys.inside
    target(this._outside.gain,inside ? 0 : 1,.084)
    target(this._cabin.gain,inside ? .76 : 0,.084)
    target(this._horn.gain,sys.horn ? .271 : 0,sys.horn?.009:.026)
    const wipe=sys.phase ? Math.abs(Math.sin(TAU*sys.phase)) : 0
    target(this._wipe.amp, wipe*(inside ? .14 : .046))
    target(this._wipe.hz, 450+710*wipe)
    if(sys.tick && sys.tick!==this._tick) this._oneShot(this._shiftSound,inside?.21:.068,sys.left||sys.right?3.5:2.59,'fx')
    this._tick=sys.tick
    if (sys.starting>0 && !this._crank) {
      this._oneShot(this._shiftSound,.67,.67)
      this._oneShot(this._shiftSound,.32,1.36)
    }
    this._crank=sys.starting
    const firing = sys.running?1:sys.starting?.64:0
    const v = sat(Math.abs(drive.speed) / 79)
    const spec=cars[this.model]
    const rpm=this.model?sat((drive.rpm-spec.idle)/(spec.redline-spec.idle)):sat((drive.rpm-900)/7700)
    const power = !sys.running ? 0 : drive.gear < 0 ? input.brake : input.throttle
    const load = power * (drive.shifting > 0.038 ? 0.26 : 1)
    const nitro = drive.boosting ? 1 : 0
    const enclosed = sat(tunnel)
    const coast=world?this.streets.update(dt,drive,world,enclosed,inside,wet,sys):1
    const slip = sat(drive.slip)
    const pulse = Math.sin(12.35 * t) * Math.sin(9.1 * t) + Math.sin(21 * t) * 0.55
    const pitch = (drive.rpm + (13 - 7 * rpm) * pulse) / nominalRPM
    target(this._source.playbackRate, Math.max(.02,pitch), drive.shifting ? 0.022 : 0.033)
    target(this._pipe.frequency,(740+1290*rpm+2340*load+nitro*1510)*spec.pipe)
    target(this._exhaust.gain, firing * (0.32 + 0.46 * rpm + 0.75 * load + 0.11 * nitro), 0.028)
    target(this._intake.frequency,(585+475*rpm+75*load)*spec.intake)
    // A loaded turbo has finite inertia. Lift-off pressure escapes over the
    // dump valve; its air noise is distinct from tyre slip on a wet curve.
    const boost=load*spec.boost*sat((rpm-.11)*1.69)
    this._spool+=(boost-this._spool)*(1-Math.exp(-dt*4.8))
    target(this._compressor.amp,this._spool*.094)
    target(this._compressor.hz,1280+2790*this._spool*spec.pipe)
    target(this._release.amp,Math.max(0,this._spool-boost)*.36,.034)
    target(this._release.hz,710+this._spool*1860)
    target(this._induction.gain, firing * (0.095 + load * (0.26 + 0.135 * rpm)))
    target(this._intakeAir.amp, firing * (0.024 + 0.21 * load * rpm))
    target(this._intakeAir.hz, 580 + 1140 * rpm)
    target(this._echo.gain, 0.025 + 0.34 * enclosed, 0.12)
    target(this._air.amp, (0.026 + 0.86 * Math.pow(v, 1.66)) * (1 - 0.68 * enclosed), 0.14)
    target(this._air.hz, 193 + v * 495, 0.15)
    target(
      this._sea.amp,
      (0.094 + 0.035 * Math.sin(t * 1.25) + 0.018 * Math.sin(t * 2.28)) *
        (1 - 0.89 * enclosed) *
        (1 - 0.86 * v) * coast,
      0.13,
    )
    target(this._rain.gain, Math.sqrt(sat(rain)) * (0.97 + 0.56 * v) * (1 - 0.98 * enclosed), 0.11)
    target(this._roof.frequency, 4680 + 1950 * v - 2910 * enclosed, 0.17)
    target(this._wetTyres.amp, sat(wet) * (0.14 + 0.17 * v) * Math.sqrt(v) * (1 - 0.84 * enclosed), 0.105)
    target(this._wetTyres.hz, 1550 + 1890 * v, 0.16)
    target(this._tyre.amp, Math.sqrt(v) * (0.66 + 0.067 * pulse + drive.hit * 0.29))
    target(this._tyre.hz, 106 + 161 * v, 0.16)
    target(this._skid.amp, slip * 1.08, 0.04)
    target(this._skid.hz, 650 + 328 * slip + 111 * v + 68 * pulse, 0.018)
    target(this._edge.amp, 0.65 * slip, 0.039)
    target(this._edge.hz, 1480 + 230 * v + 116 * pulse, 0.016)
    target(this._jet.amp, nitro * 0.38, nitro ? 0.033 : 0.18)
    target(this._jet.hz, 900 + 2210 * nitro, 0.24)
    target(this._scrape.amp, (drive.scrub || 0) * (0.57 + 0.16 * pulse) * Math.sqrt(v), 0.026)
    target(this._scrape.hz, 1715 + 452 * pulse + 465 * v, 0.014)
    this._cool = Math.max(0, this._cool - dt)
    if (drive.hit > this._lastHit + 0.09)
      this._oneShot(this._crashSound, 0.59 + 1.8 * drive.hit, 1.18 - 0.37 * drive.hit, 'fx')
    if (this._gear != null && this._gear !== drive.gear && drive.shifting > 0) {
      this._oneShot(this._shiftSound, 0.35 + 0.66 * power, this._gear < drive.gear ? 0.93 : 1.24)
      this._cool = 0.18
    }
    if (!this._cool && this._lastPower > 0.65 && power < 0.25 && rpm > 0.62) {
      this._oneShot(this._shiftSound, 0.42, 0.84)
      this._cool = 0.38
    }
    this._gear = drive.gear
    this._lastPower = power
    this._lastHit = drive.hit
  }
}

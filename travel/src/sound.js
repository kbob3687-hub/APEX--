
import {MotorAudio} from '../../src/audio.js'
import {clamp,smooth,seed} from './region.js'
import {railPhase} from './drive.js'

// All new sounds are synthesized locally. Mix them upstream of V's cabin
// filter, tunnel sends and pause fader; no extra device or external samples.
function rails(ctx,motor){
  const c=motor.ctx,{map,trav:t,terrain}=ctx
  const bus=motor._channels.roadside
  const phase=seed(95831)
  const noise=c.createBuffer(1,Math.round(2.54*c.sampleRate),c.sampleRate)
  const a=noise.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=phase()*2-1
  const stop=(p,v,tau=.05)=>p.setTargetAtTime(v,c.currentTime,tau)
  const ven=(high)=>{
    const src=c.createBufferSource(),eq=c.createBiquadFilter(),amp=c.createGain(),pan=c.createStereoPanner()
    src.buffer=noise;src.loop=true;src.playbackRate.value=high?.731:1
    eq.type='bandpass';eq.Q.value=high?.75:2
    amp.gain.value=0
    src.connect(eq).connect(amp).connect(pan).connect(bus)
    src.start()
    return (v,f,p)=>{stop(eq.frequency,f);stop(pan.pan,p);stop(amp.gain,v)}
  }
  const wheels=ven(false),water=ven(true),train=ven(false)
  const bell=c.createStereoPanner()
  bell.connect(bus)
  let last=-1
  function chime(amp){
    for(const [f,v,loss]of [[746,.6,.068],[1214,.18,.058],[1489,.23,.035],[2830,.084,.022]]){
      const src=c.createOscillator(),g=c.createGain()
      src.frequency.value=f
      const time=c.currentTime
      g.gain.setValueAtTime(0,time)
      g.gain.linearRampToValueAtTime(v*amp,time+.004)
      g.gain.setTargetAtTime(0,time+.005,loss)
      src.connect(g).connect(bell)
      src.start(time);src.stop(time+.47)
    }
  }
  const pan=(p,x,z)=>clamp((-p.fz*x+p.fx*z)/(Math.hypot(x,z)+.9),-.94,.94)
  return {
    update(dt,d,world,tunnel,inside,wet){
      const p=t.pose(),time=t.seconds
      let level=0,alpha=0,speed=0,drain=0
      for(const v of t.traffic.visible){
        const x=v.p.x-p.x,z=v.p.z-p.z,r=Math.hypot(x,z)
        if(r>46)continue
        const power=(.19+.81*clamp((v.v+Math.abs(d.speed)*.45)/19))/(1+.038*r*r)
        level+=power;alpha+=power*pan(p,x,z);speed+=v.v*power
        drain+=power*wet
      }
      const f=Math.min(22,speed/(level+.001)),u=alpha/(level+.001)
      wheels(Math.min(.29,.39*level),139+f*15,u)
      water(Math.min(.29,.114*level+.217*drain),715+f*44,u)
      const track=map.tracks,along=track.at(p.x,p.z),at=ctx.town.junction.line.at
      const side=track.side(p.x,p.z)
      const r=Math.hypot(side,clamp(along-at,-47,0)+at-along)
      const ratio=clamp(1.1-r/120)/(1+r*.043)
      const b=track.sample(at-23)
      train(ratio*(.36+Math.pow(Math.cos(at*.809),16)*.42),257+104*ratio,pan(p,b.x-p.x,b.z-p.z))
      let best=95,ring=null
      for(const o of track.records){
        const k=Math.hypot(p.x-o.x,p.z-o.z)
        if(k<best){ring=o;best=k}
      }
      if(ring){
        const state=railPhase(time,ring.t)
        const pulse=Math.floor(state.t*3.54)
        if(state.ring&&pulse!==last){
          stop(bell.pan,pan(p,ring.x-p.x,ring.z-p.z))
          chime(.124*smooth(92,38,best)/(1+.065*best))
        }
        last=pulse
      }
      const shore=terrain.water(p.x,p.z).sdf(p.x,p.z)
      return .52*smooth(120,4,shore)
    }
  }
}
export function soundtrack(w){
  const m=new MotorAudio()
  let broken=false,setup=false
  return {
    m,
    start(){
      if(broken)return
      try{
        m.start()
        if(m.ctx&&!setup){m.streets=rails(w,m);setup=true}
        m.setPaused(false)
      }catch(e){broken=true;console.warn('Audio unavailable',e)}
    },
    pause(){m.setPaused(true)},
    apply(p){
      m.engine(p.car);m.setVolume(p.master)
      for(const k of ['engine','tyres','rain','ambient','roadside','fx'])m.setMix(k,p[k])
    },
    update(dt){
      const t=w.trav,sys=w.car.sys
      if(!broken&&setup)m.update(dt,t.drive,t.pad,w.stats.tunnel,sys.rain,t.wet,sys,w)
    }
  }
}

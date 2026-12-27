// Environmental effects for APEX V, all generated locally. No samples or
// oscillators are started per car. Three receivers follow the closest sources;
// tyres, wake, engine orders and cabin seals respond to relative velocity.
export function streetsound(ctx,channels,noise,eq,gain) {
  const {min,max,abs,sin,cos,sqrt}=Math
  const sat=x=>max(0,min(1,x))
  const stereo=(output)=>{
    const s=ctx.createStereoPanner()
    s.connect(output)
    return s
  }
  const set=(p,value,tc=.049)=>p.setTargetAtTime(value,ctx.currentTime,tc)
  function harmonics(data) {
    return ctx.createPeriodicWave(new Float32Array(data.length),new Float32Array(data))
  }
  const motor=harmonics([0,.67,.082,.977,.201,.439,.052,.283,.108,.23,.086,.105,.057,.064])
  const voices=Array.from({length:3},(_,i)=>{
    const pan=stereo(channels.roadside)
    const distant=eq('lowpass',1650,.64)
    const g=gain(0,pan)
    distant.connect(g)
    const osc=ctx.createOscillator()
    osc.setPeriodicWave(motor)
    osc.connect(distant)
    osc.start()
    const delay=ctx.createDelay(.32)
    delay.delayTime.value=.021+i*.0648
    const band=eq('bandpass',740,.69),level=gain(0,pan)
    noise.connect(delay).connect(band).connect(level)
    return {pan:pan.pan,engine:g.gain,rubber:level.gain,frequency:osc.frequency,tyre:band.frequency,
      muffler:distant.frequency,id:-1,level:0,azimuth:0,frequencyScale:1,metres:0}
  })
  // Distant uncorrelated city air and seafront calls. The call's short
  // upsweep and noisy trailing vibrato follow a bird's approximate bearing.
  const far=gain(0,channels.roadside)
  noise.connect(eq('bandpass',372,.734)).connect(far)
  const skyPan=stereo(channels.ambient)
  const cry=gain(0,skyPan)
  const gull=ctx.createOscillator()
  gull.setPeriodicWave(harmonics([0,.76,.4,.94,.287,.23,.107,.026]))
  gull.frequency.value=740
  gull.connect(cry)
  gull.start()
  let left=2.3,number=0,age=1,echo=0
  const pool=[]
  const state={active:0,calls:0,waves:0,air:0,voices}
  function update(dt,d,w,sealed,inside,wet,sky) {
    const car=w.car
    const road=w.net.current.id
    const listener=car.root.position
    const forward=car.root.matrixWorld.elements,ear=car.cam.matrixWorld.elements
    const sideX=ear[0],sideZ=ear[2]
    const heading=Math.atan2(-forward[8],forward[10])+d.course-d.yaw
    const vx=d.speed*sin(heading),vz=-d.speed*cos(heading)
    const cover=1-sealed*.963
    const zone=w.route.zone(d.s)
    const harbour=road===4&&d.x< -99
    const waves=road===2?.084:harbour?.77:zone==='coast'||zone==='bridge'||road===3?1:road===1?.63:zone==='city'?.113:.18
    state.waves=waves
    const speed=sat(abs(d.speed)/27)
    const density=w.traffic.density
    state.air=(zone==='city'?.053:.006)*cover*(density?1:0)*(1-.58*speed)
    set(far.gain,state.air,.34)
    const outside=w.habitat.stats
    const seaAir=outside.gulls*cover*sky.day*waves*(1-sky.rain*.71)*(1-speed)
    left-=dt
    if(left<0&&seaAir>1.1){
      number++
      age=0
      echo=number%3===0?1:0
      const c=sin(number*57.441)
      set(skyPan.pan,.56*c,.092)
      left=11.5+5.3*sin(number*762.21)
      state.calls++
    }
    age+=dt
    const a=age>.566&&echo===1?age-.566:age
    if(a<.51){
      const u=a/.51
      const hz=(754+294*sin(u*4.46)-85*u+39*sin(64*a+number))* (1+.12*sin(number*4.6))
      set(gull.frequency,hz,.025)
      set(cry.gain,.018*sat(seaAir*.17)*sat(a*18)*sat((.51-a)*4.1)*(age>.56?.71:1),.026)
    }else if(cry.gain.value>.000001)set(cry.gain,0,.049)
    pool.length=0
    for(const c of w.traffic.visible){
      const dx=c.p.wx-listener.x,dz=c.p.wz-listener.z,dy=c.p.y-listener.y
      const dd=dx*dx+dy*dy+dz*dz
      if(dd>42*42||abs(dy)>7.3)continue
      // A little hysteresis avoids switching timbre when two cars are abreast.
      const priority=dd*(voices.some(v=>v.id===c.id)?.753:1)
      if(pool.length>=3&&priority>=pool[2].priority)continue
      let j=pool.length
      while(j>0&&priority<pool[j-1].priority)j--
      pool.splice(j,0,{c,dx,dz,dd,priority,used:false})
      if(pool.length>3)pool.length=3
    }
    state.active=pool.length
    for(const v of voices){
      v.target=pool.find(item=>v.id===item.c.id)
      if(v.target)v.target.used=true
    }
    for(const v of voices){
      const match=v.target||pool.find(item=>!item.used)
      if(!match){
        if(v.id>=0){set(v.engine,0,.077);set(v.rubber,0,.056)}
        v.id=-1
        v.level=0
        continue
      }
      match.used=true
      const {c,dx,dz,dd}=match
      const l=max(.8,sqrt(dd)),phi=c.p.heading
      const approach=((vx-c.v*sin(phi))*dx+(vz+c.v*cos(phi))*dz)/l
      const rate=343/(343-max(-79,min(79,approach)))
      const az=max(-.93,min(.93,(sideX*dx+sideZ*dz)/l))
      const rear=sat((ear[8]*dx+ear[10]*dz)/l)
      const dist=sat((42-l)/14)/sqrt(1+.058*dd)
      const occluded=sealed>.76&&w.net.current.id!==c.edge.r.id
      const level=dist*(inside?.57:1)*(1-.243*rear)*(occluded?.048:1)
      const rolling=sat(c.v/24)
      const base=[1.07,1,.874,.701,1.147,1.13][c.type]||1
      const load=c.braking?.55:1
      const rpm=(37+rolling*63+(c.id%5)*3+1.12*sin(ctx.currentTime*8.4+c.id))*rate*base
      set(v.frequency,rpm,v.id!==c.id?.012:.041)
      set(v.engine,level*(.062+.103*rolling)*load,.047)
      set(v.rubber,level*(.043+.39*rolling+.11*sat(abs(approach)/41))*sqrt(rolling)*(1+wet*.84),.036)
      set(v.tyre,(419+574*rolling+757*wet)*rate,.051)
      set(v.muffler,(861+rolling*860)*(1-.404*rear))
      set(v.pan,az,.031)
      v.id=c.id;v.metres=l;v.level=level;v.azimuth=az;v.frequencyScale=rate
      v.target=null
    }
    return waves
  }
  return {update,read(){return {active:state.active,calls:state.calls,waves:state.waves,air:state.air,
    volume:channels.roadside.gain.value,voices:voices.filter(v=>v.id>=0).map(v=>({
      id:v.id,m:v.metres,pan:v.azimuth,rate:v.frequencyScale,level:v.level,gain:v.engine.value,tyres:v.rubber.value}))}}}
}

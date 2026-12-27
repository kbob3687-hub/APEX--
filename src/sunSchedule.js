// Reuse a world-space sun map for at most one camera frame. The matrix
// remains paired with its original map. The rear and wet cameras never
// advance it. Interaction and physics run at their original rates.
export function sunSchedule(){
  let valid=false,last=false,mean=1/60,slow=false
  let cx,cy,cz,sx,sy,sz
  const stats={updates:0,deferred:0,shared:0,heavy:0,motion:0}
  function step(sun,dt,cabin,busy,slowStreet){
    const c=sun.target.position,p=sun.position
    const dx=p.x-c.x,dy=p.y-c.y,dz=p.z-c.z
    const light=sun.intensity>0
    // Longer pauses and changes of view invalidate any time history.
    const continuous=cabin&&dt>0&&dt<.12
    if(!continuous){
      valid=false
      slow=false
      mean=1/60
    }else{
      mean+=(Math.min(.06,dt)-mean)*Math.min(.17,dt*2.9)
      if(mean>.0255)slow=true
      if(mean<.0207)slow=false
    }
    if(!light){last=valid=false;return false}
    const ds=(c.x-cx)**2+(c.y-cy)**2+(c.z-cz)**2
    const da=(dx-sx)**2+(dy-sy)**2+(dz-sz)**2
    if(busy)stats.heavy++
    // Even while starved, never drag moving shadows across a cut, switch
    // of sun direction, fast corner or a step of more than 85 centimetres.
    if(last&&valid&&dt<=.047&&ds<=.85**2&&da<=.145**2&&(busy||slow||slowStreet)){
      last=false
      stats.deferred++
      stats.motion=Math.max(stats.motion,Math.sqrt(ds))
      return false
    }
    if(busy)stats.shared++
    stats.updates++
    cx=c.x;cy=c.y;cz=c.z;sx=dx;sy=dy;sz=dz
    valid=continuous
    last=true
    return true
  }
  return {step,stats,clear(){valid=last=slow=false;mean=1/60}}
}

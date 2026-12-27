import assert from 'node:assert/strict'
import {sunSchedule} from '../src/sunSchedule.js'

function lamp(){
  return {target:{position:{x:0,y:0,z:0}},position:{x:-60,y:12,z:-120},intensity:1.3}
}
for(const hz of [18,20,25,30,45,60,75,90]){
  for(const speed of [0,14,28,59]){
    const sun=lamp(),s=sunSchedule()
    let previous=true
    for(let n=0;n<hz*4;n++){
      const dt=1/hz
      sun.target.position.z+=speed*dt
      sun.position.z=sun.target.position.z-120
      const current=s.step(sun,dt,true,n%5===0,false)
      assert(previous||current)
      if(speed*dt>.85||dt>.047)assert(current)
      previous=current
    }
    assert.equal(s.stats.updates+s.stats.deferred,hz*4)
    assert(s.stats.motion<=.85)
    if(speed<=14&&hz>=25)assert(s.stats.deferred>0)
    assert(s.step(sun,1/60,false,false,false))
    assert(s.step(sun,1/60,true,true,false))
    assert(!s.step(sun,1/60,true,true,false))
    assert(s.step(sun,1/60,true,true,false))
    sun.position.y+=12
    assert(s.step(sun,1/60,true,true,false))
    sun.target.position.x+=8
    sun.position.x+=8
    assert(s.step(sun,1/60,true,true,false))
    sun.intensity=0
    assert(!s.step(sun,1/60,true,true,true))
    sun.intensity=.7
    assert(s.step(sun,1/60,true,true,true))
    assert(s.step(sun,0,true,true,true))
  }
}
console.log('Sun schedule OK, 32 motion sweeps and all view and light cuts')

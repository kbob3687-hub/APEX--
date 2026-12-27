// Straight-line hardware-independent model check. No boost, wall or grade.
import {Drive} from '../src/drive.js'
import {cars} from '../src/cars.js'
import {Electrics} from '../src/electrics.js'
import assert from 'node:assert/strict'
const step=1/120,round=v=>Number(v.toFixed(2))
const gas={throttle:1,brake:0,steer:0}
const road={limit:300,grade:0,bank:0,curve:0,wet:0}
function measure(car){
  const d=new Drive(car),sys=new Electrics(),profile=d.spec
  function drive(input,seconds){
    for(let j=0;j<Math.round(seconds*120);j++){
      d.step(step,sys.step(step,d,input),road)
      sys.after(d)
    }
  }
  let count=0,seen=0,t100=Infinity,brake=Infinity
  for(;count<12400;count++){
    drive(gas,step)
    if(t100===Infinity&&d.speed>=100/3.6)t100=(count+1)/120
    seen=Math.max(seen,d.gear)
    assert.ok(d.rpm<=profile.redline+111)
  }
  const top=d.speed*3.6
  assert.ok(top>180&&top<342&&seen<=profile.speed)
  d.reset()
  d.speed=100/3.6
  d.gear=profile.gears.findIndex(x=>x>d.speed)
  drive({throttle:0,steer:0,brake:1},6)
  assert.equal(d.speed,0)
  assert.ok(d.gear>0&&sys.hold)
  brake=d.distance
  assert.ok(brake>20&&brake<41)
  d.reset();sys.reset()
  d.speed=22
  d.gear=profile.gears.findIndex(x=>x>d.speed)
  drive({...gas,steer:.83,handbrake:true},.13)
  drive({...gas,steer:.84},.68)
  const slip=d.slipAngle*180/Math.PI,roll=d.roll*180/Math.PI
  drive({...gas,steer:-.84},.64)
  const corrected=Math.abs(d.slipAngle*180/Math.PI)
  assert.ok(corrected<Math.abs(slip))
  return {name:profile.name,seconds100:round(t100),kmh:round(top),gear:seen,brakingM:round(brake),
    rollDeg:round(roll),driftDeg:round(slip),counterDeg:round(corrected)}
}
const results=cars.map((_,i)=>measure(i))
console.log(JSON.stringify(results,null,2))
assert.ok(results[1].driftDeg>results[0].driftDeg)
assert.ok(results[3].seconds100>results[2].seconds100)
assert.ok(results[3].driftDeg<results[2].driftDeg)

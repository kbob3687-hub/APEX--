// Dashboard checks use the same values as the physics body and the game clock.
import assert from 'node:assert/strict'
import {telemetry,driverDials} from '../src/gauges.js'
import {Drive} from '../src/drive.js'

const step=Math.PI/180
let count=0,copy=[]
function point(...v){
  assert(v.every(Number.isFinite))
}
const ctx={
  fillText:(s,...v)=>{point(...v);copy.push(String(s))},
  fillRect:point,beginPath(){},stroke(){},arc:point,moveTo:point,lineTo:point,save(){},restore(){},
}
for(let i=1;i<=3;i++){
  const d=new Drive(i)
  for(const u of [-180,-97,0,78,181,359]){
    for(const deg of [-29,-13,0,21,29]){
      for(const gear of [-1,1,4,6]){
        d.yaw=u*step;d.slipAngle=deg*step
        d.rpm=(gear<4?.14:.966)*d.spec.redline
        d.gear=gear;d.speed=gear<0?-4:gear*12.55
        const p={heading:37*step,grade:-.143,bank:.108}
        const r=telemetry(d,{hour:23.979},p)
        if(i===1)assert.equal(r,deg)
        if(i===2)assert.equal(r,1438)
        if(i===3){
          const h=(r%360+360)%360
          assert.equal(h,(u+37+360)%360)
          assert.equal((r-h)/360,Math.round(-14.3*Math.cos(d.yaw)+10.8*Math.sin(d.yaw)))
        }
        copy=[]
        driverDials(ctx,d,d.rpm>d.spec.redline*.943,r)
        assert(copy.includes(String(Math.round(Math.abs(d.speed)*3.6))))
        if(gear<0)assert(copy.includes('R'))
        if(i===1)assert(copy.includes((deg>0?'+':'')+deg+'°'))
        if(i===2)assert(copy.includes('23:58'))
        if(i===3)assert(copy.some(txt=>txt.includes('°')))
        count++
      }
    }
  }
}
console.log('Driver readings',count)

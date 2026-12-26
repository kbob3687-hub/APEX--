// 在工程根目录完成 npm ci 后执行 node tests/drive.mjs。
// 仅验证车辆动力学与两套驾驶控制器，计时使用仿真时间。渲染帧率请在浏览器中测量。
import { strict as assert } from 'node:assert'
import { Drive, pilot } from '../src/drive.js'
import { createRoute } from '../src/route.js'

const route = createRoute(), dt = 1/120
const flat = {curve: 0, grade: 0, bank: 0, limit: 5.03}
const idle = {throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false}
const w = {...idle, throttle: 1}
const stop = {...idle, brake: 1}
const d = new Drive()
function run(seconds, input=w, road=flat) {
  const n=Math.round(seconds/dt)
  let peakSlip=0, hit=0, drift=0
  for(let i=0;i<n;i++){
    d.step(dt,input,road)
    peakSlip=Math.max(peakSlip,d.slip)
    hit=Math.max(hit,d.hit)
    drift=Math.max(drift,d.drift)
    assert.ok(Math.abs(d.x)<=road.limit+1e-6 && Number.isFinite(d.speed+d.yaw+d.pitch+d.rpm+d.course+d.roll))
  }
  return {peakSlip,hit,drift}
}
function launch() {
 d.reset()
 const times=[]
 for(const goal of [100,200,300]){
   let i=0
   while(d.speed*3.6<goal && i++<6000)d.step(dt,w,flat)
   assert.ok(d.speed*3.6>=goal)
   times.push((times.at(-1)??0)+i*dt)
 }
 assert.ok(times[0]<3.1 && times[1]<8.4 && times[2]<30)
 run(35)
 assert.equal(d.gear,7)
 console.log('0–100 / 200 / 300 km/h',times.map(t=>t.toFixed(3)), 'top', (d.speed*3.6).toFixed(2))
}
function brake() {
 d.reset()
 while(d.speed*3.6<100)d.step(dt,w,flat)
 const s=d.s
 for(let i=0;i<840&&d.speed>0;i++)d.step(dt,stop,flat)
 assert.equal(d.speed,0)
 const distance=d.s-s
 assert.ok(distance>=24&&distance<=34)
 run(2.2,stop)
 assert.equal(d.gear,-1)
 assert.ok(d.speed<0)
 run(2.4,w)
 assert.ok(d.gear===1&&d.speed>0)
 console.log('100–0 km/h distance',distance.toFixed(2),'m, reverse and release OK')
}
function transmission(){
 d.reset()
 d.manual=true
 run(6)
 assert.equal(d.gear,1)
 assert.ok(d.speed<28.5)
 assert.equal(d.shift(1),true)
 run(1)
 assert.equal(d.shift(-1),false)
 assert.equal(d.shift(1),true)
 d.manual=false
 console.log('rev limit and downshift guard OK')
}
function cornering(){
 d.reset()
 run(2)
 const {drift,peakSlip}=run(.61,{...w,steer:1,handbrake:true})
 assert.ok(drift>.97&&peakSlip>.8&&d.steer<0)
 const yaw=d.yaw-d.course
 assert.ok(yaw>.25&&yaw<.55)
 run(3,idle)
 assert.ok(d.drift<.001&&Math.abs(d.course)<.03)
 d.reset()
 run(3)
 const {hit}=run(3,{...w,steer:1})
 assert.ok(hit>.7)
 run(2,w)
 assert.ok(d.x<4.75&&d.scrub<.001&&d.speed>25)
 console.log('drift at 610ms', (yaw*180/Math.PI).toFixed(1),'deg, countersteer and wall release OK')
}
function nitro(){
 d.reset()
 run(1)
 run(4.7,{...w,boost:true})
 assert.ok(d.nitro===0&&!d.boosting)
 const boosted=d.speed*3.6
 run(22,idle)
 assert.equal(d.nitro,1)
 d.reset()
 run(5.7)
 assert.ok(d.speed*3.6+25<boosted)
 console.log('speed after 5.7s', (d.speed*3.6).toFixed(1), 'km/h, with 4.6s boost',boosted.toFixed(1),'km/h')
}
function laps(scenic, interval, wet=0) {
 d.reset(0, scenic ? 1.8 : 0)
 let maxV=0,maxX=0,first=0,t=0,cmd=null
 for(let i=0;i<120*500&&d.s<route.length*2;i++){
   if(!(i%interval))cmd=pilot(d,route,scenic)
   const road=route.sample(d.s)
   road.wet=wet
   d.step(dt,cmd,road)
   maxV=Math.max(maxV,d.speed*3.6)
   maxX=Math.max(maxX,Math.abs(d.x))
   t=(i+1)*dt
   assert.equal(d.hit,0)
   if(d.s>=route.length&&!first)first=t
 }
 assert.ok(d.s>=route.length*2)
 assert.ok(maxV<(scenic?125:285)&&maxX<(scenic?2.7:wet?1.3:1.0))
 console.log(wet?'wet':'dry',scenic?'tour':'speed',120/interval,'Hz', first.toFixed(3),t.toFixed(3),'seconds',maxV.toFixed(3),'km/h',maxX.toFixed(3),'m')
}
launch();brake();transmission();cornering();nitro()
for(const mode of [false,true])for(const hz of [1,4,8,16])laps(mode,hz)
for(const mode of [false,true])laps(mode,4,1)

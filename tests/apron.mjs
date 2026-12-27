// The workshop mesh is stationary. Its door, floor, drivable height and
// tangent must agree in both directions including the launch and return pose.
import assert from 'node:assert/strict'
import {createRoute} from '../src/route.js'
import {createNetwork} from '../src/network.js'
import {lanes,localPose} from '../src/lanes.js'
import {adaptRoad} from '../src/access.js'
import {gridPoint,gateS,deck} from '../src/streets.js'
import {Drive} from '../src/drive.js'
const net=createNetwork(createRoute())
lanes(net)
const r=net.roads[4],H=r.sample(gateS).y
let slope=0,height=0,join=0,count=0
for(const dir of [-1,1]){
  const d=new Drive()
  net.place(d,4,gateS,-205,dir)
  for(let i=-20;i<=20;i++)for(let x=-214;x<=-168;x+=.19){
    const s=gateS+.2*i
    d.x=x*dir;d.s=s*dir;d.yaw=dir*Math.PI/2
    const p=adaptRoad(net,d,net.route.sample(d.s))
    const ground=p.y+p.bank*d.x
    const v=localPose(r,s,x,Math.PI/2)
    const dy=(gridPoint(r,s,x+.1).y-gridPoint(r,s,x-.1).y)*5
    assert(Math.abs(ground-v.y)<.0001)
    assert(Math.abs(ground-gridPoint(r,s,x).y)<.0001)
    assert(Math.abs(p.bank*dir-dy)<.0006)
    assert(Math.abs(v.grade-p.bank*dir)<.0006)
    if(x<=-193){
      slope=Math.max(slope,Math.abs(p.bank),Math.abs(p.grade),Math.abs(v.grade),Math.abs(v.bank))
      height=Math.max(height,Math.abs(ground-H))
    } else join=Math.max(join,Math.abs(v.grade))
    count++
  }
}
console.log({count,slope,height,join})
assert(slope<.00055 && height<.0001 && join<.031)

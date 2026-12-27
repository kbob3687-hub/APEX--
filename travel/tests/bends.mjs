import {network} from './local.mjs'
import {Traveller,neutral} from '../src/drive.js'
import {turn,rad} from '../src/region.js'
import {Electrics} from '../../src/electrics.js'
const args=process.argv.slice(2),detail=args.includes('--log')
const map=network(),bads=[]
let turns=0,max=0,min=1e6,worst=null
const vehicles=args.includes('--all')?[0,1,2,3]:[Number(args.find(a=>a.startsWith('--car='))?.slice(6)??2)]
const wet=args.includes('--rain')?.88:0
for(const car of vehicles)for(const n of map.nodes){
 for(const a of n.links)for(const b of n.links)if(a!==b){
  if(args.includes('--from')&&a.r.i!==Number(args[args.indexOf('--from')+1]))continue
  if(args.includes('--to')&&b.r.i!==Number(args[args.indexOf('--to')+1]))continue
  const u=a.r.atNode(n.i),v=b.r.atNode(n.i)
  const src={s:u+a.dir*53,dir:-a.dir,edge:a.r.i},dest={...b.r.sample(v+b.dir*47),dir:b.dir,radius:4}
  const driver=new Traveller(map,new Electrics,car)
  driver.wet=wet;driver.place(src,-a.dir)
  driver.seconds=((38*80-n.i*13.715-19*a.phase+37.4)%38)
  driver.goto(dest)
  const why=driver.engage()
  if(why)throw Error(why)
  const trace=driver.nav.trace,d=driver.drive
  d.speed=a.r.speed/3.6
  d.gear=2;d.rpm=3700
  turns++
  let error=0,pinch,mingap=100
  for(let k=0;k<120*55&&driver.guided;k++){
    driver.tick(1/120,neutral)
    const q=driver.q
    const cost=trace.error
    if(cost>error){error=cost;pinch=[Math.round(trace.at-53),Math.round(d.speed*3.6)]}
    if(k%6===0)for(const shift of [-1.51,0,1.51]){
      const x=d.x+Math.sin(d.yaw)*shift,z=-d.s-Math.cos(d.yaw)*shift
      const gap=-map.surface(x,z).gap-d.spec.width
      if(gap<mingap)mingap=gap
    }
    if(detail&&k%10===0&&trace.at>30&&trace.remaining>=20)console.log(trace.at.toFixed(1),q.edge,q.s.toFixed(1),q.side.toFixed(2),cost.toFixed(2),Math.round(d.yaw/rad),d.speed.toFixed(1),d.steer.toFixed(2),trace.to.toFixed(2),driver.pad.steer.toFixed(2),driver.hits)
  }
  if(error>max)worst=[a.r.i,b.r.i,car]
  max=Math.max(max,error);min=Math.min(min,mingap)
  if(driver.hits||!driver.hold||mingap<-.112||error>1.22)bads.push([car,n.i,a.r.i,b.r.i,Math.round(turn(b.heading-a.heading-Math.PI)/rad),+mingap.toFixed(2),+error.toFixed(2),...pinch,driver.hits,driver.hold])
 }
}
if(bads.length)console.table(bads.slice(0,36))
console.log({turns,fail:bads.length,max,worst,min})
if(bads.length)process.exitCode=1

import {cover} from './portico.js'
import { clamp,angle,smooth } from './route.js'
import { heightAt,gradeAt,deck,avenues,curbBays,bay,summit,summitOpening,streetMouth } from './streets.js'

const {min,max,abs,sin,cos}=Math
const rect=(s,x,k,lo,hi,left,right)=>min((s-lo)*k,(hi-s)*k,x-left,right-x)
const laneHalf=5.81
// Clearance to the union of quay streets, aprons and accessible interiors.
// A shared continuous field allows sliding around corners without warping
// onto the centre line of the nearest road.
export function pavementDistance(s,x){
  const k=deck(s,x)
  let d=laneHalf-abs(x)
  if(x>0)return d
  for(const u of avenues) {
    const span=u===530?-161.8:-219
    const w=laneHalf-abs(s-u)*deck(u,x)
    d=max(d,min(w,x-span,4.3-x))
  }
  for(const u of [-156,-76]){
    d=max(d,min(laneHalf-abs(x-u),(s-330)*k+laneHalf,((u===-156?584:530)-s)*k+laneHalf))
  }
  // Drive-through service station, parking court, garage workshop and quay turnaround.
  d=max(d,rect(s,x,k,458,510,-81,-36),rect(s,x,k,320,354,-220,-201),
    rect(s,x,k,423,438,-217.4,-194),rect(s,x,k,562,596,-176,-135))
  // The roll-up door and the back row of tool chests narrow the workshop.
  if(x< -188 && abs(s-430)<10) {
    const gap=4.18+3.6*smooth(.61,4.94,abs(x+195.3))
    d=min(d,gap-abs(s-430)*k,x+214.39)
  }
  // Pump islands and car park columns.
  if(s>457&&s<511&&x<-31&&x>-72){
    for(const a of [472,496])d=min(d,max(abs(s-a)*k-1.3,abs(x+56)-3.45))
    d=min(d,max(abs(s-484)*k-10.8,abs(x+40)-4.5))
  }
  if(x<-201&&s<360) {
    for (const a of [324,336,344,351])d=min(d,Math.hypot((s-a)*k,x+209)-.42)
    for (const a of [323,337,343,347,352])d=min(d,max(abs(s-a)*k-.99,abs(x+216)-2.41))
  }
  if(s>352&&s<505&&x< -77&&x> -85)for(const a of curbBays)d=min(d,max(abs(s-a)*k-2.51,abs(x+80.84)-.98))
  if(s>559&&x< -126)for (const a of [566,570,576,586])d=min(d,max(abs(s-a)*k-.99,abs(x+138)-2.41))
  return d
}
export function atCity(net,d){
  if(net.current.id!==4)return false
  const u=net.native(d.s)
  return u>296&&u<617
}
export function shelter(net,d){
  if(!atCity(net,d))return 0
  const s=net.native(d.s),x=d.x*net.dir
  if(x> -42||x< -83&&x> -190)return 0
  return cover(net.current,s,x)
}
export function roadFilm(net,d,wet){
  return wet*(1-.88*clamp(net.route.depth(d.s)/16))*(1-.97*shelter(net,d))
}
export function adaptRoad(net,d,p) {
  const r=net.current,dir=net.dir
  const s=p.s,x=d.x*dir
  if(summitOpening(r,s)) {
    // The curb is 1.07 m in front of the outer handrail. Include the
    // vehicle corner allowance used by Drive.step even when parked sideways.
    const stops=smooth(423.71,425.51,s)*smooth(470.49,468.41,s)
    p[dir>0?'limitL':'limitR']=p.limit+bay(s)-1.027*stops
    return p
  }
  if(!atCity(net,d))return p
  const free=x< -3.25||abs(d.yaw)>.49||streetMouth(s,19)&&abs(d.yaw)>.129
  p.limitL=p.limitR=350
  if(free) {
    // Convert the camber of the ramp and the street grade to a true
    // height field. Keep the yaw axis fixed to the local tangent.
    const cross=(heightAt(s,x+.22)-heightAt(s,x-.22))/.44
    p.y+=heightAt(s,x)-x*cross
    p.bank+=cross*dir
    p.grade=(p.grade+dir*gradeAt(s,x))/deck(s,x)
    p.free=true
    p.slope=p.grade*cos(d.yaw)+p.bank*sin(d.yaw)
  }
  return p
}
export function resolveStreet(net,d){
  if(!atCity(net,d))return
  const dir=net.dir, a=d.yaw+(dir<0?Math.PI:0)
  let s=net.native(d.s),x=d.x*dir
  const k=deck(s,x)
  for(const length of [1.27,-1.27,0]) {
    const px=x+length*sin(a),ps=s+length*cos(a)/k
    const depth=1.006-pavementDistance(ps,px)
    if(depth<=0)continue
    const gs=pavementDistance(ps+.077/k,px)-pavementDistance(ps-.077/k,px)
    const gx=pavementDistance(ps,px+.077)-pavementDistance(ps,px-.077)
    const l=Math.hypot(gs,gx)||.1,ns=gs/l,nx=gx/l
    s+=depth*ns/k
    x+=depth*nx
    const toward=-dir*(cos(d.course)*ns+sin(d.course)*nx)*d.speed
    if(toward>.045){
      if(!d._impactCool&&toward>.68){
        d.hit=clamp(.13+toward/13)
        d._impactCool=.27
      }
      d._scrape=.16
      d.speed*=clamp(1-toward/Math.max(.3,abs(d.speed))*.91,0,1)
      if(abs(d.speed)<.68)d.speed=0
      d.yawRate*=.65
    }
  }
  d.x=x*dir
  d.s=s*dir
  // A genuine U-turn returns to the opposite travel chart without changing the
  // car's world transform, odometer or gear. Both exits remain navigable.
  if(x> -4.81 && abs(angle(d.yaw))>1.83)net.rebase(d)
  if(x> -5.2){
    const turn=angle(d.yaw)
    d.course=turn+angle(d.course-d.yaw)
    d.yaw=turn
  }
}
export function insideGarage(net,d){
  return net.current.id===4&&Math.abs(net.native(d.s)-430)<7&&d.x*net.dir< -194
}
export function areaName(net,d) {
  const x=net.dir*d.x,s=net.native(d.s)
  if(net.current.id===2&&Math.abs(s-summit)<64)return '天际观景台'
  if(!atCity(net,d)||x> -6)return ''
  if(s<358&&x< -172)return '栈桥地下车场'
  if(x< -188 && Math.abs(s-430)<10)return '私人车库'
  if(x< -123&&s>548)return '邮轮码头'
  if(x> -83&&x< -35&&s>456&&s<512)return '海风加油站'
  if(x< -124)return '灯塔里'
  if(s<382)return '松荫住宅区'
  if(x< -52)return '白桅商业街'
  return '港湾大道'
}

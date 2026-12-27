import { width,taper } from './network.js'
import { mix,smooth,clamp,angle } from './route.js'
import { avenues,streets,indexCity,deck,laneCentre,heightAt,gradeAt,laneShift } from './streets.js'

const halfPi=Math.PI*.5
export const deltaTurn=(a,b)=>((b.h-a.h+5)%4)-1 // -1 left, 0 straight, 1 right, 2 U
export const shiftAt=(r,s,pass)=>laneCentre+laneShift(r,s)*(pass ? -1.12 : 1.53)
export function lightsAt(node,time,axis=0) {
  if(!node.signal)return 1
  const t=((time+node.offset+axis*12)%24+24)%24
  return t<9 ? 1 : t<10.9 ? 2 : 0
}
export function waitAt(node,time,axis=0) {
  const t=((time+node.offset+axis*12)%24+24)%24
  return !node.signal||t<9 ? 0 : 24-t
}
export function localPose(road,s,x,theta=0){
  const p=road.sample(s)
  const co=Math.cos(theta),si=Math.sin(theta)
  const k=road.id===4?deck(s,x):Math.max(.67,1-x*p.curve)
  const slope=(p.grade+(road.id===4?gradeAt(s,x):0))/k
  let bank=p.bank, drop=0
  if(road.id===4&&x<-162) {
    drop=heightAt(s,x)
    bank+=(heightAt(s,x+.25)-heightAt(s,x-.25))*2
  }
  return {road:road.id,s,x,wx:p.x-p.fz*x,wz:p.z+p.fx*x,y:p.y+p.bank*x+drop,
          heading:angle(p.heading+theta),grade:slope*co+bank*si,bank:bank*co-slope*si}
}
// Directions 0,1,2,3 are forward, right, reverse, left, in the local frame.
// The same centre lines serve navigation and NPCs. Splits include the full
// 118m transition before the physical choice, so no car jumps at a join.
export function lanes(net) {
  const nodes=[],edges=[],byRoad=net.roads.map(()=>[]),roadNodes=[],crossings=[],side=[]
  indexCity(net.roads[4])
  function node(r,s,x=0,kind='road') {
    const n={id:nodes.length,r,s,x,kind,out:[],pos:r.flat(s,x,heightAt(s,x))}
    nodes.push(n)
    if(kind==='cross'){
      n.signal=true
      n.offset=(s===430?0:s===330?5:13)+(x===0?2:x===-76?10:18)
      crossings.push(n)
    }
    return n
  }
  function connect(a,b,kind='road',data={}) {
    const r=kind==='join'?data.child.parent:a.r, h=kind==='cross'?1:0
    const length=kind==='join'?taper: h?b.x-a.x:b.s-a.s
    const scale=kind==='street'?deck((a.s+b.s)/2,a.x):1
    if(length<=0)throw Error('Non-positive lane from '+a.id+' to '+b.id)
    const dir=(from,to,d)=>{
      const e={id:edges.length,from,to,r,kind,length:length*scale,units:length,dir:d,h:h+(d===1?0:2),scale,...data}
      e.city=kind==='street'||kind==='cross'||r.id===4||r.id===1
      e.limit=kind==='cross'||kind==='street'?11.6:r.id===4?13.1:r.id===1?16.8:r.id===3?27:r.id===2?16.8:21.1
      edges.push(e)
      byRoad[r.id].push(e)
      from.out.push(e)
      return e
    }
    const ab=dir(a,b,1),ba=dir(b,a,-1)
    ab.opposite=ba
    ba.opposite=ab
    return ab
  }
  const main=net.roads[0]
  for(const r of net.roads) {
    const list=[node(r,0)]
    for(const child of r.exits) {
      list.push(node(r,child.a-taper,0,'split'),node(r,child.b+taper,0,'split'))
    }
    if(r.id===4)for(const u of avenues)list.push(node(r,u,0,'cross'))
    if(r.id===1) {
      for(const u of [586,843]){
        const n=node(r,u,0,'walk')
        n.signal=true
        n.offset=u===586?3:11
        crossings.push(n)
        list.push(n)
      }
    }
    list.push(node(r,r.length))
    list.sort((a,b)=>a.s-b.s)
    for(let i=1;i<list.length;i++)connect(list[i-1],list[i])
    roadNodes.push(list)
  }
  const home=roadNodes[main.id][0],finish=roadNodes[main.id].at(-1)
  // Share the seam's transitions in both directions while keeping end S exact.
  home.twin=finish
  finish.twin=home
  for(const r of net.roads.slice(1)) {
    const list=roadNodes[r.parent.id], child=roadNodes[r.id]
    connect(list.find(n=>n.s===r.a-taper),child[0],'join',{entry:true,child:r})
    // Joins sample the parent for both directions.
    connect(child.at(-1),list.find(n=>n.s===r.b+taper),'join',{entry:false,child:r})
  }
  const grid=streets.map(x=>avenues.map(s=>x===0?roadNodes[4].find(n=>n.s===s):node(net.roads[4],s,x,'cross')))
  for(let j=0;j<grid.length-1;j++)for(let i=0;i<avenues.length;i++){
    const p=grid[j][i]
    if(i)side.push(connect(grid[j][i-1],p,'street'))
    side.push(connect(p,grid[j+1][i],'cross'))
  }
  for(const [s,x,toX,kind] of [[430,-156,-208,'home'],[330,-156,-213,'parking']]){
    const n=node(net.roads[4],s,toX,kind)
    const spur=connect(n,grid[0][avenues.indexOf(s)],'cross',{private:true})
    side.push(spur)
  }
  const pier=node(net.roads[4],584,-156,'quay')
  side.push(connect(grid[0][2],pier,'street',{private:true}))
  for(const e of edges) {
    const n=e.to.twin||e.to
    e.next=n.out.filter(o=>o!==e.opposite&&(e.to.kind==='cross'||e.h===o.h))
    e.publicNext=e.next.filter(o=>!o.private)
  }
  return {nodes,edges,grid,byRoad,crossings,side,roadNodes,net}
}
export function chart(e,u,lane=laneCentre) {
  const d=e.dir
  const t=d>0?u/e.length:1-u/e.length
  const a=d>0?e.from:e.to, b=d>0?e.to:e.from
  if(e.kind==='cross') {
    const x=mix(a.x,b.x,t)
    return {s:a.s-d*lane/deck(a.s,x),x,theta:halfPi*e.h}
  }
  if(e.kind==='join') {
    const s=e.entry?a.s+t*taper:b.s-taper+t*taper
    const x=-width*(e.entry?smooth(0,.91,t):smooth(1,.09,t))
    const f=clamp((e.entry?t:1-t)/.91)
    const skew=-width*6*f*(1-f)/(.91*taper)*(e.entry?1:-1)
    return {s,x:x+d*lane,theta:halfPi*e.h+Math.atan(skew)}
  }
  return {s:mix(a.s,b.s,t),x:a.x+d*lane,theta:halfPi*e.h}
}
export function at(e,u,lane=laneCentre) {
  const p=chart(e,u,lane)
  return localPose(e.r,p.s,p.x,p.theta)
}
export function nextTurn(e,next) {
  if(!next||e.to.kind!=='cross')return 0
  return deltaTurn(e,next)
}
export const cut=10.7
// Curved connectors lie entirely inside the intersection, including the exit
// lane. The local distance parametrization accounts for distortion of the quay.
export function arc(e,next,u,lane=laneCentre) {
  const turn=nextTurn(e,next)
  if(!turn || u<e.length-cut)return at(e,u,lane)
  const t=clamp((u-e.length+cut)/(2*cut)),n=e.to
  const a=chart(e,e.length-cut,lane), b=chart(next,cut,lane)
  const r=e.r,k=deck(n.s,n.x)
  const d=(cut-turn*lane)*.552285
  const l=e.h*halfPi, h=next.h*halfPi
  const c=a.s+Math.cos(l)*d/k, f=a.x+Math.sin(l)*d
  const w=b.s-Math.cos(h)*d/k, g=b.x-Math.sin(h)*d
  function blend(p,c,d,q){return (1-t)**3*p+3*t*(1-t)**2*c+3*t*t*(1-t)*d+t*t*t*q}
  function tangent(p,c,d,q){return (1-t)**2*(c-p)+2*t*(1-t)*(d-c)+t*t*(q-d)}
  const s=blend(a.s,c,w,b.s), x=blend(a.x,f,g,b.x)
  const theta=Math.atan2(tangent(a.x,f,g,b.x),tangent(a.s,c,w,b.s)*deck(s,x))
  return localPose(r,s,x,theta)
}

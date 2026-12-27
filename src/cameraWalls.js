import * as T from 'three'

// Only in D4, where the player can reverse right up against solid structures.
// Broad phase is independent of decorative LOD, culling and shadow cadence.
const {min,max,floor}=Math
const cell=14
function triangles(scene){
  const cells=new Map(),a=new T.Vector3(),b=a.clone(),c=a.clone()
  const positions=[],boxes=[]
  scene.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||o.matrixWorldAutoUpdate)return
    if(!/^(?:Shelter )?Quay 4 (?:wall|glass|cement|pane|iron|bronze)$|^Workshop (?:Shell|Enclosure|Service|Frame)$|^Sea Mart (?:island|market|windows)$/.test(o.name))return
    const g=o.geometry,p=g.attributes.position,idx=g.index
    for(let i=0;i<(idx?.count??p.count);i+=3){
      a.fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld)
      b.fromBufferAttribute(p,idx?idx.getX(i+1):i+1).applyMatrix4(o.matrixWorld)
      c.fromBufferAttribute(p,idx?idx.getX(i+2):i+2).applyMatrix4(o.matrixWorld)
      const x=min(a.x,b.x,c.x),y=min(a.y,b.y,c.y),z=min(a.z,b.z,c.z)
      const X=max(a.x,b.x,c.x),Y=max(a.y,b.y,c.y),Z=max(a.z,b.z,c.z)
      // Skip small trim, posts, paint, street furniture and railings.
      const dx=X-x,dy=Y-y,dz=Z-z
      if(dx*dy+dz*dy+dx*dz<.64)continue
      const k=positions.length
      boxes.push(x,z,X,Z,y,Y)
      positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
      for(let v=floor(z/cell);v<=floor(Z/cell);v++)
        for(let u=floor(x/cell);u<=floor(X/cell);u++){
          const id=v*1024+u
          if(!cells.has(id))cells.set(id,[])
          cells.get(id).push(k)
        }
    }
  })
  return {cells,p:new Float32Array(positions),boxes:new Float32Array(boxes)}
}
export function cameraWalls(scene){
  const {cells,p,boxes}=triangles(scene)
  const visited=new Uint32Array(p.length/9),local=[]
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),point=a.clone()
  const ray=new T.Ray(),center=ray.origin
  const eye=a.clone(),offset=a.clone(),forward=a.clone()
  const stats={triangles:visited.length,nearby:0,wanted:0,free:0,reach:0,hit:0}
  let stamp=0
  function query(end){
    local.length=0
    stamp++
    const x=min(center.x,end.x)-.23,X=max(center.x,end.x)+.23
    const z=min(center.z,end.z)-.23,Z=max(center.z,end.z)+.23
    const y=min(center.y,end.y)-.04,Y=max(center.y+4,end.y)+.04
    for(let v=floor(z/cell);v<=floor(Z/cell);v++)
      for(let u=floor(x/cell);u<=floor(X/cell);u++){
        const items=cells.get(v*1024+u)
        if(!items)continue
        for(const i of items){
          if(visited[i/9]===stamp)continue
          visited[i/9]=stamp
          const j=i/9*6
          if(boxes[j]>X||boxes[j+1]>Z||boxes[j+2]<x||boxes[j+3]<z||
             boxes[j+4]>Y||boxes[j+5]<y)continue
          local.push(i)
        }
      }
    stats.nearby=local.length
  }
  // Clip the boom and the footprint of its near plane. The corners may
  // enter a pillar even when the centre ray still goes through the door.
  function clearance(end,guard=.191){
    forward.subVectors(end,center)
    const length=forward.length()
    const half=.181/max(.001,Math.hypot(forward.x,forward.z))
    let t=1
    for(let j=-1;j<=1;j++){
      ray.direction.set(forward.x+forward.z*half*j,forward.y,forward.z-forward.x*half*j).normalize()
      for(const i of local){
        a.fromArray(p,i)
        b.fromArray(p,i+3)
        c.fromArray(p,i+6)
        if(!ray.intersectTriangle(a,b,c,false,point))continue
        const distance=point.distanceTo(center)
        if(distance>.05)t=min(t,max(0,distance-guard)/length)
      }
    }
    return t
  }

  let previous=1
  function move(pos,target,origin,height,dt,cut,photo){
    center.copy(origin)
    if(photo)center.copy(target)
    else center.y+=height*.82
    query(pos)
    const distance=center.distanceTo(pos)
    stats.wanted=distance
    const free=clearance(pos)
    stats.free=free*distance
    // Contract immediately. Ease back only as the street opens up.
    // Never interpolate a cached camera position through an intervening wall.
    const step=photo||cut||dt<=0?1:1-Math.exp(-dt*6.8)
    let boom=min(free,previous+(1-previous)*step)
    if(boom>.9995&&free===1)boom=1
    previous=boom
    if(boom<1){
      offset.subVectors(pos,center)
      pos.copy(center).addScaledVector(offset,boom)
      if(boom*distance<4.87){
        // Lift above the rear deck on a very short boom. Stay below the
        // garage ceiling and keep the optical axis pointing at the car.
        const t=min(1,max(0,(4.87-boom*distance)/2.24))
        eye.copy(pos)
        eye.y=max(eye.y,eye.y+(origin.y+3.893-eye.y)*t)
        const cap=clearance(eye,.263)
        eye.lerp(center,1-cap)
        if(eye.y>pos.y)pos.copy(eye)
      }
      const frame=min(1,max(0,(boom*distance-3.22)/2.55))
      if(!photo){
        target.lerp(center,1-boom*boom*frame)
        // From overhead the rear edge subtends a larger angle than the nose.
        // Bring the optical centre back so both bumpers stay in frame.
        const span=max(.1,Math.hypot(offset.x,offset.z))
        const pull=(1-frame)*min(.83,.29*span*boom)
        target.x+=offset.x*pull/span
        target.z+=offset.z*pull/span
        target.y-=.36*(1-frame)
      }
    }
    stats.reach=center.distanceTo(pos)
    return photo?0:14.*min(1,max(0,(5.42-stats.reach)/1.56))
  }
  return {move,measure(pos){
    stats.hit=(1-clearance(pos,.002))*center.distanceTo(pos)
    return stats
  }}
}

import * as T from 'three'

// Keep the same vertex arrays and triangle order in every view. Long strips
// along a bend, and large mountain grids, often have a bounding sphere that
// touches both sides of the camera even when only a few rows are visible.
// Test smaller runs in world space. Only stream a new index prefix when
// the set of runs changes. The authored buffers stay available to shadows,
// reflections, terrain sampling, raycasts and the photo camera.
function partition(g,matrix,wide){
  const start=g.drawRange.start,ix=g.index.array
  const end=Math.min(start+g.drawRange.count,ix.length)
  if(end-start<720)return null
  const p=g.attributes.position
  const runs=[]
  const step=wide?60:132
  const point=new T.Vector3()
  for(let s=start;s<end;s+=step){
    const box=new T.Box3()
    const block=ix.subarray(s,Math.min(end,s+step))
    for(let j=0;j<block.length;j++)
      box.expandByPoint(point.fromBufferAttribute(p,block[j]))
    box.applyMatrix4(matrix).expandByScalar(.28)
    runs.push({box,block,keep:false})
  }
  const cut=new T.BufferGeometry()
  for(const [name,attr] of Object.entries(g.attributes))cut.setAttribute(name,attr)
  if(!g.boundingSphere)g.computeBoundingSphere()
  cut.boundingSphere=g.boundingSphere
  cut.boundingBox=g.boundingBox
  cut.setIndex(new T.BufferAttribute(new ix.constructor(end-start),1).setUsage(T.DynamicDrawUsage))
  return {g,cut,runs,sphere:g.boundingSphere.clone().applyMatrix4(matrix),length:end-start}
}

function enabled(mesh){
  for(let n=mesh;n;n=n.parent)if(!n.visible)return false
  return true
}

function clipRuns(field,view){
  let length=0,dirty=false
  for(const run of field.runs){
    const keep=view.intersectsBox(run.box)
    if(keep)length+=run.block.length
    if(keep!==run.keep){dirty=true;run.keep=keep}
  }
  if(dirty&&length>0&&length<field.length){
    const attr=field.cut.index
    let i=0
    for(const run of field.runs)if(run.keep){
      attr.array.set(run.block,i)
      i+=run.block.length
    }
    field.cut.setDrawRange(0,length)
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,length)
    attr.needsUpdate=true
  }
  return length
}

// Grass blades use static, non-shadow-casting instances with identical
// geometry and no instance ID in the wind equation. Reorder whole clumps
// but never split a blade or discard a partially visible clump.
function fringe(o){
  const g=o.geometry
  const m=new T.Matrix4()
  if(!g.boundingBox)g.computeBoundingBox()
  const groups=[]
  const mx=o.instanceMatrix.array.slice(),rgb=o.instanceColor.array.slice()
  const piece=new T.Box3()
  for(let i=0;i<o.count;i+=10){
    const last=Math.min(i+10,o.count),box=new T.Box3()
    for(let k=i;k<last;k++){
      o.getMatrixAt(k,m)
      box.union(piece.copy(g.boundingBox).applyMatrix4(m))
    }
    box.applyMatrix4(o.matrixWorld).expandByScalar(.45)
    groups.push({box,m:mx.subarray(i*16,last*16),c:rgb.subarray(i*3,last*3),n:last-i,keep:true})
  }
  o.instanceMatrix.setUsage(T.DynamicDrawUsage)
  o.instanceColor.setUsage(T.DynamicDrawUsage)
  const total=o.count
  return {o,groups,total}
}
function clipGrass(batch,view){
  const {o,groups,total}=batch
  let n=0,dirty=false
  for(const cell of groups){
    const on=view.intersectsBox(cell.box)
    if(on)n+=cell.n
    if(on!==cell.keep)dirty=true
    cell.keep=on
  }
  if(dirty){
    let i=0
    for(let pass=1;pass>=0;pass--)for(const group of groups)if(group.keep===!!pass){
      o.instanceMatrix.array.set(group.m,16*i)
      o.instanceColor.array.set(group.c,3*i)
      i+=group.n
    }
    o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true
  }
  o.count=n
  return (total-n)*o.geometry.index.count/3
}

export function fieldView(scene){
  const view=new T.Frustum(),clip=new T.Matrix4()
  const objects=[],grass=[],reset=[],crops=[]
  const stats={fields:0,blades:0}
  scene.traverse(o=>{
    if(!o.isMesh||o.matrixWorldAutoUpdate||!o.frustumCulled||o.isSkinnedMesh)return
    if(o.isInstancedMesh){
      if(o.name==='Sedge'&&!o.castShadow&&o.count>=40&&o.instanceColor)grass.push(fringe(o))
      return
    }
    if(o.material.transparent||o.userData.indices||o.userData.detailRadius||
       !o.geometry.index||o.geometry.groups.length)return
    const wide=o.material.name==='Alluvium'
    if(!wide&&!o.userData.hillside&&!['Wharf headlands','Retaining cap','Tidal rim'].includes(o.name)
        &&o.material.name!=='Cycles rail')return
    const original=o.userData.distanceMesh?.g??o.geometry
    const main=partition(original,o.matrixWorld,wide)
    if(main){
      const coarse=o.userData.distanceMesh?.coarse
      const reduced=coarse&&partition(coarse,o.matrixWorld,wide)
      objects.push({o,main,reduced,old:null})
    }
  })
  // Reuse one conservative mask while the camera is within 2.6 m of
  // its anchor and each plane normal changes by less than 0.027 radians.
  // For point p the signed distance error is bounded by translation plus
  // |p-eye| * |deltaNormal|. Use the farthest extent of each rigid patch.
  // The eye and all four plane normals include FOV changes and head turns.
  const anchor=new T.Vector3(),eye=new T.Vector3(),saved=new T.Frustum(),padded=new T.Frustum()
  let epoch=0,near,far
  function margin(sphere){
    const r=2.62+.0271*(anchor.distanceTo(sphere.center)+sphere.radius)
    for(let j=0;j<6;j++)padded.planes[j].constant=saved.planes[j].constant+r
    return padded
  }
  function changed(cam){
    if(epoch===0||cam.near!==near||cam.far!==far||eye.distanceToSquared(anchor)>6.76)return true
    for(let j=0;j<6;j++)if(saved.planes[j].normal.dot(view.planes[j].normal)<.999636)return true
    return false
  }
  return {stats,clip(cam,sun){
    cam.updateMatrixWorld()
    view.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    eye.setFromMatrixPosition(cam.matrixWorld)
    if(changed(cam)){
      epoch++
      anchor.copy(eye)
      saved.copy(view)
      padded.copy(view)
      near=cam.near;far=cam.far
    }
    stats.fields=stats.blades=0
    for(const entry of objects){
      const {o,main,reduced}=entry
      if(!o.layers.test(cam.layers)||!enabled(o))continue
      const field=o.geometry===main.g?main:reduced
      if(!field||o.geometry!==field.g||!view.intersectsSphere(field.sphere))continue
      // A light can see a different side of the road. Never use a cached
      // camera mask for an object submitted to this frame's sun pass.
      if(o.castShadow&&sun)continue
      if(field.epoch!==epoch){
        field.epoch=epoch
        field.count=clipRuns(field,margin(field.sphere))
      }
      const n=field.count
      if(n===field.length)continue
      stats.fields+=(field.length-n)/3
      entry.old=o.geometry
      reset.push(entry)
      if(n)o.geometry=field.cut
      else o.visible=false
    }
    for(const batch of grass){
      const o=batch.o
      if(!enabled(o)||!o.layers.test(cam.layers)||!view.intersectsSphere(o.boundingSphere))continue
      if(batch.epoch!==epoch){
        batch.epoch=epoch
        batch.saved=clipGrass(batch,margin(o.boundingSphere))
        batch.count=o.count
      }else o.count=batch.count
      stats.blades+=batch.saved
      crops.push(batch)
    }
  },restore(){
    for(const entry of reset){
      entry.o.geometry=entry.old
      entry.o.visible=true
    }
    reset.length=0
    for(const batch of crops)batch.o.count=batch.total
    crops.length=0
  }}
}

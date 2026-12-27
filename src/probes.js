// Offline diagnostic. Nothing calls this path on a normal launch.
// The batch cost includes driver synchronization and is NOT a player FPS.
// Alternate short runs in opposing orders to reduce thermal/scheduling bias.
export function batchCost(world,draw,tag,count=5){
  const {renderer,meters}=world,gl=renderer.getContext()
  const old={...meters},fn=renderer.renderBufferDirect
  const memory=new Uint8Array(4)
  const drain=()=>gl.readPixels(3,4,1,1,gl.RGBA,gl.UNSIGNED_BYTE,memory)
  let skipped=0
  function skip(o,material){
    if(tag==='shade')return material.isMeshDepthMaterial
    if(tag==='woods')return o.parent?.name==='Grove'||o.parent?.name==='BranchGrove'
    if(tag==='canopy')return o.name==='Canopy'||o.name==='Highland'
    if(tag==='ground')return o.name==='Verge'||o.name==='Sedge'||o.name==='Bracken'
    if(tag==='terrain')return o.userData.hillside||o.userData.topography!=null||o.name==='Inland ridge'
    if(tag==='distant')return o.userData.topography!=null||o.name==='Inland ridge'
    if(tag==='road')return !!material.uniforms?.roadReflection || material.name==='Asphalt'
    if(tag==='glass')return o.name==='Laminated windscreen'
    if(tag==='stone')return o.name.startsWith('Coastal scan')
    if(tag==='submission')return true
    return false
  }
  try{
    if(['mirror','reflections','shadows','wetMirror'].includes(tag))meters[tag]=false
    renderer.renderBufferDirect=function(camera,scene,geometry,material,obj,group){
      if(skip(obj,material)){skipped++;return}
      return fn.apply(this,arguments)
    }
    drain()
    const t0=performance.now()
    for(let i=0;i<count;i++)draw()
    const submit=performance.now()-t0
    drain()
    const elapsed=performance.now()-t0
    return {millis:elapsed/count,submit:submit/count,skipped:skipped/count,
      triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}
  }finally{
    renderer.renderBufferDirect=fn
    Object.assign(meters,old)
  }
}

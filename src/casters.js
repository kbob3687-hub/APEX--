import * as T from 'three'
import baked from '../assets/drive_shadows.bin'

// The driving shadow map covers 70 or 84 m at the two lower tiers.
// Reserve the full body casts for tighter lenses. Portrait
// views, the garage, and both high tiers always use the original bodies.
export function drivingShadows(root,shells,wheels) {
  const bytes=new DataView(baked.buffer,baked.byteOffset,baked.byteLength)
  let offset=0
  const blocker=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide})
  blocker.shadowSide=T.DoubleSide
  function read(){
    const nv=bytes.getUint32(offset,true),nt=bytes.getUint32(offset+4,true)
    offset+=8
    const position=new Float32Array(3*nv)
    for(let i=0;i<position.length;i++,offset+=2)position[i]=bytes.getInt16(offset,true)*.001
    const tris=new Uint16Array(baked.buffer,baked.byteOffset+offset,3*nt)
    offset=(offset+6*nt+3)&~3
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(position,3))
    geometry.setIndex(new T.BufferAttribute(tris,1))
    geometry.computeBoundingSphere()
    geometry.setDrawRange(0,0)
    return geometry
  }
  const saved=[]
  root.traverse(o=>{if(o.isMesh&&o.castShadow)saved.push(o)})
  function shadowOnly(parent,geometry,right=false){
    const o=new T.Mesh(geometry,blocker)
    o.name='Body shade '+parent.name
    o.castShadow=true
    if(right)o.scale.x=-1
    // Three calls these hooks around each actual depth submission. Keep
    // the main/planar/mirror passes empty and share both axle buffers.
    o.onBeforeShadow=()=>geometry.setDrawRange(0,geometry.index.count)
    o.onAfterShadow=()=>geometry.setDrawRange(0,0)
    parent.add(o)
    return o
  }
  const proxy=shells.map(o=>shadowOnly(o,read()))
  const axle=[read(),read()]
  wheels.forEach((w,i)=>proxy.push(shadowOnly(w,axle[i>>1],i%2===1)))
  if(offset!==baked.byteLength)throw Error('Incomplete caster library')
  let previous
  return mode=>{
    const moving=mode>=0&&mode!==4
    if(previous===moving)return
    for(const o of saved)o.castShadow=!moving
    for(const o of proxy)o.visible=moving
    previous=moving
  }
}

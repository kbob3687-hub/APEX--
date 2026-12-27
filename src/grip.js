import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import high from '../assets/gloves_ao.glb'
import low from '../assets/gloves_lod_ao.glb'

// One tailored pattern in steering-wheel coordinates. The left hand is a
// mirrored instance with independent joint transforms. Keep the grip rigid
// and distribute the change of wrist angle through the heel and gauntlet.
async function cutting(pattern){
  const {scene}=await new GLTFLoader().parseAsync(pattern.buffer,'')
  const positions=[],normals=[],index=[],tint=[],uv=[],cavity=[],joints=[],weight=[],finish=[]
  scene.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,a=g.attributes._visibility
    if(!a)throw Error('Glove bake missing')
    const base=positions.length/3
    const mat=o.material
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      positions.push(x,y,z)
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
      tint.push(mat.color.r,mat.color.g,mat.color.b)
      finish.push(mat.roughness)
      uv.push((y-.576*x+.177*z)*22,(z+.68*x+.127*y)*22)
      cavity.push(a.getX(i))
      const skin=T.MathUtils.smoothstep(z,.051,.123)
      joints.push(0,1,0,0)
      weight.push(1-skin,skin,0,0)
    }
    for(let i=0;i<g.index.count;i++)index.push(base+g.index.getX(i))
  })
  const g=new T.BufferGeometry()
  for(const [name,values,n] of [['position',positions,3],['normal',normals,3],['color',tint,3],
      ['uv',uv,2],['_visibility',cavity,1],['clothFinish',finish,1],['skinWeight',weight,4]]){
    g.setAttribute(name,new T.Float32BufferAttribute(values,n))
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setIndex(index)
  return g
}
function hand(wheel,g,mat,side,q){
  const root=new T.SkinnedMesh(g,mat)
  root.name=side<0?'Left gauntlet':'Right gauntlet'
  root.frustumCulled=false
  root.renderOrder=-6
  root.receiveShadow=q>0
  const grip=new T.Bone(),wrist=new T.Bone()
  wrist.position.set(.205,.012,.091)
  grip.add(wrist)
  root.add(grip)
  root.bind(new T.Skeleton([grip,wrist]))
  root.scale.x=side
  wheel.add(root)
  // Two-segment reach: the elbow lies on the intersection of the upper
  // and lower arm spheres. Bias the hinge down and towards the door/console.
  const from=new T.Vector3(0,0,1),axis=new T.Vector3(),pole=new T.Vector3()
  const mount=new T.Vector3(),elbow=new T.Vector3(),z=new T.Vector3(0,0,1)
  const upper=.309,lower=.271
  return (rotation,enabled)=>{
    root.visible=enabled
    if(!enabled)return
    const delta=rotation*side
    mount.copy(wrist.position).applyAxisAngle(z,delta)
    axis.set(.212,-.045,.512).sub(mount)
    const reach=Math.min(upper+lower-.002,Math.max(.028,axis.length()))
    axis.normalize()
    const a=(lower*lower-upper*upper+reach*reach)/(2*reach)
    pole.set(.469,-.979,.137)
    pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    elbow.copy(axis).multiplyScalar(a)
      .addScaledVector(pole,Math.sqrt(Math.max(0,lower*lower-a*a)))
      .normalize().applyAxisAngle(z,-delta)
    wrist.quaternion.setFromUnitVectors(from,elbow)
  }
}
export async function gauntlets(wheel,quality,trim,grain) {
  const g=await cutting(quality<2?low:high)
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:grain,side:T.DoubleSide,
    bumpMap:grain,bumpScale:.000127,roughness:.52,metalness:.039,color:0xf9f9f9,fog:false})
  mat.name='Driving glove'
  trim(mat)
  const patch=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>'knit-grip-01'
  mat.onBeforeCompile=s=>{
    patch(s)
    s.vertexShader='attribute float clothFinish; varying float handRoughness;\n'+s.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\nhandRoughness=clothFinish;')
    s.fragmentShader='varying float handRoughness;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=handRoughness;
        diffuseColor.rgb*=1.46;
      `)
  }
  const left=hand(wheel,g,mat,-1,quality),right=hand(wheel,g,mat,1,quality)
  return (enabled,tunnel)=>{
    const angle=wheel.rotation.z
    left(angle,enabled)
    right(angle,enabled)
    mat.envMapIntensity=.51-.36*tunnel
  }
}

// A small collimated speed readout just above the driver's vent. The real LCD
// sits behind the spokes. At parking lock and in hairpins the forearm naturally
// occludes it. Keep the reading visible through a reversal, then fade it away.
export function speedProjection(rig){
  const c=document.createElement('canvas')
  c.width=320
  c.height=128
  const ctx=c.getContext('2d')
  const face=new T.CanvasTexture(c)
  face.colorSpace=T.SRGBColorSpace
  face.minFilter=T.LinearFilter
  face.generateMipmaps=false
  const m=new T.MeshBasicMaterial({map:face,fog:false,toneMapped:false,transparent:true,depthWrite:false})
  const combiner=new T.Mesh(new T.PlaneGeometry(.141,.0564),m)
  combiner.position.set(-.291,-.083,-.783)
  combiner.name='Head-up speed'
  combiner.renderOrder=64
  rig.add(combiner)
  let text='',hold=0,level=0
  return (d,sys,dt,angle)=>{
    const slip=d.model===1?Math.round(d.slipAngle*180/Math.PI):0
    const sliding=Math.abs(slip)>=8
    if(Math.abs(angle)>.55||sliding)hold=.84
    else hold=Math.max(0,hold-dt)
    const on=hold>0 && Math.abs(d.speed)>1.45
    level=sys.running?level+((on?1:0)-level)*(1-Math.exp(-dt*(on?28:5))):0
    combiner.visible=level>.012
    sys.projectedSlip=combiner.visible&&sliding?slip:null
    if(!combiner.visible)return
    m.opacity=level*(.83+.145*sys.day)
    const speed=Math.round(Math.abs(d.speed)*3.6),gear=d.gear<0?'R':(d.manual?'M':'D')+d.gear
    const label=speed+'|'+gear+'|'+sys.projectedSlip
    if(label===text)return
    text=label
    ctx.clearRect(0,0,320,128)
    ctx.textAlign='right'
    ctx.lineJoin='round'
    ctx.strokeStyle='#0C1826A0'
    ctx.shadowColor='#081625E0'
    ctx.shadowBlur=13
    ctx.fillStyle='#ecfffe'
    function print(value,x,y,h){
      ctx.font='bold '+h+'px Arial, sans-serif'
      ctx.lineWidth=5
      ctx.strokeText(value,x,y)
      ctx.fillText(value,x,y)
    }
    print(speed,179,98,88)
    if(sliding){
      ctx.fillStyle='#ffd470'
      print((slip>0?'+':'')+slip+'°',302,105,48)
    }else print('km/h',272,98,36)
    ctx.fillStyle='#8fffea'
    ctx.textAlign='left'
    print(gear,195,53,39)
    face.needsUpdate=true
  }
}

import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import source from '../assets/quayside_ao.glb'
import {Parts} from './works.js'
import {deck,bay} from './streets.js'
import {headlandKit,railLights} from './headlands.js'
import {random} from './route.js'

const {PI,cos,sin}=Math
// Collapse each authored prop to an instanced PBR batch. All terms use
// linear glTF material values. AO attenuates only indirect illumination.
function join(root,name,finishes=null){
  const pos=[],norm=[],color=[],idx=[],profile=[]
  root.traverse(o=>{
    if(!o.isMesh||!o.name.startsWith(name+'_'))return
    const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,ao=g.attributes._visibility
    const m=o.material,lit=m.name==='Light'||m.name==='Warn'
    if(!ao)throw Error('Missing occlusion on '+o.name)
    const base=pos.length/3
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i),p.getY(i),p.getZ(i))
      norm.push(n.getX(i),n.getY(i),n.getZ(i))
      color.push(m.color.r,m.color.g,m.color.b)
      profile.push(m.roughness,m.metalness,ao.getX(i),finishes?(finishes[m.name]??0):lit?1:0)
    }
    for(let i=0;i<g.index.count;i++)idx.push(base+g.index.getX(i))
  })
  if(!idx.length)throw Error('Unregistered scene prop '+name)
  const g=new T.BufferGeometry()
  g.setIndex(idx)
  for(const [attr,values,size] of [['position',pos,3],['normal',norm,3],['color',color,3],['alloy',profile,4]]){
    g.setAttribute(attr,new T.Float32BufferAttribute(values,size))
  }
  return g
}
function dockMaterial(){
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,emissive:0xffffff})
  m.name='Piers, brass and timber'
  m.onBeforeCompile=s=>{
    s.vertexShader='attribute vec4 alloy;\nvarying vec4 finish;\n'+s.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nfinish=alloy;')
    s.fragmentShader='varying vec4 finish;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=finish.x;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=finish.y;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=diffuseColor.rgb*finish.w;')
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=finish.z;
        reflectedLight.indirectSpecular*=mix(.33,1.,finish.z);
      `)
  }
  return m
}
// The old town sits on a coastal bluff. The heavy cranes and freight apron
// have their own lower, level quay at the waterline. The upper deck stays open.
function apron(scene,road,m,add){
  const p=road.flat(580,-233), h=road.sample(580).heading
  const right=new T.Vector3(cos(h),0,sin(h)),rear=new T.Vector3(-sin(h),0,cos(h))
  p.y=4.3
  const A=(x,z,y)=>p.clone().addScaledVector(right,x).addScaledVector(rear,z).setY(y+p.y)
  const base=new Parts(),edge=new Parts(),paint=new Parts(),rand=random(431)
  const root=new T.Group()
  scene.add(root)
  for(let i=-64;i<64;i+=4){
    base.quad(A(-31,i,0),A(58,i,0),A(58,i+4,0),A(-31,i+4,0),0x8b8b84,21,1)
    base.quad(A(-31,i,-7),A(-31,i,0),A(-31,i+4,0),A(-31,i+4,-7),0xb6ada4,2,2)
    if(i%8)edge.bar(A(-31,i,-4),A(-31,i,1),.8,.9,0x33353a)
    edge.bar(A(-31,i,.31),A(-31,i+3.97,.31),.56,.52,i%8?0xbd7926:0x393c3a)
    for(const x of [-10,7.38,26.11])paint.bar(A(x,i,.09),A(x,i+2.77,.09),.22,.043,0xcabca6)
  }
  for(const d of [-1,1]){
    base.quad(A(-31,d*64,0),A(58,d*64,0),A(58,d*64,-6),A(-31,d*64,-6),0x908876,18,1)
    const height=d>0?1.17:1.31
    add('Derrick',A(-9.5,d*32,0),h,height,d>0?0xffffff:0xfff7e0,555,false)
    if(d===1)for(const x of [-24.7,6.1])edge.bar(A(x,-64,.218),A(x,64,.218),.26,.176,0x545050)
  }
  const hues=[0x90b5e3,0xfff7eb,0xf7c495,0xbea9a7,0x91d1dc]
  for(let i=-6;i<=6;i+=2)for(let j=0;j<4;j++){
    const x=14+j*4,z=i*4.51
    for(let k=0,n=Math.floor(rand()*3.6);k<n;k++){
      add('Box',A(x,z,2.56*k+.036),h,1,hues[Math.floor(rand()*hues.length)],253,false)
    }
  }
  for(const b of [base.mesh(root,m.cement),paint.mesh(root,m.fill),edge.mesh(root,m.iron)]){
    b.name='Lower quay'
    b.receiveShadow=true
  }
  return {root,p}
}
export async function waterfront(scene,net,m,q){
  const kit=(await new GLTFLoader().parseAsync(source.buffer,'')).scene
  const road=net.roads[4],high=net.roads[2],groups=new Map()
  const cape=await headlandKit(scene,high,m,join)
  const pose=new T.Object3D()
  const bases={Settee:[1.97,.61],Post:[.445,.445],Terrace:[1.96,.61],Shelter:[4.5,1.15],LifeRing:[.81,.32]}
  function add(name,p,heading,scale=1,tint=0xffffff,reach=105,shadow=true){
    if(!groups.has(name))groups.set(name,[])
    pose.position.copy(p)
    pose.rotation.set(0,-heading,0)
    pose.scale.setScalar(scale)
    pose.updateMatrix()
    groups.get(name).push({p,matrix:pose.matrix.clone(),tint:new T.Color(tint),reach,shadow})
  }
  const {root,p}=apron(scene,road,m,add)
  const at=(name,s,x,heading,scale=1,tint=0xffffff,y=.145,reach=96,route=road)=>{
    const p=route.flat(s,x,y)
    const frame=route.sample(s),angle=frame.heading+heading
    add(name,p,angle,scale,tint,reach)
    if(route===road&&bases[name]){
      const el=groups.get(name).at(-1).matrix.elements
      // Align all feet to the surveyed slope, keeping uprights plumb.
      const grade=frame.grade/deck(s,x)
      el[1]=grade*(sin(frame.heading)*el[0]-cos(frame.heading)*el[2])
      el[9]=grade*(sin(frame.heading)*el[8]-cos(frame.heading)*el[10])
      const [w,l]=bases[name]
      m.lighting.ground(p,angle,w*scale,l*scale,.824,name==='Terrace'?1.72:1.094)
      if(name==='Shelter')m.lighting.pool(p,angle,w,1,.65,5.41)
    }
  }
  for(const s of [357,370,382,395,455,482,492]){
    at('Settee',s,-148.37,-PI/2)
    if(s%2)at('Post',s+1.23,-148.7,0)
  }
  for(const s of [356.8,371.7,397.6,453.6]){
    at('Terrace',s,-68.87,0,.918,s<385?0xffefee:0xb9dfeb)
  }
  for(const s of [347,381,418,457,486,516])at('Post',s,-83.33,PI*.5)
  at('Shelter',363,-163.51,PI/2,1,0xfff9ed,.146,153)
  at('Shelter',501,-7.09,PI/2,1,0xffe0d6,.147,153)
  for(const s of [563,581,591])at('LifeRing',s,-176.36,PI/2,1,0xffffff,-.019)
  at('Shelter',586,-176.58,PI*.5,1.19,0xffeacc,-.04,182)
  for(const s of [437.5,448,456,465]){
    at('Scope',s,-21.92,-PI*.5,1.057,0xfff4de,.054,109,high)
  }
  for(const s of railLights)at('Lantern',s,-6.261-bay(s),0,1.145,0xfff7e7,.045,184,high)
  const entries=[],material=dockMaterial()
  for(const [name,locations] of groups){
    const o=new T.InstancedMesh(join(name==='Lantern'?cape.kit:kit,name),material,locations.length)
    o.count=0
    o.frustumCulled=false
    o.name='V · '+name
    o.receiveShadow=true
    o.castShadow=locations[0].shadow
    if(name==='Derrick'||name==='Shelter')o.layers.enable(2)
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(o)
    entries.push({o,locations})
  }
  m.lighting.map.needsUpdate=true
  const gain=[.74,1,1.47,2.33][q]
  const last=new T.Vector3(1e5,0,0)
  return {update(pos,day,t){
    cape.update(pos,day,t)
    material.emissiveIntensity=.13+(1-day)*4.6
    if(pos.distanceToSquared(last)<6.25)return
    last.copy(pos)
    root.visible=pos.distanceToSquared(p)<(425*gain)**2
    for(const {o,locations} of entries){
      o.count=0
      for(const site of locations){
        if(pos.distanceToSquared(site.p)>(gain*site.reach)**2)continue
        o.setMatrixAt(o.count,site.matrix)
        o.setColorAt(o.count++,site.tint)
      }
      o.visible=o.count>0
      if(o.visible){o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true}
    }
  }}
}

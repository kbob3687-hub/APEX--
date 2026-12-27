import * as T from 'three'
import { deck,gridPoint } from './streets.js'
import { Parts } from './works.js'
import { lightsAt } from './lanes.js'

// One clock drives the visible lamps and traffic reservations. Opposite directions
// use a shared phase, then amber and an all-red clearance before cross traffic.
export function crossings(scene,graph,m,lightsOnRoad) {
  const group=new T.Group()
  scene.add(group)
  group.name='Quay signals'
  const steel=new Parts(),shell=new Parts(), bulbs=[]
  const dark=0x3d4144
  for(const n of graph.crossings) {
    const dirs=n.out.map(o=>o.opposite.h)
    for(const h of dirs) {
      const a=h*Math.PI*.5, cs=Math.cos(a),sn=Math.sin(a)
      const p=(f,u,y)=>{
        const x=n.x+sn*f+cs*u
        const s=n.s+(cs*f-sn*u)/(n.r.id===4?deck(n.s,x):1)
        return gridPoint(n.r,s,x,y)
      }
      const k=n.kind==='walk'?4.15:7.25
      const right=6.64,level=5.44
      steel.bar(p(k,right,.01),p(k,right,level+.7),.17,.17,dark)
      steel.bar(p(k,right,-.27),p(k,right,1.24),.29,.31,0x373738)
      steel.bar(p(k,right,level+.31),p(k,.74,level+.31),.16,.15,dark)
      steel.bar(p(k,right,level-1),p(k,4.69,level+.32),.09,.1,0x55565a)
      steel.bar(p(k,right,level-.24),p(k,1.29,level-.24),.063,.06,dark)
      function light(x,alt,r) {
        shell.bar(p(k,x-.8*r,alt),p(k,x+.8*r,alt),.29*r,.56*r,0x11171b)
        for(let j=0;j<3;j++){
          const a=x+(j-1)*.503*r
          const b=p(k-.17*r,a,alt)
          const normal=p(k-1,a,alt).sub(b).normalize()
          const u=p(k-.44*r,a-.21*r,alt+.196*r)
          const v=p(k-.11*r,a+.21*r,alt+.196*r)
          shell.quad(u,p(k-.44*r,a+.21*r,alt+.196*r),v,p(k-.11*r,a-.21*r,alt+.196*r),0x1a1d22)
          bulbs.push({n,b,r,normal,axis:h%2,signal:[0,2,1][j]})
        }
      }
      light(2.46,level,1)
      light(6.26,2.6,.64)

    }
  }
  const post=steel.mesh(group,m.iron,true)
  const heads=shell.mesh(group,m.iron,true)
  group.updateMatrixWorld(true)
  post.matrixWorldAutoUpdate=heads.matrixWorldAutoUpdate=false
  const geo=new T.CircleGeometry(.178,14)
  const mat=new T.MeshBasicMaterial({toneMapped:false})
  const lamps=new T.InstancedMesh(geo,mat,bulbs.length)
  const haloGeo=new T.PlaneGeometry(1.47,1.47)
  const haloMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 st;varying vec3 col;
      void main(){
        st=uv;col=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 st;varying vec3 col;
      void main(){
        float r=length(st-.5);
        gl_FragColor=vec4(col,(exp(-r*8.5)+.66*(1.-smoothstep(.016,.168,r)))*.73);
      }`
  })
  const halo=new T.InstancedMesh(haloGeo,haloMat,bulbs.length)
  const pose=new T.Object3D(),axis=new T.Vector3(0,0,1)
  bulbs.forEach(({b,r,normal},i)=>{
    pose.position.copy(b)
    pose.quaternion.setFromUnitVectors(axis,normal)
    pose.scale.setScalar(r)
    pose.updateMatrix()
    lamps.setMatrixAt(i,pose.matrix)
    halo.setMatrixAt(i,pose.matrix)
  })
  group.add(lamps,halo)
  group.traverse(o=>{o.layers.enable(2);o.userData.mirror=true})
  const lenses=[0xff3122,0x42ffac,0xffb326].map(h=>new T.Color(h))
  const dormant=[0x45201a,0x0a3026,0x302516].map(h=>new T.Color(h))
  const black=new T.Color(0)
  const centers=graph.crossings.map(n=>n.r.flat(n.s,n.x))
  const running=[]
  let last=-1
  return (t,pos,coarse=false)=>{
    group.visible=pos.z< -1000 && pos.x<1240
    if(coarse&&group.visible)group.visible=centers.some(c=>c.distanceToSquared(pos)<203**2)
    if(!group.visible)return
    if(Math.floor(t*12)===last){
      for(const i of running)lightsOnRoad.signal(bulbs[i],lenses[bulbs[i].signal])
      return
    }
    running.length=0
    last=Math.floor(t*12)
    bulbs.forEach(({n,axis,signal},i)=>{
      const active=lightsAt(n,t,axis)===signal
      if(active){
        running.push(i)
        lightsOnRoad.signal(bulbs[i],lenses[signal])
      }
      lamps.setColorAt(i,(active?lenses:dormant)[signal])
      halo.setColorAt(i,active?lenses[signal]:black)
    })
    lamps.instanceColor.needsUpdate=halo.instanceColor.needsUpdate=true
  }
}

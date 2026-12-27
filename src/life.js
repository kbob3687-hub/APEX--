import * as T from 'three'
import { vessels } from './islets.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import walkingProxy from '../assets/walker_lod.glb'
import inhabitants from '../assets/harbour_life.glb'
import {clamp,mix,smooth,random} from './route.js'
const {sin,cos,PI,max,min,sqrt,abs,hypot,atan2,acos}=Math
const TAU=2*PI

// One instanced draw per outfit; joint transforms are calculated from the
// walker's metre phase on the sidewalk. No per-person skeleton traversal.
function combine(root,prefix) {
  const pos=[],norm=[],color=[],idx=[],joint=[]
  const parts={b:0,h:1,rt:2,rk:3,rf:4,ru:5,ra:6,lt:-2,lk:-3,lf:-4,lu:-5,la:-6}
  root.traverse(o=>{
    if(!o.isMesh||!o.name.startsWith(prefix))return
    const k=o.name.split('_')[0].slice(prefix.length)
    const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,m=o.material
    const j=prefix==='Gull'?['Tip','Feather'].includes(m.name)?1:0:parts[k]??0
    const base=pos.length/3
    const variant=({Cotton:1,Skin:2,Denim:3,Hair:4,Canvas:5,White:6,SeaGlass:7})[m.name]||0
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i),p.getY(i),p.getZ(i))
      norm.push(n.getX(i),n.getY(i),n.getZ(i))
      color.push(m.color.r,m.color.g,m.color.b)
      joint.push(j,variant)
    }
    const count=g.index?.count??p.count
    for(let i=0;i<count;i++)idx.push(base+(g.index?g.index.getX(i):i))
  })
  const g=new T.BufferGeometry()
  g.setIndex(idx)
  for(const [key,data,stride] of [['position',pos,3],['normal',norm,3],['color',color,3],['boneAndDye',joint,2]]){
    g.setAttribute(key,new T.Float32BufferAttribute(data,stride))
  }
  if(pos.length===0)throw Error('Empty instance mesh '+prefix)
  return g
}
function stream(g,name,n,size){
  const a=new T.InstancedBufferAttribute(new Float32Array(size*n),size)
  a.setUsage(T.DynamicDrawUsage)
  g.setAttribute(name,a)
  return a
}
function batch(scene,geo,m,n,name,shadow=false){
  const obj=new T.InstancedMesh(geo,m,n)
  obj.count=0
  obj.frustumCulled=false
  obj.name=name
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  obj.receiveShadow=true
  obj.castShadow=shadow
  obj.layers.enable(2)
  scene.add(obj)
  return obj
}
function upload(o){
  o.visible=o.count>0
  if(!o.visible)return
  o.instanceMatrix.needsUpdate=true
  for(const a of Object.values(o.geometry.attributes))if(a.isInstancedBufferAttribute)a.needsUpdate=true
}
const motion=`
  attribute vec2 boneAndDye;
  attribute vec4 knee, gesture, dye;
  void hinge(inout vec3 p,inout vec3 n,vec2 pivot,float a){
    float c=cos(a),s=sin(a);
    mat2 r=mat2(c,s,-s,c);
    p.yz=pivot+r*(p.yz-pivot);
    n.yz=r*n.yz;
  }
  void walk(inout vec3 p,inout vec3 n){
    float part=abs(boneAndDye.x), hand=sign(boneAndDye.x);
    vec2 leg=hand<0.?knee.zw:knee.xy;
    if(part>1.5 && part<4.5){
      if(part>3.5)hinge(p,n,vec2(.085,.0),-leg.x-leg.y);
      if(part>2.5)hinge(p,n,vec2(.505,.0),leg.y);
      hinge(p,n,vec2(.94,.0),leg.x);
    }else{
      if(part>4.5){
        float swing=hand*gesture.y;
        if(part>5.5)hinge(p,n,vec2(1.123,-.007),.14-.19*swing);
        hinge(p,n,vec2(1.399,-.027),swing-.084);
      }
      if(part>.5 && part<1.5){
        float a=gesture.z;
        mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
        p.xz=m*(p.xz+vec2(0.,.053))-vec2(0.,.053);
        n.xz=m*n.xz;
      }
    }
    p.y+=gesture.x;
    p.x+=gesture.w;
  }
`
function walkerMaterial(depth=false) {
  const m=depth?new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}):
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader=motion+s.vertexShader
    if(depth){
      s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
        vec3 transformed=position, dummy=vec3(0.);
        walk(transformed,dummy);
      `)
    }else{
      s.vertexShader=s.vertexShader
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          vec3 posing=position;
          walk(posing,objectNormal);
        `).replace('#include <begin_vertex>','vec3 transformed=posing;')
        .replace('#include <color_vertex>',`
          #include <color_vertex>
          if(boneAndDye.y==1.)vColor.rgb=dye.rgb;
          if(boneAndDye.y==2.)vColor.rgb*=vec3(.45+dye.w);
          if(boneAndDye.y==3.)vColor.rgb*=vec3(.43+.6*dye.w);
          if(boneAndDye.y==4.)vColor.rgb*=vec3(.62+4.83*dye.w*dye.w);
          vColor.rgb*=.67+.33*smoothstep(.09,1.25,position.y);
        `)
    }
  }
  m.customProgramCacheKey=()=>depth?'promenade-z1':'promenade-d1'
  return m
}
// Solve both hip and knee so the weighted foot stays on the pavement. The
// swing foot lifts at toe-off and plants in front of the advancing pelvis.
function ik(phase,gait,bob){
  const u=(phase%1+1)%1
  const flight=clamp((u-.59)/.41)
  const z=u<.59?(u/.59-.5)*.714:.357*cos(flight*PI)
  const h=.855+bob-.144*gait*sin(PI*flight)
  const a=.435,b=.42
  const knee=-acos(clamp((h*h+z*z*gait*gait-a*a-b*b)/(2*a*b),-.99999,.99999))
  const hip=atan2(-z*gait,h)-atan2(b*sin(knee),a+b*cos(knee))
  return [hip,knee]
}
function sidewalk(scene,source,net,q,proxy) {
  const r=net.roads[4],rand=random(8825),rig=new T.Object3D()
  const walkers=[],outfits=[0x7c2926,0x3d5360,0xe0d6b9,0x517875,0x272d38,0x33445c,0x986032,0x687148,0x4b455d,0xbdb5a6].map(v=>new T.Color(v))
  const m=walkerMaterial(),z=walkerMaterial(true)
  const pool=Array.from({length:4},(_,i)=>{
    const g=i===3?combine(proxy,'Walk0'):combine(source,'Walk'+i)
    const cap=i===3?48:24
    const o=batch(scene,g,m,cap,'On foot '+i,q>0 && (i!==3||q>1))
    o.customDepthMaterial=z
    return {o,k:stream(g,'knee',cap,4),v:stream(g,'gesture',cap,4),c:stream(g,'dye',cap,4)}
  })
  function path(start,finish,left,right,n) {
    const pts=[]
    // Follow the local road surface, including the station's grade.
    const line=(s0,x0,s1,x1)=>{
      const steps=Math.ceil(hypot(s1-s0,x1-x0)/2)
      for(let i=0;i<steps;i++)pts.push(r.flat(mix(s0,s1,i/steps),mix(x0,x1,i/steps),.172))
    }
    line(start,left+2,start,right-2)
    line(start,right-2,start+2,right)
    line(start+2,right,finish-2,right)
    line(finish-2,right,finish,right-2)
    line(finish,right-2,finish,left+2)
    line(finish,left+2,finish-2,left)
    line(finish-2,left, start+2,left)
    line(start+2,left,start,left+2)
    const track=new T.CatmullRomCurve3(pts,true)
    track.arcLengthDivisions=pts.length*4
    const length=track.getLength()
    for(let j=0;j<n;j++){
      const scale=.898+.147*rand()
      walkers.push({track,length,dir:rand()>.5?1:-1,lead:rand()*38,scale,pace:.99+.54*rand(),shift:rand()*.31,
        cloth:outfits[Math.floor(rand()*outfits.length)],skin:rand(),model:(walkers.length+j)%3,
        distance:(j+.12+rand()*.73)*length/n,phase:rand(),pause:0,stride:1,period:8+rand()*37})
    }
  }
  path(338.81,421.2,-145.81,-85.93,13)
  path(438.65,521.05,-145.97,-85.97,13)
  path(338.73,421.17,-65.77,-8.71,11)
  path(438.73,521.17,-30.63,-8.51,9)
  // An occasional pause at the shopfront. Travellers continue their loops
  // out of sight on a cheap distance clock without skeletal updates.
  const p=new T.Vector3(),v=new T.Vector3(),look=new T.Vector3()
  const spots=new T.InstancedMesh(new T.PlaneGeometry(1.07,1.42).rotateX(-PI/2),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec2 shadowUv;void main(){shadowUv=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 shadowUv;void main(){
        float radius=dot(shadowUv,shadowUv);
        gl_FragColor=vec4(vec3(.009,.018,.021),.438*exp(-4.7*radius));
      }`
    }),48)
  spots.frustumCulled=false;spots.count=0;spots.name='Foot contact'
  spots.renderOrder=3
  scene.add(spots)
  let count=0
  const radius=[82,119,162,219][q]
  return {
    get total(){return count},
    update(cam,t,dt,day,rain,inside) {
      count=spots.count=0
      for(const o of pool)o.o.count=0
      const draw=cam.position.z< -1120&&cam.position.x<1230
      cam.getWorldDirection(look)
      for(const actor of walkers){
        actor.period-=dt
        if(actor.period<=0){
          actor.pause=2.14+2.61*rand()
          actor.period=13+31*rand()
        }
        actor.pause-=dt
        const speed=smooth(.55,.0,actor.pause)
        const delta=dt*actor.pace*speed*(1+rain*.24)
        actor.distance=(actor.distance+actor.length+actor.dir*delta)%actor.length
        actor.phase=(actor.phase+delta/(1.21*actor.scale))%1
        actor.stride=mix(actor.stride,speed,1-Math.exp(-dt*6))
        if(!draw)continue
        const u=actor.distance/actor.length
        actor.track.getPointAt(u,p)
        const dist=cam.position.distanceToSquared(p)
        const cap=radius*(day<.34?.8:1)
        if(dist>cap*cap)continue
        const forward=look.dot(v.subVectors(p,cam.position))
        if(dist>26*26&&forward<sqrt(dist)*.38&&(!inside||dist>71*71))continue
        const detail=[24,42,78,135][q]+(actor.high?2:-2)
        actor.high=dist<detail*detail&&(dist<21*21||forward>0||q>1)
        const pos=actor.track.getTangentAt(u,v).multiplyScalar(actor.dir)
        const side=actor.shift+.28
        p.x-=pos.z*side;p.z+=pos.x*side
        const {o,k,v:g,c}=pool[actor.high?actor.model:3],j=o.count++
        const phase=actor.phase
        const cycle=TAU*(phase-.057)
        const sway=cos(cycle)
        const w=actor.stride,bob=(-.021-.066*sway*sway)*w-.004
        const [a,b]=ik(phase,w,bob),[h,l]=ik(phase+.5,w,bob)
        const turn=(1-w)*.72*sin(1.6*t+actor.lead)+.081*sin(cycle)
        k.setXYZW(j,a,b,h,l)
        g.setXYZW(j,bob,-.41*w*sway,turn,sin(cycle)*.023*w)
        c.setXYZW(j,actor.cloth.r,actor.cloth.g,actor.cloth.b,actor.skin)
        rig.position.copy(p)
        rig.scale.setScalar(actor.scale)
        rig.rotation.set(0,-atan2(pos.x,-pos.z),.017*sin(cycle)*w)
        rig.updateMatrix()
        o.setMatrixAt(j,rig.matrix)
        if(q<3&&dist<62*62){
          rig.matrix.elements[13]+=.022
          rig.matrix.elements[9]=-pos.y*actor.scale
          spots.setMatrixAt(spots.count++,rig.matrix)
        }
        count++
      }
      upload(spots)
      for(const a of pool)upload(a.o)
    }
  }
}

// Loops are wholly outside the driving landmass and bridge piers. A launch
// leaves a pair of breaking crests; anchored sails only roll and swing.
function soundings(scene,source,q) {
  const rig=new T.Object3D()
  const hull=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.54,metalness:.081})
  hull.onBeforeCompile=s=>{
    s.vertexShader='attribute vec2 boneAndDye;\nvarying float lamp;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlamp=1.-step(.1,abs(boneAndDye.y-7.));')
    s.fragmentShader='varying float lamp;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=lamp;')
  }
  const boats=[0,1].map(i=>batch(scene,combine(source,'Ferry'+i),hull,14,'Roadstead '+i))
  const locations=vessels
  const wakes=batch(scene,new T.PlaneGeometry(22,54).rotateX(-PI*.5).translate(0,.159,30.6),
    new T.ShaderMaterial({transparent:true,depthWrite:false,
      uniforms:{t:{value:0},intensity:{value:1}},
      vertexShader:`varying vec2 localUV;
      void main(){localUV=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 localUV;
      uniform float t,intensity;
      void main(){
        vec2 q=vec2(2.*abs(localUV.x-.5),1.-localUV.y);
        float foam=sin(q.y*127.+t)*sin(q.x*56.-q.y*76.-t*2.);
        float a=1.-smoothstep(.029,.107+.061*q.y,abs(q.x-.143-.724*q.y+.023*foam));
        float b=1.-smoothstep(.073,.172+.54*q.y,q.x);
        float alpha=(a*.58+b*.37)*(1.-q.y)*(.81+foam*.28);
        gl_FragColor=vec4(vec3(.73,.84,.89)*intensity,alpha);
      }`}),6,'Wake')
  wakes.renderOrder=66
  const reach=[491,742,1041,1460][q]
  return (cam,t,day,rain)=>{
    hull.emissive.setRGB(.83,.58,.27).multiplyScalar(1-day)
    for(const o of [...boats,wakes])o.count=0
    for(const [x,z,rx,rz,index,speed,p] of locations){
      const a=t*speed+p
      const X=x+rx*sin(a),Z=z+rz*cos(a),dx=rx*cos(a),dz=-rz*sin(a)
      if((X-cam.position.x)**2+(Z-cam.position.z)**2>reach*reach)continue
      const yaw=index?p+.264*sin(t*.081):atan2(dx,-dz)
      const direction=boats[index]
      rig.position.set(X,0,Z);rig.rotation.set(0,-yaw,0)
      rig.scale.setScalar(index?1.024:1.44)
      if(!index){rig.updateMatrix();wakes.setMatrixAt(wakes.count++,rig.matrix)}
      rig.position.y=.11*sin(1.155*t+p)
      rig.rotation.set(.012*sin(1.23*t+p),-yaw,.035*sin(t*.831+p)*(.76+rain),'YXZ')
      rig.updateMatrix()
      direction.setMatrixAt(direction.count++,rig.matrix)
    }
    wakes.material.uniforms.t.value=t
    wakes.material.uniforms.intensity.value=.136+.747*day
    for(const o of [...boats,wakes])upload(o)
    return boats[0].count+boats[1].count
  }
}
function flock(scene,source,q){
  const rig=new T.Object3D(),rnd=random(712)
  const g=combine(source,'Gull')
  const phase=stream(g,'flap',48,1)
  const wings=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  wings.onBeforeCompile=s=>{
    s.vertexShader='attribute float flap;\nattribute vec2 boneAndDye;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float sweep=boneAndDye.x*flap;
        transformed.y+=sweep*pow(max(0.,abs(position.x)-.061),1.21);
        transformed.x*=1.-.14*abs(sweep);
      `)
  }
  const birds=batch(scene,g,wings,48,'Silver gulls')
  const flights=[[-57,-84,36,74],[-62,-658,41,111],[782,-1721,54,91],
    [764,934,45,106],[1599,-521,153,86],[97,180,41,94]]
  const members=Array.from({length:8},()=>[rnd()*2,rnd()*.6,rnd()*13-6,rnd()*34-17])
  return (cam,t,rain,day)=>{
    birds.count=0
    for(const [x,z,y,r] of flights){
      const reach=[220,342,518,731][q]
      if((x-cam.position.x)**2+(z-cam.position.z)**2>reach*reach)continue
      for(let i=0;i<(q===0?4:8);i++){
        const [a,b,c,d]=members[i]
        const u=t*(.098+.003*a)+b+z*.49
        const angle=u+.04*sin(t*.921+b)
        rig.position.set(x+(r+d)*sin(u),y+c+3.1*sin(u*2.5+a)-rain*3,z+(r+d)*cos(u))
        rig.rotation.set(.06*sin(t*.31+a),angle-PI/2,.112+.21*sin(t*.459+b),'YXZ')
        rig.scale.setScalar(.943+.11*a)
        rig.updateMatrix()
        const j=birds.count++
        phase.setX(j,.74*sin(t*(12.1+b)+a)*smooth(.03,.58,sin(t*.768+7*a))-.043)
        birds.setMatrixAt(j,rig.matrix)
      }
    }
    upload(birds)
    return birds.count
  }
}
export async function life(scene,net,quality) {
  const [{scene:source},{scene:proxy}]=await Promise.all([inhabitants,walkingProxy].map(bytes=>new GLTFLoader().parseAsync(bytes.buffer,'')))
  const walk=sidewalk(scene,source,net,quality,proxy)
  const ships=soundings(scene,source,quality),flight=flock(scene,source,quality)
  const stats={people:0,boats:0,gulls:0}
  return {stats,update(cam,t,dt,day,rain,inside) {
    walk.update(cam,t,dt,day,rain,inside)
    stats.people=walk.total
    stats.boats=ships(cam,t,day,rain)
    stats.gulls=flight(cam,t,rain,day)
  }}
}

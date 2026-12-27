import * as T from 'three'
import { lampAnchors } from './luminous.js'
import { roadMist } from './wake.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import neighbours from '../assets/neighbours_close_ao.glb'
import distant from '../assets/neighbours_lod.glb'
import { shade } from './vehicle.js'
import { smooth,clamp } from './route.js'

// Mixed surfaces are packed in a single geometry per silhouette. The instance
// matrix, wheel phase, switches and paint can change without rebuilding geometry.
const paints=[0xf3efe6,0x30506a,0x777979,0x939ea5,0xceccc1,0x354c48,0x721e24,0x272933,0x1e2938,0xa99d8e,0x476576,0x393638].map(h=>new T.Color(h))
const taxi=new T.Color(0xe4a82e)
const heights=[.345,.348,.397,.361,.317]
const wheelbases=[1.332,1.448,1.443,1.548,1.241]
function pack(group,index,capacity) {
  const pos=[],norm=[],tint=[],data=[],ids=[],uvAO=[]
  group.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry,mat=o.material,name=mat.name
    const p=g.attributes.position,v=g.attributes.normal
    const code=({Paint:1,Tail:2,Brake:3,Head:4,Signal:5,Alloy:6,Tire:7,Glass:8,Plate:9,Rooflight:10,Reflector:11})[name]||0
    const start=pos.length/3,ao=g.attributes._visibility
    // Each plate panel is independent of its curved bumper. Measure both
    // ends: the bonnet and the tail never have quite the same height.
    const bounds=[new T.Box2(),new T.Box2()]
    if(code===9)for(let i=0;i<p.count;i++)
      bounds[+(p.getZ(i)>0)].expandByPoint(new T.Vector2(p.getX(i),p.getY(i)))
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      pos.push(x,y,z)
      norm.push(v.getX(i),v.getY(i),v.getZ(i))
      let u=0,w=0
      if(code===9){
        const b=bounds[+(z>0)]
        u=(x-b.min.x)/Math.max(.01,b.max.x-b.min.x)
        if(z<0)u=1-u
        w=(y-b.min.y)/Math.max(.01,b.max.y-b.min.y)
      }
      uvAO.push(u,w,ao?ao.getX(i):1.)
      const k=.56+.44*smooth(.011,.54,y)
      if(code===1)tint.push(k,k,k)
      else tint.push(mat.color.r*k,mat.color.g*k,mat.color.b*k)
      data.push(code,clamp(mat.metalness,.035,.74),Math.max(.146,mat.roughness),code===6?Math.sign(z)*wheelbases[index]:0)
    }
    const n=g.index?.count??p.count
    for(let i=0;i<n;i++)ids.push(start+(g.index?g.index.getX(i):i))
  })
  const geo=new T.BufferGeometry()
  geo.setIndex(ids)
  for(const [name,list,count] of [['position',pos,3],['normal',norm,3],['color',tint,3],['surface',data,4],['detail',uvAO,3]])
    geo.setAttribute(name,new T.Float32BufferAttribute(list,count))
  const dyn=(n)=>new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('enamel',dyn(3))
  geo.setAttribute('switches',dyn(4))
  geo.setAttribute('axleR',dyn(3))
  return geo
}
// Plates are stable across simulation distance and pool reorderings.
// The front and back share an identifier, with opposite texture axes.
function registrations() {
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const g=c.getContext('2d')
  for(let i=0;i<128;i++){
    const x=(i%8)*128,y=(i>>3)*32
    g.fillStyle='#171d23';g.fillRect(x,y,128,32)
    g.fillStyle=i%8===2?'#f7d572':'#ece7d9';g.fillRect(x+4,y+2,120,28)
    g.fillStyle='#234168';g.fillRect(x+4,y+2,11,28)
    g.fillStyle='#aacedf';g.fillRect(x+7,y+8,5,5)
    g.fillStyle='#10191e';g.textAlign='center'
    g.font='900 26px Arial'
    const label='CHMEKTBZ'[i%8]+'AOSVWLDK'[(i*19>>3)%8]+' '+(1287+(i*2411)%8651)
    g.fillText(label,x+69,y+26,97)
  }
  const t=new T.CanvasTexture(c)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=2
  return t
}
function coachwork() {
  const plates=registrations()
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.34,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.uniforms.coastPlate={value:plates}
    s.vertexShader=`
      attribute vec4 surface, switches;
      attribute vec3 enamel;
      attribute vec3 axleR, detail;
      varying vec4 badge;
      varying vec2 finish;
      varying vec3 lumens;
    `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      finish=surface.yz;
      float code=surface.x;
      lumens=vec3(0.);
      badge=vec4(-1.,-1.,detail.z,0.);
      if(code==1.) {
        vColor.rgb*=enamel;
        finish=vec2(.38,.243);
      } else if(code==2.) lumens=vec3(1.,.004,.001)*(.37+switches.x*1.62+switches.y*1.37);
      else if(code==3.) lumens=vec3(1.,.015,.006)*switches.y*7.7;
      else if(code==4.) lumens=vec3(1.,.92,.79)*switches.x*6.3;
      else if(code==5.) {
        vColor.rgb*=.12;
        if(sign(position.x)==switches.z)lumens=vec3(3.8,.95,.012);
      } else if(code==6.) {
        vec2 q=position.yz-vec2(axleR.x,surface.w);
        float a=switches.w;
        transformed.yz+=mat2(cos(a),sin(a),-sin(a),cos(a))*q-q;
      } else if(code==8.) {
        vColor.rgb*=.61;
        finish=vec2(.254,.135);
      } else if(code==9.) {
        badge.xy=(vec2(mod(axleR.y,8.),15.-floor(axleR.y/8.))+.018+.964*detail.xy)/vec2(8.,16.);
        badge.w=switches.x;
        finish=vec2(.028,.51);
      } else if(code==10.) {
        if(axleR.z<.5)transformed.y-=.4;
        lumens=vec3(1.,.65,.12)*(.231+switches.x);
      } else if(code==11.) {
        lumens=vec3(.42,.011,.003)*switches.x;
      }
    `)
    // The shared cone models a pair of lamps. Recover the vertical cut-off
    // on upright vehicle surfaces and distribute the peak flux of the
    // two emitters. Keep the road, sun and tail LEDs independent.
    const spot=T.ShaderChunk.lights_fragment_begin.replace(
      'getSpotLightInfo( spotLight, geometryPosition, directLight );',`
        getSpotLightInfo( spotLight, geometryPosition, directLight );
        {
          float beamY=dot(directLight.direction-spotLight.direction,viewMatrix[1].xyz);
          float shield=spotLight.distance>90.?1.:.07+.93*smoothstep(-.086,-.043,beamY);
          directLight.color*=shield/(1.+directLight.color.r*.632);
        }
      `)
    s.fragmentShader=`uniform sampler2D coastPlate;varying vec4 badge;varying vec2 finish;varying vec3 lumens;\n`+s.fragmentShader
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=finish.x;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=finish.y;')
      .replace('#include <lights_fragment_begin>',spot)
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        if(badge.x>=0.) {
          vec3 plate=texture2D(coastPlate,badge.xy).rgb;
          diffuseColor.rgb=plate*.88;
          totalEmissiveRadiance+=plate*.122*badge.w;
        }
      `)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=lumens;')
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=mix(.21,1.,badge.z);
        reflectedLight.indirectSpecular*=mix(.39,1.,badge.z);
      `)
  }
  m.customProgramCacheKey=()=> 'harbour-traffic-v2'
  return m
}
function inst(scene,g,m,count,name){
  const batch=new T.InstancedMesh(g,m,count)
  batch.name=name
  batch.count=0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.frustumCulled=false
  batch.userData.mirror=true
  batch.layers.enable(2)
  scene.add(batch)
  return batch
}
function emit(batch){
  batch.visible=batch.count>0
  if(!batch.visible)return
  const send=a=>{
    a.clearUpdateRanges()
    a.addUpdateRange(0,batch.count*a.itemSize)
    a.needsUpdate=true
  }
  send(batch.instanceMatrix)
  for(const a of Object.values(batch.geometry.attributes))if(a.isInstancedBufferAttribute)send(a)
  if(batch.instanceColor)send(batch.instanceColor)
}
// A tapered pool per pair of headlamps. Only nearby rays are needed on the pavement.
function spill(scene,count) {
  const surface=new T.PlaneGeometry(4.6,10).rotateX(-Math.PI*.5).translate(0,.047,-6.5)
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 st;
    void main(){ st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 st;
    void main(){
      vec2 p=st-.5;
      float r=abs(abs(p.x)-.149);
      float falloff=(1.-smoothstep(.15,.5,abs(p.y)))*(1.-smoothstep(.031,.31,r));
      gl_FragColor=vec4(.96,.83,.59,falloff*.115*(1.-st.y));
    }`
  })
  const o=inst(scene,surface,m,count,'Traffic headlight pools')
  o.renderOrder=2
  return o
}
export async function motorpool(scene,net,quality,lightsOnRoad) {
  const [source,lod]=await Promise.all([neighbours,distant].map(async data=>(await new GLTFLoader().parseAsync(data.buffer,'')).scene))
  const count=[23,36,56,92][quality],radius=[172,233,292,352][quality]
  const anchors=Array.from({length:5},(_,i)=>lampAnchors(source.getObjectByName('Local'+i)))
  const material=coachwork()
  const groups=Array.from({length:5},(_,i)=>{
    const o=inst(scene,pack(source.getObjectByName('Local'+i),i,count),material,count,'Coast fleet '+i)
    o.castShadow=quality>0
    o.receiveShadow=quality>0
    return o
  })
  // Only near silhouettes enter the directional shadow pass. Far vehicles
  // keep the live lights and wheel contact, on a separate decimated mesh.
  const proxies=groups.map((_,i)=>{
    const o=inst(scene,pack(lod.getObjectByName('Local'+i),i,count),material,count,'Traffic LOD '+i)
    o.receiveShadow=quality>1
    return o
  })
  const ao=shade(), shadows=inst(scene,ao.geometry.clone().translate(0,.042,0),ao.material,count,'Traffic contact')
  shadows.renderOrder=1
  const beams=spill(scene,count)
  const mist=roadMist(scene,quality)
  const pose=new T.Object3D(),candidates=[]
  const all=[...groups,...proxies,shadows,beams]
  const look=new T.Vector3(),rear=new T.Vector3()
  let drawn=0,detail=0,total=0
  const range=[36,57,98,194][quality]
  function update(sim,cam,day,rain,parked=[],view=0,car,full=false,wet=rain) {
    mist?.start(sim.time+sim.remainder,day,car.sys.lights)
    cam.getWorldDirection(look)
    const cone=Math.cos(Math.atan(Math.tan(cam.fov*Math.PI/360)*cam.aspect)+.12)
    rear.set(0,0,1).applyQuaternion(car.root.quaternion)
    const both=car.sys.inside&&!car.sys.noMirror
    for(const o of all)o.count=0
    candidates.length=0
    const list=c=>{
      const dx=cam.position.x-c.p.wx,dz=cam.position.z-c.p.wz
      c.distanceSq=dx*dx+dz*dz
      // A van stopped immediately behind a player can contain an external
      // chase camera. Never submit its interior to that camera.
      if((view===0||view===1||view===4)&&c.distanceSq<3.34**2)return
      if(c.distanceSq>=radius*radius)return
      if(!full&&c.distanceSq>44*44){
        // Keep cars that can appear in either the front or rear frustum.
        // Empty side streets don't need to be drawn just for a specular probe.
        const r=Math.sqrt(c.distanceSq)
        if(-dx*look.x-dz*look.z<r*cone-6 &&
           (!both||-dx*rear.x-dz*rear.z<r*.48-6))return
      }
      candidates.push(c)
    }
    for(const c of sim.visible)list(c)
    for(const c of parked)list(c)
    candidates.sort((a,b)=>a.distanceSq-b.distanceSq)
    total=candidates.length
    detail=drawn=0
    for(const c of candidates){
      if(drawn>=count)break
      const p=c.p
      const type=c.type===5?1:c.type
      const lamp=(!c.parked&&(day<.64||rain>.15||net.roads[p.road].depth(p.s)>-6))?1:0
      const isBlink=c.indicator&&(sim.time+c.flash)%.74<.38
      const zone=range+(c.closeLOD?6:-5)
      const hi=c.closeLOD=full||c.distanceSq<zone*zone
      const batch=hi?groups[type]:proxies[type],i=batch.count++,g=batch.geometry.attributes
      if(hi)detail++
      const ds=c.parked?0:c.v*sim.remainder
      pose.position.set(p.wx+Math.sin(p.heading)*ds,p.y+.021+p.grade*ds,p.wz-Math.cos(p.heading)*ds)
      pose.rotation.set(Math.atan(p.grade),-p.heading,Math.atan(p.bank),'YXZ')
      pose.updateMatrix()
      batch.setMatrixAt(i,pose.matrix)
      const paint=c.type===5?taxi:paints[c.tint]
      const tunnel=net.roads[p.road].depth(p.s)>1?.41:1
      if(mist&&wet>.084&&tunnel===1)mist.put(c,pose.matrix,wheelbases[type],wet)
      g.enamel.setXYZ(i,paint.r*tunnel,paint.g*tunnel,paint.b*tunnel)
      g.switches.setXYZW(i,lamp,c.braking?1:0,isBlink?c.indicator:0,-((c.travel+ds)/heights[type])%6.283185)
      g.axleR.setXYZ(i,heights[type],c.id%128,c.type===5?1:0)
      if(c.distanceSq<151*151)shadows.setMatrixAt(shadows.count++,pose.matrix)
      if(lamp&&c.distanceSq<141**2)lightsOnRoad.traffic(pose.matrix,anchors[type],c.braking,isBlink?c.indicator:0,tunnel===1)
      if(lamp&&c.distanceSq<86**2)beams.setMatrixAt(beams.count++,pose.matrix)
      drawn++
    }
    mist?.end()
    for(const o of all)emit(o)
  }
  return {update,get spray(){return mist?.count||0},get drawn(){return drawn},get detail(){return detail},get candidates(){return total},
    get proxyTriangles(){return proxies.map(g=>g.geometry.index.count/3)},get triangles(){return groups.map(g=>g.geometry.index.count/3)}}
}

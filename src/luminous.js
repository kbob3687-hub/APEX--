import * as T from 'three'
import {smooth} from './route.js'

// Sample the outer light bars of the imported GLB after the modelling pass.
// Even distant instances use the high model's registered lamp positions.
export function lampAnchors(group){
  const front=new T.Box3(),rear=new T.Box3(),v=new T.Vector3()
  group.traverse(o=>{
    if(!o.isMesh)return
    const name=o.material.name
    if(name!=='Head'&&name!=='Tail')return
    const p=o.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      if(p.getX(i)<.385)continue
      v.fromBufferAttribute(p,i)
      const target=name==='Head'?front:rear
    target.expandByPoint(v)
    }
  })
  if(rear.isEmpty()||front.isEmpty())throw Error('Missing light geometry for '+group.name)
  const f=front.getCenter(new T.Vector3()),b=rear.getCenter(new T.Vector3())
  // The apparent source is at the outer face of the cover, not at the bulb.
  f.z=front.min.z-.026
  b.z=rear.max.z+.032
  return [f,b]
}

// Subpixel emitters can disappear entirely between samples in the wet
// mirror. Give each LED an anisotropic source footprint in that pass only.
// Depth testing, horizon clipping, puddle coverage, breakup and Fresnel are
// all still handled by the real mirror camera and the asphalt's BRDF.
export const wetSources=5
function bank(scene,wet,n) {
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  const attr=(key,s)=>{
    const b=new T.InstancedBufferAttribute(new Float32Array(n*s),s).setUsage(T.DynamicDrawUsage)
    g.setAttribute(key,b)
    return b
  }
  const emit=attr('emit',4),energy=attr('energy',3)
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    defines:wet?{WET_REFLECTION:1}:{},
    vertexShader:`attribute vec4 emit;
    attribute vec3 energy;
    varying vec3 flux;
    varying vec2 uvLens;
    void main(){
      vec4 eye=viewMatrix*vec4(emit.xyz,1.);
      uvLens=position.xy;
      float z=max(.1,-eye.z);
      float r=emit.w;
      #ifdef WET_REFLECTION
        float cone=.114*r+.023*min(z,56.);
        float longEdge=min(3.8,cone*2.57+.246*r);
        vec2 v=normalize(viewMatrix[1].xy+vec2(.0001));
        eye.xy+=cone*position.x*vec2(v.y,-v.x)+longEdge*position.y*v;
        flux=energy/(1.+.0018*z*z);
      #else
        float cone=.134*r+.018*min(z,68.);
        eye.xy+=cone*position.xy;
        flux=energy*(1.-smoothstep(54.,135.,z));
      #endif
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying vec3 flux; varying vec2 uvLens;
    void main(){
      float square=dot(uvLens,uvLens);
      float edge=max(0.,1.-square);
      #ifdef WET_REFLECTION
        float core=1./(1.+square*7.6);
        gl_FragColor=vec4(flux,edge*edge*core*core);
      #else
        float glow=.59*exp(-square*86.)+.193*exp(-square*12.)+.105*edge*edge;
        gl_FragColor=vec4(flux,glow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      #endif
    }`,
  })
  const mesh=new T.Mesh(g,m)
  mesh.name=wet?'Wet reflections / lenses':'Lamp mist'
  mesh.visible=false
  mesh.renderOrder=5
  mesh.frustumCulled=false
  if(wet)mesh.layers.set(wetSources)
  scene.add(mesh)
  let i=0
  return {
    clear(){i=0},
    put(v,r,c,k){
      if(i>=n||k<.0001)return
      emit.setXYZW(i,v.x,v.y,v.z,r)
      energy.setXYZ(i,c.r*k,c.g*k,c.b*k)
      i++
    },
    finish(){
      mesh.visible=i>0
      g.instanceCount=i
      if(i>0)for(const buf of [emit,energy]){
        buf.clearUpdateRanges()
        buf.addUpdateRange(0,i*buf.itemSize)
        buf.needsUpdate=true
      }
      return i
    }
  }
}

export function luminous(scene,q){
  const reflection=q?bank(scene,true,[0,62,108,168][q]):null
  const scatter=bank(scene,false,[22,42,72,114][q])
  const head=new T.Color(1,.914,.793),tail=new T.Color(1,.009,.003),turn=new T.Color(1,.269,.016)
  const v=new T.Vector3(),look=new T.Vector3(),axis=new T.Vector3()
  let eye,film=0,fog=0
  const stats={rendered:0,mirror:0,signal:0}
  function front(p,nx,nz){
    const x=eye.x-p.x,z=eye.z-p.z,dist=Math.sqrt(x*x+z*z)
    if(dist>141||dist<1.96||look.x*x+look.z*z>-.13*dist)return 0
    const facing=(nx*x+nz*z)/dist
    return smooth(.15,.86,facing)*smooth(137,90,dist)
  }
  return {
    stats,
    start(cam,wet,rain,day,cover,enabled){
      eye=cam.position
      cam.getWorldDirection(look)
      scatter.clear()
      reflection?.clear()
      const dark=1-day
      film=reflection&&wet>.025?(1-.826*day)*(1-.971*cover):0
      fog=.13+dark*.38+rain*(.246+dark*.52)*(1-cover)
      if(!enabled)fog=film=0
      stats.signal=0
    },
    traffic(matrix,lights,braking,blink,watery){
      if(!fog)return
      const t=matrix.elements
      for(let end=0;end<2;end++){
        axis.set(t[8],t[9],t[10]).multiplyScalar(end===0?-1:1)
        v.copy(lights[end]).setX(0).applyMatrix4(matrix)
        const weight=front(v,axis.x,axis.z)
        if(!weight)continue
        for(let side of [-1,1]){
          const led=side===blink
          const power=(end===0?2.34:braking?1.65:.571)*weight
          const colour=led?turn:end===0?head:tail
          v.copy(lights[end])
          v.x*=side
          v.applyMatrix4(matrix)
          scatter.put(v,1.53,colour,power*fog*(end===0?.845:.639))
          if(film&&watery)reflection.put(v,1.22,colour,power*film*8.14)
        }
      }
    },
    signal({b,normal,r},colour){
      if(!film)return
      const k=front(b,normal.x,normal.z)
      if(k>0){
        v.copy(b).addScaledVector(normal,.107)
        reflection.put(v,1.71*r,colour,film*k*13.71)
        stats.signal++
      }
    },
    finish(){
      stats.mirror=reflection?.finish()??0
      stats.rendered=scatter.finish()
    }
  }
}

import * as T from 'three'
import {random,smooth} from './route.js'

// One bounded instanced draw behind moving traffic. Store immutable launch
// conditions per drop; gravity, drag and widening are evaluated on the GPU.
// Model Z points rearwards. The shared root follows road bank and grade.
export function roadMist(scene,q) {
  if(!q)return null
  const limit=[0,7,13,19][q],n=[0,70,114,162][q],rng=random(17521)
  const p=[],v=[],idx=[],corners=[[-1,-1],[1,-1],[-1,1],[1,1]]
  for(let i=0;i<n;i++){
    const wind=(i%2===0?-1:1)*(.19+.81*rng()),elev=.22+rng()*.77,phase=rng()
    const soft=i<n*.43
    for(const [x,y] of corners){
      p.push(x,y,soft?1:0)
      v.push(wind,elev,phase)
    }
    const j=i*4
    idx.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geom.setAttribute('launch',new T.Float32BufferAttribute(v,3))
  geom.setIndex(idx)
  const cloud=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  geom.setAttribute('plume',cloud)
  const amount={value:new T.Vector3()}
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{light:amount},
    vertexShader:`attribute vec4 plume;
      attribute vec3 launch;
      uniform vec3 light;
      varying vec2 point;
      varying vec4 mist;
      void main(){
        float soft=position.z;
        float dia=launch.y;
        float t=fract(launch.z+plume.w+light.x*(1.88+dia*.69+plume.y*.021));
        float speed=clamp(plume.y*.036,.17,1.18);
        float lift=(1.+speed)*(.52+dia*1.57);
        float path=(.135+.513*dia+.108*soft)*t;
        float side=launch.x;
        float z=plume.x+.52+path*plume.y*(.75-.27*path);
        float x=sign(side)*.789+side*path*(.98+.54*dia);
        float h=.035+max(0.,path*(lift-4.90*path))*(.532+speed*.536);
        vec4 eye=viewMatrix*instanceMatrix*vec4(x,h,z,1.);
        float veil=(1.-t*t)*smoothstep(.01,.22,t)*plume.z;
        float pool=exp(-.064*abs(eye.z));
        vec3 tint=mix(vec3(.034,.058,.095),vec3(.47,.56,.65),light.y);
        tint+=vec3(.93,.82,.74)*light.z*pool;
        // Tail and stop lamps scatter into a short crimson fringe.
        float stop=max(0.,plume.w-1.);
        tint+=vec3(.194,.004,.0017)*(.38+stop)*exp(-3.41*t)*(1.-light.y*.71);
        mist=vec4(tint,veil*mix(.489,.145,soft)*smoothstep(.74,3.07,-eye.z));
        point=position.xy;
        vec2 size=mix(vec2(.009,.022)*(.68+dia),vec2(.38,.231)*(.673+1.72*t),soft);
        eye.xy+=point*size;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec2 point;varying vec4 mist;
      void main(){
        float r=max(0.,1.-dot(point,point));
        gl_FragColor=vec4(mist.rgb,mist.a*r*r);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.InstancedMesh(geom,mat,limit)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name='Tyre mist'
  mesh.count=0
  mesh.visible=false
  mesh.renderOrder=6
  mesh.frustumCulled=false
  scene.add(mesh)
  return {
    start(clock,day,lights){mesh.count=0;amount.value.set(clock%900,day,lights?1:0)},
    put(c,pose,axle,film){
      if(mesh.count>=limit||c.parked||c.v<=3.32||c.distanceSq>=58**2||film<.096)return
      const amount=smooth(3.32,14.37,c.v)*smooth(58,31,Math.sqrt(c.distanceSq))*smooth(.096,.97,film)
      if(amount<.008)return
      const k=mesh.count++
      cloud.setXYZW(k,axle,c.v,amount,((c.id*37)%137)/137+(c.braking?1:0))
      mesh.setMatrixAt(k,pose)
    },
    end(){
      mesh.visible=mesh.count>0
      if(!mesh.visible)return
      mesh.instanceMatrix.needsUpdate=true
      cloud.needsUpdate=true
    },
    get count(){return mesh.count},
  }
}

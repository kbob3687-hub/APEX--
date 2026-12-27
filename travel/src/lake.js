import * as T from 'three'
import {visits,fixed,colour} from './graphics.js'
import {clamp} from './region.js'

// One shared planar target is sufficient. From the reachable roads, only
// one of the two separate lake basins can fill the foreground at once.
export function lakes(ctx) {
  const {scene,renderer,config,climate,map,q}=ctx
  const width=config.water
  const target=new T.WebGLRenderTarget(width,Math.round(width*.61),{
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true})
  const oblique=new T.PerspectiveCamera(56,1.78,4,57000)
  oblique.layers.set(3)
  const proj=new T.Matrix4
  const u={...climate.u,pond:{value:target.texture},vp:{value:proj},wave:{value:climate.sky.uniforms.ripples.value},heightHere:{value:-300}}
  const mat=new T.ShaderMaterial({
    uniforms:u,
    vertexShader:`
      varying vec3 w;
      varying vec4 screen;
      uniform mat4 vp;
      void main(){
        w=position;
        screen=vp*vec4(position,1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
    uniform sampler2D pond,wave;
    uniform float time,day,rain,cloud,night,irradiance,heightHere;
    uniform vec3 sunXYZ,lightTint,air;
    varying vec3 w;
    varying vec4 screen;
    void main(){
      vec3 dir=cameraPosition-w;
      float d=length(dir);dir/=d;
      float fade=1.-smoothstep(80.,2800.,d);
      vec2 p=w.xz;
      vec2 a=texture2D(wave,p*vec2(.017,.042)+time*vec2(.0027,.0031)).rg;
      vec2 b=texture2D(wave,p.yx*vec2(.136,.067)-time*vec2(.009,.003)).gr;
      vec2 c=texture2D(wave,p*vec2(.00092,.0024)+time*.00064).rg;
      vec2 delta=((a-.5)*.55+(b-.5)*.72+(c-.5)*.24)*(.78+rain*2.1);
      vec3 n=normalize(vec3(delta.x*.21,1.,delta.y*.41));
      vec3 sky=reflect(-dir,n);
      float f=.026+.84*pow(1.-clamp(dot(n,dir),.0,1.),4.5);
      vec3 calm=mix(vec3(.006,.038,.071),vec3(.028,.117,.137),a.g);
      calm*=.19+.82*day;
      float ruffles=texture2D(wave,p*vec2(.00046,.00132)+vec2(time*.000135,0.)).b;
      float sparkle=pow(max(0.,dot(sky,sunXYZ)),630.);
      vec3 glaze=lightTint*irradiance*2.4*sparkle;
      float valid=1.-step(1.,abs(w.y-heightHere));
      vec2 sampleUV=.5+.5*screen.xy/max(.001,screen.w);
      sampleUV+=delta*vec2(.029,.13)*mix(.24,1.,fade);
      vec3 bounced=texture2D(pond,clamp(sampleUV,.001,.999)).rgb;
      float mask=valid*step(.0,screen.w)*smoothstep(-.02,.02,min(min(sampleUV.x,sampleUV.y),min(1.-sampleUV.x,1.-sampleUV.y)));
      vec3 skyTint=air*vec3(.42,.595,.63)*mix(.55,.91,c.g);
      vec3 reflection=mix(skyTint,bounced,mask);
      vec3 rgb=mix(calm*(.722+ruffles*.58),reflection*vec3(.633,.771,.835),f*(.422+.335*fade+.093*c.g))+glaze;
      rgb*=.811+.286*ruffles+.198*(c.r-.50);
      rgb=mix(rgb,air*.43,1.-exp(-d*(.000052+.00022*cloud)));
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  for(const lake of map.water){
    const pts=lake.rings.map(r=>r.slice(0,-1).map(p=>new T.Vector2(p.x,p.z)))
    const tris=T.ShapeUtils.triangulateShape(pts[0],pts.slice(1))
    const data=pts.flatMap(a=>a.flatMap(p=>[p.x,lake.level,p.y]))
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(data,3))
    g.setIndex(tris.flatMap(([i,j,k])=>[i,k,j]))
    g.computeBoundingSphere()
    const surf=fixed(new T.Mesh(g,mat),lake.level<900?'河口湖':'山中湖')
    surf.renderOrder=7
    surf.layers.enable(2);scene.add(surf)
    lake.surface=surf
  }
  let elapsed=1,frames=0
  let prev=new T.Vector3,last=new T.Vector3,targetV=new T.Vector3
  function draw(camera,dt,force=false){
    const p=camera.position
    const water=map.water.find(l=>{
      const b=l.bounds
      return p.x>b.x0-2900&&p.x<b.x1+2600&&p.z>b.z0-3100&&p.z<b.z1+2900
    })
    elapsed+=dt
    if(!water){u.heightHere.value=-100;return false}
    const hei=water.level
    camera.getWorldDirection(targetV)
    if(!force&&elapsed<1/[5,10,18,29][q]&&u.heightHere.value===hei&&last.distanceToSquared(p)<126&&targetV.dot(prev)>.992)return false
    u.heightHere.value=hei
    prev.copy(targetV);last.copy(p);elapsed=0
    oblique.fov=Math.min(98,camera.fov*1.13)
    oblique.aspect=camera.aspect
    oblique.position.copy(p);oblique.position.y=hei*2-p.y
    oblique.up.set(0,1,0).applyQuaternion(camera.quaternion)
    oblique.up.y*=-1
    targetV.y*=-1
    oblique.lookAt(targetV.add(oblique.position))
    oblique.updateProjectionMatrix()
    oblique.updateMatrixWorld()
    proj.multiplyMatrices(oblique.projectionMatrix,oblique.matrixWorldInverse)
    const saved=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate
    const pos=climate.sky.sky.position
    try{
      u.mirrorLevel.value=hei
      renderer.shadowMap.needsUpdate=false
      pos.copy(oblique.position)
      renderer.setRenderTarget(target)
      renderer.render(scene,oblique);frames++
    }finally{
      pos.copy(p)
      renderer.setRenderTarget(saved)
      renderer.shadowMap.needsUpdate=shadow;u.mirrorLevel.value=-900
    }
    return true
  }
  return {draw,get frames(){return frames}}
}

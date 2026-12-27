import * as T from 'three'
import {layers} from './graphics.js'

// Sample direct sky, trees and façades around the driver. Only the specular
// environment is replaced; Three's GGX, sun, indirect diffuse and shadowing
// still run exactly once. The capture layer cannot see a sampling car.
function reflect(material,probe,kind,size){
  const old=material.onBeforeCompile.bind(material)
  const glass=kind==='glass',fleet=kind==='passing'
  material.customProgramCacheKey=()=>('fuji-'+kind+'-'+size)
  material.onBeforeCompile=(sh,r)=>{
    old(sh,r)
    sh.uniforms.neighbourhood=probe.tex
    sh.uniforms.localLight=probe.power
    sh.uniforms.airWet=probe.wet
    const paint=kind==='enamel'
    sh.fragmentShader=`
      uniform samplerCube neighbourhood;
      uniform float localLight,airWet;
      vec3 reflectTown(vec3 ray,float level){
        return textureLod(neighbourhood,ray,level).rgb;
      }
    `+sh.fragmentShader.replace('#include <lights_fragment_maps>',`
      #include <lights_fragment_maps>
      #ifdef USE_ENVMAP
        vec3 bounce=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float gloss=1.-smoothstep(.278,.63,material.roughness);
        float mixProbe=localLight*gloss;
        ${fleet?'mixProbe*=.64*(1.-smoothstep(8.,42.,length(vViewPosition)));':''}
        if(mixProbe>.003){
          // Two lobes with different angular widths. Clamp the tiny solar disc
          // in the cube. The directional light supplies its real specular peak.
          float lod=clamp(log2(max(1.,${size.toFixed(1)}*material.roughness*material.roughness*.617)),0.,4.75);
          vec3 broad=min(reflectTown(bounce,lod),vec3(5.32));
          radiance=mix(radiance,broad*${glass?'1.18':fleet?'.81':'.937'},mixProbe*${glass?'.965':'.862'});
          #ifdef USE_CLEARCOAT
            float clearLod=clamp(log2(max(1.,${size.toFixed(1)}*material.clearcoatRoughness*material.clearcoatRoughness*.68)),0.,2.);
            vec3 sheen=min(reflectTown(bounce,clearLod),vec3(8.1));
            clearcoatRadiance=mix(clearcoatRadiance,sheen*1.34,mixProbe*.959);
          #endif
        }
      #endif`)
    if(paint){
      sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb*=vec3(.772,.777,.799);
        float facing=abs(dot(normalize(vViewPosition),normalize(vNormal)));
        diffuseColor.rgb*=.842+.158*smoothstep(.095,.825,facing);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.157,.37*airWet);`)
    }
  }
  material.needsUpdate=true
}
export function bodywork(ctx){
  const {config,car,renderer,scene,climate,q}=ctx
  const w=config.probe
  const paint=car.materials.Paint
  paint.metalness=.702;paint.roughness=.236
  paint.clearcoatRoughness=.086
  const glass=new Set
  car.root.traverse(o=>{
    if(!o.isMesh||o.material?.name!=='Glass')return
    glass.add(o.material)
  })
  for(const mat of glass){
    mat.color.setHex(0x0d1518)
    mat.roughness=.085;mat.metalness=.224
  }
  const fallback={draw:()=>0,faces:0}
  if(!w||!renderer.extensions.has('EXT_color_buffer_float'))return fallback
  const cube=new T.WebGLCubeRenderTarget(w,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    magFilter:T.LinearFilter,depthBuffer:true
  })
  cube.texture.name='富士 • 车身环境'
  const camera=new T.CubeCamera(.185,q>=3?55000:q>1?520:211,cube)
  camera.layers.set(layers.paint)
  camera.coordinateSystem=renderer.coordinateSystem
  camera.updateCoordinateSystem()
  const light={power:{value:0},tex:{value:cube.texture},wet:climate.u.wet}
  reflect(paint,light,'enamel',w)
  for(const mat of glass)reflect(mat,light,'glass',w)
  const traffic=scene.getObjectByName('Coast fleet 0')
  if(traffic)reflect(traffic.material,light,'passing',w)
  let lapse=0,age=0,faces=0,step=0,remaining=0,active=false
  const start=new T.Vector3(1e8,1e8,1e8),lastSky=new T.Vector3()
  const order=[0,4,1,5,2,3]
  const speed=[0,21,38,64][q],spacing=[0,2.5,1.63,.89][q]
  function draw(dt,force,conflict){
    if(!car.root.visible){active=false;return 0}
    const now=car.root.position
    age+=dt;lapse+=dt
    // Realign all faces after a jump, light change or a switch from the cab.
    const cut=force||!active||start.distanceToSquared(now)>46*46
    active=true
    if(cut||!remaining&&(start.distanceToSquared(now)>spacing*spacing||age>1.04)){
      remaining=6;age=0;step=0
      start.copy(now)
    }
    if(!remaining||!cut&&(lapse*speed<1||conflict&&lapse*speed<2))return 0
    const n=cut?6:Math.min(remaining,q>1?2:1,Math.max(1,Math.floor(lapse*speed)))
    lapse=cut?0:Math.max(0,Math.min(.88/speed,lapse-n/speed))
    camera.position.copy(start);camera.position.y+=1.08
    camera.updateMatrixWorld()
    const sky=climate.sky.sky
    const old=renderer.getRenderTarget(),dirty=renderer.shadowMap.needsUpdate
    lastSky.copy(sky.position)
    try{
      renderer.shadowMap.needsUpdate=false
      sky.position.copy(camera.position)
      for(let i=0;i<n;i++){
        const face=order[step++]
        cube.texture.generateMipmaps=i===n-1
        renderer.setRenderTarget(cube,face)
        renderer.render(scene,camera.children[face])
        remaining--;faces++
      }
      light.power.value=1
    }finally{
      sky.position.copy(lastSky)
      renderer.setRenderTarget(old)
      renderer.shadowMap.needsUpdate=dirty
    }
    return n
  }
  return {draw,get faces(){return faces},cube,light}
}

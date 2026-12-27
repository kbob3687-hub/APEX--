import * as T from 'three'

// The ordinary sun map follows the car. This second light-space map is
// independent of player position and follows the actual sun across the sky.
// Only immutable occluders participate. No foliage cards, moving vehicles,
// closed garage, fixed-time shadows or horizon terms on the ambient light.
export function solarCache(renderer,scene,sun,quality){
  if(!quality)return
  const gl=renderer.getContext()
  const size=[0,1536,3072,4096][quality]
  if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<size||!gl.texStorage2D)return
  const source=T.ShaderChunk.lights_fragment_begin
  const expression=/directLight\.color \*= ([^\n;]*getShadow\( directionalShadowMap[^\n;]+);/
  if(!expression.test(source))return
  const height=size*3/4,depth=new T.DepthTexture(size,height,quality>1?T.UnsignedIntType:T.UnsignedShortType)
  depth.minFilter=depth.magFilter=T.LinearFilter
  depth.compareFunction=T.LessEqualCompare
  depth.name='Range · direct depth'
  const atlas=new T.WebGLRenderTarget(size,height,{
    depthTexture:depth,format:T.RedFormat,type:T.UnsignedByteType,
    generateMipmaps:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  })
  const previous=renderer.getRenderTarget()
  let complete=false
  try{
    renderer.setRenderTarget(atlas)
    complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
    if(complete)renderer.clear(true,true,false)
  }catch{
    complete=false
  }finally{
    renderer.setRenderTarget(previous)
  }
  if(!complete){atlas.dispose();return}
  const casters=new T.Scene()
  const receivers=new Set()
  const opaque=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  let tris=0
  scene.traverse(o=>{
    if(!o.isMesh)return
    if(Array.isArray(o.material)){
      for(const m of o.material)receivers.add(m)
      return
    }
    const m=o.material
    receivers.add(m)
    if(o.isInstancedMesh||o.matrixWorldAutoUpdate)return
    if(!(m.name==='Alluvium'||m.name==='Exposed beds'||m.name.startsWith('Quay / ')||
       o.name==='Quay 4 wall'||o.name==='Quay 4 cement'||o.name==='Network rock'))return
    const g=o.geometry
    const patch=new T.Mesh(g,opaque)
    patch.matrixAutoUpdate=patch.matrixWorldAutoUpdate=false
    patch.matrixWorld.copy(o.matrixWorld)
    casters.add(patch)
    tris+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3
  })
  const center=new T.Vector3(739,138,-356)
  const camera=new T.OrthographicCamera(-1910,1910,1432.5,-1432.5,1,8100)
  const clip=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
  const matrix={value:new T.Matrix4()},strength={value:0}
  const shader=`
    uniform mat4 rangeProjection;
    uniform float rangeActive;
    uniform highp sampler2DShadow rangeDepth;
    float longVisibility(vec3 p,vec3 n){
      if(rangeActive<=0.)return 1.;
      vec3 w=cameraPosition+(p+${(3820/size*1.171).toFixed(6)}*n)*mat3(viewMatrix);
      vec3 uv=(rangeProjection*vec4(w,1.)).xyz;
      float margin=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      if(margin<=0.)return 1.;
      uv.z-=${(3820/size*1.74/8099).toFixed(9)};
      ${quality>1?`
        const vec3 stepUV=vec3(${(.719/size).toFixed(9)},${(.719/height).toFixed(9)},0.);
        float direct=.25*(texture(rangeDepth,uv+stepUV)+texture(rangeDepth,uv-stepUV)
          +texture(rangeDepth,uv+stepUV*vec3(1.,-1.,0.))+texture(rangeDepth,uv+stepUV*vec3(-1.,1.,0.)));`:`
        float direct=texture(rangeDepth,uv);`}
      return mix(1.,direct,smoothstep(.0,.079,margin)*rangeActive);
    }
  `
  // On an integrated GPU use one filtered comparison per vertex for
  // densely tessellated land, trees and asphalt. Vertical architecture has
  // larger faces, so it stays on the pixel path even in this preset.
  const draft=`
    uniform mat4 rangeProjection;
    uniform highp sampler2DShadow rangeDepth;
    uniform float rangeActive;
    varying float rangeShade;
  `
  const walk=`
    rangeShade=1.;
    #if defined( USE_SHADOWMAP )
    if(rangeActive>.0){
      vec3 wn=normalize(transformedNormal)*mat3(viewMatrix);
      vec3 uv=(rangeProjection*vec4(worldPosition.xyz+wn*2.06,1.)).xyz;
      float margin=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      uv.z-=.00062;
      float visibility=texture(rangeDepth,uv);
      rangeShade=mix(1.,visibility,smoothstep(.0,.081,margin)*rangeActive);
    }
    #endif
  `
  const projected=source.replace(expression,(line,near)=>
    `directLight.color *= min(rangeShade, (${near}));`)
  const directional=source.replace(expression,(line,near)=>
    `directLight.color *= min(longVisibility(geometryPosition,geometryNormal), (${near}));`)
  for(const m of receivers){
    if(!m.isMeshLambertMaterial&&!m.isMeshPhongMaterial&&!m.isMeshStandardMaterial&&!m.lights)continue
    const draftMode=quality===1&&!m.name.startsWith('Quay / ')&&m.name!=='Shop windows'&&m.name!=='Glass'&&m.name!=='Paint'
    const compile=m.onBeforeCompile
    const key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-range'+quality+(draftMode?'-vertex':'-pixel')
    m.onBeforeCompile=function(s,r){
      compile.call(this,s,r)
      const token='#include <lights_fragment_begin>'
      if(!s.fragmentShader.includes(token))return
      s.uniforms.rangeProjection=matrix
      s.uniforms.rangeDepth={value:depth}
      s.uniforms.rangeActive=strength
      const world='#include <worldpos_vertex>'
      if(draftMode&&s.vertexShader.includes(world)&&s.vertexShader.includes('#include <defaultnormal_vertex>')){
        s.vertexShader=draft+s.vertexShader.replace(world,world+walk)
        s.fragmentShader='varying float rangeShade;\n'+s.fragmentShader.replace(token,projected)
      }else s.fragmentShader=shader+s.fragmentShader.replace(token,directional)
    }
  }
  const last=new T.Vector3(),current=new T.Vector3()
  const info={width:size,height,tris,count:0,casters:casters.children.length}
  return {info,update(enabled,day){
    strength.value=enabled&&sun.intensity>.005?day:0
    if(strength.value<=0)return
    current.subVectors(sun.position,sun.target.position).normalize()
    if(current.dot(last)>.9999987)return
    last.copy(current)
    camera.position.copy(center).addScaledVector(current,4050)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    matrix.value.copy(clip).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
    const old=renderer.getRenderTarget()
    const needs=renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate=false
    renderer.setRenderTarget(atlas)
    renderer.render(casters,camera)
    renderer.setRenderTarget(old)
    renderer.shadowMap.needsUpdate=needs
    info.count++
  }}
}

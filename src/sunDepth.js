import * as T from 'three'

// Three r179 stores a directional map packed in RGBA. Retain that colour
// attachment (for other receivers) and sample its actual D24 attachment on
// our WebGL 2 shaders. No changes to three, its global chunks or node_modules.
// Each of the two pairs [1-f,1] and [1,f] fits in a single hardware compare
// and linear interpolation. Their outer product is exactly the 4x4 footprint
// of PCFSoftShadowMap, obtained in four filtered reads instead of 16 decodes.
const filter=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float getShadow(highp sampler2DShadow zmap,vec2 dims,float intensity,float bias,
                float radius,vec4 q) {
  vec3 pos=q.xyz/q.w;
  pos.z+=bias;
  if(any(lessThan(pos.xy,vec2(0.)))||any(greaterThan(pos,vec3(1.))))return 1.;
  vec2 uv=pos.xy*dims+.5;
  vec2 base=floor(uv);
  vec2 f=uv-base;
  vec2 w0=2.-f;
  vec2 w1=1.+f;
  vec2 inv=1./dims;
  vec2 a=(base-.5-(1.-f)/w0)*inv;
  vec2 b=(base+.5+f/w1)*inv;
  vec2 row0=vec2(texture(zmap,vec3(a,pos.z)),texture(zmap,vec3(b.x,a.y,pos.z)));
  vec2 row1=vec2(texture(zmap,vec3(a.x,b.y,pos.z)),texture(zmap,vec3(b,pos.z)));
  float strength=dot(vec2(w0.x,w1.x),row0*w0.y+row1*w1.y)*(1./9.);
  return mix(1.,strength,intensity);
}
#endif
`
export function depthSun(renderer,scene,sun) {
  const gl=renderer.getContext(),shadow=sun.shadow
  const src=T.ShaderChunk.shadowmap_pars_fragment
  const marker='uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];'
  // Older engines, incompatible shader revisions or incomplete FBOs
  // keep the original packed path and all the same quality settings.
  if(!src.includes(marker)||renderer.shadowMap.type!==T.PCFSoftShadowMap||
     shadow.map||!gl.texStorage2D)return false
  const {x:w,y:h}=shadow.mapSize
  const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
  depth.name='Sun · D24'
  depth.minFilter=depth.magFilter=T.LinearFilter
  depth.compareFunction=T.LessEqualCompare
  const target=new T.WebGLRenderTarget(w,h,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,
    generateMipmaps:false,depthTexture:depth})
  target.texture.name='Sun · fallback'
  const old=renderer.getRenderTarget()
  let ready=false
  try {
    renderer.setRenderTarget(target)
    ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
    if(ready)renderer.clear(true,true,false)
  }catch{
    ready=false
  }finally{
    renderer.setRenderTarget(old)
  }
  if(!ready){target.dispose();return false}
  shadow.map=target
  const key='sunDepthField'
  const receiver=src.replace(marker,`
    uniform highp sampler2DShadow sunDepthField[ NUM_DIR_LIGHT_SHADOWS ];
    #define directionalShadowMap sunDepthField
  `)+filter
  const materials=new Set()
  scene.traverse(o=>{
    if(!o.material)return
    if(Array.isArray(o.material))for(const m of o.material)materials.add(m)
    else materials.add(o.material)
  })
  for(const m of materials){
    if(!m.isMeshStandardMaterial&&!m.isMeshLambertMaterial&&!m.isMeshPhongMaterial&&
       !m.isShadowMaterial&&!m.lights)continue
    const compile=m.onBeforeCompile
    const cache=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cache+'-D24'
    m.onBeforeCompile=function(shader,r){
      compile.call(this,shader,r)
      const token='#include <shadowmap_pars_fragment>'
      if(!shader.fragmentShader.includes(token))return
      shader.uniforms[key]={value:[depth]}
      shader.fragmentShader=shader.fragmentShader.replace(token,receiver)
    }
  }
  return true
}

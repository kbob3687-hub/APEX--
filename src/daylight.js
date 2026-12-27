import * as T from 'three'

// Filter each reference sky once in linear HDR. Convolution is linear, so
// blending the corresponding roughness levels is equivalent to integrating
// the interpolated radiance. Cache the result across frames in steady weather.
export function skyBlend(renderer,dusk,blue,storm){
  const w=dusk.width,h=dusk.height
  const atlas=new T.WebGLRenderTarget(w,h,{
    type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,generateMipmaps:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,colorSpace:T.LinearSRGBColorSpace,
  })
  atlas.texture.mapping=T.CubeUVReflectionMapping
  atlas.texture.name='Seasonal radiance'
  const weights=new T.Vector3()
  const blend=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{horizon:{value:dusk.texture},clearAir:{value:blue.texture},greyAir:{value:storm.texture},k:{value:weights}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D horizon,clearAir,greyAir;
      uniform vec3 k;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        vec3 radiance=texelFetch(horizon,p,0).rgb*k.x+
          texelFetch(clearAir,p,0).rgb*k.y+
          texelFetch(greyAir,p,0).rgb*k.z;
        gl_FragColor=vec4(radiance,1.);
      }`,
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),blend)
  quad.frustumCulled=false
  const eye=new T.Camera()
  let sun=-1,rain=-1
  return (noon,overcast)=>{
    if(overcast>.999)return storm.texture
    if(overcast<.001){
      if(noon<.001)return dusk.texture
      if(noon>.999)return blue.texture
    }
    if(Math.abs(sun-noon)+Math.abs(rain-overcast)<.021)return atlas.texture
    sun=noon
    rain=overcast
    weights.set((1-noon)*(1-overcast),noon*(1-overcast),overcast)
    const old=renderer.getRenderTarget()
    try{
      renderer.setRenderTarget(atlas)
      renderer.render(quad,eye)
    } finally{renderer.setRenderTarget(old)}
    return atlas.texture
  }
}

import * as T from 'three'

// A static shutter gets nine different subpixel projections. Each update
// renders the original geometry once. A stationary indoor showroom shares
// the sampler. Steering, mirrors and the live street keep no old history.
export function stills(renderer,quality,contact){
  if(!quality||!renderer.extensions.has('EXT_color_buffer_float'))return null
  const size=new T.Vector2(),lastWorld=new T.Matrix4(),lastProj=new T.Matrix4()
  const wide=quality===3
  const options={type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,
                 generateMipmaps:false,depthBuffer:false}
  const sample=new T.WebGLRenderTarget(1,1,{...options,
    samples:contact?0:Math.min(4,renderer.capabilities.maxSamples),depthBuffer:!contact})
  const result=new T.WebGLRenderTarget(1,1,options)
  const eye=new T.Camera()
  const weight={value:1}
  const pass=new T.ShaderMaterial({
    uniforms:{picture:{value:sample.texture},weight},
    depthWrite:false,depthTest:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    transparent:true,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D picture; uniform float weight;
      void main(){
        gl_FragColor=vec4(texelFetch(picture,ivec2(gl_FragCoord.xy),0).rgb,weight);
      }`,
  })
  const display=new T.ShaderMaterial({
    uniforms:{photo:{value:result.texture}},depthWrite:false,depthTest:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D photo;
      void main(){
        gl_FragColor=vec4(texelFetch(photo,ivec2(gl_FragCoord.xy),0).rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),pass)
  quad.frustumCulled=false
  const pattern=[[0,0],[-1,-1],[1,1],[1,-1],[-1,1],[0,1],[0,-1],[1,0],[-1,0]]
  let last='',n=0,work=0,calls=0
  const info={samples:0,required:9}
  function clear(){
    if(sample.width>1){
      sample.setSize(1,1)
      result.setSize(1,1)
    }
    n=info.samples=0
    last=''
  }
  function draw(scene,cam,key,ready){
    renderer.getDrawingBufferSize(size)
    if(!ready){
      n=info.samples=0
      return false
    }
    // A new exposure can only accept samples from a single world and lens.
    if(!cam.matrixWorld.equals(lastWorld)||!cam.projectionMatrix.equals(lastProj)||
       sample.width!==size.x||sample.height!==size.y||last!==key){
      last=key
      n=0
      lastWorld.copy(cam.matrixWorld)
      lastProj.copy(cam.projectionMatrix)
      sample.setSize(size.x,size.y)
      result.setSize(size.x,size.y)
    }
    const start=renderer.autoClear
    const update=n<pattern.length
    if(update){
      const [x,y]=pattern[n]
      cam.projectionMatrix.elements[8]+=2*x/(size.x*3)
      cam.projectionMatrix.elements[9]+=2*y/(size.y*3)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      try{
        if(wide&&contact)contact(scene,cam,sample)
        else{
          renderer.setRenderTarget(sample)
          renderer.render(scene,cam)
        }
        work=renderer.info.render.triangles
        calls=renderer.info.render.calls
        renderer.setRenderTarget(result)
        renderer.autoClear=n===0
        weight.value=1/(n+1)
        quad.material=pass
        renderer.render(quad,eye)
        n++
      } finally {
        renderer.autoClear=start
        cam.projectionMatrix.copy(lastProj)
        cam.projectionMatrixInverse.copy(lastProj).invert()
        renderer.setRenderTarget(null)
      }
    }
    quad.material=display
    renderer.render(quad,eye)
    if(update){
      renderer.info.render.triangles+=work+2
      renderer.info.render.calls+=calls+1
    }
    info.samples=n
    return true
  }
  return {draw,clear,info}
}

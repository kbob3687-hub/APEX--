import {storeContact} from './baked.js'
import * as T from 'three'

// Ultra only. Work in linear HDR, sample metric depth around each visible
// surface and apply the camera's display transform once, after contact shading.
export function contactPass(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthTexture: depth,
    generateMipmaps: false,
    samples: Math.min(renderer.capabilities.maxSamples, 4),
  })
  const size = new T.Vector2()
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    hdrImage: { value: target.texture },
    zImage: { value: depth },
    proj: { value: new T.Vector4() },
    pixel: { value: new T.Vector2() },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 st;
 uniform sampler2D hdrImage,zImage;
 uniform vec4 proj;
 uniform vec2 pixel;
 vec3 atPixel(vec2 u){
   float z=texture2D(zImage,u).r;
   float dist=proj.z/(1.-z*proj.w);
   return vec3((2.*u-1.)*proj.xy,-1.)*dist;
 }
 void main(){
  vec4 hdr=texture2D(hdrImage,st);
  vec3 color=hdr.rgb;
  vec3 p=atPixel(st);
  float range=-p.z;
  if(range<58. && range>.15){
    // Pick the flatter side of each depth discontinuity, so thin wires,
    // mirrors and foliage do not produce a dark halo on the sky.
    vec3 E=atPixel(st+vec2(pixel.x,0.))-p, W=p-atPixel(st-vec2(pixel.x,0.));
    vec3 N=atPixel(st+vec2(0.,pixel.y))-p, S=p-atPixel(st-vec2(0.,pixel.y));
    vec3 n=normalize(cross(abs(E.z)<abs(W.z)?E:W,abs(N.z)<abs(S.z)?N:S));
    float radius=clamp(.146*range,.176,1.31);
    float sum=0.;
    float angle=6.2831853*fract(dot(mod(floor(gl_FragCoord.xy),4.),vec2(.25,.5625)));
    vec2 spin=vec2(cos(angle),sin(angle));
    vec2 span=.5*radius/(range*proj.xy);
    for(int i=0;i<20;i++){
      float c=(float(i)+.72)/20.;
      vec2 pt=st+spin*span*(.046+.91*c*c);
      spin=mat2(-.73737,.67549,-.67549,-.73737)*spin;
      vec3 delta=atPixel(pt)-p;
      float dist=max(.0004,length(delta));
      float horizon=dot(n,delta)/dist-.115;
      sum+=max(0.,horizon)*(1.-smoothstep(radius*.16,radius,dist))*smoothstep(.002,.018,dist);
    }
    float ambient=min(.44,.117*sum)*(1.-smoothstep(18.,58.,range));
    // HDR alpha holds baked visibility for opaque surfaces. At the same
    // pixel, use only the excess over the baked term (max, not product).
    float visibility=clamp(hdr.a,.0,1.);
    color*=1.-max(0.,ambient-(1.-visibility))/max(visibility,.001);
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  })
  const panel = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  panel.frustumCulled = false
  screen.add(panel)
  return (scene, cam,output=null) => {
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x, size.y)
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    const e = cam.projectionMatrix.elements
    uniforms.proj.value.set(1 / e[0], 1 / e[5], cam.near, 1 - cam.near / cam.far)
    renderer.setRenderTarget(target)
    storeContact.value=1
    try{renderer.render(scene, cam)}
    finally{storeContact.value=0;renderer.setRenderTarget(null)}
    const { calls, triangles } = renderer.info.render
    if(output)renderer.setRenderTarget(output)
    renderer.render(screen, ortho)
    if(output)renderer.setRenderTarget(null)
    renderer.info.render.calls += calls
    renderer.info.render.triangles += triangles
  }
}

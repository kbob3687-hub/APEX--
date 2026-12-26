import * as T from 'three'

// These are auxiliary controls for captures only. A normal launch does not
// create channel toggles or a per-draw diagnostics callback.
const inspect=typeof location!=='undefined' && new URLSearchParams(location.search).has('inspectMaps')
const catalog=new Map()
// Only the internal linear target may carry occlusion in alpha. Browser photo
// exports and cube/planar reflection targets must keep the original alpha.
export const storeContact={value:0}
export function contactMask(shader,term){
  shader.uniforms.storeContact=storeContact
  shader.fragmentShader='uniform float storeContact;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.a=mix(gl_FragColor.a,clamp('+term+',0.,1.),storeContact);')
}
export function registerBake(mat,key,base,packed,light=null) {
  if(!inspect)return
  const entry={mat,key,base,packed,light,programs:0,draws:0,knobs:new T.Vector4(1,1,1,1),lamp:{value:1}}
  catalog.set(key,entry)
  mat.onBeforeRender=()=>{entry.draws++}
}
export function configureBake(key,values=[1,1,1,1],lamp=1){
  const row=catalog.get(key)
  if(!row)throw new Error('Unknown bake '+key)
  row.knobs.fromArray(values)
  row.lamp.value=lamp
}
export function bakeStatus(){
  const desc=t=>t&&({name:t.name,space:t.colorSpace||'data',flipY:t.flipY,
    premultiply:t.premultiplyAlpha,width:t.image?.width,height:t.image?.height,channel:t.channel})
  return [...catalog.values()].map(({key,base,packed,light,programs,draws,mat})=>({
    key,base:desc(base),packed:desc(packed),light:desc(light),programs,draws,
    normalScale:mat.normalScale?.toArray(),metalness:mat.metalness,roughness:mat.roughness
  }))
}
export function bakePreamble(shader,key){
  if(inspect){
    const entry=catalog.get(key)
    entry.programs++
    shader.uniforms.apexLayers={value:entry.knobs}
    shader.uniforms.apexFixture=entry.lamp
    return 'uniform vec4 apexLayers;\nuniform float apexFixture;\n'
  }
  return 'const vec4 apexLayers=vec4(1.);\nconst float apexFixture=1.;\n'
}
const pending=[]
export function texturesReady(){ return Promise.all(pending) }
export function sampleTex(source,key,srgb,aniso=4){
  let tex
  pending.push(new Promise((resolve,reject)=>{
    tex=new T.TextureLoader().load(source,()=>resolve(key),undefined,()=>reject(new Error('Texture '+key)))
  }))
  tex.name=key
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  tex.flipY=true
  tex.premultiplyAlpha=false
  tex.anisotropy=aniso
  return tex
}
// R,G = tangent X,Y. Reconstruct positive Z; B = perceptual roughness;
// A = unoccluded fraction. This is not a premultiplied colour texture.
export const decoding=`
 vec3 surfaceVector(vec2 enc){
   vec2 xy=enc*2.-1.;
   return vec3(xy*apexLayers.y,sqrt(max(.001,1.-dot(xy,xy))));
 }
`
export const cavity=`
  // Diffuse occlusion acts on the indirect irradiance, never on headlights,
  // directional lights or emitted light. The specular lobe stays view-dependent.
  reflectedLight.indirectDiffuse*=localVisibility;
  #if defined(USE_ENVMAP) && defined(STANDARD)
    reflectedLight.indirectSpecular*=computeSpecularOcclusion(
      saturate(dot(geometryNormal,geometryViewDir)),localVisibility,material.roughness);
  #endif
`
export function bakedSurface(key,baseUrl,channelsUrl,{
  metal=0,rough=1,strength=1,ao=.82,baseMean=.23,roughMean=.52,vertexColors=false,aniso=4,side=T.DoubleSide,
  wheelWell=false,repeat=false
}={}){
  const map=sampleTex(baseUrl,key+'-base',true,aniso)
  const packed=sampleTex(channelsUrl,key+'-nra',false,aniso)
  if(repeat)map.wrapS=packed.wrapS=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({map,normalMap:packed,vertexColors,side,roughness:rough,
    metalness:metal,normalScale:new T.Vector2(strength,strength)})
  mat.name='Cycles '+key
  registerBake(mat,key,map,packed)
  mat.onBeforeCompile=shader=>{
    if(wheelWell){
      shader.vertexShader='attribute float _visibility; varying float wheelCover;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwheelCover=_visibility;')
      shader.fragmentShader='varying float wheelCover;\n'+shader.fragmentShader
    }
    shader.fragmentShader=bakePreamble(shader,key)+decoding+shader.fragmentShader
      .replace('#include <map_fragment>',`
        diffuseColor.rgb*=mix(vec3(${baseMean.toFixed(4)}),texture2D(map,vMapUv).rgb,apexLayers.x);
      `)
      .replace('#include <roughnessmap_fragment>',`
        vec4 baked=texture2D(normalMap,vNormalMapUv);
        float roughnessFactor=roughness*mix(${roughMean.toFixed(4)},baked.b,apexLayers.z);
        float localVisibility=mix(1.,baked.a,apexLayers.w*${ao.toFixed(4)});
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 detail=surfaceVector(baked.rg);
        detail.xy*=normalScale;
        // A metre along the sheet and a metre across the corrugations must
        // make the same angle even on a non-square strip or mirrored side.
        vec3 u=tbn[0]*inversesqrt(max(1e-10,dot(tbn[0],tbn[0])));
        vec3 v=tbn[1]*inversesqrt(max(1e-10,dot(tbn[1],tbn[1])));
        normal=normalize(mat3(u,v,tbn[2])*detail);
      `)
      .replace('#include <aomap_fragment>',(wheelWell?'localVisibility=min(localVisibility,mix(.33,1.,wheelCover));\n':'')+cavity)
    contactMask(shader,'localVisibility')
  }
  mat.customProgramCacheKey=()=>['cycles-4',ao,baseMean,roughMean,inspect,wheelWell].join('/')
  return mat
}

// Read texels in the actual WebGL2 context. texelFetch bypasses mip and
// interpolation; returning bytes allows a direct check against the source PNG.
export function probeBakes(renderer){
  if(!inspect)return []
  const rt=new T.WebGLRenderTarget(48,1,{depthBuffer:false,stencilBuffer:false,type:T.UnsignedByteType})
  const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{raw:{value:null}},
    vertexShader:'void main(){gl_Position=vec4(position.xyz,1.);}',
    fragmentShader:`uniform sampler2D raw;
      void main(){
        int i=int(gl_FragCoord.x);
        ivec2 d=textureSize(raw,0);
        ivec2 p=ivec2(i*379+31,i*227+5)%d;
        gl_FragColor=texelFetch(raw,p,0);
      }`})
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const panel=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  panel.frustumCulled=false
  scene.add(panel)
  let old=renderer.getRenderTarget()
  const results=[]
  for(const {key,base,packed,light} of catalog.values()){
    for(const [kind,t] of Object.entries({base,packed,light})){
      if(!t?.image)continue
      mat.uniforms.raw.value=t
      renderer.setRenderTarget(rt)
      renderer.render(scene,cam)
      const raw=new Uint8Array(4*48)
      renderer.readRenderTargetPixels(rt,0,0,48,1,raw)
      results.push({key,kind,width:t.image.width,height:t.image.height,samples:[...raw]})
    }
  }
  renderer.setRenderTarget(old)
  panel.geometry.dispose()
  rt.dispose()
  mat.dispose()
  return results
}


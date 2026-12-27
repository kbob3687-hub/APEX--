import * as T from 'three'

// Bake onto the ground plane only. R is indirect occlusion from the real
// static footprint. GB store warm and cool fixture coverage. No sun angle,
// weather, moving vehicles or baked contact with a particular time of day.
export function streetLightmap(quality,linear=false) {
  // For curved avenues use two nonoverlapping road-coordinate strips. This
  // keeps shadows at metre scale along bends without a large empty world map.
  const w=(linear?[2048,4096,4096,8192]:[1024,2048,3072,4096])[quality],h=linear?w>>4:w>>1
  const res=w/(linear?1366:612),bytes=new Uint8Array(w*h*4)
  const map=new T.DataTexture(bytes,w,h,T.RGBAFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  map.name=linear?'Esplanade light strips':'Quay local irradiance'
  const lights={value:0},sampler={value:map}
  const put=(p,angle,width,length,radius,power,layer)=>{
    const x=(linear?p.x:p.x-404)*res,z=(linear?p.z:p.z+1798)*res
    const c=Math.cos(angle),s=Math.sin(angle)
    const x0=width*.5*res,z0=length*.5*res,r=radius*res
    const dx=Math.abs(c)*x0+Math.abs(s)*z0+r
    const dz=Math.abs(s)*x0+Math.abs(c)*z0+r
    const a=Math.max(0,Math.floor(x-dx)),b=Math.min(w-1,Math.ceil(x+dx))
    const lo=Math.max(0,Math.floor(z-dz)),hi=Math.min(h-1,Math.ceil(z+dz))
    for(let j=lo;j<=hi;j++)for(let i=a;i<=b;i++){
      const v=i+.5-x,u=j+.5-z
      const X=Math.max(0,Math.abs(c*v+s*u)-x0),Z=Math.max(0,Math.abs(c*u-s*v)-z0)
      const d=Math.min(1,(X*X+Z*Z)/(r*r))
      const l=1-d
      const alpha=power*l*l/(1+5*d)
      const k=(i+j*w)*4+layer
      if(layer===0)bytes[k]=Math.max(bytes[k],Math.round(255*alpha))
      else bytes[k]=Math.min(255,bytes[k]+Math.round(255*alpha))
    }
  }
  function ground(p,angle,width,length,power=.81,radius=1.22){
    if(quality===3)return // the HDR contact pass owns this scale in Ultra
    put(p,angle,width,length,radius,power,0)
  }
  function pool(p,angle,width,length,power,radius,cool=false){
    put(p,angle,width,length,radius,power,cool?2:1)
  }
  const local=(r,s,x)=>({x:s,z:x+(r.id===1?21:63)})
  return {ground,pool,sampler,lights,map,local,wet:{value:0},linear,quality}
}
export const surfaceGL=`
  uniform sampler2D arcade;
  uniform float nightPower;
  vec3 sidewalkData(vec3 worldPt){
    vec2 k=(worldPt.xz-vec2(404.,-1798.))/vec2(612.,306.);
    if(k.x<=0.||k.y<=0.||k.x>=1.||k.y>=1.)return vec3(0.);
    return texture2D(arcade,k).rgb;
  }
  vec3 shopLight(vec3 f){
    return nightPower*(f.g*vec3(.77,.394,.157)+f.b*vec3(.297,.516,.754));
  }
`
export function sidewalkLight(m,sheet) {
  const {linear,quality}=sheet
  const physical=quality>1
  const params={map:m.map,side:T.DoubleSide,vertexColors:true}
  const mat=physical ? new T.MeshStandardMaterial({...params,roughness:.875})
    : new T.MeshPhongMaterial({...params,specular:0x252523,shininess:26})
  mat.customProgramCacheKey=()=> 'tiled-pavement-07-'+linear
  mat.onBeforeCompile=s=>{
    s.uniforms.arcade=sheet.sampler
    s.uniforms.nightPower=sheet.lights
    s.uniforms.streetFilm=sheet.wet
    s.vertexShader='varying vec3 onQuay; varying float walkable;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        onQuay=position;
        walkable=abs(normal.y);
      `)
    s.fragmentShader='varying vec3 onQuay; varying float walkable; uniform float streetFilm;\n'+surfaceGL+s.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 metres=vMapUv*vec2(5.,6.);
        vec3 f=${linear?'texture2D(arcade,metres/vec2(1366.,85.375)).rgb':'sidewalkData(onQuay)'}*smoothstep(.84,.99,walkable);
        float stoneFilm=0.;
        if(walkable>.82){
          // Irregular joints and narrow weathered edges use local paving UVs.
          vec2 row=metres/vec2(.622,.835);
          row.x+=floor(row.y)*.5;
          vec2 grid=abs(fract(row)-.5);
          float joint=min(.5-grid.x,.5-grid.y);
          float chip=smoothstep(.004,.012+min(.136,fwidth(joint)),joint);
          float slab=fract(dot(floor(row),vec2(.32171,.8726)));
          float wear=texture2D(map,onQuay.xz*.432+vec2(.14,.63)).g;
          float nearFade=1.-smoothstep(13.,46.,length(vViewPosition));
          stoneFilm=streetFilm*clamp(.76+wear*.65-slab*.29,.25,1.);
          ${linear?`
          float kerb=abs(metres.y-(metres.y<42.?21.:63.));
          float lip=smoothstep(6.104,6.122,kerb);
          float seam=abs(fract(metres.x*.831)-.5);
          float segmented=smoothstep(.002,.008+min(.115,fwidth(seam)),seam);
          float edge=smoothstep(.008,.029,abs(kerb-6.107));
          if(kerb<6.12)chip=segmented;
          diffuseColor.rgb*=mix(1.,mix(1.22,.96,lip)*(.63+.37*edge),nearFade);
          `:''}
          diffuseColor.rgb*=mix(1.,(.802+slab*.16+wear*.39)*(.69+.31*chip),nearFade)*(1.-.285*stoneFilm);
          stoneFilm*=mix(.92,chip,nearFade);
        }
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.315,stoneFilm);
      `)
      .replace('#include <specularmap_fragment>',`
        #include <specularmap_fragment>
        specularStrength*=.36+1.92*stoneFilm;
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=1.-f.r*.90;
        reflectedLight.directDiffuse+=diffuseColor.rgb*shopLight(f);
      `)
  }
  return mat
}

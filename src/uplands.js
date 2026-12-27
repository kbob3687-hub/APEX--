import * as T from 'three'
import {highlandMaps,highlandRock,highlandNormals} from './strata.js'
import {sampleTex} from './baked.js'
import blocks from '../assets/cliffs/ranges.json'
import heights from '../assets/cliffs/ranges.bin'
import relief from '../assets/cliffs/relief.png'

import { fieldAt } from './topography.js'
export const reliefTile=k=>fieldAt(k,blocks,heights)

// Keep the same density law for tree crowns and their ground, including
// a scene-linear render target in Ultra. They meet at the same elevation.
export const ridgeFog=`
  #ifdef USE_FOG
    vec3 ridgePoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    float altitude=clamp((ridgePoint.y+4.)*.0043,0.,1.);
    float path=fogDensity*mix(vFogDepth,length(vViewPosition),.32);
    float extinction=exp(-altitude*.87);
    float through=exp(-path*path*extinction*.785-.063*path);
    #ifndef TONE_MAPPING
      through=sqrt(through);
    #endif
    through=max(through,altitude*.202*(1.-smoothstep(1510.,3200.,vFogDepth)));
    vec3 airlight=fogColor*(1.+.073*exp(-abs(ridgePoint.y)*.04)-.117*altitude);
    gl_FragColor.rgb=mix(airlight,gl_FragColor.rgb,through);
  #endif
`

export function outcrops(rock,grass,quality,strata) {
  const response=sampleTex(relief,'Terrain · normals, sky, growth',false,4)
  response.flipY=false
  const mat=new T.MeshLambertMaterial({
    map:rock.map,vertexColors:true,side:T.DoubleSide
  })
  mat.customProgramCacheKey=()=> 'exposure/'+quality
  mat.name='Alluvium'
  mat.onBeforeCompile=s=>{
    s.uniforms.ledges=strata.ledges
    s.uniforms.ledgeData=strata.ledgeData
    s.uniforms.soil={value:grass.map}
    s.uniforms.relief={value:response}
    s.uniforms.crags={value:rock.normalMap}
    s.vertexShader='varying vec3 massif;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      massif=position;
    `)
    s.fragmentShader=highlandMaps+'varying vec3 massif;uniform sampler2D relief,soil,crags;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 topographic=texture2D(relief,vMapUv);
        topographic.a=clamp((topographic.a-.327)/.673,0.,1.);
        vec2 gradXZ=topographic.xy*2.-1.;
        vec3 reliefN=normalize(vec3(gradXZ.x,sqrt(max(.001,1.-dot(gradXZ,gradXZ))),gradXZ.y));
        vec3 p=massif;
        float bedding=p.y+.157*p.x-.093*p.z;
        vec2 diagonal=vec2(.819*p.x-.574*p.z,bedding);
        vec2 splitUV=vec2(.599*p.z+.799*p.x,bedding*.827+.091*p.z);
        // Independent domain-warped folds avoid repeating a rock face over a km.
        ${quality>1?`vec3 fold=texture2D(map,splitUV*.0083).rgb;
        vec3 blockFace=texture2D(map,diagonal*.025+fold.rg*.074).rgb;
        vec3 debris=texture2D(map,splitUV*.137+blockFace.rg*.051).rgb;`:`
        vec3 fold=texture2D(map,splitUV*.012).rgb;
        vec3 blockFace=texture2D(map,diagonal*.046+fold.rg*.107).rgb;
        vec3 debris=blockFace;`}
        vec2 sward=mat2(.73,-.68,.68,.73)*p.xz+vec2(p.y*.47,-p.y*.37);
        vec3 mottled=texture2D(soil,sward*.0093+vec2(.63,.19)).rgb;
        vec3 leaves=${quality>1?'texture2D(soil,sward*.067).rgb':'mottled'};
        float ledge=clamp(debris.r*.52+blockFace.r*.68+fold.r*.81,0.,1.);
        float woodland=smoothstep(.015,.629,topographic.a+.741*(mottled.g-.139));
        float moss=smoothstep(.43,.921,reliefN.y+.266*(leaves.g-.168));
        vec3 granite=(.38*fold+.442*blockFace+.178*debris)*vec3(.76,.91,1.125);
        granite*=mix(vec3(.72,.837,.953),vec3(1.17,1.124,.947),smoothstep(.119,.532,ledge));
        vec3 dry=vec3(.055,.062,.042)+(.62*leaves+.38*mottled)*vec3(.411,.412,.281);
        vec3 forest=(vec3(.012,.027,.023)+leaves*vec3(.091,.148,.088))*(.468+1.553*mottled.g+1.42*debris.g);
        float heightBlend=smoothstep(.6,14.,p.y);
        float meadow=moss*(1.-smoothstep(166.,330.,p.y))*heightBlend;
        vec3 ground=mix(granite,dry,.711*meadow);
        ground=mix(ground,forest,woodland*heightBlend);
        ${highlandRock}
        ground*=.49+.51*smoothstep(-.41,5.29,p.y);
        diffuseColor.rgb*=ground;
      `)
      .replace('#include <normal_fragment_maps>',`
        // The large normal is in world coordinates. It follows real day/night
        // lighting. Blend to the geometry normal if the map is subpixel.
        vec3 faceNormal=normal*mat3(viewMatrix);
        faceNormal*=mix(-1.,1.,step(0.,faceNormal.y));
        vec3 surfaceN=normalize(mix(faceNormal,reliefN,.78));
        vec2 nMicro=texture2D(crags,diagonal*.0147+fold.rg*.102).rg*2.-1.;
        vec3 weathering=nMicro.x*vec3(.819,.13,-.574)+nMicro.y*vec3(.157,1.,-.093);
        ${quality>1?`
          nMicro=texture2D(crags,splitUV*.037+blockFace.rg*.045).rg*2.-1.;
          weathering+=.641*(nMicro.x*vec3(.799,.012,.599)+nMicro.y*vec3(.157,.827,-.002));
        `:''}
        ${highlandNormals}
        normal=mat3(viewMatrix)*surfaceN;
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=topographic.b;
      `)
      .replace('#include <fog_fragment>',ridgeFog)
  }
  return mat
}

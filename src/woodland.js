import * as T from 'three'
import {sampleTex} from './baked.js'
import {stoneSurface} from './erosion.js'
import base from '../assets/forest/forest_leaves_02_diffuse_1k.jpg'
import humus from '../assets/forest/humus.png'
import height from '../assets/forest/litter_height.png'

// Broad crowns already occlude coarse terrain vertices. Low plants are
// smaller than a single cell, so accumulate only their near contact here.
// Native road metres allow cells on opposite slopes to share a single map.
function rootContacts(quality) {
  const w=quality?8192:4096,h=quality?256:128
  const bytes=new Uint8Array(w*h)
  const map=new T.DataTexture(bytes,w,h,T.RedFormat)
  map.name='Shrub contacts'
  map.generateMipmaps=true
  map.minFilter=T.LinearMipMapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  function stamp(s,x,k,frond=false){
    if(k<.48)return
    const r=frond?.824*k:Math.min(2.91,.552+.59*k)
    const power=frond?124:179
    const a=s/6144*w-.5,b=(.5+x/160)*h-.5
    const u=r/6144*w,v=r/160*h
    for(let j=Math.max(0,Math.ceil(b-v));j<=Math.min(h-1,b+v);j++){
      const q=1-((j-b)/v)**2
      for(let i=Math.max(0,Math.ceil(a-u));i<=Math.min(w-1,a+u);i++){
        const f=q-((i-a)/u)**2
        if(f>0)bytes[j*w+i]=Math.max(bytes[j*w+i],power*f*f)
      }
    }
  }
  return {map,stamp}
}

// A full floor layer on the two forest sectors, blended into the existing
// contour shader so the transition shares one geometry and no decals.
export function floorMaterial(rock,grass,quality) {
  const material=rock.clone()
  const maps=[sampleTex(base,'Forest Leaves 02',true,4),
    sampleTex(humus,'Litter GL / AO / Roughness',false,4),
    sampleTex(height,'Debris height',false,2)]
  for(const m of maps)m.wrapS=m.wrapT=T.RepeatWrapping
  const roots=rootContacts(quality)
  material.userData.imprint=roots.stamp
  const wet={value:0}
  material.userData.moisture=wet
  material.name='Litter'
  stoneSurface(material,grass,quality)
  const parent=material.onBeforeCompile
  material.customProgramCacheKey=()=>'forest-bed-'+quality
  material.onBeforeCompile=(s,r)=>{
    parent(s,r)
    Object.assign(s.uniforms,{tips:{value:roots.map},fallen:{value:maps[0]},litterData:{value:maps[1]},soilHeight:{value:maps[2]},damp:wet})
    s.vertexShader='attribute vec3 biome; varying float habitat; varying vec2 pockets;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      habitat=biome.x; pockets=biome.yz;
    `)
    s.fragmentShader='varying vec2 pockets; uniform sampler2D tips,fallen,litterData,soilHeight; uniform float damp; varying float habitat;\n'+s.fragmentShader
      .replace('diffuseColor.rgb*=cliff*wetEdge;',`
        // Anchor all fields to metres. A lower frequency, differently
        // oriented projection interrupts repetition along the shoulder.
        vec3 tx=vec3(.941,.177,.338);
        vec3 ty=vec3(.338,-.253,-.941);
        vec2 mossUV=vec2(dot(p,tx),dot(p,ty))*.33333;
        vec2 mixUV=vec2(.543*cap.x-.872*cap.y,.872*cap.x+.543*cap.y)+.09*grain.rb;
        vec4 duff=texture2D(litterData,mossUV);
        vec3 leafColor=texture2D(fallen,mossUV).rgb;
        float buried=texture2D(soilHeight,mossUV).r;
        vec3 dampMoss=texture2D(fallen,mixUV).rgb;
        float incline=smoothstep(.316,.765,abs(nSlope.y)+.163*(buried-.49)+.24*(grain.g-.16));
        float cover=habitat*incline;
        float mixRock=smoothstep(.16,.83,cover+.45*(buried-.45));
        float matShift=clamp(.047+.628*grain.r+.71*(soil.g-.07),.034,.478);
        vec3 forestBed=mix(leafColor,dampMoss,matShift)*vec3(.346,.625,.522);
        float green=smoothstep(.01,.173,soil.g+grain.g*.38-leafColor.r*.098);
        forestBed*=mix(vec3(.892,.77,.712),vec3(.426,.764,.527),green);
        forestBed*=1.-.396*damp;
        vec2 groundUV=pockets+vec2(.000121,.0039)*(grain.rg-.35);
        float contacts=texture2D(tips,groundUV).r;
        diffuseColor.rgb*=mix(cliff,forestBed,mixRock)*wetEdge;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,clamp(.15+.808*duff.a-.27*damp,.413,.972),mixRock);
      `)
      .replace('detail-=nSlope*dot(nSlope,detail);',`
        vec2 litterSlope=duff.rg*2.-1.;
        detail=mix(detail,.87*(tx*litterSlope.x+ty*litterSlope.y),mixRock);
        detail-=nSlope*dot(nSlope,detail);
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=mix(1.,duff.b,mixRock)*(1.-contacts);
        reflectedLight.indirectSpecular*=1.-contacts*.8;
        reflectedLight.directDiffuse*=1.-contacts*${quality>1?'.05':'.61'};
      `)
  }
  return material
}

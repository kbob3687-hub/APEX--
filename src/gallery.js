import * as T from 'three'
import source from '../assets/cycles/gallery.png'
import chart from '../assets/cycles/gallery.json'
import { contactMask,sampleTex, registerBake, bakePreamble } from './baked.js'
import { noise } from './route.js'

let atlas
export function lampTexture(){
  if(!atlas){
    atlas=sampleTex(source,'gallery-light',false,4)
    atlas.wrapT=T.RepeatWrapping
    atlas.channel=1
  }
  return atlas
}
const [u0,u1]=chart.sections[0].u
const tune=.82
// Station on the main ring is exactly lane.y + 152. All spur ribbons are
// offset by an additional 8 km or more. No world-space projection on the car.
export const floorLight=`
  float bayS=lane.y-${(chart.start-152).toFixed(6)};
  float portalDepth=min(bayS,${(chart.end-chart.start).toFixed(6)}-bayS);
  float atBay=smoothstep(-.25,2.8,portalDepth);
  vec3 fixtureLight=vec3(0.);
  if(atBay>0.){
    vec2 bayUV=vec2(mix(${u0.toFixed(7)},${u1.toFixed(7)},clamp(lane.x/11.9+.5,.002,.998)),
                  bayS/${(chart.spacing*chart.period).toFixed(7)});
    vec3 e=texture2D(fixedIrradiance,bayUV).rgb;
    fixtureLight=e*e*${(chart.range*tune).toFixed(6)}*apexFixture*atBay;
  }
`
// The lightmap is diffuse-only from a dark-world bake, without base colour.
// Remove most of the sky fill inside, keep dynamic direct light and specular.
// The fixture term bypasses the micro-AO pass because it already includes
// occlusion by the walls, curbs and services.
export const roadIllumination=`
  reflectedLight.indirectDiffuse*=1.-.86*atBay;
  reflectedLight.indirectDiffuse+=fixtureLight*diffuseColor.rgb;
`

export function buildGallery(Parts,root,r,reference){
  const [a,b]=r.tunnel
  const n=Math.ceil((b-a)/6)
  if(Math.abs(a-chart.start)+Math.abs(b-chart.end)>.01||Math.abs((b-a)/n-chart.spacing)>.0001)
    throw new Error('Rebake gallery.py after changing the tunnel layout')
  const body=new Parts()
  const coords=[], openings=[]
  const col={vault:0xc3c2bb,wall:0xe2dfd4,cap:0x96938b,foot:0x8a8984}
  for(let k=0;k<n;k++)for(let section of chart.sections.slice(1)){
    const kind=section.name.slice(0,4)
    const surface=kind==='vaul'?'vault':kind==='foot'?'foot':kind==='wall'?'wall':'cap'
    const tint=new T.Color(col[surface]).multiplyScalar(.96+.11*noise(k*.37,surface==='vault'?8.2:2.7))
    for(let j=0;j<section.xz.length;j++){
      const [x,z]=section.xz[j]
      const v=section.u[j]
      const index=body.p.length/3
      for(let end=0;end<2;end++){
        const s=a+(b-a)*(k+end)/n
        const stain=1.-(z<.03?.37:z<.7?.17:0.)+.043*noise(x+z,s*.4)
        body.add(r.flat(s,x,z),v*12.95,(k+end)*1.73,tint,stain)
        coords.push(v,((k%chart.period)+end)/chart.period)
        openings.push(Math.min(1,Math.min(s-a,b-s)/18))
      }
      if(j)body.strip(index-2,2,true)
    }
  }
  const mat=new T.MeshLambertMaterial({map:reference.map,lightMap:lampTexture(),
      lightMapIntensity:tune*chart.range*Math.PI,vertexColors:true,side:T.DoubleSide})
  mat.name='Cycles gallery | permanent luminaires'
  registerBake(mat,'gallery',null,null,atlas)
  mat.customProgramCacheKey=()=> 'gallery-illumination-v4'
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float enclosure; varying float insideVault;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ninsideVault=enclosure;')
    shader.fragmentShader=bakePreamble(shader,'gallery')+'varying float insideVault;\n'+shader.fragmentShader
      .replace('#include <lights_fragment_maps>',`
        vec3 power=texture2D(lightMap,vLightMapUv).rgb;
        irradiance*=1.-.89*insideVault;
        irradiance+=power*power*lightMapIntensity*apexFixture;
      `)
    contactMask(shader,'1.-insideVault')
  }
  const shell=body.mesh(root,mat,true)
  shell.geometry.setAttribute('uv1',new T.Float32BufferAttribute(coords,2))
  shell.geometry.setAttribute('enclosure',new T.Float32BufferAttribute(openings,1))
  shell.name='Cape tunnel | bay RGB irradiance'
  // Force a single submission while the loading screen covers the world.
  // The gallery normally enters the main frustum from across the valley.
  // A reflection probe or a wet-road pass can run first, but uses a
  // different output program. Restore culling after the main scene camera.
  shell.frustumCulled = false
  shell.onAfterRender = function (_renderer, scene, camera) {
    if (camera.parent !== scene) return
    this.frustumCulled = true
    delete this.onAfterRender
  }
}


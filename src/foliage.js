import * as T from 'three'
import barkAlbedo from '../assets/pine_bark_diff_1k.jpg'
import barkNormals from '../assets/pine_bark_nor_gl_1k.jpg'

export function barkScan() {
  const pair = [barkAlbedo, barkNormals].map((url, i) => {
    const map = new T.TextureLoader().load(url)
    if (!i) map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 2
    map.wrapS = map.wrapT = T.RepeatWrapping
    return map
  })
  return pair
}

// A single face with a rounded field of normals replaces the intersecting
// planes. Pivot at the photographed root. The width vector is evaluated
// in local space, so the mesh and projected atlas share their anchor.
export function crownEnvelope(quality) {
  const g = new T.PlaneGeometry(1, 1, 2, quality < 2 ? 1 : 2)
  g.translate(0, 0.5, 0)
  const p = g.attributes.position
  const rgb = []
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i)
    const gain = 0.39 + 0.75 * h
    rgb.push(gain, gain, gain * 0.97)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
const leafPalette = `
 vec3 greenHue(vec3 c){
   float l=dot(c,vec3(.24,.66,.10));
   float plant=smoothstep(0.,.052,c.g-min(c.r,c.b));
   // Optical variation already exists in the albedo. Bring the glossy,
   // saturated green in the original atlas closer to mature evergreen tone.
   vec3 foliage=mix(c,vec3(l),.26)*vec3(1.02,.95,.86);
   return mix(c,foliage,plant);
 }
`
// A small forward lobe transmits sunlit foliage. Get intensity after
// directional shadow sampling. No constant emissive boost at night.
function translucency(shader, leaves) {
  shader.fragmentShader =
    leafPalette +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 #if NUM_DIR_LIGHTS > 0
 if(${leaves}){
   vec3 ray=normalize(vViewPosition);
   float through=pow(max(0.,dot(-ray,directLight.direction)),3.);
   vec3 trans=diffuseColor.rgb*vec3(.96,1.,.56);
   outgoingLight+=directLight.color*trans*(.028+.113*through);
 }
 #endif
 #include <opaque_fragment>`,
    )
}
export function roundedAtlas(shader,atlas) {
  shader.vertexShader =
    'attribute vec4 plot; attribute vec2 rootShift; attribute vec2 soilGradient;\n' +
    shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=plot.xy+vMapUv*plot.zw;')
      .replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 vec2 eye=cameraPosition.xz-instanceMatrix[3].xz;
 if(isOrthographic)eye=vec2(viewMatrix[0].z,viewMatrix[2].z);
 vec2 forward=normalize(eye+vec2(.0001));
 vec2 lateral=vec2(forward.y,-forward.x);
 vec2 right=normalize(vec2(dot(lateral,instanceMatrix[0].xz),dot(lateral,instanceMatrix[2].xz)));
 float flip=instanceMatrix[0].x<0.?-1.:1.;
 transformed.xz=right*(position.x+rootShift.x)*flip;
 transformed.y+=rootShift.y;
 vec2 spread=(mat3(instanceMatrix)*vec3(transformed.x,0.,transformed.z)).xz;
 float slope=dot(soilGradient,spread)*(32767./15400.)/max(.05,instanceMatrix[1].y);
 transformed.y+=clamp(slope,-1.08,1.08)*(1.-.44*position.y);
 if(treeMix>=1.)transformed=vec3(0.);
 #ifdef LAMBERT
   vec2 n=normalize(forward+lateral*flip*position.x*2.63);
   vNormal=normalize(mat3(viewMatrix)*vec3(n.x,.17+position.y*1.5,n.y));
 #endif`,
      )
  if (!shader.fragmentShader.includes('#define LAMBERT')) return
  // Reconstruct the rotation of the photographed view, including mirrored
  // instances. Integrate sky visibility in indirect light only. The direction
  // of the direct sun comes entirely from the game.
  shader.uniforms.canopyBend={value:atlas}
  const frame='varying vec3 treeRight,treeEye;varying vec2 shoot;\n'
  shader.vertexShader=frame+shader.vertexShader.replace('vNormal=normalize(mat3(viewMatrix)',`
    shoot=vec2(position.y,instanceMatrix[1].y);
    treeRight=mat3(viewMatrix)*vec3(lateral.x*flip,0.,lateral.y*flip);
    treeEye=mat3(viewMatrix)*vec3(forward.x,0.,forward.y);
    vNormal=normalize(mat3(viewMatrix)`)
  shader.fragmentShader=frame+'uniform sampler2D canopyBend;\n'+shader.fragmentShader
  // A crown integrates light over several metres. A shadow sampled on the
  // central plane at grazing incidence would leave long stripes of solid black.
  // Weaken that term on the baked views only. Full meshes and sun shadows
  // cast onto the terrain remain unchanged.
  const crownLights = T.ShaderChunk.lights_fragment_begin.replace(
    'directionalLightShadow.shadowIntensity,',
    'directionalLightShadow.shadowIntensity*mix(.993,.33,smoothstep(1.5,5.,shoot.y)),',
  )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_fragment_begin>', crownLights)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec3 sampleField=texture2D(canopyBend,vMapUv).rgb;
       vec3 c=greenHue(diffuseColor.rgb);
       float warmWood=smoothstep(.009,.1,c.r-c.g);
       diffuseColor.rgb=1.19*mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.08,.99,.91),warmWood*.64);
       float grass=1.-smoothstep(.87,2.653,shoot.y);
       diffuseColor.rgb*=mix(vec3(1.),vec3(.626,.7,.529)*(.237+.771*smoothstep(.061,.662,shoot.x)),grass);`,
    )
    .replace('#include <normal_fragment_begin>',`
       #include <normal_fragment_begin>
       vec2 bend=(sampleField.rg-.5)/.487;
       vec3 bent=treeRight*bend.x+viewMatrix[1].xyz*bend.y+treeEye*sqrt(max(.019,1.-dot(bend,bend)));
       normal=normalize(mix(normal*faceDirection,bent,.627));
    `)
    .replace('#include <aomap_fragment>',`
       #include <aomap_fragment>
       float access=smoothstep(0.,.631,sampleField.b);
       reflectedLight.indirectDiffuse*=.499+.522*access;
       reflectedLight.directDiffuse*=.437+.683*access;
    `)
  translucency(shader, 'true')
}

export function nearBranches(shader,maps,botanical=false) {
  shader.uniforms.pineBark = { value: maps[0] }
  shader.uniforms.pineNormal = { value: maps[1] }
  shader.vertexShader =
    `
 varying vec3 trunk;
 varying vec3 grainN;
 varying vec3 grainUp;
 varying float grainShift;
 ` +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
 #include <begin_vertex>
 trunk=position;
 grainN=normal;
 grainUp=normalize(mat3(viewMatrix)*instanceMatrix[1].xyz);
 grainShift=fract(instanceMatrix[3].x*.294+instanceMatrix[3].z*.0758);
 // Sharing a smooth envelope normal prevents neighbouring leaves from
 // turning black simply because their backing polygons face away.
 vec3 outward=mat3(instanceMatrix)*vec3(position.x,1.9,position.z);
 vec3 crownN=normalize(mat3(viewMatrix)*outward);
 if(${botanical?'vMapUv.x>=0.':'vMapUv.x<.5||vMapUv.y>.5||(vMapUv.x>.75&&vMapUv.y<.25)'})
    vNormal=normalize(mix(vNormal,crownN,.44));
 `,
    )
  shader.fragmentShader =
    `
 varying vec3 trunk;
 varying vec3 grainN;
 varying vec3 grainUp;
 varying float grainShift;
 uniform sampler2D pineBark;
 uniform sampler2D pineNormal;
 ` +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
 vec2 cell=floor(vMapUv*4.);
 bool blade=${botanical?'vMapUv.x<-.6':'false'};
 bool bark=${botanical?'vMapUv.x<0.&&!blade':'(cell.x>=2.&&cell.y<2.&&cell.x-cell.y<3.)'};
 vec2 detail=vec2(trunk.x+trunk.z,trunk.y)*vec2(.65,.52);
 vec2 dx=dFdx(detail),dy=dFdy(detail);
 vec4 swatch=blade?vec4(1.):texture2D(map,vMapUv);
 vec3 relief=vec3(0.,0.,1.);
 if(bark){
   // Blend two vertical projections of the CC0 pine scan. Tilted branches
   // retain a vertical grain without hard cylindrical UV seams.
   vec2 amount=pow(abs(grainN.xz)+.016,vec2(3.));
   float ratio=amount.x/(amount.x+amount.y);
   vec2 a=vec2(-trunk.z*sign(grainN.x)*.65,detail.y)+grainShift;
   vec2 b=vec2(trunk.x*sign(grainN.z)*.65,detail.y)+grainShift;
   vec3 color=mix(textureGrad(pineBark,b,dx,dy).rgb,textureGrad(pineBark,a,dx,dy).rgb,ratio);
   relief=mix(textureGrad(pineNormal,b,dx,dy).xyz,textureGrad(pineNormal,a,dx,dy).xyz,ratio)*2.-1.;
   float lum=dot(color,vec3(.27,.62,.11));
   bool pale=cell.y==0. && cell.x==2.;
   vec3 tint=pale?vec3(1.482,1.56,1.26):cell.x==3.?vec3(.82,.911,.628):vec3(.672,.639,.591);
   color=mix(color,vec3(lum),pale?.89:.542)*tint;
   color*=.831+.256*grainShift;
   color*=mix(.47,1.,smoothstep(.29,2.53,trunk.y+grainShift));
   swatch=vec4(color,1.);
 }else if(!blade){
   swatch.rgb=greenHue(swatch.rgb);
 }
 diffuseColor*=swatch;`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `
 #include <normal_fragment_begin>
 if(bark){
   vec3 tangent=cross(grainUp,normal);
   vec3 bitangent=cross(normal,tangent);
   normal=normalize(normal+.69*(tangent*relief.x+bitangent*relief.y));
 }else{
   normal*=faceDirection;
 }`,
      )
  translucency(shader, '!bark')
}

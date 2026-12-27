import * as T from 'three'
import asphalt from '../assets/cycles/aggregate_base.png'
import grain from '../assets/cycles/aggregate_nra.png'
import { contactMask,sampleTex, registerBake, bakePreamble, decoding, cavity } from './baked.js'
import { railLights, lookoutCenter } from './headlands.js'
import { bay, avenues, deck } from './streets.js'
import { stopRadius } from './traffic.js'
import { surfaceGL } from './footprint.js'
import { floorLight, lampTexture, roadIllumination } from './gallery.js'

// The colour and data tiles are aligned. Both projections sample all channels
// with the same mix, and rotate back into the longitudinal road tangent frame.
export function pavement(texture, quality) {
  const aniso = [2, 4, 8, 12][quality]
  const mat = new T.MeshStandardMaterial({
    color: 0xc3c5c4,
    roughness: 1,
    metalness: 0,
    map: sampleTex(asphalt,'aggregate-base',true,aniso),
    normalMap: sampleTex(grain,'aggregate-nra',false,aniso),
    normalScale: new T.Vector2(.91,.91),
    vertexColors: true,
  })
  mat.name = 'Cycles aggregate'
  for(const t of [mat.map,mat.normalMap])t.wrapS=t.wrapT=T.RepeatWrapping
  registerBake(mat,'aggregate',mat.map,mat.normalMap,lampTexture())
  mat.defines.APEX_TIER = quality
  return mat
}

// Use the same stations and setbacks as the individual lights. At night
// the corners splay out with the road, so a periodic texture would slide.
const pools=railLights.map(s=>`
    delta=vec2(s-${s}.,x-${(6.261+bay(s)).toFixed(4)});
    spill+=2.24/(1.+dot(delta,delta*vec2(.943,1.124)));`).join('\n')
// Signed distance down a real approach in metres, and the coordinate of the
// stop bar across the driver's own lane. Use the geometry's continuous UVs;
// these markings cannot float above tyre occlusion or a water reflection.
function crossingPaint(){
  const scale=avenues.map(s=>deck(s,-76).toFixed(7))
  return `
  float meters=500.;
  float lengthAA=clamp(fwidth(l)*.54,.003,.54);
  bool citySide=streetBand>0.&&streetBand<2.5;
  if(citySide||abs(l-32870.)<131.){
    // Inner streets wrap a convex bay. Each one traverses a different
    // physical distance for the same increment of the D4 station.
    float ds=l-(citySide?52430.:32870.);
    float off=clamp(floor(.5+ds*.01),-1.,1.);
    float bend=off<-.5?${scale[0]}:off>.5?${scale[2]}:${scale[1]};
    float extend=citySide?mix(1.,156./76.,step(1.5,streetBand)):0.;
    float scaleX=1.+(bend-1.)*extend;
    meters=(ds-off*100.)*scaleX;
    lengthAA*=scaleX;
  }else if(l>51750.&&l<52000.){
    meters=l-(l<51884.?51844.:l<51962.?51924.:52000.);
  }else if(abs(l-9283.)<27.||abs(l-9026.)<27.){
    meters=l-(l<9150.?9026.:9283.);
  }
  // The garage apron and the little square share the same road material
  // with the cross streets. They are not approaches.
  if(streetBand>2.5)meters=500.;
  float dst=abs(meters);
  if(dst<400.){
    float us=-sign(meters)*lane.x;
    if(l>50000.){
      float faded=1.-smoothstep(27.,29.,dst);
      float edgeWear=stroke(.052,x-5.184+erosion,aa);
      line=.74*edgeWear*smoothstep(10.9,12.,dst);
      float dotted=stroke(1.72,mod(dst,5.7)-2.85,min(1.,lengthAA+.062));
      center=stroke(.062,x+erosion,aa)*mix(dotted,1.,faded);
    }
    if(dst<10.76){
      center=0.;
      if(citySide||l<52000.&&l>51750.||l>32000.&&l<33000.&&lane.x<0.)line=0.;
    }
    if(dst<24.){
      float gate=stroke(2.447,us-2.581,aa);
      float worn=erosion+(.5-stains.b)*.018;
      float zebra=stroke(1.10,dst-8.44+worn,lengthAA)*
                  stroke(.215,mod(lane.x+.395,.79)-.395+erosion,aa)*
                  stroke(5.045,x,aa);
      float stopBar=gate*stroke(.182,dst-${stopRadius} + worn,lengthAA);
      float shaft=stroke(1.69,dst-21.071+worn,lengthAA)*stroke(.143,us-2.49+erosion,aa);
      float tip=stroke(.797,dst-19.301+worn,lengthAA)*
         stroke(.155,abs(us-2.49)-.39*(dst-18.52)+erosion,aa+.328*lengthAA);
      line=max(line,max(max(zebra,stopBar),.91*max(shaft,tip)));
    }
  }`
}

const declarations = surfaceGL+`
 varying float streetBand; varying vec2 lane;
 varying vec3 roadWorld;
 uniform mat4 roadProject,vehicleInverse;
 uniform sampler2D roadReflection,roadNoise,fixedIrradiance;
 uniform float sheetEnabled,filmWater,downpour,wetClock,brakeGlow,headGlow;
 float stroke(float w,float p,float aa){
   return 1.-smoothstep(w-aa,w+aa,abs(p));
 }
`
const substrate = `
  vec3 groundLights=sidewalkData(roadWorld);
  float x=abs(lane.x);
  float l=lane.y;
  vec2 ground=roadWorld.xz;
  vec3 baseField=texture2D(roadNoise,ground*.0211).rgb;
  vec3 stains=texture2D(roadNoise,ground*.0961+vec2(.35,.15)).rgb;
  vec3 fines=texture2D(roadNoise,ground*.4917).rgb;
  float aa=clamp(fwidth(lane.x)*.54,.002,.18);

  // The primary and secondary projections close at the A0 seam. A broad
  // irregular mask interrupts repeating cracks without sliding under the car.
  mat2 uvRotation=mat2(.8909,.4542,-.4542,.8909);
  vec2 st=uvRotation[0]*(lane.x/3.)+vec2(-891.,1747.)*(l/5884.08533);
  st+=vec2(.41,-.17)*(baseField.b-.5);
  vec3 stone=texture2D(map,st).rgb;
  vec4 roughGrain=texture2D(normalMap,st);
  vec3 grain=surfaceVector(roughGrain.rg);
  grain.xy=grain.xy*uvRotation;
  vec2 aggregateRA=roughGrain.ba;
  #if APEX_TIER >= 1
    vec2 st2=vec2(.217,-.284)*lane.x+vec2(1671.,1277.)*(l/5884.08533)+vec2(.16,.39);
    st2+=vec2(-.19,.35)*(baseField.b-.5);
    float split=smoothstep(.356,.642,baseField.b*.68+stains.b*.32);
    stone=mix(stone,texture2D(map,st2).rgb,split);
    vec4 altGrain=texture2D(normalMap,st2);
    vec3 alternate=surfaceVector(altGrain.rg);
    alternate.xy=alternate.xy*mat2(.6072,-.7945,.7945,.6072);
    grain=mix(grain,alternate,split);
    aggregateRA=mix(aggregateRA,altGrain.ba,split);
  #endif
  stone=mix(vec3(.108),stone,apexLayers.x);
  float aggregateRoughness=mix(.78,aggregateRA.x,apexLayers.z);
  // A fraction of the coarse cracks have been patched by the last resurfacing.
  float chip=smoothstep(.04,.165,stone.g);
  stone=mix(stone,vec3(.071,.069,.065),(.48-.34*stains.b)*(1.-smoothstep(.015,.076,stone.r)));
  float edge=smoothstep(4.56,5.76,x+stains.b*.32+grain.x*.052);
  float wheels=abs(abs(x-2.46+baseField.b*.31-.16)-.85);
  float polish=1.-smoothstep(.08,.57,wheels);
  float warmEdge=edge*(.25+.69*stains.b);
  float tone=.83+baseField.b*.26+.36*(stains.b-.5)+.34*(fines.b-.5);
  vec3 surf=stone*(tone-.18*polish-.13*edge);
  surf=mix(surf,vec3(.238,.179,.109)*(.28+chip*.74),warmEdge*.65);

  // Worn paint: millimetre-scale aggregate bleeds through the line, and
  // fractured margins lose pigment sooner than the central stripe.
  float erosion=(grain.x*.008+grain.y*.006+(fines.b-.5)*.032);
  float line=stroke(.071,x-5.04+erosion,aa);
  float dash=stroke(1.51,mod(l,8.)-4.,.068+min(.85,fwidth(l)));
  float center=stroke(.054,x-.118+erosion,aa)*mix(1.,dash,step(0.,lane.x));
  if(l>39000.){center=0.;line*=1.-step(0.,lane.x);}
  if(lane.x<0.&&(abs(l-839.)<58. || abs(l-2117.)<58. ||
      abs(l-2729.)<58. || abs(l-3997.)<58. ||
      abs(l-4259.)<58. || abs(l-5087.)<58. ||
      abs(l-8805.)<58. || abs(l-9589.)<58.))line*=dash;
  if(l>24640. && l<25185.) line=max(line,dash*stroke(.064,x-2.7,aa));
  if(l>50000.) {line=0.;center=0.;}
  /*crossingPaint*/
  if(l>56390.&&l<56520.){
    // Summit lot. Keep the aggregate, wear and wet specular under every
    // parking stripe instead of floating a second layer of paint geometry.
    float s=l-56000.;
    float sa=clamp(.487*fwidth(l),.004,.22);
    float bayMark=abs(mod(s-454.,2.64)-1.32);
    float apron=stroke(21.27,s-447.4,sa);
    line=apron*max(stroke(.053,bayMark+erosion,sa)*stroke(3.23,x-18.72,aa),
                   stroke(.053,x-21.826+erosion,aa));
    float boxEdge=stroke(6.074,s-474.5,sa)*stroke(3.12,x-18.61,aa);
    float diagonal=stroke(.087,mod(s+x*.661,1.444)-.722+erosion,sa+.044);
    center=boxEdge*(.23+.77*diagonal);
    float side=sign(454.-s);
    float u=(10.769-x)*side;
    float v=38.274-abs(s-454.);
    float letter=max(stroke(.145,u+.721,aa)*stroke(1.5,v,sa),
       max(stroke(.141,abs(v-.644)-.706,sa)*stroke(.676,u,aa),
           stroke(.139,u-.59,aa)*stroke(.667,v-.63,sa)));
    float arrow=max(stroke(.121,u,aa)*stroke(1.21,v-5.39,sa),
           stroke(.207,abs(u)-.61*(6.959-v),aa+sa)*stroke(.644,v-6.24,sa));
    line=max(line,max(arrow,letter));
  }
  line=max(line,.81*stroke(.073,l+152.,aa));
  float pigment=clamp(.28+chip*.51+fines.b*.27+(stains.b-.49)*.57,.1,.98);
  float paint=clamp(max(line,center)*pigment,0.,1.);
  surf=mix(surf,vec3(.66,.645,.55),line*pigment);
  surf=mix(surf,vec3(.814,.471,.092),center*pigment);

  // Thin wet asphalt retains its grain. Only local depressions develop a
  // coherent water surface. Wheel paths and the gutter collect it first.
  float water=0., pool=0., ripple=0.;
  vec2 splatter=vec2(0.);
  vec3 canopy=vec3(500.);
  if(l>51700.&&l<52700.)canopy=roofRanges(ground);
  float covered=1.-smoothstep(-1.8,1.45,roofDistance(canopy)+.73*(stains.b-.5));
  float film=filmWater*(1.-covered*.981);
  if(film>.001){
    float rut=texture2D(roadNoise,vec2(lane.x*.116,l*(137./5884.08533))).b;
    float depression=baseField.b*.32+rut*.34+stains.b*.24+fines.b*.10+.09*polish+.108*edge-.041*paint;
    float threshold=.662+.21*(1.-film);
    pool=smoothstep(threshold-.168,threshold+.081,depression)*smoothstep(.14,.84,film);
    water=clamp(film*(.61+.78*smoothstep(.26,.69,depression)),0.,1.);
    vec2 rainSlope=texture2D(roadNoise,ground*.69+wetClock*vec2(.071,-.093)).rg-.5;
    splatter=(fines.rg-.5)*.79+(stains.rg-.5)*.38+rainSlope*downpour*.33;
    ripple=rainSlope.r;
    surf*=1.-water*(.48+.16*pool-.28*paint);
  }
  diffuseColor.rgb*=surf;
  float localVisibility=mix(1.,aggregateRA.y,.88*apexLayers.w*(1.-.88*pool)*(1.-.5*paint));
  ${floorLight}
`

const shine = `
  float dry=aggregateRoughness-.098*polish+.066*(baseField.b-.5)+.046*edge;
  float roughnessFactor=mix(clamp(dry,.52,.96),.59,paint);
  roughnessFactor=mix(roughnessFactor,.461+.30*(aggregateRoughness-.77)-.053*polish,water);
  roughnessFactor=mix(roughnessFactor,.141+.071*downpour,pool);
`

const surfaceNormal = `
  grain.xy*=normalScale*(1.-.32*paint)*(1.-.23*water)*(1.-.91*pool);
  grain.xy+=pool*splatter*(.045+.083*downpour);
  normal=normalize(tbn*grain);
`

const specular = `
 if(water>.001){
    float d=length(vViewPosition);
    float mu=clamp(abs(dot(normal,normalize(vViewPosition))),.0,1.);
    float fres=.02+.98*pow(1.-mu,5.);
    vec4 clip=roadProject*vec4(roadWorld,1.);
    vec2 coord=clip.xy/max(.01,clip.w);
    coord+=vec2(.024,.096)*splatter*(1.-.79*pool);
    float fade=smoothstep(.0,.068,min(min(coord.x,1.-coord.x),min(coord.y,1.-coord.y)));
    fade*=1.-smoothstep(27.,83.,d);
    if(sheetEnabled>.1&&fade>.001){
      // Blur increases with surface roughness. A mirror image is confined
      // to the smoothest pockets, even at grazing angles.
      float spread=clamp(roughnessFactor*8.45-1.44,.42,3.94);
      #if APEX_TIER>=2
       spread+=.61;
      #endif
      vec3 incident=textureLod(roadReflection,coord,spread).rgb;
      #if APEX_TIER==3
       vec2 stretch=vec2(.001,.022)*roughnessFactor;
       incident=incident*.5+.25*(textureLod(roadReflection,coord-stretch,spread).rgb+
          textureLod(roadReflection,coord+stretch,spread).rgb);
      #endif
      float strength=water*fade*(.017+.064*fres+.178*pool+.156*fres*pool);
      outgoingLight=mix(outgoingLight,min(incident,vec3(2.6)),strength);
    }
    vec3 rel=(vehicleInverse*vec4(roadWorld,1.)).xyz;
    float behind=rel.z-2.19;
    float lateral=abs(abs(rel.x+splatter.r*.62)-.68);
    float trail=exp(-lateral*lateral*13.)*smoothstep(-.14,.26,behind)*
                 exp(-max(0.,behind)*1.42);
    float breaks=clamp(.27+.71*pool+splatter.g*.96+ripple*.36,.04,1.);
    outgoingLight+=vec3(1.,.021,.006)*trail*water*breaks*brakeGlow;
    float ahead=-rel.z-2.1;
    float streak=exp(-.115*ahead*ahead)*smoothstep(0.,.46,ahead);
    outgoingLight+=vec3(.74,.82,1.)*exp(-lateral*lateral*9.)*water*breaks*headGlow*streak;
    if(d<22.)outgoingLight+=max(0.,ripple-.39)*vec3(.055,.064,.071)*downpour*water;
 }
 #include <opaque_fragment>
`

export function roadWater(mat, uniforms,roofsGL) {
  mat.customProgramCacheKey = () => 'aggregate-v5-' + mat.defines.APEX_TIER
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.uniforms.fixedIrradiance={value:lampTexture()}
    shader.vertexShader =
      'varying float streetBand; varying vec2 lane; varying vec3 roadWorld;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlane=uv;streetBand=0.;if(uv.y>52300.&&uv.y<54500.){streetBand=uv.y<52800.?1.:uv.y<53500.?2.:3.;lane.y-=900.*(streetBand-1.);}roadWorld=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      bakePreamble(shader,'aggregate')+decoding+declarations+roofsGL +
      shader.fragmentShader
        .replace('#include <map_fragment>', substrate.replace('/*crossingPaint*/',crossingPaint()))
        .replace('#include <roughnessmap_fragment>', shine)
        .replace('#include <normal_fragment_maps>', surfaceNormal)
        .replace('#include <aomap_fragment>',cavity+roadIllumination+`
          reflectedLight.indirectDiffuse*=1.-groundLights.r*.79;
          if(covered>.0){
            float service=1.-smoothstep(-4.,1.2,canopy.z);
            float lamp=1.-smoothstep(-6.,1.7,canopy.y);
            float intensity=lamp*.16+service*(.089+.39*nightPower);
            reflectedLight.directDiffuse+=intensity*diffuseColor.rgb*vec3(1.2,1.08,.918);
          }
          reflectedLight.directDiffuse+=shopLight(groundLights)*diffuseColor.rgb*(1.+water*.52);
          if(l>56390.&&l<56520.){
            float s=l-56000.;
            float dx=max(.0,abs(s-${lookoutCenter})-5.);
            float dz=x-22.431;
            float contact=smoothstep(18.,22.73,x);
            reflectedLight.indirectDiffuse*=1.-.33*contact;
            if(nightPower>.001){
              vec2 delta;
              float spill=2.546/(1.+.138*dx*dx+.157*dz*dz);
              ${pools}
              reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.796,.907,.346)*nightPower*spill;
            }
          }
          // The handrail lamps are fitted every twelve metres on A0.
          // Direct light on aggregate fades in at twilight. Reflected light
          // remains view-dependent in the separate wet-film calculation.
          if(l>184.597&&l<649.652&&nightPower>.004){
            float ds=mod(l-188.597+6.,12.)-6.;
            float sideLight=1./(1.+.338*ds*ds+1.167*(5.976-x)*(5.976-x));
            reflectedLight.directDiffuse+=vec3(3.28,1.97,.866)*nightPower*sideLight*diffuseColor.rgb;
          }
        `)
        .replace('#include <opaque_fragment>', specular)
    contactMask(shader,'localVisibility*(1.-atBay)')
  }
}


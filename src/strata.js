import * as T from 'three'
import {sampleTex} from './baked.js'
import aerial from '../assets/strata/aerial_rocks_02_diff_1k.jpg'
import composite from '../assets/strata/aerial_rocks_02_surface.png'
import veins from '../assets/strata/marble_cliff_06_diff_1k.jpg'
import detail from '../assets/strata/marble_cliff_06_surface.png'

export function fieldSamples(){
  const repeat=(src,key,color)=>{
    const map=sampleTex(src,key,color,2)
    map.wrapS=map.wrapT=T.RepeatWrapping
    return {value:map}
  }
  return {
    ledges:repeat(aerial,'Aerial Rocks 02',true),
    ledgeData:repeat(composite,'Aerial Rocks 02 · GL normal, AO, roughness',false),
    scree:repeat(veins,'Marble Cliff 06',true),
    screeData:repeat(detail,'Marble Cliff 06 · GL normal, AO, roughness',false)
  }
}

// Two staggered projections for steep faces. Weight against their actual
// plane normal; a near-grazing projection is never stretched over a valley.
export const highlandMaps=`
    uniform sampler2D ledges,ledgeData;
`
export const highlandRock=`
        float viewDetail=1.-smoothstep(212.,436.,length(vViewPosition));
        float apron=1.-smoothstep(.49,.887,reliefN.y);
        // Close to a switchback the valley floor and road cut are seen side
        // by side. Add horizontal shelves and smaller grassy pockets on
        // top-facing ground where a steep-face projection has no coverage.
        float soilRange=1.-smoothstep(57.,198.,length(vViewPosition));
        vec3 scar=vec3(0.);
        if(soilRange>.0001){
          vec2 bench=vec2(.913*p.x-.377*p.z,.377*p.x+.913*p.z);
          vec2 terrace=bench*.0396+.011*vec2(p.y,-p.y);
          vec3 bed=texture2D(ledges,terrace).rgb;
          vec4 bump=texture2D(ledgeData,terrace);
          vec3 litter=texture2D(soil,bench*.202).rgb;
          vec2 dxy=bump.rg*2.-1.;
          vec3 benchNormal=vec3(.913,.276,-.377)*dxy.x+vec3(.377,-.276,.913)*dxy.y;
          float pasture=smoothstep(.015,.093,bed.g-bed.b+.079*(litter.r-.208));
          vec3 shelf=bed*mix(vec3(.775,.911,1.165),vec3(.477,.776,.621),pasture);
          shelf*=clamp(.56+2.567*litter.g+.545*debris.g,.527,1.57)*(.373+.663*bump.b);
          float boughs=woodland*smoothstep(.171,.984,topographic.a);
          shelf=mix(shelf,shelf*vec3(.414,.61,.493)+vec3(.004,.009,.004),boughs);
          ground=mix(ground,shelf,soilRange*(1.-.634*apron)*.931);
          scar=benchNormal*soilRange*(1.-apron);
        }
        if(viewDetail>0. && apron>.0001){
        vec2 vterrace=vec2(p.y-.119*p.x+.193*p.z,p.y+.164*p.z-.082*p.x);
        vec2 ub=vec2(-p.z+.242*p.y,vterrace.x)*.01754;
        vec2 vb=vec2(p.x-.316*p.y,vterrace.y)*.01331;
        vec2 area=vec2(ub.x+.03*fold.b,vb.x+.03*fold.g);
        ub.x=area.x;
        vb.x=area.y;
        vec3 fm=abs(reliefN);
        float wx=smoothstep(.19,.82,fm.x/(.001+fm.x+fm.z));
        vec3 cliffLayer=mix(texture2D(ledges,vb).rgb,texture2D(ledges,ub).rgb,wx);
        vec4 detailX=texture2D(ledgeData,ub);
        vec4 detailZ=texture2D(ledgeData,vb);
        vec2 mX=2.*detailX.xy-1.,mZ=2.*detailZ.xy-1.;
        vec3 seamX=vec3(0.,.242,-1.)*mX.x+vec3(-.119,1.,.193)*mX.y;
        vec3 seamZ=vec3(1.,-.316,0.)*mZ.x+vec3(-.082,1.,.164)*mZ.y;
        float plateau=smoothstep(.038,.114,cliffLayer.g-cliffLayer.b);
        vec3 exposed=cliffLayer*mix(vec3(1.218,1.376,1.606),vec3(.535,.821,.777),plateau);
        exposed*=.46+2.486*debris.r;
        float ambientStone=mix(detailZ.b,detailX.b,wx);
        vec3 cracked=mix(exposed,granite,.12+.17*woodland)*(.41+.71*ambientStone);
        ground=mix(ground,cracked,viewDetail*apron*(1.-woodland*.77));
        scar+=mix(seamZ,seamX,wx)*apron;
        }
`
export const highlandNormals=`
        scar-=surfaceN*dot(scar,surfaceN);
        float rugged=.822*viewDetail;
        surfaceN=normalize(surfaceN+weathering*(.46-.19*woodland)+rugged*scar);
`

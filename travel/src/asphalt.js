import * as T from 'three'
import {surface} from './graphics.js'
import asphalt from '../../assets/cycles/aggregate_base.png'
import grains from '../../assets/cycles/aggregate_nra.png'
import {zinc} from '../../src/galvanized.js'
import wall from '../../assets/concrete_wall_004_diff_1k.jpg'
export function asphaltSet(ctx){
  const {climate,q}=ctx
  const aniso=[4,8,12,16][q]
  const map=surface(asphalt,1,true,aniso)
  const normalMap=surface(grains,1,false,aniso)
  const road=new T.MeshStandardMaterial({map,normalMap,metalness:.011,roughness:1,vertexColors:true})
  road.name='細粒度アスファルト'
  road.onBeforeCompile=(sh)=>{
    Object.assign(sh.uniforms,climate.u,{rainField:climate.sky.uniforms.ripples})
    sh.vertexShader=`attribute vec4 paint;varying vec3 roadW;varying vec4 lane;
      `+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        lane=paint;roadW=position;
      `)
    sh.fragmentShader=`varying vec3 roadW;varying vec4 lane;
      uniform sampler2D rainField;
      uniform float wet,day,night,time,rain,cloud,high,lampPower;
      uniform vec3 headPos,headDir,air;
      float stripe(float radius,float d,float aa){return 1.-smoothstep(radius-aa,radius+aa,abs(d));}
      float roadRnd(vec2 p){return texture2D(rainField,p).b;}
      `+sh.fragmentShader.replace('#include <map_fragment>',`
        vec2 laneUV=vMapUv;
        float across=laneUV.x;
        float x=abs(across),s=laneUV.y,halfRoad=lane.x;
        float into=min(lane.z,40.-lane.z);
        float roof=clamp(lane.w,0.,1.);
        vec2 p=roadW.xz;
        float grunge=roadRnd(p*.0134);
        vec3 baseNoise=texture2D(rainField,p*.051).rgb;
        float blemish=roadRnd(p*.37);
        vec2 st=mat2(.283,.164,-.164,.283)*laneUV+.16*(grunge-.5);
        vec3 gravel=texture2D(map,st).rgb;
        vec4 nra=texture2D(normalMap,st);
        vec2 perturb=(nra.rg*2.-1.)*mat2(.866,.5,-.5,.866);
        #if HIGH_ASPHALT == 1
        vec2 st2=mat2(.178,-.266,.266,.178)*laneUV+vec2(.250,-.11)*grunge;
        vec4 n2=texture2D(normalMap,st2);
        float mask=smoothstep(.363,.647,baseNoise.b*.38+.62*grunge);
        perturb=mix(perturb,(n2.rg*2.-1.)*mat2(.557,-.83,.83,.557),mask);
        gravel=mix(gravel,texture2D(map,st2).rgb,mask);
        nra.ba=mix(nra.ba,n2.ba,mask);
        #endif
        float edge=smoothstep(halfRoad-.61,halfRoad+.13,x+.27*(blemish-.5));
        float ledge=1.-smoothstep(.125,.49,abs(abs(x-halfRoad*.48+.078*grunge)-.805));
        float crack=smoothstep(.019,.145,gravel.g);
        float uneven=.884+.223*(baseNoise.b-.5)+.33*(grunge-.5)+.27*(blemish-.5);
        vec3 tar=mix(gravel,vec3(.095,.085,.079),.12)*vec3(.81,.855,.94)*(uneven-.16*ledge);
        tar=mix(tar,vec3(.068,.054,.041),edge*.67);
        float erode=perturb.x*.013+.054*(blemish-.52);
        float aa=min(.115,.007+fwidth(across)*.59);
        float aaS=min(.28,.011+fwidth(s)*.56);
        float laneInk=0.;float yellow=0.;float white=0.;
        if(lane.y>-.5){
          float show=smoothstep(.0,.22,into);
          float dash=stripe(1.82,mod(s,8.)-4.,aaS);
          float outer=stripe(.069,x-halfRoad+.315+erode,aa);
          float middle=stripe(.072,across+erode,aa);
          float centre=lane.y>.5?middle:0.;
          yellow=lane.y>1.5?centre:0.;
          white=max(outer,centre*dash*step(lane.y,1.5));
          yellow*=smoothstep(4.,4.32,into);
          white*=show;
          if(into<6.3){
            float zebra=stripe(1.26,into-2.26,aaS)*stripe(.198,mod(across+18.12,.804)-.402,aa);
            float stopLine=stripe(.19,into-5.16,aaS)*step(0.,across*(lane.z<20.?1.:-1.));
            white=max(white,max(zebra,stopLine)*step(x,halfRoad-.54));
          }
          // Utility covers sit inside the travelled lane, with a fine iron rim.
          vec2 man=vec2(across-1.22,mod(s+8.,64.)-32.);
          float distM=length(man);
          if(distM<.364&&roof<.3&&x<halfRoad-.4){
            float hatch=sin(181.*(man.x+man.y))*sin(181.*(man.x-man.y));
            float ring=stripe(.009,distM-.279,.007);
            tar=mix(tar,vec3(.039,.037,.033)*(.84+.22*hatch+.62*ring),1.-smoothstep(.319,.342,distM));
          }
        }else if(lane.y< -1.5){
          white=max(stripe(.061,mod(across+.046,2.65)-1.325,aa)*step(0.,s)*step(s,5.25),stripe(.061,s-5.26,aaS));
          white*=smoothstep(.0,1.,lane.z);
        }
        float paint=clamp(max(yellow,white)*(.495+.365*crack+.146*blemish),0.,1.);
        vec3 pigment=mix(vec3(.665,.665,.581),vec3(.846,.346,.04),yellow);
        tar=mix(tar,pigment,paint);
        float film=wet*(1.-roof);
        float pool=film*film*smoothstep(.573,.736,grunge*.26+baseNoise.b*.52+.22*blemish-.117*ledge);
        float water=clamp(film*(.46+.84*baseNoise.b),0.,1.);
        diffuseColor.rgb*=tar*(1.-water*(.46-.28*paint))*(1.-.175*edge)*mix(1.,nra.a,.80);
      `).replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=mix(clamp(nra.b+.023-.081*ledge+.05*edge,.548,.95),.6,paint);
        roughnessFactor=mix(roughnessFactor,.418+.12*(nra.b-.69),water);
        roughnessFactor=mix(roughnessFactor,.142+.074*rain,pool);
      `).replace('#include <normal_fragment_maps>',`
        perturb*=.665*(1.-paint*.44)*(1.-.71*pool);
        perturb+=pool*(baseNoise.rg-.5)*.082;
        normal=normalize(tbn*vec3(perturb,sqrt(max(.04,1.-dot(perturb,perturb)))));
      `).replace('#include <opaque_fragment>',`
        vec3 toRoad=roadW-headPos;
        float nearBeam=max(0.,dot(normalize(toRoad.xz),headDir.xz));
        float l=length(toRoad.xz);
        float reach=high>.5?94.:54.;
        float head=lampPower*pow(nearBeam,high>.5?42.:22.)*smoothstep(1.,5.,l)*(1.-smoothstep(reach*.32,reach,l));
        outgoingLight=mix(outgoingLight,tar*(.078+.068*pow(.5+.5*cos(s*.525),5.))*vec3(1.,.765,.53)+tar*head*vec3(1.4,1.14,.78),roof*.96);
        float fres=pow(1.-max(dot(normal,normalize(vViewPosition)),.0),4.);
        outgoingLight+=air*pool*.18*fres+pigment*paint*head*.146;
        #include <opaque_fragment>
      `)
  }
  road.defines={HIGH_ASPHALT:q>0?1:0}
  const concrete=surface(wall,1,true,aniso)
  const kerb=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const civil=new T.MeshStandardMaterial({map:concrete,vertexColors:true,roughness:.91,side:T.DoubleSide})
  const seam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const rail=zinc()
  rail.side=T.DoubleSide
  return {road,kerb,civil,seam,rail}
}

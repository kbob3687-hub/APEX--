import * as T from 'three'
import {surface} from './graphics.js'
import asphalt from '../../assets/cycles/aggregate_base.png'
import grains from '../../assets/cycles/aggregate_nra.png'
import {zinc} from '../../src/galvanized.js'
import wall from '../../assets/concrete_wall_004_diff_1k.jpg'
import verge from '../../assets/gravel_road_diff_1k.jpg'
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
        vec2 albedoUV=lane.y<-.5?roadW.xz:laneUV;
        vec2 st=mat2(.283,.164,-.164,.283)*albedoUV+.16*(grunge-.5);
        vec3 gravel=texture2D(map,st).rgb;
        vec4 nra=texture2D(normalMap,st);
        vec2 perturb=(nra.rg*2.-1.)*mat2(.866,.5,-.5,.866);
        #if HIGH_ASPHALT == 1
        vec2 st2=mat2(.162,-.226,.226,.162)*albedoUV+vec2(.250,-.11)*grunge;
        vec4 n2=texture2D(normalMap,st2);
        float mask=smoothstep(.363,.647,baseNoise.b*.38+.62*grunge);
        perturb=mix(perturb,(n2.rg*2.-1.)*mat2(.557,-.83,.83,.557),mask);
        gravel=mix(gravel,texture2D(map,st2).rgb,mask);
        nra.ba=mix(nra.ba,n2.ba,mask);
        #endif
        float edge=smoothstep(halfRoad-.61,halfRoad+.13,x+.27*(blemish-.5));
        if(lane.y< -1.5)edge=max(edge,1.-smoothstep(-1.11,-.41,s));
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
          float slot=abs(mod(across+1.325,2.65)-1.325);
          float gap=lane.z>.5?1.:smoothstep(3.84,4.,x);
          white=max(stripe(.054,slot-1.325,aa)*step(0.,s)*step(s,5.25),stripe(.046,s-5.26,aaS));
          white*=gap*step(x,halfRoad-.58);
          vec2 hit=vec2(max(0.,slot-.70),s-.75);
          float ao=1.-smoothstep(.07,.26,length(hit));
          float stain=1.-smoothstep(.16,.6,abs(slot-.8)+.21*baseNoise.r);
          tar*=1.-gap*(.46*ao+.177*stain*step(s,5.2)*step(0.,s));
          tar*=.914+.112*grunge;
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
  const kerb=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,shadowSide:T.BackSide})
  kerb.onBeforeCompile=shader=>{
    shader.uniforms.cement={value:concrete}
    shader.uniforms.wet=climate.u.wet
    shader.vertexShader='varying vec2 masonryUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 axis=abs(normal);
      if(axis.y>.73)masonryUV=position.xz;
      else masonryUV=vec2(axis.x>axis.z?position.z:position.x,position.y);
      masonryUV*=.384;`)
    shader.fragmentShader='uniform float wet;uniform sampler2D cement;varying vec2 masonryUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 surface=texture2D(cement,masonryUV).rgb;
      diffuseColor.rgb*=clamp(vec3(.538)+1.344*surface,vec3(.49),vec3(1.299))*(.898-.213*wet);`)
  }
  const apron=new T.MeshLambertMaterial({vertexColors:true})
  const pebbles=surface(verge,1,true,aniso)
  apron.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{wet:climate.u.wet,cement:{value:concrete},stones:{value:pebbles}})
    sh.vertexShader='attribute vec4 paint;varying vec4 panel; \n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      panel=vec4(uv,paint.xy);`)
    sh.fragmentShader='uniform sampler2D cement,stones;uniform float wet;varying vec4 panel; \n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float y=panel.y,s=panel.x;
      float margin=min(y,panel.z-y);
      float across=max(fwidth(y)*.53,.002),along=max(fwidth(s)*.58,.002);
      if(panel.w<.5){
        vec3 gravel=texture2D(stones,vec2(s*.163,y*.188)).rgb;
        vec3 sand=texture2D(stones,vec2(y*1.18,s*.78)).rgb;
        float dirt=smoothstep(.13,.835,y+.542*gravel.r);
        diffuseColor.rgb=mix(vec3(.081,.071,.064),vec3(.061,.046,.027),dirt)*
          min(vec3(1.86),vec3(.264)+gravel*1.846+sand*1.771);
        diffuseColor.rgb*=1.-.361*wet;
      }else{
        vec3 stone=texture2D(cement,vec2(s*.297,y*.271)).rgb;
        vec3 grit=texture2D(stones,vec2(y*1.45,s*1.67)).rgb;
        float wide=step(1.5,panel.w);
        float tile=wide>.5?.425:.96;
        float seamX=abs(mod(s,tile)-.5*tile);
        float seamY=abs(mod(y,.425)-.2125);
        float groove=1.-smoothstep(.0001,.008+along,seamX);
        groove=max(groove,wide*(1.-smoothstep(.001,.007+across,seamY)));
        groove*=1.-smoothstep(.021,.143,max(along,across));
        float rim=1.-smoothstep(.009,.09,margin);
        vec3 hue=vec3(.422)+stone*1.21+grit*.373;
        diffuseColor.rgb*=hue*(.866-.366*groove-.239*rim)*(1.-.295*wet);
        if(panel.w>2.5){
          float walk=y-.974;
          float tileEdge=1.-smoothstep(.142-across,.146+across,abs(walk));
          float ridges=(.5+.5*cos(walk*88.))*clamp(1.-across*19.,0.,1.);
          float joint=1.-smoothstep(.001,.009+along,abs(mod(s,.292)-.146));
          joint*=1.-smoothstep(.008,.069,along);
          vec3 block=vec3(.493,.311,.056)*(.835+.364*ridges-.399*joint)*hue;
          diffuseColor.rgb=mix(diffuseColor.rgb,block*(1.-.194*wet),tileEdge*.852);
        }
        if(wide>.5&&y<.364){
          float d=max(abs(mod(s+.5,12.)-6.)-.253,abs(y-.181)-.131);
          float mask=1.-smoothstep(-.011,.013+across,d);
          float groove=.5+.5*cos(s*161.);
          float frame=1.-smoothstep(-.029,-.012,d);
          float bar=clamp(1.-41.*along,.0,1.)*frame;
          vec3 iron=vec3(.082,.081,.073)*(.96-.46*frame+bar*(groove-.5))*(.881+.45*grit);
          diffuseColor.rgb=mix(diffuseColor.rgb,iron,mask);
        }
      }`)
  }
  const civil=new T.MeshStandardMaterial({map:concrete,vertexColors:true,roughness:.91,side:T.DoubleSide})
  const seam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const rail=zinc()
  rail.side=T.DoubleSide
  return {road,kerb,civil,seam,rail,apron}
}

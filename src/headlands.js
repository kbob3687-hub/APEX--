import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import source from '../assets/headlands_ao.glb'

export const lookoutCenter=474.5
export const railLights=[409,418,424,431,439,447,455,463,484,492,500]
export const towerPosition=[-253,0,-473]
const finishId={
  Light:1,Window:2,Beam:3,Concrete:-1,Slate:-1,Lime:-3,
  Cedar:-2,Ash:-2,Char:-2,Pine:-2,Tile:-3,Fire:-3
}

function shader(m,time,night){
  const deck=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,emissive:0xffffff})
  deck.name='Cedar, copper & limewash'
  deck.customProgramCacheKey=()=> 'eaves'
  deck.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{minutesAtSea:time,apronPower:night,grainStone:{value:m.cement.map}})
    s.vertexShader='attribute vec4 alloy;varying vec4 finish;varying vec3 local;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        finish=alloy;local=position;
      `)
    s.fragmentShader='uniform float minutesAtSea,apronPower;uniform sampler2D grainStone; varying vec4 finish;varying vec3 local;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 p=local.xz+local.y*vec2(.749,.688);
        vec3 patina=texture2D(grainStone,p*.121).rgb;
        float mottled=.37+dot(patina,vec3(.61,1.21,.31));
        if(finish.w<-.1){
          vec2 q=p*vec2(.163,2.071);
          float growth=texture2D(grainStone,q).r;
          float lightness=finish.w== -1.?1.:.57;
          float grain=finish.w== -2.?(.729+.84*growth):1.;
          diffuseColor.rgb*=mix(1.,clamp(mottled,.517,1.41),lightness)*grain;
        }
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(finish.x+(mottled-1.)*.148,.067,1.);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=finish.y;')
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float power=.0;
        if(finish.w==1.)power=.184+7.86*apronPower;
        if(finish.w==2.)power=.028+2.27*apronPower;
        if(finish.w==3.){
          // Six seconds per sweep. Only the light's directional aperture
          // brightens. No flash on the stonework or the observer's windshield.
          vec2 eye=normalize(cameraPosition.xz-vec2(-257.,-473.));
          float aligned=max(0.,dot(eye,vec2(cos(minutesAtSea),sin(minutesAtSea))));
          power=.281+apronPower*(1.97+12.8*pow(aligned,47.));
        }
        totalEmissiveRadiance*=diffuseColor.rgb*power;
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=finish.z;
        reflectedLight.indirectSpecular*=mix(.36,1.,finish.z);
        if(local.y<4.21&&local.z<.719){
          float u=abs(mod(local.x+2.,4.)-2.);
          float v=abs(local.z+2.86)-1.266;
          float down=1./(1.+.482*u*u+.693*v*v);
          float edge=1.-smoothstep(4.19,6.946,abs(local.x));
          float pool=down*edge*(1.-smoothstep(2.78,3.66,local.y));
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*pool*finish.z*apronPower*vec3(2.47,1.179,.484);
        }
      `)
  }
  return deck
}

function optic(scene,night,time){
  const geometry=new T.BufferGeometry().setFromPoints([new T.Vector3(-257,34.26,-473)])
  const lens=new T.ShaderMaterial({
    uniforms:{apronPower:night,minutesAtSea:time},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float minutesAtSea;
      varying float strength;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        vec2 eye=normalize(cameraPosition.xz-position.xz);
        float hit=max(0.,dot(eye,vec2(cos(minutesAtSea),sin(minutesAtSea))));
        strength=(.114+pow(hit,32.))*(1.-smoothstep(496.,1176.,-v.z));
        v.z+=3.4;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(20700./max(.1,-v.z),7.,112.);
      }`,
    fragmentShader:`
      uniform float apronPower;
      varying float strength;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float falloff=exp(-dot(p,p)*7.23)+.24*exp(-p.x*p.x*2.-p.y*p.y*721.);
        gl_FragColor=vec4(1.,.872,.574,apronPower*strength*falloff);
      }`
  })
  const point=new T.Points(geometry,lens)
  point.name='First light'
  scene.add(point)
  return point
}
export async function headlandKit(scene,r,m,join){
  const kit=(await new GLTFLoader().parseAsync(source.buffer,'')).scene
  const time={value:0},night={value:0},material=shader(m,time,night)
  function prop(name,p,heading,cast){
    const obj=new T.Mesh(join(kit,name,finishId),material)
    obj.name='V · '+name
    obj.position.copy(p)
    obj.rotation.y=-heading
    obj.castShadow=cast
    obj.receiveShadow=cast
    obj.layers.enable(2)
    scene.add(obj)
    return obj
  }
  const site=r.flat(lookoutCenter,-22.604,.095)
  const pavilion=prop('Overlook',site,r.sample(lookoutCenter).heading-Math.PI*.5,true)
  const light=prop('Beacon',new T.Vector3(...towerPosition),0,false)
  const glass=optic(scene,night,time)
  return {kit,update(pos,day,t){
    time.value=t*Math.PI/3
    night.value=(1.-day)**1.42
    pavilion.visible=pos.distanceToSquared(site)<578**2
    light.visible=pos.distanceToSquared(light.position)<1520**2
    glass.visible=night.value>.006&&light.visible
  }}
}

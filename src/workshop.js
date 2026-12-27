import * as T from 'three'
import atlas from '../assets/works/workshop.webp'
import hardware from '../assets/works/workshop.bin'
import {sampleTex} from './baked.js'
import {gateS} from './streets.js'

import {readFixture,common} from './fitout.js'
const shell=`
  uniform sampler2D benchLight,groundGrain,shopMirror;
  uniform mat3 toStudio;
  uniform mat4 benchProject;
  uniform lowp float mirrorStrength;
  uniform vec3 studioCentre;
  float lineAt(float center,float v,float halfSize,float w){
    return 1.-smoothstep(halfSize-w,halfSize+w,abs(v-center));
  }
  float joint(float x,float stepSize,float w){
    float q=abs(fract(x/stepSize+.5)-.5)*stepSize;
    return 1.-smoothstep(.001,.007+w,q);
  }
`
const compound=`
  vec3 bounce=texture2D(benchLight,chart).rgb;
  bounce=4.*bounce*bounce;
  float jointing=0.;
  float variation=0.;
  float paintMark=0.;
  vec2 site=machine.xz;
  vec2 ripple=vec2(0.);
  bool floorLayer=finish.w==2.;
  vec2 planar=floorLayer?site:vec2(machine.x+machine.z,machine.y);
  vec3 fine=texture2D(groundGrain,planar*.66).rgb;
  vec3 broad=texture2D(groundGrain,planar*.121+vec2(.31,.17)).rgb;
  variation=clamp((fine.g-.248)*.26+(broad.r-.27)*.57,-.213,.29);
  if(floorLayer){
    vec2 aa=clamp(fwidth(site),.0005,.16);
    jointing=max(joint(site.x+1.71,3.42,aa.x),joint(site.y+.91,3.4,aa.y));
    float x=abs(site.x);
    float stripe=lineAt(3.65,x,.047,.6*aa.x);
    float lane=lineAt(.62,site.y,7.21,aa.y);
    float dash=lineAt(.25,fract(.5*site.y),.186,.226*aa.y);
    float shortLine=lineAt(3.466,x,.022,.53*aa.x)*dash;
    float hatch=lineAt(.5,fract(site.y*.921+x*.89),.139,.5*(aa.x+aa.y));
    float safety=lineAt(5.32,x,1.14,aa.x)*lineAt(-7.067,site.y,1.61,aa.y);
    float edge=max(lineAt(8.68,x,.083,aa.x),lineAt(9.66,site.y,.064,aa.y));
    float white=lineAt(2.941,x,.483,aa.x)*lineAt(0.,abs(site.y-.49)-2.75,.023,.41*aa.y);
    paintMark=max(edge,max(max(shortLine,stripe)*lane,safety*hatch));
    float rubber=lineAt(.838,abs(x-2.44),.175,.16)+
      lineAt(.83+.063*site.y,abs(site.x+2.316),.18,.195);
    float track=clamp(rubber,0.,1.)*(1.-smoothstep(-2.47,5.9,site.y));
    float scratch=texture2D(groundGrain,site*vec2(1.19,.0432)).g;
    vec3 epoxy=diffuseColor.rgb*vec3(.269,.293,.321)*mix(.91,1.13,lane*step(x,3.59));
    epoxy=mix(epoxy,vec3(.796,.46,.129),paintMark*clamp(.891+.68*variation,0.,1.));
    epoxy=mix(epoxy,vec3(.72),.72*white);
    float binder=1.-.068*track-.34*track*scratch;
    diffuseColor.rgb=epoxy*binder*(.946+variation)*(1.-.549*jointing);
    ripple=vec2(fine.b-broad.g,fine.r-broad.b)*.078;
  }else{
    float u=planar.x;
    float seams=max(joint(u,2.61,fwidth(u)),joint(planar.y,1.121,fwidth(planar.y)));
    diffuseColor.rgb*=clamp(.91+1.33*variation,.62,1.22)*(1.-.361*seams);
  }
`
const layer=`
  if(floorLayer){
    // Trace rows of lights on the satin epoxy and blend a separate,
    // rough planar view of the live car. The bench atlas has no vehicles.
    vec3 ray=toStudio*inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float height=5.48/max(.061,ray.y);
    vec2 at=site+height*ray.xz;
    vec2 distanceToBulb=abs(mod(at+vec2(2.975,.9),vec2(5.95,3.4))-vec2(2.975,1.7));
    float panel=(1.-smoothstep(1.22,2.79,distanceToBulb.x))*(1.-smoothstep(.04,1.12,distanceToBulb.y));
    float row=smoothstep(.13,.45,ray.y)*(1.-smoothstep(8.,10.,abs(at.x)))
      *(1.-smoothstep(8.65,11.8,abs(at.y-1.82)));
    float fresnel=pow(max(0.,1.-max(0.,ray.y)),4.);
    float amount=clamp(.89+variation*.813-.78*jointing-.19*paintMark,.1,1.);
    reflectedLight.indirectSpecular+=amount*panel*row*vec3(.04,.037,.034);
    if(mirrorStrength>.001){
      vec3 worldSurface=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec4 projected=benchProject*vec4(worldSurface,1.);
      vec2 q=projected.xy/projected.w+ripple*.164;
      float lod=clamp(.32+abs(length(cameraPosition-worldSurface)-length(cameraPosition-studioCentre))*.52+roughnessFactor*2.8,1.,4.3);
      vec4 carImage=textureLod(shopMirror,q,lod);
      float edge=smoothstep(0.,.024,min(min(q.x,q.y),min(1.-q.x,1.-q.y)));
      float response=mirrorStrength*amount*(.271+.45*fresnel)*edge;
      reflectedLight.indirectSpecular*=1.-response*carImage.a;
      reflectedLight.indirectDiffuse*=1.-response*carImage.a;
      reflectedLight.indirectSpecular+=min(carImage.rgb,vec3(1.22))*response;
    }
  }
`
function studioMaterial(shellPart,outer,uniforms){
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,emissive:0xffffff})
  m.name=shellPart?'Workshop shell':outer?'Workshop facade':'Service tools'
  m.customProgramCacheKey=()=>'bench/'+m.name
  m.onBeforeCompile=s=>{
    if(shellPart)Object.assign(s.uniforms,uniforms)
    s.vertexShader=common+'attribute vec4 paint;attribute vec3 steady;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      machine=position; illumination=steady; chart=uv; finish=paint;
    `)
    s.fragmentShader=common+(shellPart?shell:'')+s.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+(shellPart?compound:''))
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=finish.r;
        ${shellPart?'roughnessFactor=clamp(roughnessFactor+variation*.45+jointing*.193,.215,.963);':''}
      `)
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=finish.g;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=finish.b*diffuseColor.rgb;')
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        ${outer?'':`
          // Fixed fixtures contribute once. The aperture still admits
          // changing sky, and the real headlights are on the direct path.
          vec3 portal=machine-vec3(0.,2.2,-9.75);
          float aperture=clamp(12.4/(14.3+dot(portal,portal)),0.,1.);
          reflectedLight.indirectDiffuse*=.085+.553*aperture;
          reflectedLight.indirectSpecular*=.237+.54*aperture;
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*${shellPart?'bounce':'illumination'}*(1.516-.66*finish.g);
          ${shellPart?layer:''}`}
      `)
  }
  return m
}

// Keep the floor reflection out of the ordinary driving path. It contains
// only vehicle meshes (layer 7), rendered to a low-resolution mip chain.
// Updates cease as soon as orbit, paint and probe have settled.
function planar(renderer,scene,car,q,uniforms){
  car.root.traverse(o=>{
    o.layers.enable(6)
    if(o.isMesh&&!o.material.transparent&&!o.material.isMeshDepthMaterial)o.layers.enable(7)
  })
  car.cam.traverse(o=>o.layers.enable(6))
  scene.traverse(o=>{
    if(o.isLight){o.layers.enable(6);o.layers.enable(7)}
  })
  if(!q)return ()=>{}
  const w=[0,384,576,768][q]
  const target=new T.WebGLRenderTarget(w,w*9/16,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  target.texture.name='Epoxy · vehicle'
  const mirror=new T.PerspectiveCamera()
  mirror.layers.set(7)
  const bias=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
  const last=new T.Matrix4(),center=uniforms.studioCentre.value,point=new T.Vector3(),old=new T.Color()
  let model=-1,tint=0,done=false,clock=0,water=0,lit=false,revision=-1
  return function(cam,enable,id,hour,rain,lamps){
    uniforms.mirrorStrength.value=enable?1:0
    if(!enable){done=false;return}
    const key=car.materials.Paint.color.getHex()
    if(done&&key===tint&&model===id&&hour===clock&&rain===water&&lamps===lit&&
       car.capture.revision===revision&&last.equals(cam.matrixWorld)&&mirror.projectionMatrix.equals(cam.projectionMatrix))return
    revision=car.capture.revision
    clock=hour
    water=rain
    lit=lamps
    last.copy(cam.matrixWorld)
    model=id
    tint=key
    done=car.capture.faces===6&&car.capture.weight>.993
    mirror.projectionMatrix.copy(cam.projectionMatrix)
    mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
    mirror.position.copy(cam.position)
    mirror.position.y=2*center.y-cam.position.y
    cam.getWorldDirection(point)
    point.y*=-1
    mirror.up.set(0,1,0).applyQuaternion(cam.quaternion)
    mirror.up.y*=-1
    mirror.lookAt(point.add(mirror.position))
    mirror.updateMatrixWorld()
    uniforms.benchProject.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse)
    const save=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),needs=renderer.shadowMap.needsUpdate
    renderer.getClearColor(old)
    renderer.shadowMap.needsUpdate=false
    try{
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
    }finally{
      renderer.setRenderTarget(save)
      renderer.setClearColor(old,alpha)
      renderer.shadowMap.needsUpdate=needs
    }
    uniforms.shopMirror.value=target.texture
  }
}
export function workshop(scene,r,m,q){
  const origin=r.flat(gateS,-205)
  const t=r.sample(gateS).heading+Math.PI*.5
  const shop=new T.Group()
  shop.name='Coast Motor Works'
  shop.position.copy(origin)
  shop.rotation.y=-t
  shop.updateMatrixWorld(true)
  scene.add(shop)
  const inverse=shop.matrixWorld.clone().invert()
  const proscenium=new T.Box3(new T.Vector3(-4.56,-.35,-10.74),new T.Vector3(4.56,4.55,-8.97)).applyMatrix4(shop.matrixWorld)
  const opening=[[-4.39,0],[4.39,0],[4.39,4.53],[-4.39,4.53]]
    .map(([x,y])=>new T.Vector3(x,y-.073,-9.645).applyMatrix4(shop.matrixWorld))
  const planes=opening.map(()=>new T.Plane())
  const sight=new T.Vector3(0,1.86,-9.645).applyMatrix4(shop.matrixWorld)
  const tex=sampleTex(atlas,'Workshop · fixed lamps',false)
  tex.flipY=false
  const uniforms={
    benchLight:{value:tex},groundGrain:{value:m.cement.map},
    toStudio:{value:new T.Matrix3().setFromMatrix4(inverse)},studioCentre:{value:origin},
    benchProject:{value:new T.Matrix4()},mirrorStrength:{value:0},shopMirror:{value:null}
  }
  const data=new DataView(hardware.buffer,hardware.byteOffset,hardware.byteLength)
  const cursor={at:0},details=studioMaterial(false,false,uniforms)
  const parts=[]
  for(const name of ['Shell','Enclosure','Frame','Service']){
    const g=readFixture(data,cursor)
    const mat=parts.length>=2?details:studioMaterial(!parts.length,parts.length===1,uniforms)
    const o=new T.Mesh(g,mat)
    o.name='Workshop '+name
    o.layers.enable(6)
    if(parts.length<3||q>1)o.layers.enable(2)
    o.castShadow=parts.length===1
    o.receiveShadow=true
    if(!parts.length)o.renderOrder=-4
    shop.add(o)
    parts.push(o)
  }
  if(cursor.at!==data.byteLength)throw Error('Incomplete workshop')
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),eye=new T.Vector3()
  let reflect,mask=0,near=false
  return {
    origin,
    connect(renderer,car,labels){
      labels.traverse(o=>o.layers.enable(6))
      reflect=planar(renderer,scene,car,q,uniforms)
    },
    get portal(){return near&&!mask?planes:null},
    get closed(){return !!mask},
    ground(cam,photo,id,hour,rain,lamps){reflect(cam,near&&photo,id,hour,rain,lamps)},
    update(cam,pos){
      const dist=origin.distanceToSquared(pos)
      if(mask){cam.layers.mask=mask;mask=0}
      shop.visible=dist<637*637
      near=false
      if(shop.visible){
        parts[2].visible=dist<(q>1?172:112)**2
        parts[3].visible=dist<(q>1?96:76)**2
        if(dist<23*23){
          cam.updateMatrixWorld(true)
          eye.copy(cam.position).applyMatrix4(inverse)
          // A solid wall fills these views. Only the real doorway can
          // admit a sight line to the city, so test it before submission.
          near=Math.abs(eye.x)<10.24&&eye.z> -9.31&&eye.z<11.78&&eye.y>.04&&eye.y<6.08
          if(near){
            frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
            for(let j=0;j<4;j++){
              const plane=planes[j].setFromCoplanarPoints(cam.position,opening[j],opening[(j+1)%4])
              if(plane.distanceToPoint(sight)<0)plane.negate()
            }
            if(!frustum.intersectsBox(proscenium)){
              mask=cam.layers.mask
              cam.layers.set(6)
            }
          }
        }
      }
    }
  }
}

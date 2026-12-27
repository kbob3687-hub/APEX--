import * as T from 'three'
import {fixed} from './graphics.js'
import {clamp} from './region.js'
import flowers from '../assets/miscanthus.webp'

// Local Cycles atlas with no baked sun or sky. Curved crossed strips, rooted
// on the actual cut slopes. Tilt normals toward the upper canopy even on the
// back face. The crossed cards do not need a second winding for translucency.
function cluster(detailed){
  const p=[],n=[],uv=[],ix=[],tint=[]
  const sheets=detailed?3:2
  const steps=detailed?2:1
  for(let j=0;j<sheets;j++){
    const angle=j*Math.PI/sheets,c=Math.cos(angle),s=Math.sin(angle)
    const shift=j===1?.056:j===2?-.049:0
    for(let y=0;y<=steps;y++){
      const v=y/steps
      for(let x=0;x<=steps;x++){
        const u=x/steps,a=u-.5,b=shift+(1-a*a*4)*.097*(1.-v*.58)
        p.push(c*a-s*b,v*(j===0?1:j===1?.889:.947),s*a+c*b)
        n.push(c*a*.884-s*.151,.59+v*.52,s*a*.884+c*.151)
        const k=.52+.58*Math.min(1,v*1.52)
        tint.push(k,k,k)
        uv.push(j===2?1-u:u,v)
        if(!x||!y)continue
        const i=p.length/3-1,t=i-steps-1
        ix.push(t-1,t,i,t-1,i,i-1)
      }
    }
  }
  const g=new T.BufferGeometry()
  for(const [key,attr,count]of [['position',p,3],['normal',n,3],['color',tint,3],['uv',uv,2]])
    g.setAttribute(key,new T.Float32BufferAttribute(attr,count))
  g.setIndex(ix);g.computeBoundingSphere()
  return g
}
export function field(ctx){
  const {climate,config,q}=ctx
  const image=new T.TextureLoader().load(flowers)
  image.anisotropy=q>1?4:2;image.colorSpace=T.SRGBColorSpace
  const material=new T.MeshLambertMaterial({map:image,alphaTest:config.aa?.255:.281,
    vertexColors:true,alphaToCoverage:config.aa,side:T.DoubleSide})
  // High tier casts selected near tuft shadows with the same atlas and bend.
  const shadow=new T.MeshDepthMaterial({map:image,alphaTest:.438,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
  shadow.onBeforeCompile=material.onBeforeCompile=shader=>{
    shader.uniforms.windTime=climate.u.time
    shader.uniforms.damp=climate.u.rain
    shader.vertexShader='attribute vec4 tuft; uniform float windTime,damp;\n'+shader.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        float index=tuft.x;
        vec2 cell=vec2(mod(index,3.),2.-floor(index/3.));
        vMapUv=(cell+vec2(mix(.006,.994,vMapUv.x),mix(.021,.992,vMapUv.y)))/3.;`)
      .replace('#include <project_vertex>',`
        vec2 origin=instanceMatrix[3].xz;
        vec2 localOffset=(mat3(instanceMatrix)*transformed).xz;
        transformed.y+=dot(tuft.yz,localOffset)*(1.-.87*uv.y)/instanceMatrix[1].y;
        float wave=dot(origin,vec2(.635,-.797))+windTime*1.528;
        float bend=sin(wave)+.431*sin(.626*wave+windTime*1.812+tuft.w);
        vec2 sway=vec2(.87,-.43)*(.055+.064*damp)*(.46+max(-1.4,bend))*uv.y*uv.y;
        if(index>3.5)sway*=.25;
        transformed.x+=dot(normalize(instanceMatrix[0].xz),sway);
        transformed.z+=dot(normalize(instanceMatrix[2].xz),sway);
        #include <project_vertex>`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;`)
  }
  const roots=[cluster(false),cluster(true)],model=new T.Object3D()
  function batch(group,rows,lod){
    if(!rows.length)return
    const g=roots[!lod&&q>0?1:0].clone(),count=rows.length
    const m=new T.InstancedMesh(g,material,count)
    const data=new Float32Array(count*4)
    for(let i=0;i<count;i++){
      const {p,h,w,tint,yaw,index}=rows[i]
      data.set([index,clamp(p.gx,-1,1),clamp(p.gz,-1,1),yaw*5.4],i*4)
      model.position.set(p.x,p.y-.036,p.z)
      model.rotation.set(0,yaw,0)
      model.scale.set(w,h,w);model.updateMatrix()
      m.setMatrixAt(i,model.matrix);m.setColorAt(i,tint)
    }
    g.setAttribute('tuft',new T.InstancedBufferAttribute(data,4))
    m.computeBoundingSphere();m.boundingSphere.radius+=1.5
    m.castShadow=q>=2&&!lod;m.customDepthMaterial=shadow;m.receiveShadow=!lod
    m.renderOrder=3;group.add(fixed(m,'薄とコキア'))
  }
  return {batch}
}

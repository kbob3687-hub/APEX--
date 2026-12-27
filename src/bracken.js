import * as T from 'three'
import { random, noise } from './route.js'
import fronds from '../assets/forest/bracken.png'

// The texture is a Cycles albedo plate of four pinnate leaves, never a lit
// card of a whole plant. Arch and twist the stems in the actual terrain.
function rosette(q) {
  const P=[], N=[], uv=[], I=[], tint=[], rng=random(19451)
  const leaves=q>1?12:9, seg=q>1?6:4
  for(let i=0;i<leaves;i++){
    const az=i*2.399963+.245*rng()
    const ca=Math.cos(az), sa=Math.sin(az)
    const long=.675+.347*rng(), bend=.189+.937*i/leaves, span=long*(.595-.332*i/leaves)
    const sc=.517+.719*rng()
    const tile=(i*3+2)%4
    const twist=(rng()-.5)*1.56
    for(let j=0;j<=seg;j++){
      const t=j/seg, d=long*(.12*t+.695*t*t), y=long*t*(1.57-bend*t)-.08
      const width=.129*long*(.872+.162*t)
      for(let k=0;k<2;k++){
        const u=width*(2*k-1), curl=twist*t
        const w=u*Math.cos(curl)+span*.07*t*t
        P.push(ca*d-sa*w,y+Math.sin(curl)*u,sa*d+ca*w)
        const nx=ca*(1.19*t-1.05)+sa*.48*curl,nz=sa*(1.19*t-1.05)-ca*.48*curl
        N.push(nx,.528+.462*t,nz)
        uv.push((tile+.014+.972*k)/4,t)
        const value=sc*(.18+.97*t)
        tint.push(value,value,value*.94)
      }
      const v=P.length/3-2
      if(j)I.push(v-2,v-1,v,v-1,v+1,v)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,a,size] of [['position',P,3],['uv',uv,2],['normal',N,3],['color',tint,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(a,size))
  g.normalizeNormals()
  g.setIndex(I)
  return g
}

export function undergrowth(forest,route,ground,quality,imprint){
  if(!quality)return
  const radius=[0,43,65,81][quality]
  const map=new T.TextureLoader().load(fronds)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=2
  const m=new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,alphaTest:.278,alphaToCoverage:true})
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
      .replace('#include <opaque_fragment>',`
        #if NUM_DIR_LIGHTS > 0
          float fwd=pow(max(0.,dot(-normalize(vViewPosition),directLight.direction)),3.);
          outgoingLight+=directLight.color*diffuseColor.rgb*vec3(.92,1.,.48)*(.038+.12*fwd);
        #endif
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=>'fronds'
  const cap=[0,414,1050,1710][quality], mesh=new T.InstancedMesh(rosette(quality),m,cap)
  mesh.name='Bracken'
  mesh.count=0
  mesh.frustumCulled=false
  mesh.renderOrder=3
  mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0,new T.Color(1,1,1))
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  forest.add(mesh)
  // Store one immutable table per road cell. Update only the nearby pool.
  const bins=[], step=23, up=new T.Vector3(0,1,0), obj=new T.Object3D(), n=new T.Vector3()
  for(let start=0;start<route.length;start+=step){
    const rows=[]
    const rng=random(33431+start*11)
    for(const side of [1,-1]){
      for(let ds=rng();ds<step;ds+=.395+rng()*.591){
        const center=start+ds
        const x0=7.83+rng()**1.48*19.7
        const bed=route.forest(center)
        if(!bed||bed<.68*rng()||!route.density(center,x0*side))continue
        const age=noise(center*.053,x0*.173)
        const grass=age+rng()*.71
        if(grass<.063)continue
        const count=3+Math.floor(5*rng()), fresh=rng()*.51+age*.48
        for(let j=0;j<count;j++){
          const s=center+(rng()-.5)*4.1, u=x0+(rng()-.5)*3.79, x=side*u
          if(u<7.48||s<0||s>route.length||route.sample(s).curve*x>.72||
             !route.density(s,x)||route.clearance?.(s,x))continue
          const p=ground(s,x)
          if(p.flatness<.537||p.y<1.2)continue
          const a=(.64+.545*rng())*(1.06+.24*grass)*(u>11?1:.734)
          obj.position.copy(p)
          n.set(p.nx,p.flatness,p.nz).lerp(up,.35).normalize()
          obj.quaternion.setFromUnitVectors(up,n)
          obj.rotateY(rng()*Math.PI*2)
          obj.scale.set(a,a*(.604+.498*rng()),a)
          obj.updateMatrix()
          const gold=rng()*.41+.83-fresh*.19, light=.605+.63*rng()
          const c=new T.Color(gold*light,light*(.86+.27*fresh),light*(.798+.257*fresh))
          const rank=rng()
          if(quality>1||rank<.676)imprint?.(s,x,a,true)
          if(quality>1||rank<.676)rows.push({p,c,m:obj.matrix.clone(),sphere:new T.Sphere(p,2.15*a)})
        }
      }
    }
    if(rows.length)bins.push({s:start+step*.5,rows})
  }
  const tmp=new T.Matrix4()
  return {
    update(s,frustum,eye){
      let i=0
      for(const cell of bins){
        if(Math.abs(s-cell.s)>radius+step*.5+23)continue
        for(const plant of cell.rows){
          const delta=plant.p.distanceToSquared(eye)
          if(delta>radius*radius||!frustum.intersectsSphere(plant.sphere))continue
          if(i>=cap)break
          const fade=Math.min(1,(radius-Math.sqrt(delta))/(radius*.313))
          // Fade clumps into the floor, leaving the root fixed in place.
          tmp.copy(plant.m)
          if(fade<1)tmp.scale(n.setScalar(fade))
          mesh.setMatrixAt(i,tmp)
          mesh.setColorAt(i++,plant.c)
        }
      }
      mesh.count=i
      mesh.visible=i>0
      if(i){
        for(const [a,k] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]]){
          a.clearUpdateRanges()
          a.addUpdateRange(0,k*i)
          a.needsUpdate=true
        }
      }
    },
    dispose(){m.dispose();map.dispose()}
  }
}

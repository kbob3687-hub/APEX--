import * as T from 'three'
import {clamp,mix,smooth,sq} from './region.js'
import {fixed,visits} from './graphics.js'
import {barkScan,nearBranches,roundedAtlas,crownEnvelope} from '../../src/foliage.js'
import nursery from '../../assets/grove/nursery.bin'
import tiles from '../../assets/grove/tiles.json'
import crowns from '../../assets/grove/silva.webp'
import foliage from '../../assets/grove/sprays.webp'
import visibility from '../../assets/grove/bent.png'

const header=new DataView(nursery.buffer,nursery.byteOffset,4).getUint32(0,true)
const records=JSON.parse(new TextDecoder().decode(nursery.subarray(4,4+header)))
function treeGeometry(name){
  const [start,n,count]=records[name]
  const offset=nursery.byteOffset+4+header+start*2
  const m=new Int16Array(nursery.buffer,offset,n*11)
  const data=new Float32Array(m.length)
  for(let j=0;j<m.length;j++)data[j]=m[j]/(j%11<3?1024:30000)
  const buf=new T.InterleavedBuffer(data,11),g=new T.BufferGeometry()
  for(const [name,n,i]of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]])
    g.setAttribute(name,new T.InterleavedBufferAttribute(buf,n,i))
  g.setIndex(new T.BufferAttribute(new Uint16Array(nursery.buffer,offset+n*22,count),1))
  g.computeBoundingSphere()
  g.userData.shared=true
  return g
}
function patch(shader,card,ctx){
  const {climate}=ctx
  shader.uniforms.tWind=climate.u.time
  shader.uniforms.airWet=climate.u.rain
  shader.uniforms.foot=climate.u.carXZ
  shader.vertexShader='uniform float tWind,airWet; uniform vec2 foot;attribute float treeMix;varying float wildMix;\n'+shader.vertexShader
    .replace('#include <uv_vertex>',`
      #include <uv_vertex>
      wildMix=treeMix;`)
    .replace('#include <project_vertex>',`
      vec2 rootLoc=instanceMatrix[3].xz;
      vec2 offsetFromViewer=rootLoc-foot;
      float nearWind=1.-smoothstep(2916.,24025.,dot(offsetFromViewer,offsetFromViewer));
      if(nearWind>0.){
        float h=max(0.,transformed.y*instanceMatrix[1].y);
        float t=dot(rootLoc,vec2(.267,-.285))+tWind;
        vec2 localVector=(mat3(instanceMatrix)*transformed).xz;
        float wave=sin(t+dot(localVector,vec2(.3,.226)))+.27*sin(t*3.352+.615*h);
        float breeze=(.35+airWet*1.37)*nearWind*smoothstep(.03,.578,h)*(.068+.0085*min(16.,h));
        vec2 shift=breeze*vec2(.747,-.39)*(.73+.732*wave);
        vec2 vx=instanceMatrix[0].xz,vz=instanceMatrix[2].xz;
        transformed.x+=dot(vx,shift)/max(.005,dot(vx,vx));
        transformed.z+=dot(vz,shift)/max(.005,dot(vz,vz));
      }
      #include <project_vertex>`)
  shader.fragmentShader='varying float wildMix;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
    #include <alphatest_fragment>
    if(wildMix>0.&&wildMix<1.){
      vec3 ran=fract(floor(gl_FragCoord.xyx)*vec3(.1031,.103,.0973));
      ran+=dot(ran,ran.yzx+33.33);
      float threshold=fract((ran.x+ran.y)*ran.z);
      if(${card?'threshold<smoothstep(.23,1.,wildMix)':'threshold>=smoothstep(0.,.78,wildMix)'})discard;
    }`)
}
function created(url,srgb=true){
  const m=new T.TextureLoader().load(url);m.anisotropy=2
  if(srgb)m.colorSpace=T.SRGBColorSpace
  return m
}
export function botany(ctx){
  const {q,scene,config}=ctx
  const atlas=created(crowns),sprays=created(foliage),bent=created(visibility,false),pine=barkScan()
  const base=crownEnvelope(q)
  const common={side:T.DoubleSide,vertexColors:true,alphaToCoverage:config.aa}
  const distant=new T.MeshLambertMaterial({...common,map:atlas,alphaTest:q?.259:.305})
  const depth=new T.MeshDepthMaterial({map:atlas,alphaTest:.33,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
  distant.onBeforeCompile=depth.onBeforeCompile=shader=>{
    patch(shader,true,ctx)
    roundedAtlas(shader,bent)
  }
  const close=new T.MeshLambertMaterial({...common,map:sprays,alphaTest:q?.29:.35})
  const leafDepth=new T.MeshDepthMaterial({map:sprays,alphaTest:.34,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
  close.onBeforeCompile=shader=>{
    patch(shader,false,ctx)
    nearBranches(shader,pine,true)
  }
  leafDepth.onBeforeCompile=shader=>{
    patch(shader,false,ctx)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'if(vMapUv.x>=0.)diffuseColor.a*=texture2D(map,vMapUv).a;')
  }
  const pools=new Map,model=new T.Object3D(),last=new T.Vector2(1e6,1e6)
  function makePool(name){
    const h=tiles[name][5]
    const cap=h>6?[21,42,108,254][q]:h>2?[46,110,224,410][q]:[76,164,345,585][q]
    const g=treeGeometry(name)
    const fade=new T.InstancedBufferAttribute(new Float32Array(cap),1).setUsage(T.DynamicDrawUsage)
    g.setAttribute('treeMix',fade)
    const mesh=new T.InstancedMesh(g,close,cap)
    mesh.customDepthMaterial=leafDepth
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.name='近景 • '+name
    mesh.castShadow=h>1.5||q>=2;mesh.receiveShadow=true
    mesh.renderOrder=2;mesh.count=0;mesh.visible=false
    scene.add(mesh)
    const obj={mesh,cap,fade,items:[]}
    pools.set(name,obj)
    return obj
  }
  function batch(group,rows,lod,herb=false){
    if(!rows.length)return
    const n=rows.length,g=base.clone()
    const m=new T.InstancedMesh(g,distant,n)
    const defs=new Float32Array(4*n),slope=new Int16Array(2*n),shifts=new Float32Array(2*n)
    const a=new T.InstancedBufferAttribute(new Float32Array(n),1).setUsage(T.DynamicDrawUsage)
    const candidates=group.userData.specimens??(group.userData.specimens=[])
    for(let i=0;i<n;i++){
      const {name,p,h,w,yaw,tint}=rows[i]
      const [u,v,r,b,W,H,cx,cy]=tiles[name]
      defs.set([u/2048,1-(v+b)/2048,r/2048,b/2048],i*4)
      shifts.set([cx/W,cy/H-.5],i*2)
      slope[i*2]=clamp(p.gx*15400,-32000,32000)*smooth(5.,1.6,h)|0
      slope[i*2+1]=clamp(p.gz*15400,-32000,32000)*smooth(5.,1.6,h)|0
      model.position.set(p.x,p.y,p.z)
      model.rotation.set(0,yaw,0)
      model.scale.set(w,h,w)
      model.updateMatrix()
      m.setMatrixAt(i,model.matrix);m.setColorAt(i,tint)
      if(lod||!records[name]||!q&&herb)continue
      const reach=H>6?[21,31,58,89][q]:H>2?[0,18,29,47][q]:[0,12,21,35][q]
      candidates.push({name,p,w:w/W,h:h/H,yaw,tint,a,i,reach,small:H<2})
    }
    g.setAttribute('plot',new T.InstancedBufferAttribute(defs,4))
    g.setAttribute('rootShift',new T.InstancedBufferAttribute(shifts,2))
    g.setAttribute('soilGradient',new T.InstancedBufferAttribute(slope,2,true))
    g.setAttribute('treeMix',a)
    m.customDepthMaterial=depth
    m.castShadow=!lod&&(!herb||q>1);m.receiveShadow=lod<2
    m.renderOrder=herb?3:4
    m.computeBoundingSphere();m.boundingSphere.radius+=8
    group.add(visits(fixed(m,herb?'下草':'里山'),!herb,false,!herb))
  }
  let active=[]
  let prev=0
  function update(p,time,dt,force){
    const loaded=ctx.stream.flora()
    if(!force&&sq(last.x-p.x,last.y-p.z)<.94&&prev===ctx.stream.created)return
    last.set(p.x,p.z);prev=ctx.stream.created
    for(const elem of active){elem.a.array[elem.i]=0;elem.a.needsUpdate=true}
    active=[]
    for(const a of pools.values())a.items.length=0
    for(const {group,lod} of loaded.values()){
      const c=group.userData.specimens
      if(lod||!c)continue
      for(const v of c){
        const d=sq(v.p.x-p.x,v.p.z-p.z)
        if(d>v.reach*v.reach)continue
        v.d=Math.sqrt(d)
        const pool=pools.get(v.name)??makePool(v.name)
        pool.items.push(v)
      }
    }
    for(const {items,cap,mesh,fade} of pools.values()){
      if(items.length>cap)items.sort((a,b)=>a.d-b.d)
      const n=Math.min(items.length,cap)
      mesh.visible=n!==0
      mesh.count=n
      if(!n)continue
      for(let i=0;i<n;i++){
        const a=items[i],{p,w,h,small,yaw,tint}=a
        model.position.set(p.x,p.y+(small?.035:0),p.z)
        model.rotation.set(0,yaw,0)
        model.scale.set(w,h,w)
        model.updateMatrix()
        if(small){
          const x=model.matrix.elements
          x[1]=p.gx*x[0]+p.gz*x[2];x[9]=p.gx*x[8]+p.gz*x[10]
        }
        mesh.setMatrixAt(i,model.matrix);mesh.setColorAt(i,tint)
        fade.array[i]=a.a.array[a.i]=smooth(a.reach,a.reach*.717,a.d)
        a.a.needsUpdate=true
        active.push(a)
      }
      mesh.computeBoundingSphere()
      mesh.instanceColor.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true
      fade.needsUpdate=true
    }
  }
  return {atlas,batch,tiles,update,get count(){return active.length}}
}

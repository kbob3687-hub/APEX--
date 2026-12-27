import * as T from 'three'
import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import archive from '../assets/japan.gz'
import {streetAtlas} from './signage.js'
import {visits,Instances,colour} from './graphics.js'
import {turn,point,seed,clamp} from './region.js'
import {railPhase,signalState} from './drive.js'

export function models(ctx) {
  const {q,climate}=ctx
  const buf=gunzipSync(archive),data=new DataView(buf.buffer,buf.byteOffset,buf.byteLength)
  const offset=data.getUint32(0,true)+4
  const table=JSON.parse(new TextDecoder().decode(buf.subarray(4,offset)))
  const library={}
  for(const [name,[k,n,nid]]of Object.entries(table)){
    const p=new Float32Array(n*3),normal=new Int8Array(n*3),color=new Uint8Array(n*3)
    const st=new Uint16Array(n*2),params=new Uint8Array(n*4)
    let i=offset+k
    for(let j=0;j<n;j++,i+=20){
      for(let a=0;a<3;a++){
        p[j*3+a]=data.getInt16(i+a*2,true)*.001
        normal[j*3+a]=data.getInt8(i+6+a)
        color[j*3+a]=data.getUint8(i+9+a)
      }
      for(let a=0;a<2;a++)st[j*2+a]=data.getUint16(i+12+a*2,true)
      params.set(buf.subarray(i+16,i+20),j*4)
    }
    const idx=new Uint16Array(buf.buffer,buf.byteOffset+i,nid)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(p,3))
    g.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    g.setAttribute('color',new T.BufferAttribute(color,3,true))
    g.setAttribute('uv',new T.BufferAttribute(st,2,true))
    g.setAttribute('paint',new T.BufferAttribute(params,4,true))
    g.setIndex(new T.BufferAttribute(idx,1))
    g.computeBoundingBox();g.computeBoundingSphere()
    g.userData.shared=true;g.name=name
    library[name]=g
  }
  const atlas=streetAtlas(q)
  const material=new T.MeshStandardMaterial({name:'Kohan // AO • 01',map:atlas,vertexColors:true,side:T.FrontSide})
  material.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,climate.u)
    sh.vertexShader=`attribute vec4 paint;
    varying vec4 coat;
    varying vec3 surfacePoint;
    varying float blockHash;
    `+sh.vertexShader.replace('#include <color_vertex>',`
      vec3 origin=modelMatrix[3].xyz;
      coat=paint;
      vColor=pow(color,vec3(2.18));
      vec3 vp=position;
      #ifdef USE_INSTANCING
        vp=(instanceMatrix*vec4(position,1.)).xyz;
        origin=instanceMatrix[3].xyz;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vColor*=mix(vec3(1.),instanceColor,coat.a);
      #endif
      surfacePoint=(modelMatrix*vec4(vp,1.)).xyz;
      blockHash=fract(sin(dot(floor(origin.xz),vec2(.457,.143)))*217.641);
      vec2 tile=floor(vMapUv*8.);
      float index=tile.x+tile.y*8.;
      if(index==16.){
        float u=floor(blockHash*16.);
        vMapUv+=vec2(mod(u,8.),floor(u/8.))*.125;
      }
    `)
    sh.fragmentShader=`uniform float wet,day,night,cloud;
      varying vec4 coat;
      varying float blockHash;
      varying vec3 surfacePoint;
      `+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float mottled=texture2D(noiseAt,surfacePoint.xz*.084+vec2(.007,.211)*surfacePoint.y).b;
      float chips=texture2D(noiseAt,(surfacePoint.xz+vec2(.471,.536)*surfacePoint.y)*.572).b;
      float wall=clamp((coat.g-.35)*2.,0.,1.);
      diffuseColor.rgb*=1.+(.29*(mottled-.5)+.21*(chips-.5))*wall;
      diffuseColor.rgb*=1.-.28*wet*wall;
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(coat.g+.19*(chips-.5)-.16*wet,.097,.99);
    `).replace('#include <metalnessmap_fragment>',`
      float metalnessFactor=coat.r;
    `).replace('#include <emissivemap_fragment>',`
      float lit=mix(.054,.28+1.83*night,smoothstep(.05,.51,coat.b));
      totalEmissiveRadiance=diffuseColor.rgb*coat.b*lit;
      if(coat.b<.10&&coat.g<.31&&blockHash>.70)totalEmissiveRadiance+=vec3(.79,.469,.207)*night*.214;
    `)
    sh.fragmentShader='uniform sampler2D noiseAt;\n'+sh.fragmentShader
    sh.uniforms.noiseAt=climate.sky.uniforms.ripples
  }
  function get(name,lod=0){return library[name+'.'+lod]}
  const seen=new Set()
  function place(inst,k,lod,p,az,scale=1,up=scale,depth=scale,tint=0xffffff){
    // +Z, the public-facing side of the model, points at the specified bearing.
    const g=get(k,lod)
    if(!g)throw Error('Missing object '+k+'.'+lod)
    const m=new T.Matrix4().makeRotationY(Math.PI-az)
    m.scale(new T.Vector3(scale,up,depth)).setPosition(p.x,p.y,p.z)
    inst.add(g,m,tint);seen.add(k)
  }
  return {get,place,library,material,atlas,seen}
}

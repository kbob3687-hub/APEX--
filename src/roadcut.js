// Build a second, finer sampling of the same embankment. Each point starts
// on a triangle of the old mesh, including at the shoulder and every seam.
// The exact resulting triangles are available to the vegetation placement pass.
import * as T from 'three'
import {mix,clamp,smooth,noise} from './route.js'
import {distanceMesh} from './scenery.js'
import marble from '../assets/strata/marble_cliff_06_relief.bin'
import survey from '../assets/strata/aerial_rocks_02_relief.bin'

export function embankment(sources,fragments,grass,quality){
  const material=new T.MeshStandardMaterial({
    map:sources.scree.value,normalMap:sources.screeData.value,side:T.DoubleSide,
    roughness:.881,vertexColors:true
  })
  const moisture={value:0}
  material.name='Exposed beds'
  material.userData.moisture=moisture
  material.customProgramCacheKey=()=>'embankment-'+quality
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{moisture,slab:sources.ledges,slabData:sources.ledgeData,
      broken:{value:fragments.map},sward:{value:grass.map}})
    s.fragmentShader='uniform sampler2D slab,slabData,broken,sward;uniform float moisture;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 st=vMapUv;
        vec2 drift=.3266*st+vec2(.13,.037);
        vec3 albedo=texture2D(map,st).rgb;
        vec4 info=texture2D(normalMap,st);
        vec3 bank=texture2D(slab,drift).rgb;
        vec4 bankDetail=texture2D(slabData,drift);
        vec3 seams=texture2D(broken,mat2(.962,.217,-.192,.984)*(st*2.373)).rgb;
        vec3 grass=texture2D(sward,mat2(.414,-.92,.85,.342)*(st*1.23)).rgb;
        float minerals=vColor.r;
        float tone=vColor.g;
        float under=vColor.b;
        float green=smoothstep(.021,.092,bank.g-bank.b);
        float niches=clamp(2.64*(bank.g-.072)+green*.48-.148,.0,1.);
        float face=smoothstep(.0,.95,minerals+.209*(info.b-.557)-.2*niches);
        float turf=smoothstep(.15,.764,green*(1.-.26*face)+.292*(1.-minerals)+.306*(seams.g-.19));
        vec3 carbonate=albedo*vec3(.648,.809,.995);
        vec3 crag=mix(carbonate,bank*vec3(.78,.931,1.24),.132+.44*(1.-face));
        crag*=clamp(.49+1.871*seams.r+.91*bank.r,.428,1.42);
        vec3 meadow=bank*vec3(.615,.89,.634)+vec3(.005,.008,.007);
        meadow*=.448+3.47*grass.g;
        float buried=mix(.89,1.,face);
        vec3 stone=mix(crag,meadow,turf);
        float ao=mix(bankDetail.b,info.b,face);
        float coast=.4+.6*smoothstep(.171,4.72,cameraPosition.y-(vViewPosition*mat3(viewMatrix)).y);
        diffuseColor.rgb*=stone*tone*buried*coast*(1.-moisture*.328);
      `)
      .replace('#include <color_fragment>','')
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(mix(bankDetail.a,info.a,face)-.229*moisture,.389,.998);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 coarse=bankDetail.rg*2.-1.;
        vec2 micro=info.rg*2.-1.;
        vec2 xy=coarse*(.722-.22*face)+micro*(.322+.458*face);
        normal=normalize(tbn*vec3(xy,sqrt(max(.18,1.-dot(xy,xy)))));
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=under*mix(.133,1.,ao);
        reflectedLight.indirectSpecular*=under*mix(.312,1.,ao);
      `)
  }
  return material
}
function height(grid,u,v){
  u=(u-Math.floor(u))*192-.5
  v=(v-Math.floor(v))*192-.5
  const x=Math.floor(u),y=Math.floor(v),a=u-x,b=v-y
  const j=(192+y)%192*192,k=(y+1)%192*192,l=(192+x)%192,r=(x+1)%192
  return mix(mix(grid[j+l],grid[j+r],a),mix(grid[k+l],grid[k+r],a),b)/255
}

// Use sub-cell barycentric interpolation, not another pass through route.at.
// Re-sampling the procedural height instead would leave floating roots and
// visible light gaps along the road. The down-cliff skirt stays watertight.
function pointFrom(p,k){
  return new T.Vector3(p[k*3],p[k*3+1],p[k*3+2])
}
function plot(points,n,i,j,a,b,surface=false){
  const k=i*n+j,upper=a+b>1
  const p=pointFrom(points,k+(upper?n+1:0))
  const across=pointFrom(points,k+1).sub(p)
  const along=pointFrom(points,k+n).sub(p)
  p.addScaledVector(across,upper?1-b:a).addScaledVector(along,upper?1-a:b)
  if(surface){
    const N=across.cross(along).normalize()
    p.flatness=Math.abs(N.y)
    p.nx=N.y<0?-N.x:N.x
    p.nz=N.y<0?-N.z:N.z
  }
  return p
}
function register(r,start,end,ws,rows,g){
  const n=ws.length
  const tiles=r.cutTiles??=[]
  tiles.push({start,end,at:(s,x)=>{
    if(x<ws[0]||x>ws[n-1])return null
    const t=clamp((s-start)/(end-start))*rows
    let i=Math.min(rows-1,Math.floor(t)),j=0
    while(j<n-2&&x>ws[j+1])j++
    const a=(x-ws[j])/(ws[j+1]-ws[j])
    return plot(g.attributes.position.array,n,i,j,a,t-i,true)
  }})
  r.cutPoint??=((s,x)=>{
    for(const tile of tiles)if(tile.start<=s&&tile.end>=s)return tile.at(s,x)
    return null
  })
}

export function cutSurface(r,start,end,original,root,m,q){
  const branch=r.id===2
  const grid=branch?[6.52,7.8,9,11,15,21,29,41,58,59]:[6.43,7.4,8.5,10,12.2,15,19,24,31,40,51,64,78]
  const steps=original.p.length/(3*grid.length)-1
  if(!Number.isInteger(steps)||steps<1)throw Error('Road cut survey: unexpected vertex grid')
  const ws=[],col=[],fract=[]
  for(let i=0;i<grid.length-1;i++){
    const h=grid[i+1]-grid[i]
    const extra=grid[i]<24?Math.min(6,Math.floor(h*[.52,1.21,1.82,2.75][q])):0
    const divisions=Math.max(1,extra)
    for(let j=0;j<divisions;j++){
      ws.push(grid[i]+h*j/divisions)
      col.push(i)
      fract.push(j/divisions)
    }
  }
  ws.push(grid.at(-1))
  col.push(grid.length-2)
  fract.push(1)
  const n=ws.length,scale=[1,2,3,4][q]
  const rows=steps*scale,count=(rows+1)*n
  const p=new Float32Array(count*3),st=new Float32Array(count*2),color=new Uint8Array(count*3)
  const index=new (count>65535?Uint32Array:Uint16Array)(rows*(n-1)*6)
  let triangle=0
  for(let i=0;i<=rows;i++){
    const s=mix(start,end,i/rows)
    const k=Math.min(steps-1,Math.floor(i/scale)),ratio=i/scale-k
    const road=r.sample(s)
    const section=noise(s*.032,4.13)
    const tilt=.111*Math.sin(.03471*s)+.13*section
    // Gentle warping follows lithological bands across the complete hillside.
    // Both textures use metres. The coarser one changes phase every 3.06 repeats.
    for(let j=0;j<n;j++){
      const x=ws[j],a=col[j],b=fract[j]
      const v=plot(original.p,grid.length,k,a,b,ratio)
      const z=i*n+j
      const h=v.y-road.y
      const weathering=noise(v.x*.103-.033*h,v.z*.093+.061*h)
      const variation=noise(s*.179+.036*h,x*.213)
      const slope=clamp(h/Math.max(1,x-6.42))
      const exposure=clamp(.44+.526*slope+.319*weathering+.203*section+.205*variation-.449*smooth(9.48,6.43,x))
      const warp=1.74*weathering+.69*section
      const u=(-.861*s+.195*x+warp*.228)/8.14
      const vtex=(.71*x+.55*v.y+tilt*x+.624*section+.379*variation)/8.14
      const fine=height(marble,u,vtex)-.542
      const broad=height(survey,.3266*u+.13,.3266*vtex+.037)-.526
      const toe=smooth(8.74,13.7,x)*smooth(31,18.4,x)
      const gain=toe*smooth(.0,4.,Math.min(s-start,end-s))*smooth(-.69,.78,h)
      // Keep a planted ledge above the softer scree at the foot of the cut.
      // The ground never changes under the car, rails or lane markings.
      const rise=(.576+.612*slope)*(1.29*fine+2.61*broad+.539*weathering+.23)
      v.y+=gain*clamp(rise,-.493,1.68)
      v.toArray(p,3*z)
      st[2*z]=u
      st[2*z+1]=vtex
      color[3*z]=Math.round(255*exposure)
      color[3*z+1]=Math.round(255*clamp(.701+.14*section+.095*variation+.187*weathering+.125*broad))
      color[3*z+2]=Math.round(255*clamp(.887-.45*smooth(10,6.45,x)+.53*broad+.201*fine,.32,1))
      if(i&&j){
        const y=z-n-1
        index[triangle++]=y
        index[triangle++]=y+1
        index[triangle++]=z-1
        index[triangle++]=y+1
        index[triangle++]=z
        index[triangle++]=z-1
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(p,3))
  g.setAttribute('uv',new T.BufferAttribute(st,2))
  g.setAttribute('color',new T.BufferAttribute(color,3,true))
  g.setIndex(new T.BufferAttribute(index,1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  register(r,start,end,ws,rows,g)
  const mesh=new T.Mesh(g,m)
  mesh.name='Road cut '+r.id+' '+Math.round(start)
  mesh.userData.hillside=true
  mesh.receiveShadow=true
  mesh.castShadow=q>1
  root.add(mesh)
  // Only the internal tessellation changes; the perimeter is locked.
  distanceMesh(mesh,n-1,rows,n,0,q<2?3:2,true)
  const group=mesh.userData.distanceMesh
  group.cut=true
  const ids=group.coarse.index.array
  for(let k=0;k<ids.length;k+=3){
    const a=ids[k]
    ids[k]=ids[k+1]
    ids[k+1]=a
  }
  return mesh
}

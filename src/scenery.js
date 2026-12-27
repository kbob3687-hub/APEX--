import * as T from 'three'

// A second index buffer reuses the exact detailed positions, UV, tint and
// normals. Preserve the original perimeter of each tile for watertight joins.
// Expensive decimation and buffer changes never occur in the driving loop.
export function distanceMesh(o,cols,rows,rowStride,offset,step,perimeter) {
  const g=o.geometry
  const coarse=new T.BufferGeometry()
  for (const [k,v] of Object.entries(g.attributes))coarse.setAttribute(k,v)
  const idx=[]
  const nd=(x,y)=>offset+x+y*rowStride
  for(let y=0,b;y<rows;y=b){
    b=rows-y<=step+1?rows:y+step
    for(let x=0,a;x<cols;x=a){
      a=cols-x<=step+1?cols:x+step
      const A=nd(x,y),B=nd(a,y),C=nd(a,b),D=nd(x,b)
      if(perimeter&&(x===0||y===0||a===cols||b===rows)){
        // Dense edge vertices for shared boundaries. Only the perimeter of
        // the large tile is locked. The rest uses orthogonal stride-two strips.
        if(a-x<2||b-y<2) {
          for(let j=y;j<b;j++)for(let i=x;i<a;i++){
            const n=nd(i,j)
            idx.push(n,n+rowStride,n+1,n+1,n+rowStride,n+rowStride+1)
          }
          continue
        }
        const mid=nd(x+Math.floor((a-x)/2),y+Math.floor((b-y)/2))
        if(x===0)for(let j=y;j<b;j++)idx.push(nd(x,j),nd(x,j+1),mid)
        else idx.push(A,D,mid)
        if(b===rows)for(let i=x;i<a;i++)idx.push(nd(i,b),nd(i+1,b),mid)
        else idx.push(D,C,mid)
        if(a===cols)for(let j=b;j>y;j--)idx.push(nd(a,j),nd(a,j-1),mid)
        else idx.push(C,B,mid)
        if(y===0)for(let i=a;i>x;i--)idx.push(nd(i,y),nd(i-1,y),mid)
        else idx.push(B,A,mid)
      }else if(perimeter)idx.push(A,D,B,B,D,C)
      else idx.push(A,B,D,B,C,D)
    }
  }
  if(!g.boundingSphere)g.computeBoundingSphere()
  coarse.boundingSphere=g.boundingSphere.clone()
  coarse.setIndex(idx)
  o.userData.distanceMesh={g,coarse,island:!perimeter,lower:false}
}

export function scenery(scene,quality){
  const charts=[],fixtures=[],covered=[],gardens=[],casters=[]
  const depth=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  const solids=[]
  const cameraAnchor=new T.Vector3(1e6,0,0)
  let previous
  scene.traverse(o=>{
    if(o.userData.coveredCenter)covered.push(o)
    if(!o.isMesh)return
    if(o.material.name==='Shop windows'||/^Quay \/ /.test(o.material.name))solids.push(o)
    // Buildings, signals and the two long bridges have very loose spheres.
    // Take one tighter world-space bound for stationary casters only. Use
    // the *actual* light frustum, including long shadows near sunset.
    if(o.castShadow&&!o.isInstancedMesh&&!o.matrixWorldAutoUpdate){
      const g=o.geometry
      if(!g.boundingSphere)g.computeBoundingSphere()
      if(g.boundingSphere.radius>60){
        if(!g.boundingBox)g.computeBoundingBox()
        casters.push({o,bounds:g.boundingBox.clone().applyMatrix4(o.matrixWorld)})
      }
    }
    const d=o.userData.distanceMesh
    if(d)charts.push({o,d})
    const ranges=o.userData.indices
    if(ranges){
      const g=o.geometry,idx=g.index.array,full=idx.slice()
      for(const row of ranges){
        row.near=full.subarray(row.a,row.b)
        row.far=new idx.constructor(row.coarse)
      }
      g.index.setUsage(T.DynamicDrawUsage)
      gardens.push({g,ranges,empty:new idx.constructor(0)})
    }
    const extent=o.userData.detailRadius
    if(!extent||quality>1)return
    // Break only cosmetic, non-structural members into grid bins. An entire
    // triangle is retained if *any* of its box can be close to the player.
    const g=o.geometry,idx=g.index?.array,pos=g.attributes.position
    if(!idx||idx.length<720)return
    const bins=new Map()
    for(let i=0;i<idx.length;i+=3){
      const ia=idx[i],ib=idx[i+1],ic=idx[i+2]
      const X=pos.getX(ia),Z=pos.getZ(ia)
      const key=Math.floor(X/36)*10000+Math.floor(Z/36)
      if(!bins.has(key))bins.set(key,{lowX:1e6,lowZ:1e6,highX:-1e6,highZ:-1e6,ix:[]})
      const b=bins.get(key)
      b.ix.push(ia,ib,ic)
      b.lowX=Math.min(b.lowX,X,pos.getX(ib),pos.getX(ic))
      b.highX=Math.max(b.highX,X,pos.getX(ib),pos.getX(ic))
      b.lowZ=Math.min(b.lowZ,Z,pos.getZ(ib),pos.getZ(ic))
      b.highZ=Math.max(b.highZ,Z,pos.getZ(ib),pos.getZ(ic))
    }
    const groups=Array.from(bins.values())
    for(const b of groups)b.ix=new idx.constructor(b.ix)
    g.index.setUsage(T.DynamicDrawUsage)
    fixtures.push({g,groups,radius2:(extent*(quality?1:.75)+22)**2})
  })
  // A small depth pass over the window planes rejects occluded road,
  // foliage, upper rooms and the far side of every building. This uses the
  // same vertex buffers and never writes colour or participates in shadows.
  const planes=[]
  if(quality<2)for(const src of solids){
    const pane=new T.Mesh(src.geometry,depth)
    pane.name='Block depth'
    pane.matrixAutoUpdate=false
    pane.renderOrder=-3
    src.parent.add(pane)
    planes.push(pane)
  }
  function update(pos,full=false){
    const downtown=!full&&pos.z< -930&&pos.x<1420
    for(const o of planes)o.visible=downtown
    for(const o of covered)o.visible=full||o.userData.coveredCenter.distanceToSquared(pos)<[598,692,951,1207][quality]**2
    for(const {o,d} of charts){
      const {g,coarse,lower,island}=d
      const threshold=d.cut?[59,86,145,265][quality]:island?[323,537,808,1600][quality]:[372,549,905,1440][quality]
      const bounds=g.boundingSphere
      const r=bounds.radius
      // Island spheres can cover an expansive sea area. Use distance to the
      // actual projected bounds so the silhouette stays detailed across the strait.
      let dist2=bounds.center.distanceToSquared(pos)
      let limit=r+threshold+(lower?0:55)
      if(island){
        if(!g.boundingBox)g.computeBoundingBox()
        const b=g.boundingBox
        dist2=Math.max(b.min.x-pos.x,0,pos.x-b.max.x)**2+Math.max(b.min.z-pos.z,0,pos.z-b.max.z)**2
        limit=threshold+(lower?0:55)
      }
      d.lower=!full&&dist2>limit*limit
      o.geometry=d.lower?coarse:g
    }
    if(quality>1||(previous===full&&cameraAnchor.distanceToSquared(pos)<14*14))return
    cameraAnchor.copy(pos)
    previous=full
    for(const {g,ranges,empty} of gardens){
      let changed=false
      for(const row of ranges){
        const radius=(quality?122:96)+(row.active===row.near?24:0)
        const dist=row.p.distanceToSquared(pos)
        const next=full||dist<radius*radius?row.near:dist<(quality?282:221)**2?row.far:empty
        if(next!==row.active){row.active=next;changed=true}
      }
      if(!changed)continue
      let n=0
      for(const row of ranges){
        g.index.array.set(row.active,n)
        n+=row.active.length
      }
      g.setDrawRange(0,n)
      g.index.clearUpdateRanges()
      if(n>0){g.index.addUpdateRange(0,n);g.index.needsUpdate=true}
    }
    for(const {g,groups,radius2} of fixtures){
      let changed=false
      for(const b of groups){
        const x=Math.max(b.lowX-pos.x,0,pos.x-b.highX)
        const z=Math.max(b.lowZ-pos.z,0,pos.z-b.highZ)
        const on=full||x*x+z*z<=radius2
        if(on!==b.on){b.on=on;changed=true}
      }
      if(!changed)continue
      let used=0
      for(const b of groups)if(b.on){g.index.array.set(b.ix,used);used+=b.ix.length}
      g.setDrawRange(0,used)
      g.index.clearUpdateRanges()
      if(used>0)g.index.addUpdateRange(0,used)
      if(used>0)g.index.needsUpdate=true
    }
  }
  update.shadows=(sun,full=false)=>{
    sun.updateMatrixWorld()
    sun.target.updateMatrixWorld()
    sun.shadow.updateMatrices(sun)
    const volume=sun.shadow.getFrustum()
    for(const {o,bounds} of casters)o.castShadow=full||volume.intersectsBox(bounds)
  }
  return update
}

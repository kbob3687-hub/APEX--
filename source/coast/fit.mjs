// Fit the scanned rubble piles to the actual triangulated uphill strip.
// Node.js + the same esbuild and Three.js dependencies used for the game.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
const root=fileURLToPath(new URL('../../',import.meta.url))
process.chdir(root)
const {outputFiles}=await build({
 stdin:{resolveDir:root,contents:[
    "export * as T from 'three'",
    "export {createRoute,noise} from './src/route.js'",
    "export {createNetwork} from './src/network.js'",
    "export {landscape,materials} from './src/land.js'",
    "export {placements} from './src/formation.js'"
 ].join('\n')},bundle:true,write:false,platform:'node',format:'esm',
 loader:{'.bin':'empty','.jpg':'empty','.png':'empty','.webp':'empty','.hdr':'empty'}
})
const {T,createRoute,noise,createNetwork,landscape,materials,placements}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
T.TextureLoader.prototype.load=()=>new T.Texture()
const route=createRoute(),scene=new T.Scene()
createNetwork(route)
const mat=materials(1)
landscape(scene,route,mat,1)
scene.updateMatrixWorld(true)
const grid=new Map(),bin=x=>Math.floor(x/3),hash=(x,z)=>x*40000+z
let nTris=0
scene.traverse(obj=>{
 if(!obj.userData.hillside||obj.material!==mat.rock)return
 const g=obj.geometry
 for(let i=0;i<g.index.count;i+=3){
  const v=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i+k)).applyMatrix4(obj.matrixWorld))
  const [a,b,c]=v,xx=v.map(p=>p.x),zz=v.map(p=>p.z)
  const u=b.clone().sub(a),w=c.clone().sub(a),det=u.x*w.z-u.z*w.x
  if(Math.abs(det)<1e-6)continue
  const tri={a,u,w,d:1/det}
  for(let x=bin(Math.min(...xx));x<=bin(Math.max(...xx));x++)
   for(let z=bin(Math.min(...zz));z<=bin(Math.max(...zz));z++){
    const key=hash(x,z)
    if(!grid.has(key))grid.set(key,[])
    grid.get(key).push(tri)
   }
  nTris++
 }
})
assert(nTris>30000)
function bed(p){
 const bucket=grid.get(hash(bin(p.x),bin(p.z)))
 let y=-Infinity
 if(bucket)for(const t of bucket){
  const {a,u,w,d}=t,dx=p.x-a.x,dz=p.z-a.z
  const m=(dx*w.z-dz*w.x)*d,n=(dz*u.x-dx*u.z)*d
  if(m>=-1e-6&&n>=-1e-6&&m+n<1.000001)y=Math.max(y,a.y+m*u.y+n*w.y)
 }
 return y
}
const scan='assets/cliffs/coast_land_rocks_03_hero.bin',buf=readFileSync(scan)
const v=new Float32Array(buf.buffer,buf.byteOffset+8,buf.readUInt32LE(0)*8)
const samples=[]
for(let i=0;i<v.length;i+=8)samples.push(new T.Vector3().fromArray(v,i))

// The photogrammetric mesh is an open patch. Recover its true perimeter
// after welding the duplicated positions along UV seams. The coarse outlines
// differ, so include the boundary of all four LODs and intermediate points.
function border(level){
 const b=readFileSync(scan.replace('_hero','_'+level))
 const n=b.readUInt32LE(0),m=b.readUInt32LE(4)
 const vv=new Float32Array(b.buffer,b.byteOffset+8,n*8)
 const indices=new Uint16Array(b.buffer,b.byteOffset+8+n*32,m)
 const ids=new Map(),verts=[],canonical=[],edges=new Map()
 for(let i=0;i<n;i++){
   const pos=new T.Vector3().fromArray(vv,i*8)
   const k=pos.toArray().map(x=>Math.round(x*1e5)).join(',')
   if(!ids.has(k)){ids.set(k,verts.length);verts.push(pos)}
   canonical.push(ids.get(k))
 }
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
   const a=canonical[indices[i+j]],b=canonical[indices[i+(j+1)%3]]
   const key=Math.min(a,b)*65536+Math.max(a,b)
   if(!edges.has(key))edges.set(key,{a,b,count:0})
   edges.get(key).count++
 }
 const pts=[]
 for(const {a,b,count} of edges.values())if(count===1){
   const from=verts[a],to=verts[b],num=Math.ceil(from.distanceTo(to)*12)
   for(let j=0;j<=num;j++)pts.push(from.clone().lerp(to,j/num))
 }
 assert(pts.length>20)
 return pts
}
const rim=['hero','near','edge','far'].flatMap(border)
const rocks=placements(route,null),banks=rocks.filter(o=>o.station!==null),out={}
const stats={input:scan,sha256:createHash('sha256').update(buf).digest('hex'),vertices:samples.length,terrainTriangles:nTris,
 rimTestsPerGroup:rim.length,candidates:banks.length,belowBefore:0,belowAfter:0,unanchoredAfter:0,kept:0,skipped:0,stations:[]}
const q=new T.Vector3(),up=new T.Vector3(0,1,0)
for(const o of banks){
 const s=o.station,key=Math.round(s*100),f=route.forest(s)
 assert(!(key in out))
 const gap=(v,matrix)=>{
    q.copy(v).applyMatrix4(matrix)
    return q.y-bed(q)
 }
 const before=samples.reduce((n,x)=>n+(gap(x,o.mat)>.02),0)/samples.length
 if(before===0)stats.belowBefore++
 // Estimate the local grade along both horizontal axes. Place the patch as
 // a rigid body on that incline so its projected tangent frame stays intact.
 const {p}=o,rot=new T.Quaternion(),scale=new T.Vector3()
 o.mat.decompose(q,rot,scale)
 const h=o.scale*.29
 function delta(x,z){return (bed({x:p.x-x,z:p.z-z})-bed({x:p.x+x,z:p.z+z}))/(2*h)}
 const normal=new T.Vector3(delta(h,0),1.16,delta(0,h)).normalize()
 const yaw=new T.Euler().setFromQuaternion(rot,'YXZ').y
 const rotation=new T.Quaternion().setFromUnitVectors(up,normal).multiply(new T.Quaternion().setFromAxisAngle(up,yaw))
 const fixed=rotation.toArray().map(v=>+v.toFixed(6))
 rotation.fromArray(fixed).normalize()
 const matrix=new T.Matrix4().compose(p,rotation,scale)
 const samplesY=samples.map(v=>gap(v,matrix)).sort((a,b)=>b-a)
 const topEdge=Math.max(...rim.map(v=>gap(v,matrix)))
 const shale=noise(.032*s,4.33),variation=noise(.19*s,2.5)
 const nearLedge=rocks.some(r=>r.kind===2&&r.p.distanceToSquared(p)<(r.scale*.65)**2)
 const fraction=Math.max(.050,Math.min(.19,.119+.055*shale+.03*variation-.016*f))
 const high=samplesY[Math.floor(samplesY.length*fraction)]
 const move=Math.min(-high,-topEdge-.073,.29*o.scale-samplesY[0])
 const lift=Math.round(move*1000)
 const left=samplesY.filter(x=>x+lift*.001>.02).length/samples.length
 const skip=!Number.isFinite(lift)||left<.025|| (nearLedge&&variation+.5*shale<.045) || (shale<-.5&&variation<.2&&before<.09)
 out[key]=skip?null:[lift,...fixed]
 if(skip){stats.skipped++;continue}
 if(!left)stats.belowAfter++
 if(samplesY.at(-1)+lift*.001>-.075)stats.unanchoredAfter++
 const edgeClearance=-(topEdge+lift*.001)
 assert(edgeClearance>.06)
 stats.kept++
 stats.stations.push({s:+s.toFixed(2),mm:lift,before:+before.toFixed(4),after:+left.toFixed(4),edgeCover:+edgeClearance.toFixed(3),tip:+(samplesY[0]+lift*.001).toFixed(3)})
}
assert(!stats.belowAfter&&!stats.unanchoredAfter&&stats.kept>100)
writeFileSync('assets/cycles/slope.json',JSON.stringify(out)+'\n')
writeFileSync('source/coast/fit.json',JSON.stringify(stats,null,1)+'\n')
console.log({...stats,stations:undefined})
console.log(stats.stations.filter(p=>p.s<183).slice(-14))

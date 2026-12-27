import * as T from 'three'
import {clamp,mix,smooth,seed,point,turn,rad} from './region.js'
export const colour=(hex)=>new T.Color(hex)
export const layers={mirror:2,water:3,paint:4}
export function visits(o,mirror=true,water=false,paint=true){
  if(mirror)o.layers.enable(2)
  if(water)o.layers.enable(3)
  if(paint)o.layers.enable(4)
  return o
}
export function surface(url,scale=1,srgb=true,aniso=2){
  const t=new T.TextureLoader().load(url)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(scale);t.anisotropy=aniso
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  return t
}
export function sampler(url,srgb=false){
  const t=new T.TextureLoader().load(url);t.flipY=false
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  return t
}
export function canvas(w,h,draw,srgb=true){
  const c=document.createElement('canvas');c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  const t=new T.CanvasTexture(c);t.flipY=false;t.anisotropy=4
  if(srgb)t.colorSpace=T.SRGBColorSpace
  return t
}
export const profile=[
  {name:'流畅',width:1024,aa:false,distance:380,detail:42,ground:8,veg:118,road:405,sun:4,pixel:1,far:192,peak:64,water:384,mirrors:7,probe:0,tree:1},
  {name:'均衡',width:1280,aa:false,distance:540,detail:66,ground:6,veg:183,road:570,sun:2,pixel:1,far:160,peak:48,water:512,mirrors:10,probe:64,tree:1.45},
  {name:'高画质',width:1920,aa:true,distance:770,detail:94,ground:4,veg:253,road:800,sun:1,pixel:1.28,far:112,peak:32,water:768,mirrors:15,probe:128,tree:2},
  {name:'极致写实',width:3840,aa:true,distance:1060,detail:126,ground:3,veg:340,road:1110,sun:1,pixel:2,far:96,peak:24,water:1408,mirrors:24,probe:256,tree:3.2},
]
export function fixed(o,name){
  o.name=name;o.updateMatrix();o.matrixAutoUpdate=false
  return o
}
export function faced(x,y,z,heading,scale=1,v=scale,w=scale){
  return new T.Matrix4().makeRotationY(-heading).scale(new T.Vector3(scale,v,w)).setPosition(x,y,z)
}
export function disposeTree(o){
  o.traverse(p=>{
    if(p.isInstancedMesh)p.dispose()
    if(p.geometry&&!p.geometry.userData.shared)p.geometry.dispose()
  })
  o.removeFromParent()
}
export class Soup{
  constructor(){this.vertices=[];this.colors=[];this.uv=[];this.id=[];this.normals=[];this.custom=[]}
  dot(p,u=0,v=0,c=0xffffff,n=null){
    const i=this.vertices.length/3
    this.vertices.push(p.x,p.y,p.z);this.uv.push(u,v)
    const b=typeof c==='number'?colour(c):c
    this.colors.push(b.r,b.g,b.b)
    if(n)this.normals.push(n.x,n.y,n.z)
    return i
  }
  quad(a,b,c,d,tint=0xffffff,u=1,v=1,reverse=false){
    const i=this.dot(a,0,0,tint)
    this.dot(b,u,0,tint);this.dot(c,u,v,tint);this.dot(d,0,v,tint)
    this.tris(i,reverse)
  }
  tris(i,reverse=false){
    if(reverse)this.id.push(i,i+2,i+1,i,i+3,i+2)
    else this.id.push(i,i+1,i+2,i,i+2,i+3)
  }
  box(p,w,h,l,c=0xffffff,mask=31){
    const a=point(p,-l/2,-w/2),b=point(p,l/2,-w/2),d=point(p,-l/2,w/2),e=point(p,l/2,w/2)
    const at={...a,y:a.y+h},bt={...b,y:b.y+h},dt={...d,y:d.y+h},et={...e,y:e.y+h}
    if(mask&1)this.quad(at,dt,et,bt,c)
    if(mask&2)this.quad(b,bt,et,e,c)
    if(mask&4)this.quad(e,et,dt,d,c)
    if(mask&8)this.quad(d,dt,at,a,c)
    if(mask&16)this.quad(a,at,bt,b,c)
    if(mask&32)this.quad(a,b,e,d,c,1,1,false)
  }
  beam(a,b,w,d,c=0xffffff,close=true){
    const m=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize()
    const u=new T.Vector3().crossVectors(m,Math.abs(m.y)>.971?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize()
    const v=new T.Vector3().crossVectors(m,u).normalize()
    const pts=[],t=typeof c==='number'?colour(c):c
    for(const p of [a,b])for(const [e,f]of [[-1,-1],[1,-1],[1,1],[-1,1]])pts.push(new T.Vector3(p.x,p.y,p.z).addScaledVector(u,w*.5*e).addScaledVector(v,d*.5*f))
    for(let i=0;i<4;i++)this.quad(pts[i],pts[(i+1)%4],pts[(i+1)%4+4],pts[i+4],t)
    if(close){this.quad(...pts.slice(0,4).reverse(),t);this.quad(...pts.slice(4),t)}
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.id)
    if(this.vertices.length===this.normals.length)g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    else g.computeVertexNormals()
    if(this.custom.length)g.setAttribute('paint',new T.Float32BufferAttribute(this.custom,4))
    g.computeBoundingSphere()
    return g
  }
  mesh(group,m,name,cast=false,receive=true,mirror=true,reflect=false){
    if(!this.id.length)return
    const o=fixed(new T.Mesh(this.geometry(),m),name)
    o.castShadow=cast;o.receiveShadow=receive
    visits(o,mirror,reflect)
    group.add(o)
    return o
  }
}
export class Instances{
  constructor(){this.by=new Map}
  add(a,matrix,tint=0xffffff){
    if(!a)return
    let l=this.by.get(a)
    if(!l)this.by.set(a,l=[])
    l.push({matrix,tint})
  }
  flush(group,mat,name,cast=true,receive=true,mirror=true){
    for(const [g,list] of this.by){
      const o=new T.InstancedMesh(g,mat,list.length)
      const inherit=mat.userData.instanceTint!==false
      for(let j=0;j<list.length;j++){
        const {matrix,tint}=list[j]
        o.setMatrixAt(j,matrix)
        if(inherit)o.setColorAt(j,typeof tint==='number'?colour(tint):tint)
      }
      o.castShadow=cast;o.receiveShadow=receive
      o.computeBoundingSphere()
      group.add(visits(fixed(o,name),mirror,false,true))
    }
    this.by.clear()
  }
}

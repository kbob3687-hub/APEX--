import * as T from 'three'
import {random} from './route.js'

// Fit parts to the actual exposed walls so the second set of glass from
// H1 (which has a different storey height) never gets half-floor balconies.
// Mullions and plant rooms go in distance bands; all share one unit profile.
const {floor,max,min,sin,cos}=Math
const hues=[0xa89b85,0xc5c2b9,0xbcb4a3,0x6e736e,0xa39783,0x8d8274]
const metals=[0x3e484e,0x585a56,0x726456,0x485359,0x735648,0x504640]
const coated=[0x3d5e64,0x547175,0x5e6e6b,0x455455]
export function architecture(scene,q){
  const batches=[[],[],[]]
  const profile=new T.BoxGeometry()
  const colors=[]
  const {position,normal}=profile.attributes
  // Thin overhangs occlude their own underfaces even in the shade.
  for(let i=0;i<position.count;i++){
    const y=normal.getY(i)
    const k=y<-.5?.37:y>.5?1.073:position.getY(i)<0?.704:1.
    colors.push(k,k,k)
  }
  profile.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mat=q<=1?new T.MeshPhongMaterial({vertexColors:true,specular:0x232627,shininess:29}):
    new T.MeshStandardMaterial({vertexColors:true,metalness:.237,roughness:.554})
  mat.name='Marina facade joinery'
  const m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Color()
  function elevation(g,id,main,hq){
    const p=g.attributes.position,u=g.attributes.uv,k=4*id
    a.fromBufferAttribute(p,k)
    b.fromBufferAttribute(p,k+1).sub(a)
    const w=b.length(),h=p.getY(k+2)-a.y
    if(h<6.25||main&&h<9.)return
    const seed=(((a.x*29.772+a.z*841.3+a.y*43)*11219)|0)>>>0
    const rand=random(seed)
    const pick=arr=>arr[floor(rand()*arr.length)]
    const patina=pick(metals),stone=pick(hues)
    const phase=8*u.getY(k),rows=(u.getY(k+2)-u.getY(k))*8,columns=(u.getX(k+1)-u.getX(k))*8
    const period=w/columns
    const start=main?(Math.abs((h-10)/3.54-Math.round((h-10)/3.54))<.04?10:14.36):.374
    const ux=b.x/w,uz=b.z/w
    const cx=a.x+b.x*.5,cz=a.z+b.z*.5
    const rng=rand()
    // Coordinates run across elevation, up, and out toward the pavement.
    function part(level,x,y,z,X,Y,Z,tint,angle=0){
      const vX=cx+ux*x-uz*z, vZ=cz+uz*x+ux*z,vY=y+a.y
      const dx=ux*cos(angle)-uz*sin(angle),dz=uz*cos(angle)+ux*sin(angle)
      m.set(X*dx,0,-Z*dz,vX,0,Y,0,vY,X*dz,0,Z*dx,vZ,0,0,0,1)
      c.set(tint)
      batches[level].push({x:vX,y:vY,z:vZ,m:m.toArray(),rgb:[c.r,c.g,c.b]})
    }
    const pane=(j,f=.5)=>(j+f)*period-w/2
    const sill=(j,f=0)=>(j+f-phase)*(h/rows)
    const intervals=[]
    for(let i=Math.ceil(phase);i<=Math.floor(phase+rows);i++){
      const y=sill(i)
      if(y>start+.48&&y<h-.25)intervals.push(y)
    }
    const roof=main?(hq&&h>46.8?7.08:0)+h:h+.814
    const mainFace=main&&id%4===3

    if(mainFace){
      // Stepped roof screens, condenser housings and warning masts. A
      // station facing the sea contains service balconies at alternate bays.
      const x=(rand()-.5)*w*.38
      const y=roof+(hq&&h>46.8?.54:.71)
      const z=-(hq&&h>46.8?4.26:2.43)
      const tall=rand()<.5
      const H=tall?2.86:1.53
      const W=w*(.215+.276*rand())
      part(2,x,y+H*.5-.71,z,W,H+1.054,3.14,stone)
      part(2,x,y+H-.128,z,W+.21,.179,3.417,patina)
      part(1,x,y+.48*H-.18,z+1.581,W*.821,H*.673,.1,0x3f4443)
      for(let j=0;j<5;j++)part(0,x,y+.18*H-.12+.127*H*j,z+1.679,W*.842,.105,.138,0x747977)
      if(h>27&&rand()<.735){
        const X=x+W*.32
        const M=3.9+rand()*4.5
        part(2,X,y+H+M*.46,z,.099,M,.113,0x545650)
        for(const t of [-1,1]){
          part(1,X+t*.423,y+H+.45*M,z,.241,.296*M,.161,0xa69d8f)
          part(1,X+t*.317,y+H+.75*M,z,1.086,.064,.076,0x74726a)
        }
      }
    }
    if(main&&id%4===1&&a.z>-1456)return
    const panels=floor(columns+.01)
    const top=h-.42, height=top-start
    if(height<3.2||panels<2)return
    if(rng<.278){
      // Vertical concrete or oxidised-metal overhangs set deep window bays.
      const dark=rand()<.28,step=rand()<.5?1:2
      const broad=hq?.17:.287
      for(let i=0;i<=panels;i+=step){
        const pos=max(.26-w/2,min(w/2-.26,pane(i,0)))
        const reach=.413+rand()*.158
        part(2,pos,(top+start)/2,reach*.45,broad,height,reach,dark?patina:stone)
        part(0,pos,(top+start)/2,reach+.016,broad*.681,height-.09,.062,0xafae9e)
      }
      if(intervals.length)part(1,0,intervals[0]+.041,.49,w-.17,.112,1.042,patina)
    }else if(rng<.476){
      // Solar shading brise-soleil over a regular window band.
      const skip=hq||rand()>.561?1:2
      for(let j=0;j<intervals.length;j+=skip){
        const y=intervals[j]-.163
        part(1,0,y,.254,w-.213,.179,.614,stone)
        part(0,0,y+.071,.614,w-.306,.161,.096,patina)
      }
      for(const i of [0,panels]){
        part(2,pane(i,0)*.926,(top+start)*.5,.155,.203,height,.354,patina)
      }
    }else if(rng<.789){
      // A vertical service stack or sun screen on only one side. Thin
      // blades throw broken shadows on the glazing between structural posts.
      const j=rand()<.5?0:panels-1
      const d=pane(j)
      const m=rng>.673?0x875c3d:patina
      const shift=rand()*height*.175
      const H=height-shift
      part(1,d,top-H*.5,.09,.94*period,H,.155,0x333d42)
      for(let i=0;i<7;i++)part(1,pane(j,.05+.146*i),top-H*.5,.321,.156,H,.39,m,.406)
      for(let y of intervals)if(y>start+shift)part(0,d,y,.327,period,.116,.416,0x817f71)
    }else if(h>8.65){
      // Half-width cantilevered landings with a solid parapet. Keep them
      // clear of the full-width balcony stacks fronting H1.
      const mixed=rand()>.62
      const rail=pick(coated)
      const length=period*(panels>4?1.83:1.54)
      const side=rand()>.5?1:-1
      for(let i=0;i<intervals.length;i+=2){
        const x=(mixed&&i%4===2?-side:side)*w*.253
        const y=intervals[i]+.034
        part(1,x,y,.539,length,.181,1.271,stone)
        part(1,x,y+.474,1.132,length-.098,.814,.106,rail)
        part(1,x,y+.948,1.129,length+.023,.081,.139,0xbcbeb2)
        for(const t of [-1,1]){
          part(1,x+t*(length*.5-.05),y+.473,.59,.14,.811,1.167,stone)
          part(0,x+t*(length*.28),y+.464,1.192,.049,.921,.054,patina)
        }
        if(rand()>.5){
          part(0,x-.619,y+.313,.776,1.775,.536,.443,0x957456)
          for(let n=0;n<4;n++)part(0,x-1.252+.419*n,y+.74+rand()*.162,.806,.476,.362+rand()*.42,.443,
            pick([0x35422c,0x5b642e,0x324433]),.228*rand())
        }
      }
    }
    // Narrow plumbing stays out of the road, unlike a street-space decal.
    if(h>13.2&&rand()>.473){
      const x=(rand()>.5?1:-1)*(w*.5-.389)
      part(0,x,(top+start)/2,.207,.124,height,.12,0x535752)
      for(let y of intervals)part(0,x,y,.207,.192,.072,.19,0x919895)
    }
  }
  scene.traverse(o=>{
    if(!o.isMesh||!o.material.name.startsWith('Quay / '))return
    const main=!o.name.startsWith('Quay 4 ')
    const hq=o.material.name.endsWith('curtain wall')
    for(let i=0;i<o.geometry.attributes.position.count/4;i++)elevation(o.geometry,i,main,hq)
  })
  const reach=[[32,89,212],[62,138,308],[93,215,435],[119,287,630]][q]
  const passes=batches.map((list,level)=>{
    if(!list.length)return
    const cells=new Map()
    for(const v of list){
      const key=(floor(v.x/12)*65536+floor(v.z/12))*1024+floor(v.y/14)
      if(!cells.has(key))cells.set(key,{x:floor(v.x/24)*24+12,z:floor(v.z/24)*24+12,near:false,rows:[]})
      cells.get(key).rows.push(v)
    }
    const mesh=new T.InstancedMesh(profile,mat,list.length)
    mesh.name='Marina trim '+level
    mesh.count=0
    mesh.visible=false
    mesh.receiveShadow=true
    mesh.castShadow=q>=2&&level>0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(list.length*3),3).setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    // Pack each little group into a typed array once. Sort the visible
    // cells to the front for the primary camera, keeping the tail for
    // captures and mirrors. No extra mesh, material or draw per building.
    const unit=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5)),box=unit.clone()
    const zones=Array.from(cells.values(),cell=>{
      const bounds=new T.Box3(),n=cell.rows.length
      const transforms=new Float32Array(16*n),tint=new Float32Array(3*n)
      cell.rows.forEach((v,i)=>{
        transforms.set(v.m,16*i)
        tint.set(v.rgb,3*i)
        bounds.union(box.copy(unit).applyMatrix4(m.fromArray(v.m)))
      })
      return {x:cell.x,z:cell.z,bounds:bounds.expandByScalar(.19),near:false,draw:true,n,transforms,tint}
    })
    const active=[],extent=new T.Box3()
    let visible=0,total=0
    function batch(){
      let i=0
      for(let pass=1;pass>=0;pass--){
        for(const zone of active)if(zone.draw===!!pass){
          mesh.instanceMatrix.array.set(zone.transforms,16*i)
          mesh.instanceColor.array.set(zone.tint,3*i)
          i+=zone.n
        }
        if(pass)visible=i
      }
      total=mesh.count=i
      mesh.visible=i>0
      if(i)for(const buf of [mesh.instanceMatrix,mesh.instanceColor]){
        buf.clearUpdateRanges()
        buf.addUpdateRange(0,buf.itemSize*i)
        buf.needsUpdate=true
      }
    }
    if(q<=1)mesh.userData.facadeCells={
      clip(reject){
        let dirty=false
        for(const zone of active){
          const draw=!reject(zone.bounds)
          if(draw!==zone.draw)dirty=true
          zone.draw=draw
        }
        if(dirty)batch()
        mesh.count=visible
        return (total-visible)*12
      },
      restore(){mesh.count=total},
    }
    mesh.boundingSphere=new T.Sphere()
    return pos=>{
      let dirty=false
      for(const zone of zones){
        const d=(pos.x-zone.x)**2+(pos.z-zone.z)**2
        const near=d<(reach[level]+(zone.near?10:0))**2
        if(near!==zone.near)dirty=true
        zone.near=near
      }
      if(!dirty)return
      active.length=0
      extent.makeEmpty()
      for(const zone of zones)if(zone.near){
        active.push(zone)
        extent.union(zone.bounds)
      }
      extent.getBoundingSphere(mesh.boundingSphere)
      batch()
    }
  }).filter(Boolean)
  const last=new T.Vector3(1e6,0,0)
  return pos=>{
    if(last.distanceToSquared(pos)<25)return
    last.copy(pos)
    for(const pass of passes)pass(pos)
  }
}

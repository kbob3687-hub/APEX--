import * as T from 'three'
import {width,cell} from './civil.js'
import {disposeTree,fixed,visits} from './graphics.js'
import {midland} from './midland.js'
import {clamp} from './region.js'

// A separate lifetime for the earth, roads, houses and plants. All positions
// are metric east / down-map (south). Highest LOD must be present BEFORE a
// car reaches a sector. Keep the previous mesh visible until its successor
// is attached, including when several rebuilds fall on the same frame.
export function streaming(ctx){
  const {scene,config,earth,road,town,forest,q}=ctx
  const layers=[]
  function add(name,levels,create,present=()=>true,priority=0,pitch=width){
    layers.push({name,levels,create,present,priority,pitch,active:new Map})
  }
  add('terrain',[config.distance+45],(g,i,j)=>{
    const data=earth.tile(i*width,j*width,width/config.ground)
    g.userData.soil=data.attributes.position
    const m=fixed(new T.Mesh(data,earth.material),'北麓 • 近地形')
    m.receiveShadow=true
    g.add(visits(m,true,false))
  })
  add('highway',[config.detail+54,config.road],(g,i,j,k,lod)=>road.build(g,k,lod===0),k=>road.tiles.has(k))
  if(town)add('village',[config.detail,config.detail*2.12+58,config.distance*.858],
    (g,i,j,k,lod)=>town.build(g,k,lod),k=>town.tiles.has(k),10)
  if(forest)add('forest',[config.detail,config.veg,config.distance*.91],
    (g,i,j,k,lod)=>forest.build(g,i,j,k,lod),k=>true,33)
  const distant=midland(ctx)
  add('midland',[distant.distance],distant.build,()=>true,85,distant.step)
  const todo=[]
  const last=new T.Vector2(-1e6,-1e6),pos=new T.Vector2()
  let created=0,largest=0,worst=0,ms=0
  function request(x,z,initial){
    pos.set(x,z)
    if(!initial&&pos.distanceToSquared(last)<14*14)return
    last.copy(pos);todo.length=0
    for(const layer of layers){
      const {levels,active,pitch:width}=layer
      const needed=new Set(),span=levels.at(-1)+27
      for(let i=Math.floor((x-span)/width);i<=Math.floor((x+span)/width);i++)
       for(let j=Math.floor((z-span)/width);j<=Math.floor((z+span)/width);j++){
        const k=cell(i,j)
        if(!layer.present(k))continue
        const node=active.get(k)
        const dx=Math.max(0,Math.abs(x-(i+.5)*width)-width*.5)
        const dz=Math.max(0,Math.abs(z-(j+.5)*width)-width*.5)
        const d=Math.hypot(dx,dz)
        let lod=0
        while(lod<levels.length&&d>levels[lod]+(!initial&&node?.lod===lod?26:0))lod++
        if(lod===levels.length)continue
        needed.add(k)
        if(node?.lod===lod)continue
        todo.push({layer,i,j,k,lod,rank:d+layer.priority+(node&&node.lod<lod?span:0)})
      }
      for(const [k,node] of active)if(!needed.has(k)){
        disposeTree(node.group)
        active.delete(k)
      }
    }
    todo.sort((a,b)=>b.rank-a.rank)
    largest=Math.max(largest,todo.length)
  }
  function resolve(budget=3.0){
    const start=performance.now()
    while(todo.length){
      const {layer,i,j,k,lod}=todo.pop()
      const a=performance.now()
      const group=new T.Group()
      fixed(group,layer.name+' '+i+','+j+' / '+lod)
      layer.create(group,i,j,k,lod)
      if(group.children.length)scene.add(group)
      const old=layer.active.get(k)
      if(old)disposeTree(old.group)
      layer.active.set(k,{group,lod})
      worst=Math.max(worst,performance.now()-a);created++
      if(performance.now()-start>=budget)break
    }
    ms=performance.now()-start
    return todo.length
  }
  return {
    request,resolve,
    get created(){return created},
    flora:()=>layers.find(a=>a.name==='forest').active,
    soil:(i,j)=>layers[0].active.get(cell(i,j))?.group.userData.soil,
    update(x,z,force=false){
      request(x,z,force)
      return resolve(force?Infinity:q<2?2.7:4)
    },
    stats(){
      const active={}
      for(const {name,active:list,levels}of layers){
        const bins=levels.map(()=>0)
        for(const {lod} of list.values())bins[lod]++
        active[name]=bins
      }
      return {active,created,largest,remaining:todo.length,ms,worst}
    }
  }
}

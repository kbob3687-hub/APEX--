import * as T from 'three'
import {motorpool} from '../../src/motorpool.js'
import {Circulation} from './circulation.js'
import {seed,sq,point,clamp} from './region.js'

// Generic local plates for the original APEX bodies. Numbers and groupings
// are invented, never read from photographs or a vehicle registry.
function prefecture(){
  const c=document.createElement('canvas')
  c.width=2048;c.height=1024
  const g=c.getContext('2d')
  g.textAlign='center'
  for(let i=0;i<128;i++){
    const x=(i%8)*256,y=(i>>3)*64
    g.fillStyle='#142321';g.fillRect(x,y,256,64)
    g.fillStyle=i%7===0?'#e7bc55':'#ebeae3'
    g.fillRect(x+39,y+2,178,60)
    g.fillStyle='#254438';g.font='700 19px "Yu Gothic",sans-serif'
    const city=['富士山','山梨','品川','湘南','多摩','富士山','富士山','沼津'][i%8]
    g.fillText(city+' 3'+(16+i*39%83),x+128,y+20,122)
    g.font='bold 41px Arial'
    const n=1000+i*1427%8976
    g.fillText(Math.floor(n/100)+'-'+String(n%100).padStart(2,'0'),x+143,y+57,116)
    g.font='700 23px "Yu Gothic",sans-serif'
    g.fillText('みそてあけめ'[i%6],x+66,y+51,31)
  }
  const atlas=new T.CanvasTexture(c)
  atlas.anisotropy=2;atlas.colorSpace=T.SRGBColorSpace
  return atlas
}
export function stationary(map){
  const list=[],rnd=seed(3199101)
  let id=0
  for(const l of map.lots){
    const {p,depth,span,sign}=l
    const n=Math.floor((span-1.98)/2.65)
    const step=Math.max(3,Math.round(n*.495))
    for(let i=-n+1;i<n;i+=step){
      if(Math.abs(i)<3||Math.abs(i*2.65)>span-3.28)continue
      if(l.id==='deck'&&i>0)continue
      const type=Math.floor(rnd()*5),f=rnd()>.34?1:-1
      const a=point(p,i*2.65,sign*(depth-3.75),.008)
      const heading=p.heading-sign*f*Math.PI*.5
      const place={...a,wx:a.x,wz:a.z,grade:0,bank:0,s:l.s,road:l.edge,edge:l.edge,heading,fx:Math.sin(heading),fz:-Math.cos(heading)}
      list.push({id:++id,parked:true,p:place,type,travel:0,v:0,tint:Math.floor(rnd()*12),heading,length:[2.22,2.39,2.43,2.66,1.96][type]})
    }
  }
  return list
}
export async function fleet(ctx,density){
  const {scene,trav,map,q,car}=ctx
  const network={roads:map.edges.map(r=>({depth:s=>r.tunnel(s)*24-10}))}
  const lights={traffic(){}}
  const pool=await motorpool(scene,network,q,lights)
  const coat=scene.getObjectByName('Coast fleet 0').material
  const prepared=coat.onBeforeCompile.bind(coat)
  const plates=prefecture()
  coat.onBeforeCompile=(sh,render)=>{
    prepared(sh,render)
    sh.uniforms.coastPlate.value=plates
  }
  const parked=stationary(map)
  const sim=new Circulation(trav,density)
  trav.traffic=sim
  sim.parked=parked
  function sync(p,time,dt){
    const u=ctx.climate.u
    const weather=u.rain.value
    pool.update(sim,car.cam,u.day.value,weather,sim.density?parked:[],ctx.state.mode,car,false,u.wet.value)
  }
  return {sim,parked,pool,sync}
}

import * as T from 'three'
import hardware from '../assets/works/seamart.bin'
import {pumps} from './portico.js'
import {readFixture,equipment} from './fitout.js'

export function station(scene,k,q,grain){
  const cursor={at:0}
  const data=new DataView(hardware.buffer,hardware.byteOffset,hardware.byteLength)
  const pieces=Array.from({length:5},()=>readFixture(data,cursor))
  if(cursor.at!==data.byteLength)throw Error('Incomplete station')
  const paint=equipment(true,grain),merchandise=equipment(false)
  const glass=new T.MeshStandardMaterial({
    color:0x9cc4ca,roughness:.157,metalness:.751,opacity:.273,
    transparent:true,side:T.DoubleSide,depthWrite:false,
  })
  glass.forceSinglePass=true
  const root=new T.Group()
  root.name='Sea Mart'
  scene.add(root)
  const center=k.pt(484,-52)
  const detail=[]
  function place(s,x,a){
    const group=new T.Group()
    group.position.copy(k.pt(s,x))
    group.rotation.y=-(k.r.sample(s).heading+a)
    root.add(group)
    return group
  }
  function fit(group,i,mat,name,range){
    const o=new T.Mesh(pieces[i],mat)
    o.name='Sea Mart '+name
    o.receiveShadow=true
    if(range)detail.push([o,(range*(q>1?1.62:q===1?1:.76))**2])
    else{
      o.castShadow=true
      o.layers.enable(2)
      o.layers.enable(3)
      o.userData.mirror=true
    }
    group.add(o)
    return o
  }
  for(const s of pumps){
    const island=place(s,-56,0)
    fit(island,3,paint,'island')
    fit(island,4,paint,'dispensers',71)
    k.lighting.ground(island.position,-island.rotation.y,6.83,2.78,.94,2.16)
    k.lighting.pool(island.position,-island.rotation.y,12,4,.57,6.1,false)
  }
  const store=place(484,-44.02,Math.PI/2)
  fit(store,0,paint,'market')
  fit(store,1,merchandise,'lighting',142)
  fit(store,2,merchandise,'racks',92)
  const pane=new T.Mesh(new T.PlaneGeometry(20.374,2.628),glass)
  pane.position.set(0,2.556,.466)
  pane.name='Sea Mart windows'
  store.add(pane)
  detail.push([pane,233**2])
  k.lighting.ground(k.frame(484,-44.02,Math.PI/2)(0,3.66),-store.rotation.y,20.68,8.37,.86,3.37)
  k.lighting.pool(store.position,-store.rotation.y,18.61,1.88,.88,7.3,false)
  return function update(eye){
    const d=center.distanceToSquared(eye)
    root.visible=d<(q>1?910:481)**2
    if(root.visible)for(const [o,threshold] of detail)o.visible=d<threshold
  }
}

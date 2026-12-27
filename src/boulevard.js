import * as T from 'three'
import { createGrove } from './grove.js'
import { random } from './route.js'

// All street furniture is in metres, in D4 coordinates. Planters sit in the
// kerb strip. Preserve pedestrian paths and sightlines at the stop lines.
export function boulevard(scene,k,q) {
  const {frame,block,iron,detail,r}=k
  const rand=random(81851)
  const garden=Array.from({length:4},()=>({shrubs:[],crowns:[]}))
  function bed(s,x,angle=0,tree='plane-tree',tall=true) {
    const plot=garden[(s>=430?2:0)+(x> -90?1:0)]
    const A=frame(s,x,angle),w=1.47,l=3.84+rand()*.74
    const shade=.8+rand()*.27
    k.lighting.ground(A(0,0),r.sample(s).heading+angle,w-.16,l-.14,tall?.83:.66,tall?1.45:1.02)
    const high=tall?.429:.081
    const top=.155+high
    block(iron,A,0,0,.14,w-.12,l-.14,high+.015,0x4c4a42)
    block(detail,A,0,0,top-.012,w,l,.024,0x3e3730)
    for(const d of [-1,1]){
      block(detail,A,d*(w-.13)/2,0,.23,w*.077,l,high-.034,0x9e978d)
      block(iron,A,d*(w-.14)/2,0,top,.164,l+.05,.074,0xbfb7a6)
      block(detail,A,0,d*(l-.12)/2,.23,w-.185,.12,high-.034,0x8d877b)
      block(iron,A,0,d*(l-.127)/2,top,w-.11,.177,.074,0xbbb9aa)
    }
    function add(key,name,X,Z,scale,width,light){
      const tint=new T.Color((.87+.31*rand())*light,light*(.87+.08*rand()),(.66+.18*rand())*light)
      plot[key].push({type:name,s:0,x:key==='shrubs'&&q<3?80:0,p:A(X,Z,top-(key==='shrubs'?.12:.28)),scale,width,yaw:rand()*6.28,tint})
    }
    if(tree){
      const sc=tree==='silver-birch'?.46:tree==='olive-tree'?.978:.395
      add('crowns',tree,0,0,sc*(.86+.36*rand()),.79+rand()*.151,shade)
    }
    for(const v of [-1,1]){
      add('shrubs','hazel-shrub',rand()*.25-.125,v*1.23,.163+.061*rand(),1.21,shade*.875)
      add('shrubs','juniper-shrub',.23,v*.4,.293+rand()*.104,1.07,shade*.86)
      add('shrubs',rand()<.51?'lavender-clump':'red-oat-grass-clump',-.3,v*(.69+rand()*.5),.78,1.15,shade*.91)
    }
  }
  for(const x of [-76,-156])for(const d of [-1,1]){
    for(const s of [351,363,378,388,401,411,449,461,475,486,497,508]){
      if(x===-76&&d>0&&s>455)continue
      if(x===-156&&s<360&&d<0)continue
      // Keep room around lamp bases, chairs, driveway aprons and storefronts.
      if(x===-156&&d<0&&s%2===0)continue
      const kind=x===-76?'plane-tree':(s%3===0?'silver-birch':'plane-tree')
      bed(s,x+7.58*d,0,kind,x!==-76||d!==-1)
    }
  }
  for(const line of [330,430,530]){
    for(const x of [-174,-139,-125,-108,-92,-58,-44,-28,-15]){
      if(x===-174&&line!==430)continue
      for(const side of [-1,1]){
        if(x===-174&&side<0)continue
        bed(line+7.27*side,x,Math.PI*.5,x%2?'olive-tree':'plane-tree',x%3===0)
      }
    }
  }
  for(const s of [345,366,388,411,449,470,494,513,551]){
    bed(s,-7.03,0,'silver-birch',false)
  }
  const grove=createGrove(scene,r,q,true,garden)
  return (visible,cam,day)=>{
    grove.root.visible=visible
    if(visible)grove.update(0,day,cam)
  }
}

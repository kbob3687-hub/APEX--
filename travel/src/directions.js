import * as T from 'three'
import {canvas,colour,Soup} from './graphics.js'
import {point,rad,turn} from './region.js'

const names=[
 ['河口湖','Kawaguchiko'],['山中湖','Yamanakako'],['富士吉田','Fujiyoshida'],['富士山駅','Mt. Fuji Sta.'],
 ['三国峠','Mikuni Pass'],['忍野','Oshino'],['河口湖大橋','Kawaguchiko Br.'],['大石公園','Oishi Park'],
 ['平野','Hirano'],['長池','Nagaike'],['旭日丘','Asahigaoka'],['富士見','Fujimi'],['下吉田','Shimoyoshida'],
 ['月江寺','Gekkoji'],['河口湖駅','Kawaguchiko Sta.'],['明神山','Myojinyama']
]
export function namesFor(r,s,dir){
  const i=r.i
  if(i===35)return dir>0?(s>3385?4:15):1
  if(i===33||i===34)return dir>0?8:(i===33?10:9)
  if([19,31].includes(i))return dir>0?1:2
  if(i===0)return s<5500?dir>0?7:6:dir>0?6:7
  if(i===2)return dir>0?7:14
  if(i<9)return i===8?14:0
  if([23,32,37,38].includes(i))return i===23&&dir<0?2:i===32&&dir<0?1:5
  if(i===9||i===10||i===12)return dir>0?3:0
  if(i===13||i===27)return 13
  if([16,24,26,28].includes(i))return (i===16?dir<0:dir>0)?3:12
  return i===25?12:i===18?11:2
}
function signs(q,items){
  const w=q>1?4096:2048,h=w
  const cols=6,rows=12
  const tex=canvas(w,h,(c)=>{
    const fill=(x,y,w,h,co='#f5f3d4')=>{c.fillStyle=co;c.fillRect(x,y,w,h)}
    function text(v,x,y,m,size,co='#f4f7ee',font='Yu Gothic'){
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=co
      c.font='700 '+size+'px "'+font+'","Hiragino Kaku Gothic ProN","Microsoft YaHei",sans-serif'
      c.fillText(v,x,y,m)
    }
    function name(i,x,y,w=130){
      text(names[i][0],x,y,w,23)
      text(names[i][1],x,y+20,w,14,'#eff4f8','Arial')
    }
    function arrow(x,y,a){
      c.save();c.translate(x,y);c.rotate(a)
      c.beginPath();c.moveTo(-10,8);c.lineTo(0,-10);c.lineTo(10,8);c.closePath()
      c.fillStyle='#fcfff4';c.fill();c.restore()
    }
    for(const [j,item] of items.entries()){
      const x=j%cols,y=Math.floor(j/cols)
      c.save();c.translate(x*w/cols,y*w/rows);c.scale(w/(cols*360),w/(rows*180))
      fill(0,0,360,180,'#ccd2d1');fill(3,3,354,174,'#0f4992')
      if(item.ref){
        c.fillStyle='#efefec';c.beginPath();c.roundRect(15,15,53,36,10);c.fill()
        c.fillStyle='#1c5ba4';c.beginPath();c.roundRect(17,17,49,32,9);c.fill()
        text(item.ref,41,34,45,22)
      }
      const fork=item.angle>0?1:-1
      const u=fork>0?144:216
      name(item.a,u,23,147)
      name(item.b,fork>0?281:79,72)
      fill(u-4,78,8,87);fill(u+(fork<0?-115:0),117,115,8)
      arrow(u,68,0);arrow(u+fork*121,121,fork*Math.PI/2)
      text('100 m',292,150,96,20)
      if(item.parking) {
        fill(0,0,360,180,'#fbf9ea')
        fill(4,4,352,172,'#2161a2')
        text('P',76,92,100,138)
        name(item.a,231,70,180)
        fill(172,124,98,6);arrow(278,127,Math.PI/2)
      }
      c.restore()
    }
  },true)
  return {tex,cols,rows}
}
export function guideBoards(ctx){
  const items=[]
  for(const n of ctx.map.nodes){
    if(n.links.length<3)continue
    for(const approach of n.links){
      const {r,dir}=approach
      if(r.length<235)continue
      const s=r.atNode(n.i)+dir*98
      if(r.tunnel(s)>.1||r.onBay(s,0,15))continue
      const next=n.links.filter(a=>a!==approach).map(l=>({
        d:turn(l.heading-approach.heading-Math.PI),name:namesFor(l.r,l.r.atNode(n.i),l.dir)
      })).sort((a,b)=>Math.abs(a.d)-Math.abs(b.d))
      const b=next.find((u,j)=>j>0&&u.name!==next[0].name)||next[1]
      if(items.length>=61)break
      items.push({r,s,dir:-dir,ref:r.ref(s),a:next[0].name,b:b.name,angle:b.d})
    }
  }
  for(const [j,i] of [[0,7],[2,14],[8,9],[10,15],[11,4],[7,5]]){
    const l=ctx.map.lots[j],r=ctx.map.edges[l.edge],s=l.s-63
    items.push({r,s,dir:1,a:i,b:i,parking:true})
  }
  const {tex,cols,rows}=signs(ctx.q,items)
  const material=new T.MeshStandardMaterial({map:tex,roughness:.59,metalness:.22})
  const slots=[]
  for(const [j,item] of items.entries()){
    const {r,s,dir,parking}=item
    const p=r.sample(s,dir*(-r.half-1.06),dir)
    slots.push({...item,p,index:j})
  }
  function make(selected,group,posts){
    const soup=new Soup
    for(const {p,parking,index}of selected){
      const y=parking?2.556:5.814
      const w=parking?1.66:3.777,h=w*.5
      const centre=parking?-.47:2.46
      const q=(x,y,a=0)=>point(p,a,x,y)
      posts.beam(q(0,-.48),q(0,y+.17),.131,.131,0x858a8c)
      posts.beam(q(0,y-.14),q(centre+w*.44,y-.14),.116,.109,0x858480)
      posts.beam(q(0,y-1.326),q(centre*.65,y-.14),.071,.082,0x7c7c79)
      const back=point(p,0,centre,y-h*.5)
      posts.box({...p,...back,grade:0,bank:0},w+.061,h+.052,.080,0x777f83)
      const k=soup.vertices.length/3
      const a=index%cols,b=Math.floor(index/cols)
      for(const [dx,dy]of [[0,0],[1,0],[1,1],[0,1]]){
        const pt=q(centre+(dx-.5)*w,y+(.5-dy)*h,-.071)
        soup.dot(pt,(a+.013+.974*dx)/cols,(b+.025+.95*dy)/rows)
      }
      soup.tris(k,true)
    }
    soup.mesh(group,material,'道案内',false,true,true)
  }
  return {slots,make}
}

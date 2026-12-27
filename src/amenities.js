import * as T from 'three'
import {pumps} from './portico.js'
import { glazing } from './interior.js'
import { localPose } from './lanes.js'
import { random,mix,clamp } from './route.js'
import { deck,avenues,curbBays } from './streets.js'

const {PI,sin,cos,abs}=Math
const black=0x26282c, zinc=0x5c6668, milk=0xf2e9d9, cream=0xd9cdb9, glow=0xffde9d
const red=0xb5342b, marine=0x215860
const shops=[
  ['帆 影 书 店|SAIL    /    BOOKS','#25485b'],['角 落 烘 焙|FLOUR & SALT','#9b4428'],['CINEMA  7|星 湾 影 院','#34373b'],
  ['琥 珀 餐 厅|AMBER   RESTAURANT','#5a2b2a'],['花 房|WILD   BLOOM','#295041'],['B A Y   1 2|海 岸 旅 店','#303839'],
  ['拾 光 照 相 馆|LENS    &    FILM','#342725'],['南 岸 商 行|SUPPLY   CO.','#20404f'],['海 雾 咖 啡|FOG   ROASTERS','#365943']
]
function frontage(k){
  const {r,pt,frame,board,block,iron,cement,bronze,detail,glass,wall,lit}=k
  const rand=random(2910)
  function window(b,pts,w,h,col) {
    const start=b.p.length/3,u=Math.floor(rand()*1024)/8
    for(let j=0;j<4;j++)b.add(pts[j],u+j%2*w/8,j<2?0:h/8,col)
    b.strip(start,2)
  }
  function house(s,x,angle,w,depth,floors,kind){
    const F=frame(s,x,angle)
    const H=floors*3.16+4.27
    const facing=r.sample(s).heading+angle
    k.lighting.ground(F(0,depth*.49),facing,w,depth,.79,3.24)
    k.lighting.pool(F(0,-.4),facing,w*.81,.63,kind==='home'?.18:.64,5.3,kind==='office')
    const stone=[0xecdcc5,0xf5e4ca,0xc6cac3,0xafb4b4,0xd8c3af,0xd6b4a4][Math.floor(rand()*6)]
    const style=kind==='office'||rand()<.16
    const b=style?glass:wall
    const col=style?0xa1b4c0:stone
    const corners=[[-w*.5,0],[w*.5,0],[w*.5,depth],[-w*.5,depth]]
    for(let j=0;j<4;j++){
      const [x1,y1]=corners[j],[x2,y2]=corners[(j+1)%4]
      window(b,[F(x1,y1,4.1),F(x2,y2,4.1),F(x1,y1,H),F(x2,y2,H)],Math.max(2,Math.floor((j%2?depth:w)/3.6)),floors,col)
      if(j===0){
        // Sill and lintel close the gap when the pavement is inclined.
        block(cement,F,0,.083,-2.04,w+.013,.372,2.26,0x706961)
        block(iron,F,0,.083,3.718,w+.012,.26,.446,0x212727)
        rand() // same seeded frontage sequence as the other three walls
      }else window(glass,[F(x1,y1,-1.9),F(x2,y2,-1.9),F(x1,y1,4.16),F(x2,y2,4.16)],Math.max(2,Math.floor((j%2?depth:w)/3.6)),2,0x879d9c)
      iron.bar(F(x1,y1,-2),F(x1,y1,H+.24),.35,.41,stone)
      cement.bar(F(x1,y1,4.1),F(x2,y2,4.1),.77,.34,cream)
      cement.bar(F(x1,y1,H+.38),F(x2,y2,H+.38),.36,.88,stone)
    }
    block(cement,F,0,depth*.5,H-.14,w+.57,depth+.57,.36,0xa49785)
    block(cement,F,0,.11,-2.93,w+.22,.65,3.46,0x9c998e)
    block(cement,F,w*.15,depth*.63,H+.08,w*.39,depth*.26,1.13,0x837e75)
    for(let i=0;i<4;i++){
      const u=(i-1.5)*w*.243
      iron.bar(F(u,-.09,-1.45),F(u,-.09,4.3),.15,.23,black)
    }
    if(kind==='home'){
      glazing(k.pane,F,w,5)
      for(let l=1;l<=floors;l++){
        const h=l*3.16+1.23
        for(const sign of [-1,1]) {
          const a=sign*w*.249
          block(cement,F,a,-.69,h,w*.41,1.49,.198,cream)
          block(bronze,F,a,-1.32,h+.21,w*.4,.12,.6,0x566463)
          block(iron,F,a,-1.32,h+1.04,w*.41,.065,.074,zinc)
          for(const t of [-1,1])iron.bar(F(a+t*w*.19,-1.31,h+.18),F(a+t*w*.19,-1.31,h+1.08),.058,.068,zinc)
          if(rand()<.63) block(detail,F,a+.43,-1.38,h+.92,w*.203,.42,.32,rand()<.6?0x536735:0x775845)
        }
      }
    }else{
      const brand=shops[Math.floor(rand()*shops.length)]
      const index=shops.indexOf(brand)
      const door=(index%2?1:-1)*.259*w
      block(iron,F,door,-.145,2.347,2.131,.129,.139,black)
      for(const d of [-1,1]){
        iron.bar(F(door+d,-.159,.16),F(door+d,-.159,2.38),.105,.118,black)
        iron.bar(F(door+d*.091,-.246,.877),F(door+d*.091,-.246,1.597),.036,.046,0xb59455)
      }
      block(iron,F,door,-.17,.196,2.114,.146,.112,0x625954)
      glazing(k.pane,F,w,[0,1,2,3,4,5,2,0,3][index])
      board(F,0,-.36,3.47,Math.min(w*.76,9.5),1.24,...brand)
      const color=parseInt(brand[1].slice(1),16)
      block(iron,F,0,-.68,2.53,w*.94,1.3,.195,color)
      if(!style){
        for(let i=0;i<9;i++){
          const u=w*(-.44+.108*i)
          block(detail,F,u,-.69,2.64,w*.048,1.27,.068,cream)
        }
      }
      if(index%3!==1){
        // Blade signs face oncoming cars as well as pedestrians.
        const u=w*.395
        const sign=x< -76?1:-1
        const side=(a,b,h)=>F(u+sign*b,-1.79-sign*a,h)
        for(const z of [3.29,4.21])iron.bar(F(u,-.12,z),F(u,-2.4,z),.068,.08,black)
        board(side,0,0,3.705,1.55,1.18,brand[0],brand[1])
      }
      lit.bar(F(-w*.42,-1.2,2.484),F(w*.42,-1.2,2.484),.082,.054,glow)
    }
    if(floors>7) {
      block(iron,F,-w*.16,depth*.64,H+.38,.13,.17,6.3,0x606568)
      block(lit,F,-w*.16,depth*.64,H+6.7,.19,.22,.33,0xff321b)
    }
  }
  // Vary floor counts and tenancy along both long streets. Set buildings
  // back from the radial avenues to keep sight triangles at signals open.
  for(const [min,max] of [[342,417],[442,518]]) {
    for(let s=min+8;s<max;s+=18) {
      const homes=s<420
      const size=13+rand()*3
      house(s,-143,PI/2,size,13,homes?3+Math.floor(rand()*3):5+Math.floor(rand()*7),homes?'home':'office')
      house(s,-89,-PI/2,size+.7,12,2+Math.floor(rand()*5),'shop')
      if(homes||s<457)house(s,-62,PI/2,size,12,3+Math.floor(rand()*4),'shop')
      house(s,-13,-PI/2,size,12,4+Math.floor(rand()*8),'office')
    }
  }
  for(const u of [319,341,419,441,519,541]){
    const a=[319,419,519].includes(u)?PI:0
    for(const x of [-114,-41]) {
      if(x===-41&&(u===441||u===519))continue
      house(u,x,a,17,11,2+Math.floor(rand()*4),u<380?'home':'shop')
    }
  }
  for(const u of [363,386,463,483,504,549])house(u,-168,-PI/2,15,9,2+Math.floor(rand()*3),'shop')
  for(const s of [309,573])for(const x of [-111,-53])house(s,x,s<330?PI:0,23,13,4+Math.floor(rand()*8),'office')
}
function garage(k){
  // The frame, service tools and floor belong to the lightmapped workshop.
  // Keep Chinese type in the street directory so it stays legible at 720p.
  const A=k.frame(430,-205,PI*.5)
  k.board(A,0,8.67,5.47,7.23,.807,'01     /     出 口     ↑','#162426')
  const C=k.frame(430,-194.523,-PI*.5)
  k.board(C,0,0,5.51,8.13,1.29,'私人车库|APEX    /    GARAGE   01','#161d21')
}
function fuel(k){
  const {frame,board,block,iron}=k
  for(const [i,s] of pumps.entries()){
    const B=frame(s,-65.691,PI/2)
    board(B,0,0,5.225,5.91,.509,'海 风 能 源   /   0'+(i+1),'#154846')
  }
  const C=frame(484,-44.02,PI/2)
  board(C,0,-.972,4.782,7.024,.946,'海 风 补 给    /    SEA MART','#154856')
  board(C,-6.346,-.67,3.571,2.431,.431,'24H · ENTRANCE','#15383a')
  board(C,8.614,-.956,4.768,2.682,.705,'24  H','#efae32','#111d26')
  for(const s of [463,505]){
    const F=frame(s,-68,s===463?0:PI)
    block(iron,F,0,.2,-.35,.23,.38,6.9,black)
    board(F,0,0,5.6,3.6,1.92,'海 风|G A S  +  M A R T','#195556')
    board(F,0,0,4.03,3.6,1.07,'95   /   98','#e4a346','#121716')
  }
}
function basement(k){
  const {pt,frame,board,block,iron,cement,lit,bronze,paint}=k
  for(let s=320;s<354;s+=2){
    const a=pt(s,-220,.01),b=pt(s+2,-220,.01)
    cement.quad(a,b,pt(s+2,-220,5),pt(s,-220,5),cream)
    cement.quad(pt(s,-221,4.6),pt(s+2,-221,4.6),pt(s+2,-200,4.6),pt(s,-200,4.6),0x56554d,4,5)
    if((s-320)%6===0){
      iron.bar(pt(s,-220,4.09),pt(s,-200,4.09),.37,.65,0x999588)
      for(const x of [-216,-208])
        lit.bar(pt(s,x,3.68),pt(s,x+4,3.68),.16,.09,0xfff1d7)
    }
    if(s<325||s>=335)cement.quad(pt(s,-201,0),pt(s+2,-201,0),pt(s+2,-201,5),pt(s,-201,5),0xbab4ae)
  }
  for(const s of [320,354])cement.quad(pt(s,-221,-.42),pt(s,-200,-.42),pt(s,-200,5.6),pt(s,-221,5.6),0xb8b1a1)
  for(const s of [324,336,344,351]){
    const F=frame(s,-209)
    block(cement,F,0,0,-.16,.77,.76,4.68,cream)
    for(let j=0;j<5;j++)block(iron,F,0,0,.17+j*.28,.8,.8,.28,j%2?black:0xecac3c)
  }
  for(const d of [-1,1]) {
    for(let x=-200;x< -162;x+=2){
      const v=(u,z)=>pt(330+d*5.05/deck(330,u),u,z)
      cement.quad(v(x,-.35),v(x+2,-.35),v(x+2,3.51),v(x,3.51),0xbab8aa)
      iron.bar(v(x,.91),v(x+2,.91),.16,.22,0xeda633)
    }
  }
  const A=frame(330,-165,-PI/2)
  board(A,0,0,4.51,9.54,1.42,'P　地下车场　↓|B1    /    PUBLIC   PARKING','#154a79')
  const B=frame(330,-219.8,-PI/2)
  board(B,0,0,2.32,8.95,1.61,'←　B1  停车区','#295f75')
  for(const s of [321,325,335,338,341,345,348,351,353])
    paint.bar(pt(s,-218,.004),pt(s,-213,.004),.12,.012,0xefca7c)
}
function streetFurniture(k){
  const {pt,frame,block,board,iron,cement,lit,detail}=k
  for(const x of [-76,-156]){
    for(let s=345;s<525;s+=24)for(const d of [-1,1]){
      if(avenues.some(a=>abs(a-s)<13)|| (x===-76&&s>457&&s<511&&d>0))continue
      const A=frame(s,x+6.54*d)
      k.lighting.pool(A(-2.12*d,0),0,.53,.51,.91,10.92,s%2!==1)
      k.lighting.ground(A(0,0),0,.29,.29,.81,.61)
      block(iron,A,0,0,.16,.157,.155,6.74,black)
      block(iron,A,-d*1.41,0,6.76,2.94,.175,.161,black)
      block(lit,A,-d*2.12,0,6.648,1.43,.244,.176,glow)
      block(iron,A,0,0,.16,.298,.306,.48,0x393d40)
      block(iron,A,0,0,1.06,.17,.17,.09,0xe3b955)
    }
  }
  for(const s of avenues){
    const n=s===330?'松荫路   P|PINE    /    PARKING':s===430?'港湾大道|HARBOUR   AVE.':'灯塔巷|LIGHTHOUSE   ST.'
    const A=frame(s+10,-7.33)
    board(A,0,0,3.22,5.43,1.09,n,'#145955')
    block(iron,A,-1.94,.1,.04,.14,.14,3.3,zinc)
  }
  const A=frame(573,-173,-PI*.5)
  board(A,0,0,3.4,9.19,1.94,'东 岸 码 头|BAY    03    /    FERRY','#23364b')
  for(const s of [569,577])iron.bar(pt(s,-173,-.36),pt(s,-173,4.1),.21,.26,zinc)
  for(let s=560;s<596;s+=3){
    iron.bar(pt(s,-175,.25),pt(s+2.88,-175,.25),.58,.52,s%2===0?0xe3a941:0x35383a)
    if(s%2===0) {
      iron.bar(pt(s,-175,.2),pt(s,-175,1.06),.19,.15,zinc)
      iron.bar(pt(s,-175,1),pt(s+6,-175,1),.13,.109,zinc)
    }
  }
}
export function amenities(k,workshop,parking) {
  frontage(k)
  garage(workshop)
  fuel(k)
  basement(parking)
  streetFurniture(k)
  const parked=[]
  function car(s,x,h,type,tint) {
    parked.push({id:600+parked.length,type,tint,p:localPose(k.r,s,x,h),parked:true,v:0,travel:0})
  }
  for(const s of [323,337,343,347,352])car(s,-216,PI*.5,s%5,s%10)
  for(const s of [566,570,576,586])car(s,-138,-PI*.5,s%5,s%9)
  for(const s of curbBays)car(s,-80.84,PI,s%4,s%11)
  return {parked}
}

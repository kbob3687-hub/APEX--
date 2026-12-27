import * as T from 'three'
import { Batch } from './land.js'
import { Parts } from './works.js'
import { random, cos, sin, PI } from './route.js'

import { windField } from './grove.js'
import { sampleTex } from './baked.js'
import phoenix from '../assets/grove/phoenix.webp'

// Flex the blade ends even on windy days without detaching them from
// the stem. The same gust front drives the broadleaves and depth program.
function frondSway(mat,scene){
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tradeWind=windField(scene)
    shader.vertexShader='uniform vec4 tradeWind;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 delta=position.xz-tradeWind.zw;
        float influence=1.-smoothstep(8160.,33856.,dot(delta,delta));
        if(influence>0.){
          float phase=dot(position.xz,vec2(.127,-.076))-tradeWind.x*1.742;
          float wind=tradeWind.y*uv.y*influence;
          float gust=wind*(.762+.37*sin(phase)+.26*sin(phase*1.679+.35*position.y));
          float flicker=sin(2.352*phase+dot(position.xz,vec2(.4,.297))+2.31*position.y);
          transformed.xz+=vec2(.067,-.053)*gust+wind*flicker*vec2(.029,.018);
          transformed.y+=.085*wind*flicker;
        }
      `)
  }
}
export function promenade(city, net, m, q) {
  const leaves = new Batch(),garden=new Batch(),stems=new Batch(),
    plants=random(4718),sheet=m.esplanade,
    pots = new Parts(),
    trim = new Parts(),
    rand = random(812)
  const timber=[],fronds=[]
  for (const r of [net.roads[1], net.roads[4]])
    for (let side of [-1, 1]) {
      let start = r.id === 4 ? 142 : 201
      for (let s = start + side * 5; s < r.length - start; s += 18 + rand() * 8) {
        if (side < 0 && (r.clearance(s, -9)||(r.id===4&&s>286&&s<590))) continue
        let x = (8.8 + 0.67 * rand()) * side
        const A = (u, v, h) => r.flat(s + u, x + v, h)
        sheet.ground(sheet.local(r,s,x),0,3.81,1.63,.83,1.234)
        const groups=q===0?3:5
        for(let j=0;j<groups;j++){
          const u=1.37*(2*j/(groups-1)-1),v=(.44+.06*plants())*(j%2===0?1:-1)
          const phase=plants()*6.28
          const mass=.68+.46*plants()
          const n=q>1?13:q?9:6
          // Low, waxy agaves form uneven clumps at the foot of each palm.
          for(let k=0;k<n;k++){
            const a=phase+2.4*k,X=cos(a),Z=sin(a)
            const f=k/n,spread=mass*(.088+.436*f)*(.77+.31*plants())
            const reach=mass*(.647-.34*f)*(.75+.455*plants())
            const color=new T.Color().setHSL(.235+.12*plants(),.26+.12*plants(),.062+.13*plants())
            const first=garden.p.length/3
            const G=(d,h,w,ao)=>garden.add(A(u+X*d-Z*w,v+Z*d+X*w,.702+h),.5+w,h,color,ao)
            G(0,0,-.031,.25);G(0,0,.031,.36)
            G(spread*.47,reach*.73,-.074,.81);G(spread*.47,reach*.73,.074,1.03)
            G(spread,reach-.196*f,0,1.46)
            garden.strip(first,2)
            garden.i.push(first+2,first+3,first+4)
          }
        }
        pots.bar(A(-1.91, 0, 0.37), A(1.91, 0, 0.37), 1.65, 0.54, 0xbda486)
        pots.bar(A(-1.78, 0, 0.66), A(1.78, 0, 0.66), 1.46, 0.13, 0x383a29)
        trim.bar(A(-2.01, 0, 0.57), A(2.01, 0, 0.57), 1.72, 0.085, 0x695344)
        if (rand() < 0.43) {
          sheet.ground(sheet.local(r,s+3.75,x+side*.18),0,2.57,.43,.42,.877)
          for (let k = 0; k < 4; k++)
            trim.bar(A(2.5, k * 0.12 * side, 0.69), A(4.95, k * 0.12 * side, 0.69), 0.105, 0.068, 0xac6636)
          for (let j of [2.8, 4.65]) trim.bar(A(j, side*.18, 0.18), A(j, side*.18, 0.66), 0.11, 0.36, 0x2f3e42)
        }
        const top = 5.39 + rand() * 3.12,
          lean = (rand() - 0.5) * 1.6
        function knot(t) {
          return A(lean * t, 0.38 * Math.sin(t * 2.35), 0.47 + top * t)
        }
        const t0=stems.p.length/3,
          wood={p:knot(.6),a:stems.i.length,coarse:[]},
          crown={p:knot(1),a:leaves.i.length,coarse:[]}
        const sides=q>=2?10:7
        for(let i=0;i<=10;i++){
          const first=stems.p.length/3, t=i/10,head=knot(t)
          const w=.202-.063*t+.076*Math.exp(-t*14)+.013*sin(t*19)+.075*t**8
          for(let j=0;j<=sides;j++){
            const p=head.clone()
            p.x+=w*cos(j*2*PI/sides)
            p.z+=w*sin(j*2*PI/sides)
            stems.add(p,j/sides,t*top*.56,0xf4efdf,.57+.43*sin(t*PI))
          }
          if(i)stems.strip(first-sides-1,sides+1,true)
        }
        // Alternate indices only. Coarse trunk and fronds use the same
        // attachment points, so a change of distance cannot detach the crown.
        if(q<2){
          const strip=[0,2,4,6,7]
          for(const [u,v] of [[0,5],[5,10]])for(let j=0;j<4;j++){
            const a=t0+u*(sides+1)+strip[j],b=a+(v-u)*(sides+1),h=strip[j+1]-strip[j]
            wood.coarse.push(a,b,a+h,a+h,b,b+h)
          }
          wood.b=stems.i.length
          timber.push(wood)
        }
        const head=knot(1)
        // Keep the old street layout and a common random stream across tiers.
        const shift=rand()*PI
        for(let j=0;j<17*4;j++)rand()
        const roll=random((s*981.145+side*13731+35198*r.id)|0)
        const n=[18,26,32,38][q],age=roll(),vivid=roll()
        const leanX=roll()-.5,leanZ=roll()-.5
        const steps=[4,4,6,8][q]
        const across=q>=2?3:2
        for(let j=0;j<n;j++){
          const u=(j+roll()*.65)/n,angle=shift+j*2.4+(roll()-.5)*.56
          const L=2.36+.87*roll()+age*.44
          const width=.468+.192*roll()
          const up=2.178-3.31*u+.59*(roll()-.5)+(.823+.515*age)*(1-u)**10
          const sag=1.72+.989*roll()
          const spine=1.13+2.49*sin(PI*(.053+u*.883))-.433*(1-u)**8
          const light=.832+.284*roll()
          const col=u<.22?0:u>.738&&roll()<.292?2:roll()<.25+vivid*.322?3:1
          const tint=new T.Color(.934-.17*vivid,1.001-.147*age,1.093+.134*vivid)
          const turn=2.18*(roll()-.5)
          const phi=roll()*6.28
          if(q<2&&j%2===0){
            const base=leaves.p.length/3
            for(const a of [base,base+4])crown.coarse.push(a,a+1,a+4,a+1,a+5,a+4)
          }
          const broken=u>.841&&roll()<.58
          const fade=broken?.75+.19*roll():1
          for(let k=0;k<=steps;k++){
            const v=k/steps,d=v*fade
            const bend=angle+.115*Math.sin(d*3.84+phi)*v
            const D=sin(bend),C=cos(bend)
            const run=L*d*spine/3.51
            const rise=(up+.763)*d-sag*d*d*.76+.13*sin(phi+5.16*d)*v
            const twist=turn*(.29+.813*v)+.212*sin(phi+3.12*v)
            const base=leaves.p.length/3
            for(let j=0;j<across;j++){
              const t=j/(across-1),edge=(t*2-1)
              const w=width*edge
              const leaf=head.clone()
              leaf.x+=C*run-D*w*cos(twist)+leanX*d*.41
              leaf.z+=D*run+C*w*cos(twist)+leanZ*d*.41
              leaf.y+=rise+w*sin(twist)-Math.abs(edge)*(.151+.147*d)
              // Contact and self-occlusion are darkest at the base. Wind
              // is driven by the same longitudinal coordinate in both passes.
              const exposure=(.337+1.133*Math.pow(d,.55))*(1.33-.592*u)*light
              leaves.add(leaf,(col+t*.985+.0075)*.25,v,tint,exposure)
            }
            if(k)leaves.strip(base-across,across)
          }
        }
        if(q<2){
          crown.b=leaves.i.length
          fronds.push(crown)
        }
      }
    }
  pots.mesh(city, m.cement, true).userData.detailRadius=191
  trim.mesh(city, m.iron, true).userData.detailRadius=147
  const board=document.createElement('canvas')
  board.width=256;board.height=512
  const ctx=board.getContext('2d'),px=ctx.createImageData(256,512)
  for(let y=0;y<512;y++)for(let x=0;x<256;x++){
    const k=(x+y*256)*4
    const lobe=sin(x*2*PI/32+1.14*sin(y*PI/128))
    const t=y/27.08+.061*sin(x*PI/32+y*.024)+.143*sin(x*PI/128)
    const rib=Math.abs(sin(PI*(t+.076*lobe)))
    const patch=.33*sin(x*.025+y*.073)+.21*sin(PI*t*1.2)
    const tone=(.283+.455*Math.pow(rib,.498)+.068*sin(x*.661)+.064*sin(x*.332+y*.037)+.32*plants()+.19*patch)
    px.data.set([124*tone+9*lobe,106*tone+4*lobe,87*tone,255],k)
  }
  ctx.putImageData(px,0,0)
  const bark=new T.CanvasTexture(board)
  bark.wrapT=bark.wrapS=T.RepeatWrapping
  bark.colorSpace=T.SRGBColorSpace
  const trunk=stems.mesh(city,new T.MeshLambertMaterial({map:bark,vertexColors:true}),true)
  trunk.name='Palm trunks'
  const under=garden.mesh(city,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),q>1)
  under.name='Agaves';under.userData.detailRadius=97
  const foliage=new T.MeshLambertMaterial({
    map:sampleTex(phoenix,'Phoenix / four sprays',true,q>1?8:3),
    vertexColors:true,
    side:T.DoubleSide,
    alphaTest:.338,
  })
  const crown=leaves.mesh(city,foliage,true)
  crown.name='Palms'
  const depth=crown.customDepthMaterial=new T.MeshDepthMaterial({
    depthPacking:T.RGBADepthPacking,map:foliage.map,alphaTest:foliage.alphaTest,side:T.DoubleSide,
  })
  frondSway(foliage,city.parent)
  frondSway(depth,city.parent)
  if(q<2){
    trunk.userData.indices=timber
    crown.userData.indices=fronds
  }
}

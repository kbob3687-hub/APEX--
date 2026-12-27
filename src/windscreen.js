import {glazing} from './laminate.js'
import * as T from 'three'
import { random,clamp } from './route.js'

// Metric coordinates across and up the raked windscreen. The glass is bowed
// towards the pillars. Both the two-link arms and the rain field use this surface.
const pivots = [-.376,.317]
const bow = x=> .143*(x-.25)*(x-.25)
function surface(x,y,lift=0) {
  return new T.Vector3(x,-.247+.623*y+lift*.762,-1.147+.727*y+bow(x)-lift*.651)
}
function wiper(parent,c) {
  const steel=new T.MeshStandardMaterial({color:0x24252a,roughness:.44,metalness:.28,fog:false})
  const rubber=new T.MeshStandardMaterial({color:0x12151a,roughness:.8,fog:false})
  const group=new T.Group()
  parent.add(group)
  const base = new T.BoxGeometry(1,1,1)
  function link(material,w,h) {
    const o=new T.Mesh(base,material)
    group.add(o)
    return (a,b)=>{
      o.position.copy(a).lerp(b,.5)
      o.scale.set(w,h,a.distanceTo(b)+.002)
      o.quaternion.setFromUnitVectors(axis,dir.subVectors(b,a).normalize())
    }
  }
  const axis=new T.Vector3(0,0,1), dir=new T.Vector3()
  const pivot=link(steel,.025,.024), arm=link(steel,.014,.011)
  const clips=link(steel,.026,.023), link2=link(steel,.01,.009)
  const blade=Array.from({length:9},()=>link(rubber,.015,.012))
  let previous=-1
  return (a)=>{
    if (a===previous) return
    previous=a
    const dx=Math.cos(a),dy=Math.sin(a)
    function at(r,z=0,w=0){return surface(c+r*dx-w*dy,.032+r*dy+w*dx,z)}
    pivot(at(.006,.02),at(.139,.031))
    arm(at(.134,.031),at(.42,.038,-.02))
    link2(at(.42,.038,-.02),at(.54,.027))
    clips(at(.484,.021),at(.56,.021))
    let start=at(.162,.01)
    for(let i=0;i<blade.length;i++){
      const t=(i+1)/blade.length
      const end=at(.162+.687*t,.009+.004*Math.sin(t*Math.PI))
      blade[i](start,end)
      start=end
    }
    group.visible = a>.019
  }
}
function drops(rig,count) {
  const plane = new T.PlaneGeometry(2,2)
  const geo = new T.InstancedBufferGeometry()
  geo.index = plane.index
  geo.attributes = {...plane.attributes}
  const beads = new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bead',beads)
  geo.instanceCount = 0
  const uniforms = {sun:{value:1}}
  const mat = new T.ShaderMaterial({
    transparent:true,depthWrite:false, uniforms,
    vertexShader:`
      attribute vec4 bead;
      varying vec2 coord;
      varying float glint;
      void main(){
        coord=position.xy;
        vec2 xy=bead.xy+vec2(coord.x,coord.y*(1.31+bead.w))*bead.z;
        float k=xy.x-.25;
        vec3 pt=vec3(xy.x,-.247+.623*xy.y,-1.147+.727*xy.y+.143*k*k);
        glint=fract(bead.x*497.42);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader:`
      uniform float sun;
      varying vec2 coord;
      varying float glint;
      void main(){
        vec2 p=coord;
        p.x*=1.+.14*p.y;
        float d=dot(p,p);
        if(d>1.) discard;
        // Refraction in a bead reverses the horizon: pale lower crescent,
        // dark upper shoulder, and a tiny sky-facing specular reflection.
        float rim=smoothstep(.25,.78,d);
        float sky=smoothstep(-.06,.49,-p.y-.25*p.x);
        vec2 l=p-vec2(-.27,.50);
        float fleck=1.-smoothstep(.003,.057,dot(l,l));
        float edge=1.-smoothstep(.71,1.,d);
        float light=(.07+.93*sun)*(.59+.44*glint);
        vec3 c=vec3(.012,.018,.024)*sun+vec3(.69,.83,.96)*sky*light+vec3(fleck*light*2.7);
        float alpha=(.095+.49*rim+.19*sky+.69*fleck)*edge;
        gl_FragColor=vec4(c,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(geo,mat)
  mesh.renderOrder=61
  mesh.frustumCulled=false
  mesh.visible=false
  rig.add(mesh)
  return {beads,mesh,geo,uniforms}
}
export function windscreen(rig,quality) {
  const layer=glazing(rig,surface,quality)
  const blades=pivots.map(x=>wiper(rig,x))
  const count=[1250,2250,3500,5400][quality]
  const {beads,mesh,geo,uniforms}=drops(rig,count)
  const field = new Float32Array(count*5)
  const rng=random(537105)
  let ptr=0,previous=0,carry=0,initial=true
  function spawn() {
    const i=ptr*5
    ptr=(ptr+1)%count
    field[i]=-.47+1.64*rng()
    field[i+1]=.064+.79*rng()
    field[i+2]=.00105+.00345*rng()**3.26
    field[i+3]=1.4+rng()*5.4
    field[i+4]=0
  }
  return function update(dt,d,sys,intensity,day,tr) {
    layer(sys,tr)
    const a=.007+sys.swing*1.775
    for(const b of blades)b(a)
    if (!mesh.visible && intensity<.002) {previous=a;initial=true;return}
    const speed=clamp(Math.abs(d.speed)/53)
    carry+=count*intensity*(initial?.47:dt*(.57+.7*speed))
    initial=false
    while(carry>=1){carry--;spawn()}
    let n=0
    const low=Math.min(a,previous)-.016,high=Math.max(a,previous)+.016
    const moving=Math.abs(a-previous)>.00001
    for(let i=0;i<field.length;i+=5) {
      if(field[i+3]<=0) continue
      let x=field[i],y=field[i+1],r=field[i+2],age=field[i+3]-=dt*(1+tr*.78)
      let run=field[i+4]
      if(r>.00305){
        run=field[i+4]=clamp(run+dt*(r*260-.76))
        field[i+1]=y+=dt*run*(speed*.48-.104)
        field[i]=x+=dt*run*(speed*.12*(x-.25)-.005*d.ay)
      }
      if(age<=0 || y<.06||y>.88||x<-.462||x>1.16) {field[i+3]=0;continue}
      if(moving) {
        let clear=false
        for(const c of pivots){
          const dx=x-c,dy=y-.032,d2=dx*dx+dy*dy
          if (d2<.025||d2>.728)continue
          const angle=Math.atan2(dy,dx)
          if(angle>low&&angle<high) {clear=true;break}
        }
        if (clear) {field[i+3]=0;continue}
      }
      beads.setXYZW(n++,x,y,r*Math.min(1,age*2.7),run*1.55)
    }
    previous=a
    geo.instanceCount=n
    mesh.visible=n>0
    sys.drops=n
    if(!n)return
    beads.clearUpdateRanges()
    beads.addUpdateRange(0,n*4)
    beads.needsUpdate=true
    uniforms.sun.value=(.062+.938*day)*(1-.93*tr)
  }
}
